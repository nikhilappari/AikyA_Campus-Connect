const mongoose = require("mongoose");

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const RECORD_STATUSES = ["Present", "Absent", "Present - Approved Permission"];

const recordAuditSchema = new mongoose.Schema(
  {
    action: { type: String, required: true, trim: true, maxlength: 80 },
    fromStatus: { type: String, trim: true, maxlength: 60 },
    toStatus: { type: String, trim: true, maxlength: 60 },
    actorId: { type: String, required: true, trim: true, maxlength: 80 },
    actorRole: { type: String, required: true, trim: true, maxlength: 40 },
    note: { type: String, trim: true, maxlength: 500 },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const attendanceRecordSchema = new mongoose.Schema(
  {
    attendanceSessionId: { type: mongoose.Schema.Types.ObjectId, ref: "AttendanceSession", required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
    rollNumber: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    studentName: { type: String, required: true, trim: true, maxlength: 160 },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
    subjectCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    subjectName: { type: String, required: true, trim: true, maxlength: 160 },
    facultyId: { type: mongoose.Schema.Types.ObjectId, ref: "Faculty", required: true },
    attendanceDate: { type: String, required: true, match: DATE_REGEX },
    status: { type: String, enum: RECORD_STATUSES, required: true },
    permissionId: { type: mongoose.Schema.Types.ObjectId, ref: "AttendancePermission" },
    markedAutomatically: { type: Boolean, default: false },
    approvalReference: { type: String, trim: true, maxlength: 80 },
    hodApprovedBy: { type: String, trim: true, maxlength: 160 },
    hodApprovedAt: { type: Date },
    retrospectivePendingVerification: { type: Boolean, default: false },
    retrospectiveVerifiedBy: { type: String, trim: true, maxlength: 160 },
    retrospectiveVerifiedAt: { type: Date },
    auditTrail: { type: [recordAuditSchema], default: [] },
  },
  { timestamps: true }
);

attendanceRecordSchema.index(
  { attendanceSessionId: 1, studentId: 1 },
  { unique: true, name: "attendance_record_session_student_unique" }
);
attendanceRecordSchema.index({ permissionId: 1 }, { name: "attendance_record_permission_lookup" });
attendanceRecordSchema.index({ facultyId: 1, attendanceDate: 1 }, { name: "attendance_record_faculty_date" });

module.exports = mongoose.model("AttendanceRecord", attendanceRecordSchema);
module.exports.RECORD_STATUSES = RECORD_STATUSES;
