const mongoose = require("mongoose");

const departmentRollConfigSchema = new mongoose.Schema(
  {
    rollCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 10 },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
    departmentCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
    displayName: { type: String, required: true, trim: true, maxlength: 160 },
    activeAcademicStartYear: { type: Number, default: 2026, min: 2020, max: 2099 },
    countApprovedPermissionAsPresent: { type: Boolean, default: true },
    status: { type: String, enum: ["active", "archived"], default: "active" },
  },
  { timestamps: true }
);

departmentRollConfigSchema.index({ rollCode: 1 }, { unique: true, name: "dept_roll_code_unique" });
departmentRollConfigSchema.index({ departmentId: 1 }, { name: "dept_roll_dept_lookup" });

module.exports = mongoose.model("DepartmentRollConfig", departmentRollConfigSchema);
