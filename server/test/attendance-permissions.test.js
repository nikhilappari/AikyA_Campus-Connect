const assert = require("node:assert/strict");
const { test, before, after } = require("node:test");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = crypto.randomBytes(48).toString("hex");
process.env.ADMIN_USERNAME = "attendance-test-admin";
process.env.ADMIN_PASSWORD = crypto.randomBytes(24).toString("hex");
process.env.CLIENT_ORIGIN = "http://localhost:5173";

const { createApp } = require("../src/app");
const { signToken } = require("../src/middleware/auth");
const { createAuditor } = require("../src/services/auditService");
const { memoryModel } = require("../test-support/memoryModels");
const { parseRollNumber } = require("../src/services/attendance/rollNumberParser");

const MODEL_NAMES = [
  "Department", "Faculty", "PointOfInterest", "BusRoute", "Event", "QueryLog", "AuditLog",
  "Notification", "NotificationReceipt", "PushSubscription", "NotificationDelivery",
  "AcademicYear", "Semester", "ClassSection", "Student", "Subject", "SubjectAssignment",
  "DepartmentRollConfig", "Hod", "ClassTimetableSlot",
  "AttendancePermission", "AttendanceSession", "AttendanceRecord",
];

const models = Object.fromEntries(MODEL_NAMES.map((name) => [name, memoryModel(name)]));
let server, base;
const adminToken = signToken({ role: "admin", sub: "attendance-test-admin", username: "attendance-test-admin" });
const fx = {};

async function req(path, { method = "GET", token, body } = {}) {
  return fetch(`${base}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

before(async () => {
  const passHash = await bcrypt.hash("DemoPass@2026!", 4);
  const ay = await models.AcademicYear.create({ name: "2026-27", code: "2026-27", startDate: "2026-06-01", endDate: "2027-05-31", isCurrent: true });

  const aiml = await models.Department.create({ name: "Artificial Intelligence & Machine Learning", code: "AIML", block: "James Watt Bhavan", floor: "Ground Floor" });
  const cse = await models.Department.create({ name: "Computer Science & Engineering", code: "CSE", block: "Ramanujan Bhavan", floor: "1st Floor" });
  const ece = await models.Department.create({ name: "Electronics & Communication Engineering", code: "ECE", block: "Cotton Bhavan", floor: "1st Floor" });

  await models.DepartmentRollConfig.create({ rollCode: "AI", departmentId: aiml._id, departmentCode: "AIML", displayName: aiml.name, activeAcademicStartYear: 2026 });
  await models.DepartmentRollConfig.create({ rollCode: "CS", departmentId: cse._id, departmentCode: "CSE", displayName: cse.name, activeAcademicStartYear: 2026 });
  await models.DepartmentRollConfig.create({ rollCode: "EC", departmentId: ece._id, departmentCode: "ECE", displayName: ece.name, activeAcademicStartYear: 2026 });

  const secAimlA = await models.ClassSection.create({ departmentId: aiml._id, academicYearId: ay._id, program: "B.Tech", yearOfStudy: 3, section: "A", label: "3rd Year AIML A" });
  const secCseA = await models.ClassSection.create({ departmentId: cse._id, academicYearId: ay._id, program: "B.Tech", yearOfStudy: 3, section: "A", label: "3rd Year CSE A" });
  const secEceB = await models.ClassSection.create({ departmentId: ece._id, academicYearId: ay._id, program: "B.Tech", yearOfStudy: 3, section: "B", label: "3rd Year ECE B" });

  const stuAiml1 = await models.Student.create({
    rollNumber: "24B11AI016", name: "Nikhil (Demo)", email: "24b11ai016@adityauniversity.in",
    passwordHash: passHash, departmentId: aiml._id, classSectionId: secAimlA._id, status: "active",
  });
  const stuAiml2 = await models.Student.create({
    rollNumber: "24B11AI001", name: "Aarav (Demo)", email: "24b11ai001@adityauniversity.in",
    passwordHash: passHash, departmentId: aiml._id, classSectionId: secAimlA._id, status: "active",
  });
  const stuCse1 = await models.Student.create({
    rollNumber: "24B11CS023", name: "Divya (Demo)", email: "24b11cs023@adityauniversity.in",
    passwordHash: passHash, departmentId: cse._id, classSectionId: secCseA._id, status: "active",
  });
  const stuEce1 = await models.Student.create({
    rollNumber: "24B11EC040", name: "Kiran (Demo)", email: "24b11ec040@adityauniversity.in",
    passwordHash: passHash, departmentId: ece._id, classSectionId: secEceB._id, status: "active",
  });

  const hodAiml = await models.Hod.create({ hodCode: "HOD-AI", name: "AIML HOD (Demo)", email: "hod.ai@adityauniversity.in", departmentId: aiml._id, passwordHash: passHash, status: "active" });
  const hodCse = await models.Hod.create({ hodCode: "HOD-CS", name: "CSE HOD (Demo)", email: "hod.cs@adityauniversity.in", departmentId: cse._id, passwordHash: passHash, status: "active" });
  const hodEce = await models.Hod.create({ hodCode: "HOD-EC", name: "ECE HOD (Demo)", email: "hod.ec@adityauniversity.in", departmentId: ece._id, passwordHash: passHash, status: "active" });

  // Faculty for AIML Friday (2026-12-18 is a Friday)
  const facA = await models.Faculty.create({ name: "Faculty A (DBMS)", email: "faca@adityauniversity.in", departmentId: aiml._id, departmentName: "AIML", passwordHash: passHash });
  const facB = await models.Faculty.create({ name: "Faculty B (ML)", email: "facb@adityauniversity.in", departmentId: aiml._id, departmentName: "AIML", passwordHash: passHash });
  const facC = await models.Faculty.create({ name: "Faculty C (CN)", email: "facc@adityauniversity.in", departmentId: aiml._id, departmentName: "AIML", passwordHash: passHash });
  const facD = await models.Faculty.create({ name: "Faculty D (Python)", email: "facd@adityauniversity.in", departmentId: aiml._id, departmentName: "AIML", passwordHash: passHash });
  const facE = await models.Faculty.create({ name: "Faculty E (Maths)", email: "face@adityauniversity.in", departmentId: aiml._id, departmentName: "AIML", passwordHash: passHash });
  const facCse = await models.Faculty.create({ name: "CSE Faculty", email: "faccse@adityauniversity.in", departmentId: cse._id, departmentName: "CSE", passwordHash: passHash });

  const slotA = await models.ClassTimetableSlot.create({ departmentId: aiml._id, academicYear: 3, section: "A", dayOfWeek: "Friday", startTime: "09:00", endTime: "10:00", subjectCode: "AI3101", subjectName: "DBMS", facultyId: facA._id, facultyName: facA.name });
  const slotB = await models.ClassTimetableSlot.create({ departmentId: aiml._id, academicYear: 3, section: "A", dayOfWeek: "Friday", startTime: "10:00", endTime: "11:00", subjectCode: "AI3102", subjectName: "Machine Learning", facultyId: facB._id, facultyName: facB.name });
  const slotC = await models.ClassTimetableSlot.create({ departmentId: aiml._id, academicYear: 3, section: "A", dayOfWeek: "Friday", startTime: "11:00", endTime: "12:00", subjectCode: "AI3103", subjectName: "Computer Networks", facultyId: facC._id, facultyName: facC.name });
  const slotD = await models.ClassTimetableSlot.create({ departmentId: aiml._id, academicYear: 3, section: "A", dayOfWeek: "Friday", startTime: "12:00", endTime: "13:00", subjectCode: "AI3104", subjectName: "Python", facultyId: facD._id, facultyName: facD.name });
  const slotE = await models.ClassTimetableSlot.create({ departmentId: aiml._id, academicYear: 3, section: "A", dayOfWeek: "Friday", startTime: "13:00", endTime: "14:00", subjectCode: "AI3105", subjectName: "Mathematics", facultyId: facE._id, facultyName: facE.name });
  const slotCse = await models.ClassTimetableSlot.create({ departmentId: cse._id, academicYear: 3, section: "A", dayOfWeek: "Friday", startTime: "10:00", endTime: "11:00", subjectCode: "CS3101", subjectName: "Operating Systems", facultyId: facCse._id, facultyName: facCse.name });

  Object.assign(fx, {
    aiml, cse, ece, stuAiml1, stuAiml2, stuCse1, stuEce1, hodAiml, hodCse, hodEce,
    facA, facB, facC, facD, facE, facCse, slotA, slotB, slotC, slotD, slotE, slotCse,
    stuAiml1Token: signToken({ role: "student", sub: String(stuAiml1._id), username: stuAiml1.email }),
    stuAiml2Token: signToken({ role: "student", sub: String(stuAiml2._id), username: stuAiml2.email }),
    stuCse1Token: signToken({ role: "student", sub: String(stuCse1._id), username: stuCse1.email }),
    stuEce1Token: signToken({ role: "student", sub: String(stuEce1._id), username: stuEce1.email }),
    hodAimlToken: signToken({ role: "hod", sub: String(hodAiml._id), username: hodAiml.email, departmentId: String(aiml._id) }),
    hodCseToken: signToken({ role: "hod", sub: String(hodCse._id), username: hodCse.email, departmentId: String(cse._id) }),
    hodEceToken: signToken({ role: "hod", sub: String(hodEce._id), username: hodEce.email, departmentId: String(ece._id) }),
    facBToken: signToken({ role: "faculty", sub: String(facB._id), username: facB.email }),
    facAToken: signToken({ role: "faculty", sub: String(facA._id), username: facA.email }),
    facCseToken: signToken({ role: "faculty", sub: String(facCse._id), username: facCse.email }),
  });

  const app = createApp({ models, audit: createAuditor(models.AuditLog), limits: { login: 100 } });
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(() => new Promise((resolve) => server.close(resolve)));

test("Roll number parser extracts department, admission year, degree, academic year, and college email", () => {
  const ai = parseRollNumber("24B11AI016", { activeAcademicStartYear: 2026 });
  assert.equal(ai.valid, true);
  assert.equal(ai.departmentCode, "AIML");
  assert.equal(ai.admissionYear, 2024);
  assert.equal(ai.degree, "B.Tech");
  assert.equal(ai.studentNumber, "016");
  assert.equal(ai.currentAcademicYear, 3);
  assert.equal(ai.expectedEmail, "24b11ai016@adityauniversity.in");

  const cs = parseRollNumber("25B11CS023", { activeAcademicStartYear: 2026 });
  assert.equal(cs.valid, true);
  assert.equal(cs.departmentCode, "CSE");
  assert.equal(cs.admissionYear, 2025);
  assert.equal(cs.currentAcademicYear, 2);

  const bad = parseRollNumber("INVALID123");
  assert.equal(bad.valid, false);
});

test("HOD login works and returns department-scoped token", async () => {
  const res = await req("/auth/login", {
    method: "POST",
    body: { username: "hod.ai@adityauniversity.in", password: "DemoPass@2026!", accountType: "hod" },
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.role, "hod");
  assert.equal(body.departmentId, String(fx.aiml._id));
});

test("TEST 1 & 2 & 7 & 8 & 9: Student submissions require valid proof, route only to respective HOD, prevent duplicates, and enforce ownership", async () => {
  // Missing proof must be rejected with 400
  const noProof = await req("/attendance-permissions", {
    method: "POST",
    token: fx.stuAiml1Token,
    body: {
      permissionDate: "2026-12-18",
      startTime: "10:00",
      endTime: "13:00",
      category: "Technical Event",
      reason: "National AI Hackathon",
    },
  });
  assert.equal(noProof.status, 400);

  // TEST 1: AIML student 24B11AI016 submits 10:00-13:00 on Friday 2026-12-18 with valid proof
  const createAiml = await req("/attendance-permissions", {
    method: "POST",
    token: fx.stuAiml1Token,
    body: {
      permissionDate: "2026-12-18",
      startTime: "10:00",
      endTime: "13:00",
      category: "Technical Event",
      reason: "National AI Hackathon",
      documentUrl: "https://example.com/hackathon-pass.pdf",
    },
  });
  assert.equal(createAiml.status, 201);
  const permAiml = await createAiml.json();
  fx.permAiml = permAiml;
  assert.equal(permAiml.departmentCode, "AIML");

  // TEST 9: Duplicate / overlapping request rejected with 409
  const dup = await req("/attendance-permissions", {
    method: "POST",
    token: fx.stuAiml1Token,
    body: {
      permissionDate: "2026-12-18",
      startTime: "11:00",
      endTime: "12:30",
      category: "Medical Permission",
      reason: "Overlapping test",
      documentUrl: "https://example.com/medical-slip.pdf",
    },
  });
  assert.equal(dup.status, 409);

  // TEST 2: CSE student 24B11CS023 submits request
  const createCse = await req("/attendance-permissions", {
    method: "POST",
    token: fx.stuCse1Token,
    body: {
      permissionDate: "2026-12-18",
      startTime: "10:00",
      endTime: "11:00",
      category: "Sports Event",
      reason: "Inter-university athletics",
      documentUrl: "https://example.com/sports-letter.pdf",
    },
  });
  assert.equal(createCse.status, 201);
  const permCse = await createCse.json();
  fx.permCse = permCse;

  // AIML HOD sees only AIML request, CSE HOD sees only CSE request
  const aimlPending = await (await req("/attendance-permissions/hod/pending", { token: fx.hodAimlToken })).json();
  assert.ok(aimlPending.items.some((i) => i._id === permAiml._id));
  assert.ok(!aimlPending.items.some((i) => i._id === permCse._id));

  const csePending = await (await req("/attendance-permissions/hod/pending", { token: fx.hodCseToken })).json();
  assert.ok(csePending.items.some((i) => i._id === permCse._id));
  assert.ok(!csePending.items.some((i) => i._id === permAiml._id));

  // TEST 7: Student tries to access another student's request -> 403
  const otherStuRes = await req(`/attendance-permissions/${permAiml._id}`, { token: fx.stuAiml2Token });
  assert.equal(otherStuRes.status, 403);

  // TEST 8: CSE HOD tries to approve AIML student's request -> 403
  const crossHodRes = await req(`/attendance-permissions/${permAiml._id}/approve`, {
    method: "PATCH",
    token: fx.hodCseToken,
    body: {},
  });
  assert.equal(crossHodRes.status, 403);
});

test("TEST 3 & 4 & 6 & 10: AIML HOD approval identifies only overlapping classes (10-13) and auto-marks Faculty attendance", async () => {
  // TEST 3 & 6: AIML HOD approves 10:00-13:00 -> overlaps Machine Learning (10-11), CN (11-12), Python (12-13); NOT DBMS (09-10) or Maths (13-14)
  const approveRes = await req(`/attendance-permissions/${fx.permAiml._id}/approve`, {
    method: "PATCH",
    token: fx.hodAimlToken,
    body: {},
  });
  assert.equal(approveRes.status, 200);
  const approved = await approveRes.json();
  assert.equal(approved.status, "Approved");
  assert.equal(approved.locked, true);
  assert.equal(approved.affectedSessions.length, 3);
  const subjects = approved.affectedSessions.map((s) => s.subjectName);
  assert.deepEqual(subjects, ["Machine Learning", "Computer Networks", "Python"]);

  // Faculty B (ML) opens attendance session -> 24B11AI016 is automatically marked PRESENT - APPROVED PERMISSION
  const openMl = await req("/attendance/sessions/open", {
    method: "POST",
    token: fx.facBToken,
    body: { timetableSlotId: String(fx.slotB._id), sessionDate: "2026-12-18" },
  });
  assert.equal(openMl.status, 200);
  const mlDetails = await openMl.json();
  const row16 = mlDetails.roster.find((r) => r.rollNumber === "24B11AI016");
  assert.equal(row16.status, "Present - Approved Permission");
  assert.equal(row16.lockedByPermission, true);
  assert.equal(row16.approvalReference, fx.permAiml.requestCode);

  // Faculty A (09:00-10:00 DBMS) should NOT have 24B11AI016 marked as permission
  const openDbms = await req("/attendance/sessions/open", {
    method: "POST",
    token: fx.facAToken,
    body: { timetableSlotId: String(fx.slotA._id), sessionDate: "2026-12-18" },
  });
  const dbmsDetails = await openDbms.json();
  const dbmsRow16 = dbmsDetails.roster.find((r) => r.rollNumber === "24B11AI016");
  assert.equal(dbmsRow16.status, "Unmarked");

  // Faculty tries to overwrite 24B11AI016 with Absent -> protected (stays Present - Approved Permission)
  const saveRes = await req(`/attendance/sessions/${mlDetails.session._id}/records`, {
    method: "POST",
    token: fx.facBToken,
    body: {
      records: [
        { studentId: String(fx.stuAiml1._id), status: "Absent" },
        { studentId: String(fx.stuAiml2._id), status: "Present" },
      ],
    },
  });
  assert.equal(saveRes.status, 200);
  const afterSave = await saveRes.json();
  assert.equal(afterSave.roster.find((r) => r.rollNumber === "24B11AI016").status, "Present - Approved Permission");
  assert.equal(afterSave.roster.find((r) => r.rollNumber === "24B11AI001").status, "Present");

  // TEST 10: CSE faculty cannot open AIML's session -> 403
  const crossFacRes = await req(`/attendance/sessions/${mlDetails.session._id}`, { token: fx.facCseToken });
  assert.equal(crossFacRes.status, 403);
});

test("TEST 5: HOD rejects a request -> no attendance is marked", async () => {
  const rejectRes = await req(`/attendance-permissions/${fx.permCse._id}/reject`, {
    method: "PATCH",
    token: fx.hodCseToken,
    body: { rejectionReason: "Insufficient event proof" },
  });
  assert.equal(rejectRes.status, 200);
  const rejected = await rejectRes.json();
  assert.equal(rejected.status, "Rejected");
  assert.equal(rejected.affectedSessions.length, 0);

  const openCse = await req("/attendance/sessions/open", {
    method: "POST",
    token: fx.facCseToken,
    body: { timetableSlotId: String(fx.slotCse._id), sessionDate: "2026-12-18" },
  });
  const cseDetails = await openCse.json();
  const rowCse = cseDetails.roster.find((r) => r.rollNumber === "24B11CS023");
  assert.equal(rowCse.status, "Unmarked");
});

test("TEST 11: Missing timetable reports warning without guessing faculty", async () => {
  const createEce = await req("/attendance-permissions", {
    method: "POST",
    token: fx.stuEce1Token,
    body: {
      permissionDate: "2026-12-18",
      startTime: "10:00",
      endTime: "11:00",
      category: "Medical Permission",
      reason: "Doctor appointment",
      documentUrl: "https://example.com/doctor-note.pdf",
    },
  });
  assert.equal(createEce.status, 201);
  const permEce = await createEce.json();

  const approveEce = await req(`/attendance-permissions/${permEce._id}/approve`, {
    method: "PATCH",
    token: fx.hodEceToken,
    body: {},
  });
  assert.equal(approveEce.status, 200);
  const approved = await approveEce.json();
  assert.equal(approved.affectedSessions.length, 0);
  assert.match(approved.timetableWarning, /No active timetable configured/i);
});

test("TEST 12: Permission approved after finalized session flags retrospective verification instead of overwriting", async () => {
  // Open & finalize Monday 2026-12-21? Let's use Friday 2026-12-25 on slotB for 24B11AI001
  const openRes = await req("/attendance/sessions/open", {
    method: "POST",
    token: fx.facBToken,
    body: { timetableSlotId: String(fx.slotB._id), sessionDate: "2026-12-25" },
  });
  const opened = await openRes.json();
  await req(`/attendance/sessions/${opened.session._id}/records`, {
    method: "POST",
    token: fx.facBToken,
    body: { records: [{ studentId: String(fx.stuAiml2._id), status: "Absent" }] },
  });
  const finRes = await req(`/attendance/sessions/${opened.session._id}/finalize`, {
    method: "POST",
    token: fx.facBToken,
    body: {},
  });
  assert.equal(finRes.status, 200);

  // Now student 24B11AI001 submits & HOD approves for 2026-12-25 10:00-11:00
  const createRetro = await req("/attendance-permissions", {
    method: "POST",
    token: fx.stuAiml2Token,
    body: {
      permissionDate: "2026-12-25",
      startTime: "10:00",
      endTime: "11:00",
      category: "Medical Permission",
      reason: "Emergency clinic visit",
      documentUrl: "https://example.com/clinic-receipt.pdf",
    },
  });
  const permRetro = await createRetro.json();

  const approveRetro = await req(`/attendance-permissions/${permRetro._id}/approve`, {
    method: "PATCH",
    token: fx.hodAimlToken,
    body: {},
  });
  const approvedRetro = await approveRetro.json();
  assert.equal(approvedRetro.affectedSessions[0].attendanceSyncStatus, "retrospective_pending");

  // Session record must STILL be Absent (not silently overwritten), with retrospectivePendingVerification = true
  const checkSess = await (await req(`/attendance/sessions/${opened.session._id}`, { token: fx.facBToken })).json();
  const stuRow = checkSess.roster.find((r) => r.rollNumber === "24B11AI001");
  assert.equal(stuRow.status, "Absent");
  assert.equal(stuRow.retrospectivePendingVerification, true);

  // Faculty verifies retrospective permission -> now becomes Present - Approved Permission
  const verifyRes = await req(`/attendance/sessions/${opened.session._id}/retrospective-verify`, {
    method: "POST",
    token: fx.facBToken,
    body: { studentId: String(fx.stuAiml2._id), approve: true, note: "Verified medical slip" },
  });
  assert.equal(verifyRes.status, 200);
  const verifiedSess = await verifyRes.json();
  assert.equal(verifiedSess.roster.find((r) => r.rollNumber === "24B11AI001").status, "Present - Approved Permission");
});
