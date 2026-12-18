const { z, id, text } = require("./index");
const { PERMISSION_CATEGORIES } = require("../models/AttendancePermission");
const { DAYS } = require("../services/facultyAvailability");

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_REGEX = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

const dateStr = z.string().regex(DATE_REGEX, "Date must use YYYY-MM-DD format");
const timeStr = z.string().regex(HHMM_REGEX, "Time must use HH:MM (24-hour) format");

const proofFileSchema = z.strictObject({
  fileId: text(80).min(1),
  originalName: text(200).min(1),
  storedName: z.string().regex(/^[a-f0-9-]+\.[a-z0-9]+$/i, "Invalid stored proof file"),
  mimeType: text(120).min(1),
  sizeBytes: z.number().int().min(1).max(10 * 1024 * 1024),
});

const createPermissionSchema = z.strictObject({
  permissionDate: dateStr,
  startTime: timeStr,
  endTime: timeStr,
  category: z.enum(PERMISSION_CATEGORIES),
  reason: text(1000).min(3, "Reason must be at least 3 characters"),
  documentUrl: z.union([z.string().trim().max(500).url("Document URL must be a valid URL"), z.literal("")]).optional(),
  proofFile: proofFileSchema.optional(),
  additionalDescription: text(2000).optional(),
}).refine((val) => val.startTime < val.endTime, {
  message: "End time must be after start time",
  path: ["endTime"],
}).refine((val) => Boolean((val.documentUrl && val.documentUrl.trim()) || val.proofFile?.storedName), {
  message: "A valid supporting proof document (file upload or document URL) is required",
  path: ["proofFile"],
});

const hodRejectSchema = z.strictObject({
  rejectionReason: text(1000).min(3, "Rejection reason is required"),
});

const hodClarificationSchema = z.strictObject({
  clarificationNote: text(1000).min(3, "Clarification note is required"),
});

const studentClarificationResponseSchema = z.strictObject({
  clarificationResponse: text(1000).min(1, "Response cannot be empty"),
});

const markAttendanceSchema = z.strictObject({
  records: z.array(z.strictObject({
    studentId: id,
    status: z.enum(["Present", "Absent"]),
    note: text(500).optional(),
  })).min(1).max(120),
});

const openSessionSchema = z.strictObject({
  timetableSlotId: id,
  sessionDate: dateStr,
});

const retrospectiveVerifySchema = z.strictObject({
  studentId: id,
  approve: z.boolean(),
  note: text(500).optional(),
});

const departmentRollConfigSchema = z.strictObject({
  rollCode: z.string().trim().toUpperCase().regex(/^[A-Z]{2,6}$/),
  departmentId: id,
  departmentCode: text(20).min(1),
  displayName: text(160).min(2),
  activeAcademicStartYear: z.number().int().min(2020).max(2099).optional(),
  countApprovedPermissionAsPresent: z.boolean().optional(),
});

const upsertHodSchema = z.strictObject({
  hodCode: z.string().trim().toUpperCase().min(2).max(40),
  name: text(160).min(2),
  email: z.string().trim().email().max(254),
  departmentId: id,
  designation: text(120).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  password: z.string().min(8).max(72).optional(),
});

const createTimetableSlotSchema = z.strictObject({
  departmentId: id,
  academicYear: z.number().int().min(1).max(6),
  section: text(20).min(1),
  dayOfWeek: z.enum(DAYS),
  startTime: timeStr,
  endTime: timeStr,
  subjectCode: text(40).min(1),
  subjectName: text(160).min(1),
  facultyId: id,
  room: text(80).optional(),
}).refine((val) => val.startTime < val.endTime, {
  message: "Class end time must be after start time",
  path: ["endTime"],
});

module.exports = {
  createPermissionSchema,
  hodRejectSchema,
  hodClarificationSchema,
  studentClarificationResponseSchema,
  markAttendanceSchema,
  openSessionSchema,
  retrospectiveVerifySchema,
  departmentRollConfigSchema,
  upsertHodSchema,
  createTimetableSlotSchema,
};
