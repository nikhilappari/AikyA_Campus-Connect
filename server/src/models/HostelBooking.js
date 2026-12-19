const mongoose = require("mongoose");

const hostelBookingSchema = new mongoose.Schema(
  {
    referenceCode: { type: String, required: true, unique: true },
    visitorName: { type: String, required: true, trim: true },
    relationship: {
      type: String,
      enum: ["Parent", "Guardian", "Visitor", "Alumni"],
      default: "Parent",
    },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, default: "" },
    studentName: { type: String, trim: true, default: "" },
    studentRollNumber: { type: String, trim: true, uppercase: true, default: "" },
    hostelPreference: {
      type: String,
      enum: ["Campus Guest House", "Boys Hostel", "Girls Hostel"],
      default: "Campus Guest House",
    },
    roomType: {
      type: String,
      enum: ["Non-AC Guest Room", "AC Guest Room"],
      default: "Non-AC Guest Room",
    },
    guestCount: { type: Number, min: 1, max: 4, default: 1 },
    checkInDate: { type: String, required: true },
    checkOutDate: { type: String, required: true },
    purpose: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "checked_in", "completed", "cancelled"],
      default: "pending",
    },
    assignedRoom: { type: String, default: "" },
    adminRemarks: { type: String, default: "" },
    reviewedBy: { type: String, default: "" },
    reviewedAt: { type: Date },
    requestedById: { type: String, default: "" },
    requestedByRole: { type: String, default: "visitor" },
  },
  { timestamps: true, autoIndex: false }
);

hostelBookingSchema.index({ referenceCode: 1 }, { unique: true, name: "hostel_booking_ref" });
hostelBookingSchema.index({ status: 1, checkInDate: 1 }, { name: "hostel_booking_status" });

module.exports = mongoose.model("HostelBooking", hostelBookingSchema);
