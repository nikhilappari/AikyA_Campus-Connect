const { HttpError } = require("../../middleware/errors");
const { parseRollNumber } = require("./rollNumberParser");
const { emitProjectNotifications } = require("../projects/projectNotifications");

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function todayIsoKolkata() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Computes weekday name (e.g. "Monday") for a YYYY-MM-DD date string safely in UTC/IST.
 */
function weekdayForDate(dateStr) {
  const [y, m, d] = String(dateStr).split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  if (!Number.isFinite(dt.getTime())) throw new HttpError(400, "Invalid permission date");
  return WEEKDAY_NAMES[dt.getUTCDay()];
}

/**
 * Strict time-interval overlap detection:
 * Class Start < Permission End AND Class End > Permission Start
 */
function intervalsOverlap(startA, endA, startB, endB) {
  return startA < endB && endA > startB;
}

function generateRequestCode(dateStr) {
  const compact = String(dateStr).replace(/-/g, "");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const ts = Date.now().toString(36).slice(-3).toUpperCase();
  return `APR-${compact}-${ts}${rand}`;
}

async function emitAttendanceNotification(models, { title, body, recipients, occursAt = null, createdBy = "attendance-system" }) {
  return emitProjectNotifications(models, {
    title,
    body,
    type: "attendance",
    recipients,
    occursAt,
    createdBy,
  });
}

function createPermissionService(models) {
  const {
    Student,
    Department,
    DepartmentRollConfig,
    Hod,
    Faculty,
    ClassSection,
    ClassTimetableSlot,
    AttendancePermission,
    AttendanceSession,
    AttendanceRecord,
  } = models;

  async function resolveStudentProfile(studentId) {
    const student = await Student.findById(studentId).maxTimeMS(2000);
    if (!student || student.status !== "active") {
      throw new HttpError(401, "Active student account not found");
    }
    const configs = await DepartmentRollConfig.find({ status: "active" }).maxTimeMS(2000);
    const activeConfig = configs[0];
    const parsed = parseRollNumber(student.rollNumber, {
      configs,
      activeAcademicStartYear: activeConfig?.activeAcademicStartYear || 2026,
    });
    if (!parsed.valid) {
      throw new HttpError(400, parsed.error || "Invalid student roll number");
    }
    const department = await Department.findById(student.departmentId).maxTimeMS(2000);
    if (!department) {
      throw new HttpError(400, "Student department record not found");
    }
    // Security check: ensure registered department matches roll-number department code if mapped
    if (parsed.departmentId && String(parsed.departmentId) !== String(student.departmentId)) {
      throw new HttpError(403, "Student roll number department does not match registered department");
    }
    const classSection = await ClassSection.findById(student.classSectionId).maxTimeMS(2000);
    return {
      student,
      department,
      classSection,
      parsed,
      academicYear: classSection?.yearOfStudy || parsed.currentAcademicYear,
      section: classSection?.section || "A",
    };
  }

  async function createStudentRequest(principal, payload) {
    const profile = await resolveStudentProfile(principal.sub);
    const { student, department, academicYear, section } = profile;

    // Prevent duplicate or overlapping active requests on the same date
    const existing = await AttendancePermission.find({
      studentId: student._id,
      permissionDate: payload.permissionDate,
      status: { $in: ["Pending", "Approved", "Clarification Required"] },
    }).maxTimeMS(2000);

    const overlap = existing.find((item) =>
      intervalsOverlap(item.startTime, item.endTime, payload.startTime, payload.endTime)
    );
    if (overlap) {
      throw new HttpError(
        409,
        `Overlapping permission request already exists (${overlap.requestCode}: ${overlap.startTime}–${overlap.endTime}, ${overlap.status})`
      );
    }

    const requestCode = generateRequestCode(payload.permissionDate);
    const doc = await AttendancePermission.create({
      requestCode,
      studentId: student._id,
      rollNumber: student.rollNumber,
      studentName: student.name,
      studentEmail: student.email,
      departmentId: department._id,
      departmentCode: department.code,
      academicYear,
      section,
      permissionDate: payload.permissionDate,
      startTime: payload.startTime,
      endTime: payload.endTime,
      category: payload.category,
      reason: payload.reason,
      documentUrl: payload.documentUrl || undefined,
      proofFile: payload.proofFile
        ? { ...payload.proofFile, uploadedAt: new Date() }
        : undefined,
      additionalDescription: payload.additionalDescription || undefined,
      status: "Pending",
      submittedAt: new Date(),
      auditHistory: [
        {
          action: "submitted",
          actorId: String(student._id),
          actorRole: "student",
          actorName: student.name,
          note: `Submitted ${payload.category} request for ${payload.permissionDate} (${payload.startTime}–${payload.endTime})`,
        },
      ],
    });

    // Notify respective department HOD(s)
    const hods = await Hod.find({ departmentId: department._id, status: "active" }).maxTimeMS(2000);
    if (hods.length > 0) {
      await emitAttendanceNotification(models, {
        title: `New Attendance Permission: ${student.rollNumber}`,
        body: `${student.name} (${student.rollNumber}, Year ${academicYear} Sec ${section}) requested ${payload.category} on ${payload.permissionDate} (${payload.startTime}–${payload.endTime}). Ref: ${requestCode}`,
        recipients: hods.map((h) => `hod:${String(h._id).toLowerCase()}`),
        createdBy: `student:${String(student._id)}`,
      });
    }

    return doc;
  }

  async function requireHodForPermission(principal, permissionId) {
    if (principal.role !== "hod") {
      throw new HttpError(403, "Only an authorized department HOD can perform this action");
    }
    const hod = await Hod.findById(principal.sub).maxTimeMS(2000);
    if (!hod || hod.status !== "active") {
      throw new HttpError(403, "Active HOD account not found");
    }
    const permission = await AttendancePermission.findById(permissionId).maxTimeMS(2000);
    if (!permission) {
      throw new HttpError(404, "Permission request not found");
    }
    if (String(hod.departmentId) !== String(permission.departmentId)) {
      throw new HttpError(403, "Access denied: HOD can only manage permission requests for their assigned department");
    }
    return { hod, permission };
  }

  /**
   * Automatically checks timetable for overlapping classes, creates/updates AttendanceSessions
   * and AttendanceRecords ("Present - Approved Permission"), and notifies concerned faculty.
   */
  async function approveByHod(principal, permissionId) {
    const { hod, permission } = await requireHodForPermission(principal, permissionId);

    if (permission.locked || permission.status === "Approved") {
      throw new HttpError(409, "Permission request is already approved and locked");
    }
    if (!["Pending", "Clarification Required"].includes(permission.status)) {
      throw new HttpError(409, `Cannot approve a request with status "${permission.status}"`);
    }

    const dayOfWeek = weekdayForDate(permission.permissionDate);
    const allDaySlots = await ClassTimetableSlot.find({
      departmentId: permission.departmentId,
      academicYear: permission.academicYear,
      section: permission.section,
      dayOfWeek,
      status: "active",
    })
      .sort({ startTime: 1 })
      .maxTimeMS(3000);

    let timetableWarning = "";
    if (allDaySlots.length === 0) {
      timetableWarning = `No active timetable configured for ${permission.departmentCode} Year ${permission.academicYear} Section ${permission.section} on ${dayOfWeek}. Faculty were not guessed.`;
    }

    const overlappingSlots = allDaySlots.filter((slot) =>
      intervalsOverlap(slot.startTime, slot.endTime, permission.startTime, permission.endTime)
    );

    const now = new Date();
    const affectedSessions = [];
    const facultyNotificationMap = new Map();

    for (const slot of overlappingSlots) {
      let session = await AttendanceSession.findOne({
        facultyId: slot.facultyId,
        subjectCode: slot.subjectCode,
        section: slot.section,
        academicYear: slot.academicYear,
        sessionDate: permission.permissionDate,
        startTime: slot.startTime,
      }).maxTimeMS(2000);

      if (!session) {
        session = await AttendanceSession.create({
          departmentId: permission.departmentId,
          academicYear: slot.academicYear,
          section: slot.section,
          subjectCode: slot.subjectCode,
          subjectName: slot.subjectName,
          facultyId: slot.facultyId,
          facultyName: slot.facultyName,
          timetableSlotId: slot._id,
          sessionDate: permission.permissionDate,
          startTime: slot.startTime,
          endTime: slot.endTime,
          room: slot.room,
          finalized: false,
        });
      }

      let syncStatus = "marked";
      const existingRecord = await AttendanceRecord.findOne({
        attendanceSessionId: session._id,
        studentId: permission.studentId,
      }).maxTimeMS(2000);

      if (session.finalized) {
        // Never silently overwrite finalized attendance! Flag for retrospective verification.
        syncStatus = "retrospective_pending";
        if (existingRecord) {
          existingRecord.retrospectivePendingVerification = true;
          existingRecord.permissionId = permission._id;
          existingRecord.approvalReference = permission.requestCode;
          existingRecord.hodApprovedBy = hod.name;
          existingRecord.hodApprovedAt = now;
          existingRecord.auditTrail.push({
            action: "retrospective_permission_flagged",
            fromStatus: existingRecord.status,
            toStatus: existingRecord.status,
            actorId: String(hod._id),
            actorRole: "hod",
            note: `HOD approved ${permission.requestCode} after session finalized; awaiting faculty/admin verification`,
          });
          await existingRecord.save();
        } else {
          await AttendanceRecord.create({
            attendanceSessionId: session._id,
            studentId: permission.studentId,
            rollNumber: permission.rollNumber,
            studentName: permission.studentName,
            departmentId: permission.departmentId,
            subjectCode: slot.subjectCode,
            subjectName: slot.subjectName,
            facultyId: slot.facultyId,
            attendanceDate: permission.permissionDate,
            status: "Absent",
            permissionId: permission._id,
            markedAutomatically: false,
            approvalReference: permission.requestCode,
            hodApprovedBy: hod.name,
            hodApprovedAt: now,
            retrospectivePendingVerification: true,
            auditTrail: [
              {
                action: "retrospective_permission_flagged",
                fromStatus: "Unmarked",
                toStatus: "Absent",
                actorId: String(hod._id),
                actorRole: "hod",
                note: `HOD approved ${permission.requestCode} after session finalized; awaiting faculty/admin verification`,
              },
            ],
          });
        }
      } else if (existingRecord) {
        const prev = existingRecord.status;
        existingRecord.status = "Present - Approved Permission";
        existingRecord.permissionId = permission._id;
        existingRecord.markedAutomatically = true;
        existingRecord.approvalReference = permission.requestCode;
        existingRecord.hodApprovedBy = hod.name;
        existingRecord.hodApprovedAt = now;
        existingRecord.auditTrail.push({
          action: "auto_marked_permission",
          fromStatus: prev,
          toStatus: "Present - Approved Permission",
          actorId: String(hod._id),
          actorRole: "hod",
          note: `Auto-marked via HOD approval ${permission.requestCode}`,
        });
        await existingRecord.save();
      } else {
        await AttendanceRecord.create({
          attendanceSessionId: session._id,
          studentId: permission.studentId,
          rollNumber: permission.rollNumber,
          studentName: permission.studentName,
          departmentId: permission.departmentId,
          subjectCode: slot.subjectCode,
          subjectName: slot.subjectName,
          facultyId: slot.facultyId,
          attendanceDate: permission.permissionDate,
          status: "Present - Approved Permission",
          permissionId: permission._id,
          markedAutomatically: true,
          approvalReference: permission.requestCode,
          hodApprovedBy: hod.name,
          hodApprovedAt: now,
          auditTrail: [
            {
              action: "auto_marked_permission",
              fromStatus: "Unmarked",
              toStatus: "Present - Approved Permission",
              actorId: String(hod._id),
              actorRole: "hod",
              note: `Auto-marked via HOD approval ${permission.requestCode}`,
            },
          ],
        });
      }

      affectedSessions.push({
        timetableSlotId: slot._id,
        attendanceSessionId: session._id,
        subjectCode: slot.subjectCode,
        subjectName: slot.subjectName,
        facultyId: slot.facultyId,
        facultyName: slot.facultyName,
        dayOfWeek: slot.dayOfWeek,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room,
        attendanceSyncStatus: syncStatus,
      });

      const fid = String(slot.facultyId).toLowerCase();
      if (!facultyNotificationMap.has(fid)) facultyNotificationMap.set(fid, []);
      facultyNotificationMap.get(fid).push(slot);
    }

    permission.status = "Approved";
    permission.hodId = hod._id;
    permission.hodName = hod.name;
    permission.approvedAt = now;
    permission.locked = true;
    permission.timetableWarning = timetableWarning || undefined;
    permission.affectedSessions = affectedSessions;
    permission.auditHistory.push({
      action: "approved",
      actorId: String(hod._id),
      actorRole: "hod",
      actorName: hod.name,
      note: timetableWarning
        ? `Approved (${permission.requestCode}) — ${timetableWarning}`
        : `Approved (${permission.requestCode}); identified ${affectedSessions.length} overlapping class session(s).`,
      at: now,
    });
    await permission.save();

    // Notify student
    await emitAttendanceNotification(models, {
      title: `Attendance Permission Approved (${permission.requestCode})`,
      body: `Your ${permission.category} request for ${permission.permissionDate} (${permission.startTime}–${permission.endTime}) was approved by ${hod.name}. ${affectedSessions.length} class session(s) updated automatically.`,
      recipients: [`student:${String(permission.studentId).toLowerCase()}`],
      createdBy: `hod:${String(hod._id)}`,
    });

    // Notify each concerned faculty member
    for (const [facId, slots] of facultyNotificationMap.entries()) {
      const slotDesc = slots.map((s) => `${s.subjectName} (${s.startTime}–${s.endTime})`).join(", ");
      await emitAttendanceNotification(models, {
        title: `HOD Approved Attendance: ${permission.rollNumber}`,
        body: `${permission.studentName} (${permission.rollNumber}, ${permission.departmentCode} Y${permission.academicYear}-${permission.section}) has HOD-approved ${permission.category} on ${permission.permissionDate} (${permission.startTime}–${permission.endTime}) affecting ${slotDesc}. Approved by ${hod.name} (${permission.requestCode}).`,
        recipients: [`faculty:${facId}`],
        createdBy: `hod:${String(hod._id)}`,
      });
    }

    return permission;
  }

  async function rejectByHod(principal, permissionId, rejectionReason) {
    const { hod, permission } = await requireHodForPermission(principal, permissionId);
    if (permission.locked || permission.status === "Approved") {
      throw new HttpError(409, "Approved permission requests are locked and cannot be rejected");
    }
    if (!["Pending", "Clarification Required"].includes(permission.status)) {
      throw new HttpError(409, `Cannot reject a request with status "${permission.status}"`);
    }
    const now = new Date();
    permission.status = "Rejected";
    permission.hodId = hod._id;
    permission.hodName = hod.name;
    permission.rejectedAt = now;
    permission.rejectionReason = rejectionReason;
    permission.auditHistory.push({
      action: "rejected",
      actorId: String(hod._id),
      actorRole: "hod",
      actorName: hod.name,
      note: rejectionReason,
      at: now,
    });
    await permission.save();

    await emitAttendanceNotification(models, {
      title: `Attendance Permission Rejected (${permission.requestCode})`,
      body: `Your permission request for ${permission.permissionDate} (${permission.startTime}–${permission.endTime}) was rejected by ${hod.name}. Reason: ${rejectionReason}`,
      recipients: [`student:${String(permission.studentId).toLowerCase()}`],
      createdBy: `hod:${String(hod._id)}`,
    });

    return permission;
  }

  async function requestClarificationByHod(principal, permissionId, clarificationNote) {
    const { hod, permission } = await requireHodForPermission(principal, permissionId);
    if (permission.locked || permission.status === "Approved") {
      throw new HttpError(409, "Approved permission requests are locked");
    }
    if (!["Pending", "Clarification Required"].includes(permission.status)) {
      throw new HttpError(409, `Cannot request clarification for status "${permission.status}"`);
    }
    const now = new Date();
    permission.status = "Clarification Required";
    permission.hodId = hod._id;
    permission.hodName = hod.name;
    permission.clarificationNote = clarificationNote;
    permission.auditHistory.push({
      action: "clarification_requested",
      actorId: String(hod._id),
      actorRole: "hod",
      actorName: hod.name,
      note: clarificationNote,
      at: now,
    });
    await permission.save();

    await emitAttendanceNotification(models, {
      title: `Clarification Needed (${permission.requestCode})`,
      body: `${hod.name} requested clarification for your ${permission.permissionDate} permission request: ${clarificationNote}`,
      recipients: [`student:${String(permission.studentId).toLowerCase()}`],
      createdBy: `hod:${String(hod._id)}`,
    });

    return permission;
  }

  async function respondToClarification(principal, permissionId, clarificationResponse) {
    const permission = await AttendancePermission.findById(permissionId).maxTimeMS(2000);
    if (!permission) throw new HttpError(404, "Permission request not found");
    if (String(permission.studentId) !== String(principal.sub)) {
      throw new HttpError(403, "Access denied: you can only update your own permission request");
    }
    if (permission.status !== "Clarification Required") {
      throw new HttpError(409, "Clarification response is only allowed when status is Clarification Required");
    }
    const now = new Date();
    permission.clarificationResponse = clarificationResponse;
    permission.status = "Pending";
    permission.auditHistory.push({
      action: "clarification_responded",
      actorId: String(principal.sub),
      actorRole: "student",
      actorName: permission.studentName,
      note: clarificationResponse,
      at: now,
    });
    await permission.save();

    const hods = await Hod.find({ departmentId: permission.departmentId, status: "active" }).maxTimeMS(2000);
    if (hods.length > 0) {
      await emitAttendanceNotification(models, {
        title: `Clarification Received: ${permission.rollNumber}`,
        body: `${permission.studentName} (${permission.rollNumber}) responded to ${permission.requestCode}: ${clarificationResponse}`,
        recipients: hods.map((h) => `hod:${String(h._id).toLowerCase()}`),
        createdBy: `student:${String(principal.sub)}`,
      });
    }

    return permission;
  }

  async function cancelByStudent(principal, permissionId) {
    const permission = await AttendancePermission.findById(permissionId).maxTimeMS(2000);
    if (!permission) throw new HttpError(404, "Permission request not found");
    if (String(permission.studentId) !== String(principal.sub)) {
      throw new HttpError(403, "Access denied");
    }
    if (permission.locked || permission.status === "Approved") {
      throw new HttpError(409, "Approved permissions are locked and require HOD/Admin audit cancellation");
    }
    if (["Rejected", "Cancelled"].includes(permission.status)) {
      throw new HttpError(409, `Request is already ${permission.status}`);
    }
    const now = new Date();
    permission.status = "Cancelled";
    permission.cancelledAt = now;
    permission.auditHistory.push({
      action: "cancelled",
      actorId: String(principal.sub),
      actorRole: "student",
      actorName: permission.studentName,
      note: "Cancelled by student before approval",
      at: now,
    });
    await permission.save();
    return permission;
  }

  /**
   * Ensures any Approved permissions overlapping this session are reflected in AttendanceRecord
   * (unless the session is already finalized).
   */
  async function syncSessionApprovedPermissions(session) {
    if (!session || session.finalized) return;

    const approved = await AttendancePermission.find({
      departmentId: session.departmentId,
      academicYear: session.academicYear,
      section: session.section,
      permissionDate: session.sessionDate,
      status: "Approved",
    }).maxTimeMS(3000);

    for (const perm of approved) {
      if (!intervalsOverlap(session.startTime, session.endTime, perm.startTime, perm.endTime)) continue;

      const existing = await AttendanceRecord.findOne({
        attendanceSessionId: session._id,
        studentId: perm.studentId,
      }).maxTimeMS(2000);

      if (!existing) {
        await AttendanceRecord.create({
          attendanceSessionId: session._id,
          studentId: perm.studentId,
          rollNumber: perm.rollNumber,
          studentName: perm.studentName,
          departmentId: session.departmentId,
          subjectCode: session.subjectCode,
          subjectName: session.subjectName,
          facultyId: session.facultyId,
          attendanceDate: session.sessionDate,
          status: "Present - Approved Permission",
          permissionId: perm._id,
          markedAutomatically: true,
          approvalReference: perm.requestCode,
          hodApprovedBy: perm.hodName,
          hodApprovedAt: perm.approvedAt,
          auditTrail: [
            {
              action: "auto_synced_on_session_open",
              fromStatus: "Unmarked",
              toStatus: "Present - Approved Permission",
              actorId: "attendance-system",
              actorRole: "system",
              note: `Synced HOD approval ${perm.requestCode}`,
            },
          ],
        });
      } else if (existing.status !== "Present - Approved Permission") {
        const prev = existing.status;
        existing.status = "Present - Approved Permission";
        existing.permissionId = perm._id;
        existing.markedAutomatically = true;
        existing.approvalReference = perm.requestCode;
        existing.hodApprovedBy = perm.hodName;
        existing.hodApprovedAt = perm.approvedAt;
        existing.auditTrail.push({
          action: "auto_synced_on_session_open",
          fromStatus: prev,
          toStatus: "Present - Approved Permission",
          actorId: "attendance-system",
          actorRole: "system",
          note: `Synced HOD approval ${perm.requestCode}`,
        });
        await existing.save();
      }
    }
  }

  async function openOrCreateSession(principal, { timetableSlotId, sessionDate }) {
    const slot = await ClassTimetableSlot.findById(timetableSlotId).maxTimeMS(2000);
    if (!slot || slot.status !== "active") {
      throw new HttpError(404, "Timetable slot not found");
    }
    if (principal.role === "faculty" && String(slot.facultyId) !== String(principal.sub)) {
      throw new HttpError(403, "Access denied: you can only open attendance for your own assigned classes");
    }
    if (principal.role !== "faculty" && principal.role !== "admin") {
      throw new HttpError(403, "Faculty or admin access required");
    }

    const expectedWeekday = weekdayForDate(sessionDate);
    if (slot.dayOfWeek !== expectedWeekday) {
      throw new HttpError(400, `${sessionDate} is a ${expectedWeekday}, but this timetable slot is scheduled on ${slot.dayOfWeek}`);
    }

    let session = await AttendanceSession.findOne({
      facultyId: slot.facultyId,
      subjectCode: slot.subjectCode,
      section: slot.section,
      academicYear: slot.academicYear,
      sessionDate,
      startTime: slot.startTime,
    }).maxTimeMS(2000);

    if (!session) {
      session = await AttendanceSession.create({
        departmentId: slot.departmentId,
        academicYear: slot.academicYear,
        section: slot.section,
        subjectCode: slot.subjectCode,
        subjectName: slot.subjectName,
        facultyId: slot.facultyId,
        facultyName: slot.facultyName,
        timetableSlotId: slot._id,
        sessionDate,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room,
        finalized: false,
      });
    }

    return getSessionDetails(principal, session._id);
  }

  async function getSessionDetails(principal, sessionId) {
    const session = await AttendanceSession.findById(sessionId).maxTimeMS(2000);
    if (!session) throw new HttpError(404, "Attendance session not found");

    if (principal.role === "faculty" && String(session.facultyId) !== String(principal.sub)) {
      throw new HttpError(403, "Access denied: you can only view attendance for your own assigned sessions");
    }
    if (principal.role === "hod") {
      const hod = await Hod.findById(principal.sub).maxTimeMS(2000);
      if (!hod || String(hod.departmentId) !== String(session.departmentId)) {
        throw new HttpError(403, "Access denied");
      }
    } else if (!["faculty", "admin", "hod"].includes(principal.role)) {
      throw new HttpError(403, "Access denied");
    }

    await syncSessionApprovedPermissions(session);

    const classSections = await ClassSection.find({
      departmentId: session.departmentId,
      yearOfStudy: session.academicYear,
      section: session.section,
      status: "active",
    }).maxTimeMS(2000);

    const sectionIds = classSections.map((s) => s._id);
    const students = await Student.find({
      departmentId: session.departmentId,
      ...(sectionIds.length > 0 ? { classSectionId: { $in: sectionIds } } : {}),
      status: "active",
    })
      .sort({ rollNumber: 1 })
      .maxTimeMS(3000);

    const records = await AttendanceRecord.find({ attendanceSessionId: session._id }).maxTimeMS(3000);
    const recordMap = new Map(records.map((r) => [String(r.studentId), r]));
    const deptConfig = await DepartmentRollConfig.findOne({ departmentId: session.departmentId, status: "active" }).maxTimeMS(2000);

    const roster = students.map((stu) => {
      const rec = recordMap.get(String(stu._id));
      const isPermissionMarked = rec?.status === "Present - Approved Permission";
      return {
        studentId: String(stu._id),
        rollNumber: stu.rollNumber,
        studentName: stu.name,
        email: stu.email,
        status: rec?.status || "Unmarked",
        markedAutomatically: Boolean(rec?.markedAutomatically),
        lockedByPermission: isPermissionMarked,
        approvalReference: rec?.approvalReference || null,
        hodApprovedBy: rec?.hodApprovedBy || null,
        hodApprovedAt: rec?.hodApprovedAt || null,
        retrospectivePendingVerification: Boolean(rec?.retrospectivePendingVerification),
      };
    });

    return {
      session,
      countApprovedPermissionAsPresent: deptConfig ? deptConfig.countApprovedPermissionAsPresent : true,
      roster,
      summary: {
        totalStudents: roster.length,
        present: roster.filter((r) => r.status === "Present").length,
        approvedPermission: roster.filter((r) => r.status === "Present - Approved Permission").length,
        absent: roster.filter((r) => r.status === "Absent").length,
        unmarked: roster.filter((r) => r.status === "Unmarked").length,
        retrospectivePending: roster.filter((r) => r.retrospectivePendingVerification).length,
      },
    };
  }

  async function saveSessionRecords(principal, sessionId, records) {
    const session = await AttendanceSession.findById(sessionId).maxTimeMS(2000);
    if (!session) throw new HttpError(404, "Attendance session not found");

    if (principal.role === "faculty" && String(session.facultyId) !== String(principal.sub)) {
      throw new HttpError(403, "Access denied: cannot modify another faculty member's session");
    }
    if (!["faculty", "admin"].includes(principal.role)) {
      throw new HttpError(403, "Faculty or admin access required");
    }
    if (session.finalized) {
      throw new HttpError(409, "Attendance session is finalized and locked");
    }

    await syncSessionApprovedPermissions(session);

    for (const item of records) {
      const student = await Student.findById(item.studentId).maxTimeMS(2000);
      if (!student || String(student.departmentId) !== String(session.departmentId)) {
        throw new HttpError(400, `Student ${item.studentId} does not belong to this session's department`);
      }

      const existing = await AttendanceRecord.findOne({
        attendanceSessionId: session._id,
        studentId: student._id,
      }).maxTimeMS(2000);

      if (existing && existing.status === "Present - Approved Permission") {
        // Prevent accidental changes to HOD-approved permission attendance!
        continue;
      }

      if (existing) {
        const prev = existing.status;
        existing.status = item.status;
        existing.markedAutomatically = false;
        existing.auditTrail.push({
          action: "manual_mark",
          fromStatus: prev,
          toStatus: item.status,
          actorId: String(principal.sub),
          actorRole: principal.role,
          note: item.note || "Marked by faculty",
        });
        await existing.save();
      } else {
        await AttendanceRecord.create({
          attendanceSessionId: session._id,
          studentId: student._id,
          rollNumber: student.rollNumber,
          studentName: student.name,
          departmentId: session.departmentId,
          subjectCode: session.subjectCode,
          subjectName: session.subjectName,
          facultyId: session.facultyId,
          attendanceDate: session.sessionDate,
          status: item.status,
          markedAutomatically: false,
          auditTrail: [
            {
              action: "manual_mark",
              fromStatus: "Unmarked",
              toStatus: item.status,
              actorId: String(principal.sub),
              actorRole: principal.role,
              note: item.note || "Marked by faculty",
            },
          ],
        });
      }
    }

    return getSessionDetails(principal, session._id);
  }

  async function finalizeSession(principal, sessionId) {
    const session = await AttendanceSession.findById(sessionId).maxTimeMS(2000);
    if (!session) throw new HttpError(404, "Attendance session not found");
    if (principal.role === "faculty" && String(session.facultyId) !== String(principal.sub)) {
      throw new HttpError(403, "Access denied");
    }
    if (!["faculty", "admin"].includes(principal.role)) {
      throw new HttpError(403, "Faculty or admin access required");
    }
    session.finalized = true;
    session.finalizedAt = new Date();
    session.finalizedBy = String(principal.sub);
    await session.save();
    return getSessionDetails(principal, session._id);
  }

  async function verifyRetrospectivePermission(principal, sessionId, { studentId, approve, note }) {
    const session = await AttendanceSession.findById(sessionId).maxTimeMS(2000);
    if (!session) throw new HttpError(404, "Attendance session not found");
    if (principal.role === "faculty" && String(session.facultyId) !== String(principal.sub)) {
      throw new HttpError(403, "Access denied");
    }
    if (!["faculty", "admin"].includes(principal.role)) {
      throw new HttpError(403, "Faculty or admin access required");
    }

    const record = await AttendanceRecord.findOne({
      attendanceSessionId: session._id,
      studentId,
      retrospectivePendingVerification: true,
    }).maxTimeMS(2000);

    if (!record) {
      throw new HttpError(404, "No retrospective permission pending verification for this student");
    }

    const prev = record.status;
    const now = new Date();
    record.retrospectivePendingVerification = false;
    record.retrospectiveVerifiedBy = String(principal.sub);
    record.retrospectiveVerifiedAt = now;
    if (approve) {
      record.status = "Present - Approved Permission";
      record.markedAutomatically = false;
    }
    record.auditTrail.push({
      action: approve ? "retrospective_verified_approved" : "retrospective_verified_declined",
      fromStatus: prev,
      toStatus: record.status,
      actorId: String(principal.sub),
      actorRole: principal.role,
      note: note || (approve ? "Retrospective permission verified" : "Retrospective permission declined"),
      at: now,
    });
    await record.save();

    if (record.permissionId) {
      await AttendancePermission.updateOne(
        { _id: record.permissionId, "affectedSessions.attendanceSessionId": session._id },
        {
          $set: {
            "affectedSessions.$.attendanceSyncStatus": approve ? "retrospective_verified" : "skipped",
          },
        }
      );
    }

    return getSessionDetails(principal, session._id);
  }

  return {
    todayIsoKolkata,
    weekdayForDate,
    intervalsOverlap,
    resolveStudentProfile,
    createStudentRequest,
    approveByHod,
    rejectByHod,
    requestClarificationByHod,
    respondToClarification,
    cancelByStudent,
    openOrCreateSession,
    getSessionDetails,
    saveSessionRecords,
    finalizeSession,
    verifyRetrospectivePermission,
  };
}

module.exports = {
  createPermissionService,
  todayIsoKolkata,
  weekdayForDate,
  intervalsOverlap,
};
