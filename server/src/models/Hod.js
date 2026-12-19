const mongoose = require("mongoose");

const hodSchema = new mongoose.Schema(
  {
    hodCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
    designation: { type: String, trim: true, default: "Head of Department", maxlength: 120 },
    status: { type: String, enum: ["active", "inactive"], default: "active" },
    passwordHash: { type: String, select: false },
    tokenVersion: { type: Number, default: 0 },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, result) => {
        delete result.passwordHash;
        delete result.tokenVersion;
        return result;
      },
    },
    toObject: {
      transform: (_doc, result) => {
        delete result.passwordHash;
        delete result.tokenVersion;
        return result;
      },
    },
  }
);

hodSchema.index({ hodCode: 1 }, { unique: true, name: "hod_code_unique" });
hodSchema.index({ email: 1 }, { unique: true, name: "hod_email_unique" });
hodSchema.index({ departmentId: 1, status: 1 }, { name: "hod_department_lookup" });

module.exports = mongoose.model("Hod", hodSchema);
