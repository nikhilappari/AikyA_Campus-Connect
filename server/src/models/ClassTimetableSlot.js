const mongoose = require("mongoose");
const { DAYS } = require("../services/facultyAvailability");

const HHMM_REGEX = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

const classTimetableSlotSchema = new mongoose.Schema(
  {
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
    academicYear: { type: Number, required: true, min: 1, max: 6 },
    section: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
    classSectionId: { type: mongoose.Schema.Types.ObjectId, ref: "ClassSection" },
    dayOfWeek: { type: String, enum: DAYS, required: true },
    startTime: { type: String, required: true, match: HHMM_REGEX },
    endTime: { type: String, required: true, match: HHMM_REGEX },
    subjectCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    subjectName: { type: String, required: true, trim: true, maxlength: 160 },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: "Subject" },
    facultyId: { type: mongoose.Schema.Types.ObjectId, ref: "Faculty", required: true },
    facultyName: { type: String, required: true, trim: true, maxlength: 160 },
    room: { type: String, trim: true, maxlength: 80 },
    isDemoData: { type: Boolean, default: false },
    status: { type: String, enum: ["active", "archived"], default: "active" },
  },
  { timestamps: true }
);

classTimetableSlotSchema.pre("validate", function () {
  if (this.startTime && this.endTime && this.startTime >= this.endTime) {
    this.invalidate("endTime", "Class end time must be after start time");
  }
});

classTimetableSlotSchema.index(
  { departmentId: 1, academicYear: 1, section: 1, dayOfWeek: 1, startTime: 1, endTime: 1 },
  { unique: true, name: "class_timetable_slot_unique" }
);
classTimetableSlotSchema.index({ facultyId: 1, dayOfWeek: 1, status: 1 }, { name: "class_timetable_faculty_lookup" });

module.exports = mongoose.model("ClassTimetableSlot", classTimetableSlotSchema);
