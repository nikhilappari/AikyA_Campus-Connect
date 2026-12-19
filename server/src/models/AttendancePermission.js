const mongoose = require("mongoose");

const HHMM_REGEX = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const PERMISSION_CATEGORIES = [
  "Medical Permission",
  "Technical Event",
  "Sports Event",
  "University Event",
  "Official College Work",
  "Personal Emergency",
  "Other",
];

const PERMISSION_STATUSES = [
  "Pending",
  "Approved",
  "Rejected",
  "Clarification Required",
  "Cancelled",
];

const affectedSessionSchema = new mongoose.Schema(
  {
    timetableSlotId: { type: mongoose.Schema.Types.ObjectId, ref: "ClassTimetableSlot" },
    attendanceSessionId: { type: mongoose.Schema.Types.ObjectId, ref: "AttendanceSession" },
    subjectCode: { type: String, trim: true, uppercase: true, maxlength: 40 },
    subjectName: { type: String, trim: true, maxlength: 160 },
    facultyId: { type: mongoose.Schema.Types.ObjectId, ref: "Faculty" },
    facultyName: { type: String, trim: true, maxlength: 160 },
    dayOfWeek: { type: String, trim: true, maxlength: 20 },
    startTime: { type: String, match: HHMM_REGEX },
    endTime: { type: String, match: HHMM_REGEX },
    room: { type: String, trim: true, maxlength: 80 },
    attendanceSyncStatus: {
      type: String,
      enum: ["marked", "retrospective_pending", "retrospective_verified", "skipped"],
      default: "marked",
    },
  },
  { _id: false }
);

const auditEntrySchema = new mongoose.Schema(
  {
    action: { type: String, required: true, trim: true, maxlength: 80 },
    actorId: { type: String, required: true, trim: true, maxlength: 80 },
    actorRole: { type: String, required: true, trim: true, maxlength: 40 },
    actorName: { type: String, trim: true, maxlength: 160 },
    note: { type: String, trim: true, maxlength: 1000 },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const attendancePermissionSchema = new mongoose.Schema(
  {
    requestCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
    rollNumber: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    studentName: { type: String, required: true, trim: true, maxlength: 160 },
    studentEmail: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
    departmentCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
    academicYear: { type: Number, required: true, min: 1, max: 6 },
    section: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
    permissionDate: { type: String, required: true, match: DATE_REGEX },
    startTime: { type: String, required: true, match: HHMM_REGEX },
    endTime: { type: String, required: true, match: HHMM_REGEX },
    category: { type: String, enum: PERMISSION_CATEGORIES, required: true },
    reason: { type: String, required: true, trim: true, maxlength: 1000 },
    documentUrl: { type: String, trim: true, maxlength: 500 },
    proofFile: {
      fileId: { type: String, trim: true, maxlength: 80 },
      originalName: { type: String, trim: true, maxlength: 200 },
      storedName: { type: String, trim: true, maxlength: 200 },
      mimeType: { type: String, trim: true, maxlength: 120 },
      sizeBytes: { type: Number, min: 1 },
      uploadedAt: { type: Date },
    },
    additionalDescription: { type: String, trim: true, maxlength: 2000 },
    status: { type: String, enum: PERMISSION_STATUSES, default: "Pending" },
    hodId: { type: mongoose.Schema.Types.ObjectId, ref: "Hod" },
    hodName: { type: String, trim: true, maxlength: 160 },
    submittedAt: { type: Date, default: Date.now },
    approvedAt: { type: Date },
    rejectedAt: { type: Date },
    cancelledAt: { type: Date },
    rejectionReason: { type: String, trim: true, maxlength: 1000 },
    clarificationNote: { type: String, trim: true, maxlength: 1000 },
    clarificationResponse: { type: String, trim: true, maxlength: 1000 },
    locked: { type: Boolean, default: false },
    timetableWarning: { type: String, trim: true, maxlength: 500 },
    affectedSessions: { type: [affectedSessionSchema], default: [] },
    auditHistory: { type: [auditEntrySchema], default: [] },
  },
  { timestamps: true }
);

attendancePermissionSchema.pre("validate", function () {
  if (this.startTime && this.endTime && this.startTime >= this.endTime) {
    this.invalidate("endTime", "End time must be after start time");
  }
});

attendancePermissionSchema.index({ requestCode: 1 }, { unique: true, name: "permission_request_code_unique" });
attendancePermissionSchema.index({ studentId: 1, permissionDate: -1 }, { name: "permission_student_date_lookup" });
attendancePermissionSchema.index({ departmentId: 1, status: 1, permissionDate: -1 }, { name: "permission_dept_status_lookup" });
attendancePermissionSchema.index({ "affectedSessions.facultyId": 1, permissionDate: 1 }, { name: "permission_faculty_date_lookup" });

module.exports = mongoose.model("AttendancePermission", attendancePermissionSchema);
module.exports.PERMISSION_CATEGORIES = PERMISSION_CATEGORIES;
module.exports.PERMISSION_STATUSES = PERMISSION_STATUSES;
