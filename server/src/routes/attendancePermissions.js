const express = require("express");
const bcrypt = require("bcryptjs");
const { requireAuth, adminOnly } = require("../middleware/auth");
const { asyncRoute, HttpError } = require("../middleware/errors");
const { parse, validateId } = require("../validation");
const {
  createPermissionSchema,
  hodRejectSchema,
  hodClarificationSchema,
  studentClarificationResponseSchema,
  departmentRollConfigSchema,
  upsertHodSchema,
  createTimetableSlotSchema,
} = require("../validation/attendance");
const { createPermissionService, todayIsoKolkata } = require("../services/attendance/permissionService");
const { saveProofUpload, resolveProofPath } = require("../services/attendance/proofStorage");

function requireRole(...roles) {
  return (req, res, next) => {
    requireAuth(req, res, (err) => {
      if (err) return next(err);
      if (!roles.includes(req.admin?.role)) {
        return next(new HttpError(403, `Access restricted to: ${roles.join(", ")}`));
      }
      next();
    });
  };
}

function summarizePermissions(items) {
  const today = todayIsoKolkata();
  return {
    total: items.length,
    pending: items.filter((i) => i.status === "Pending").length,
    clarificationRequired: items.filter((i) => i.status === "Clarification Required").length,
    approved: items.filter((i) => i.status === "Approved").length,
    rejected: items.filter((i) => i.status === "Rejected").length,
    cancelled: items.filter((i) => i.status === "Cancelled").length,
    today: items.filter((i) => i.permissionDate === today).length,
  };
}

function createAttendancePermissionRouter({ models, audit }) {
  const router = express.Router();
  const service = createPermissionService(models);
  const {
    AttendancePermission,
    Department,
    DepartmentRollConfig,
    Hod,
    Faculty,
    ClassTimetableSlot,
    AttendanceRecord,
  } = models;

  // ---------------------------------------------------------------------------
  // Student endpoints
  // ---------------------------------------------------------------------------
  router.get("/me", requireRole("student"), asyncRoute(async (req, res) => {
    const profile = await service.resolveStudentProfile(req.admin.sub);
    res.json({
      studentId: String(profile.student._id),
      rollNumber: profile.student.rollNumber,
      name: profile.student.name,
      email: profile.student.email,
      departmentId: String(profile.department._id),
      departmentCode: profile.department.code,
      departmentName: profile.department.name,
      academicYear: profile.academicYear,
      section: profile.section,
      parsedRoll: profile.parsed,
    });
  }));

  router.post("/upload-proof", requireRole("student"), asyncRoute(async (req, res) => {
    const fileMeta = await saveProofUpload(req);
    res.status(201).json(fileMeta);
  }));

  router.post("/", requireRole("student"), asyncRoute(async (req, res) => {
    const payload = parse(createPermissionSchema, req.body);
    const created = await service.createStudentRequest(req.admin, payload);
    res.status(201).json(created);
  }));

  router.get("/my-requests", requireRole("student"), asyncRoute(async (req, res) => {
    const items = await AttendancePermission.find({ studentId: req.admin.sub })
      .sort({ createdAt: -1 })
      .maxTimeMS(3000);
    res.json({ items, summary: summarizePermissions(items) });
  }));

  router.get("/history", requireRole("student"), asyncRoute(async (req, res) => {
    const items = await AttendancePermission.find({ studentId: req.admin.sub })
      .sort({ permissionDate: -1, createdAt: -1 })
      .maxTimeMS(3000);
    res.json({ items, summary: summarizePermissions(items) });
  }));

  router.patch("/:id/clarification-response", requireRole("student"), validateId, asyncRoute(async (req, res) => {
    const { clarificationResponse } = parse(studentClarificationResponseSchema, req.body);
    const updated = await service.respondToClarification(req.admin, req.params.id, clarificationResponse);
    res.json(updated);
  }));

  router.patch("/:id/cancel", requireRole("student"), validateId, asyncRoute(async (req, res) => {
    const updated = await service.cancelByStudent(req.admin, req.params.id);
    res.json(updated);
  }));

  // ---------------------------------------------------------------------------
  // HOD endpoints (strictly department-scoped)
  // ---------------------------------------------------------------------------
  async function loadHod(principal) {
    const hod = await Hod.findById(principal.sub).maxTimeMS(2000);
    if (!hod || hod.status !== "active") {
      throw new HttpError(403, "Active HOD account not found");
    }
    return hod;
  }

  router.get("/hod/pending", requireRole("hod"), asyncRoute(async (req, res) => {
    const hod = await loadHod(req.admin);
    const [pendingItems, allDeptItems, dept] = await Promise.all([
      AttendancePermission.find({
        departmentId: hod.departmentId,
        status: { $in: ["Pending", "Clarification Required"] },
      })
        .sort({ permissionDate: 1, createdAt: -1 })
        .maxTimeMS(3000),
      AttendancePermission.find({ departmentId: hod.departmentId }).select("status permissionDate").maxTimeMS(3000),
      Department.findById(hod.departmentId).maxTimeMS(2000),
    ]);
    res.json({
      hod: { id: String(hod._id), hodCode: hod.hodCode, name: hod.name, email: hod.email },
      department: dept,
      items: pendingItems,
      summary: summarizePermissions(allDeptItems),
    });
  }));

  router.get("/hod/all", requireRole("hod"), asyncRoute(async (req, res) => {
    const hod = await loadHod(req.admin);
    const filter = { departmentId: hod.departmentId };
    if (req.query.status && typeof req.query.status === "string" && req.query.status !== "all") {
      filter.status = req.query.status;
    }
    if (req.query.date && typeof req.query.date === "string") {
      filter.permissionDate = req.query.date;
    }
    const [items, allDeptItems, dept] = await Promise.all([
      AttendancePermission.find(filter).sort({ permissionDate: -1, createdAt: -1 }).maxTimeMS(3000),
      AttendancePermission.find({ departmentId: hod.departmentId }).select("status permissionDate").maxTimeMS(3000),
      Department.findById(hod.departmentId).maxTimeMS(2000),
    ]);
    res.json({
      hod: { id: String(hod._id), hodCode: hod.hodCode, name: hod.name, email: hod.email },
      department: dept,
      items,
      summary: summarizePermissions(allDeptItems),
    });
  }));

  router.patch("/:id/approve", requireRole("hod"), validateId, asyncRoute(async (req, res) => {
    const updated = audit
      ? await audit(req, "AttendancePermission", "approve", ["status", "hodId"], () => service.approveByHod(req.admin, req.params.id))
      : await service.approveByHod(req.admin, req.params.id);
    res.json(updated);
  }));

  router.patch("/:id/reject", requireRole("hod"), validateId, asyncRoute(async (req, res) => {
    const { rejectionReason } = parse(hodRejectSchema, req.body);
    const updated = audit
      ? await audit(req, "AttendancePermission", "reject", ["status", "rejectionReason"], () => service.rejectByHod(req.admin, req.params.id, rejectionReason))
      : await service.rejectByHod(req.admin, req.params.id, rejectionReason);
    res.json(updated);
  }));

  router.patch("/:id/clarification", requireRole("hod"), validateId, asyncRoute(async (req, res) => {
    const { clarificationNote } = parse(hodClarificationSchema, req.body);
    const updated = await service.requestClarificationByHod(req.admin, req.params.id, clarificationNote);
    res.json(updated);
  }));

  // ---------------------------------------------------------------------------
  // Faculty endpoints (strictly scoped to faculty's affected sessions/timetable)
  // ---------------------------------------------------------------------------
  function mapFacultyPermissionView(perm, facultyId) {
    const obj = perm.toObject ? perm.toObject() : { ...perm };
    obj.affectedSessions = (obj.affectedSessions || []).filter(
      (s) => String(s.facultyId) === String(facultyId)
    );
    return obj;
  }

  router.get("/faculty/timetable", requireRole("faculty"), asyncRoute(async (req, res) => {
    const slots = await ClassTimetableSlot.find({
      facultyId: req.admin.sub,
      status: "active",
    })
      .sort({ dayOfWeek: 1, startTime: 1 })
      .maxTimeMS(3000);
    res.json({ items: slots });
  }));

  router.get("/faculty/today", requireRole("faculty"), asyncRoute(async (req, res) => {
    const today = todayIsoKolkata();
    const docs = await AttendancePermission.find({
      status: "Approved",
      permissionDate: today,
      "affectedSessions.facultyId": req.admin.sub,
    })
      .sort({ startTime: 1 })
      .maxTimeMS(3000);
    res.json({
      date: today,
      items: docs.map((d) => mapFacultyPermissionView(d, req.admin.sub)),
    });
  }));

  router.get("/faculty/upcoming", requireRole("faculty"), asyncRoute(async (req, res) => {
    const today = todayIsoKolkata();
    const docs = await AttendancePermission.find({
      status: "Approved",
      permissionDate: { $gte: today },
      "affectedSessions.facultyId": req.admin.sub,
    })
      .sort({ permissionDate: 1, startTime: 1 })
      .maxTimeMS(3000);
    res.json({
      fromDate: today,
      items: docs.map((d) => mapFacultyPermissionView(d, req.admin.sub)),
    });
  }));

  router.get("/faculty/history", requireRole("faculty"), asyncRoute(async (req, res) => {
    const docs = await AttendancePermission.find({
      status: "Approved",
      "affectedSessions.facultyId": req.admin.sub,
    })
      .sort({ permissionDate: -1, createdAt: -1 })
      .maxTimeMS(3000);
    res.json({
      items: docs.map((d) => mapFacultyPermissionView(d, req.admin.sub)),
    });
  }));

  // ---------------------------------------------------------------------------
  // Admin endpoints
  // ---------------------------------------------------------------------------
  router.get("/admin/analytics", adminOnly, asyncRoute(async (req, res) => {
    const [departments, allPermissions, autoMarkedCount, totalRecords] = await Promise.all([
      Department.find().sort({ code: 1 }).maxTimeMS(3000),
      AttendancePermission.find().select("departmentId departmentCode status permissionDate affectedSessions").maxTimeMS(5000),
      AttendanceRecord.countDocuments({ status: "Present - Approved Permission" }),
      AttendanceRecord.countDocuments({}),
    ]);

    const deptMap = new Map(departments.map((d) => [String(d._id), { departmentId: String(d._id), code: d.code, name: d.name, total: 0, approved: 0, rejected: 0, pending: 0 }]));
    for (const p of allPermissions) {
      const key = String(p.departmentId);
      const entry = deptMap.get(key) || { departmentId: key, code: p.departmentCode, name: p.departmentCode, total: 0, approved: 0, rejected: 0, pending: 0 };
      entry.total += 1;
      if (p.status === "Approved") entry.approved += 1;
      else if (p.status === "Rejected") entry.rejected += 1;
      else if (p.status === "Pending" || p.status === "Clarification Required") entry.pending += 1;
      deptMap.set(key, entry);
    }

    res.json({
      summary: summarizePermissions(allPermissions),
      automation: {
        autoMarkedPermissionRecords: autoMarkedCount,
        totalAttendanceRecords: totalRecords,
      },
      byDepartment: [...deptMap.values()],
    });
  }));

  router.get("/admin/all", adminOnly, asyncRoute(async (req, res) => {
    const filter = {};
    if (req.query.departmentId && typeof req.query.departmentId === "string" && req.query.departmentId !== "all") {
      filter.departmentId = req.query.departmentId;
    }
    if (req.query.status && typeof req.query.status === "string" && req.query.status !== "all") {
      filter.status = req.query.status;
    }
    if (req.query.date && typeof req.query.date === "string") {
      filter.permissionDate = req.query.date;
    }
    const items = await AttendancePermission.find(filter)
      .sort({ permissionDate: -1, createdAt: -1 })
      .limit(500)
      .maxTimeMS(4000);
    res.json({ items, summary: summarizePermissions(items) });
  }));

  router.get("/admin/config", adminOnly, asyncRoute(async (req, res) => {
    const [departments, rollConfigs, hods, timetableSlots, faculty] = await Promise.all([
      Department.find().sort({ code: 1 }).maxTimeMS(3000),
      DepartmentRollConfig.find().sort({ rollCode: 1 }).maxTimeMS(2000),
      Hod.find().sort({ hodCode: 1 }).maxTimeMS(2000),
      ClassTimetableSlot.find({ status: "active" }).sort({ departmentId: 1, academicYear: 1, section: 1, dayOfWeek: 1, startTime: 1 }).limit(300).maxTimeMS(3000),
      Faculty.find().select("name email departmentId departmentName").sort({ name: 1 }).maxTimeMS(3000),
    ]);
    res.json({ departments, rollConfigs, hods, timetableSlots, faculty });
  }));

  router.post("/admin/roll-configs", adminOnly, asyncRoute(async (req, res) => {
    const data = parse(departmentRollConfigSchema, req.body);
    const dept = await Department.findById(data.departmentId).maxTimeMS(2000);
    if (!dept) throw new HttpError(400, "Department not found");
    const doc = await DepartmentRollConfig.findOneAndUpdate(
      { rollCode: data.rollCode },
      {
        $set: {
          departmentId: dept._id,
          departmentCode: data.departmentCode.toUpperCase(),
          displayName: data.displayName,
          activeAcademicStartYear: data.activeAcademicStartYear ?? 2026,
          countApprovedPermissionAsPresent: data.countApprovedPermissionAsPresent ?? true,
          status: "active",
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
    res.status(201).json(doc);
  }));

  router.post("/admin/hods", adminOnly, asyncRoute(async (req, res) => {
    const data = parse(upsertHodSchema, req.body);
    const dept = await Department.findById(data.departmentId).maxTimeMS(2000);
    if (!dept) throw new HttpError(400, "Department not found");
    const update = {
      name: data.name,
      email: data.email.toLowerCase(),
      departmentId: dept._id,
      designation: data.designation || `Head of Department — ${dept.name}`,
      status: data.status || "active",
    };
    if (data.password) {
      update.passwordHash = await bcrypt.hash(data.password, 10);
    }
    const existing = await Hod.findOne({ hodCode: data.hodCode }).maxTimeMS(2000);
    if (!existing && !data.password) {
      throw new HttpError(400, "Password is required when creating a new HOD account");
    }
    const hod = await Hod.findOneAndUpdate(
      { hodCode: data.hodCode },
      { $set: update },
      { upsert: true, new: true, runValidators: true }
    );
    res.status(201).json(hod);
  }));

  router.post("/admin/timetable-slots", adminOnly, asyncRoute(async (req, res) => {
    const data = parse(createTimetableSlotSchema, req.body);
    const [dept, faculty] = await Promise.all([
      Department.findById(data.departmentId).maxTimeMS(2000),
      Faculty.findById(data.facultyId).maxTimeMS(2000),
    ]);
    if (!dept) throw new HttpError(400, "Department not found");
    if (!faculty) throw new HttpError(400, "Faculty not found");

    const slot = await ClassTimetableSlot.findOneAndUpdate(
      {
        departmentId: dept._id,
        academicYear: data.academicYear,
        section: data.section.toUpperCase(),
        dayOfWeek: data.dayOfWeek,
        startTime: data.startTime,
        endTime: data.endTime,
      },
      {
        $set: {
          subjectCode: data.subjectCode.toUpperCase(),
          subjectName: data.subjectName,
          facultyId: faculty._id,
          facultyName: faculty.name,
          room: data.room,
          isDemoData: false,
          status: "active",
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
    res.status(201).json(slot);
  }));

  router.get("/:id/proof", requireAuth, validateId, asyncRoute(async (req, res) => {
    const perm = await AttendancePermission.findById(req.params.id).maxTimeMS(2000);
    if (!perm) throw new HttpError(404, "Permission request not found");

    const { role, sub } = req.admin;
    if (role === "student" && String(perm.studentId) !== String(sub)) {
      throw new HttpError(403, "Access denied");
    } else if (role === "hod") {
      const hod = await loadHod(req.admin);
      if (String(hod.departmentId) !== String(perm.departmentId)) {
        throw new HttpError(403, "Access denied");
      }
    } else if (role === "faculty") {
      const affected = (perm.affectedSessions || []).some((s) => String(s.facultyId) === String(sub));
      if (!affected) throw new HttpError(403, "Access denied");
    } else if (role !== "admin") {
      throw new HttpError(403, "Access denied");
    }

    if (!perm.proofFile?.storedName) {
      throw new HttpError(404, "No uploaded proof file attached to this request");
    }
    const fullPath = resolveProofPath(perm.proofFile.storedName);
    res.download(fullPath, perm.proofFile.originalName || perm.proofFile.storedName);
  }));

  // Single request detail (must be last among GET routes to avoid shadowing /me, /hod/*, etc.)
  router.get("/:id", requireAuth, validateId, asyncRoute(async (req, res) => {
    const perm = await AttendancePermission.findById(req.params.id).maxTimeMS(2000);
    if (!perm) throw new HttpError(404, "Permission request not found");

    const { role, sub } = req.admin;
    if (role === "student" && String(perm.studentId) !== String(sub)) {
      throw new HttpError(403, "Access denied: you can only view your own permission requests");
    } else if (role === "hod") {
      const hod = await loadHod(req.admin);
      if (String(hod.departmentId) !== String(perm.departmentId)) {
        throw new HttpError(403, "Access denied: HOD can only view requests from their assigned department");
      }
    } else if (role === "faculty") {
      const affected = (perm.affectedSessions || []).some((s) => String(s.facultyId) === String(sub));
      if (!affected) {
        throw new HttpError(403, "Access denied: request does not affect your classes");
      }
      const obj = perm.toObject();
      obj.affectedSessions = (obj.affectedSessions || []).filter((s) => String(s.facultyId) === String(sub));
      return res.json(obj);
    } else if (role !== "admin") {
      throw new HttpError(403, "Access denied");
    }

    res.json(perm);
  }));

  return router;
}

module.exports = createAttendancePermissionRouter;
