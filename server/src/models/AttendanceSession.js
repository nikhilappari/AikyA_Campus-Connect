const mongoose = require("mongoose");

const HHMM_REGEX = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const attendanceSessionSchema = new mongoose.Schema(
  {
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
    academicYear: { type: Number, required: true, min: 1, max: 6 },
    section: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
    subjectCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    subjectName: { type: String, required: true, trim: true, maxlength: 160 },
    facultyId: { type: mongoose.Schema.Types.ObjectId, ref: "Faculty", required: true },
    facultyName: { type: String, required: true, trim: true, maxlength: 160 },
    timetableSlotId: { type: mongoose.Schema.Types.ObjectId, ref: "ClassTimetableSlot" },
    sessionDate: { type: String, required: true, match: DATE_REGEX },
    startTime: { type: String, required: true, match: HHMM_REGEX },
    endTime: { type: String, required: true, match: HHMM_REGEX },
    room: { type: String, trim: true, maxlength: 80 },
    finalized: { type: Boolean, default: false },
    finalizedAt: { type: Date },
    finalizedBy: { type: String, trim: true, maxlength: 80 },
  },
  { timestamps: true }
);

attendanceSessionSchema.index(
  { facultyId: 1, subjectCode: 1, section: 1, academicYear: 1, sessionDate: 1, startTime: 1 },
  { unique: true, name: "attendance_session_unique" }
);
attendanceSessionSchema.index({ departmentId: 1, sessionDate: 1 }, { name: "attendance_session_dept_date" });

module.exports = mongoose.model("AttendanceSession", attendanceSessionSchema);
