const mongoose = require("mongoose");

const feePlanSchema = new mongoose.Schema(
  {
    code: { type: String, required: true },
    title: { type: String, required: true },
    annualFeeInr: { type: Number, required: true },
    sharing: { type: String, required: true },
    roomType: { type: String, required: true },
    inclusions: [{ type: String }],
    notes: { type: String, default: "" },
  },
  { _id: false }
);

const ruleGroupSchema = new mongoose.Schema(
  {
    category: { type: String, required: true },
    items: [{ type: String, required: true }],
  },
  { _id: false }
);

const foodTimingSchema = new mongoose.Schema(
  {
    meal: { type: String, required: true },
    timing: { type: String, required: true },
    days: { type: String, default: "Daily" },
    note: { type: String, default: "" },
  },
  { _id: false }
);

const dailyMenuSchema = new mongoose.Schema(
  {
    day: {
      type: String,
      enum: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
      required: true,
    },
    breakfast: [{ type: String }],
    lunch: [{ type: String }],
    snacks: [{ type: String }],
    dinner: [{ type: String }],
  },
  { _id: false }
);

const guestOptionSchema = new mongoose.Schema(
  {
    roomType: { type: String, required: true },
    tariffNote: { type: String, required: true },
    maxGuests: { type: Number, default: 3 },
    amenities: [{ type: String }],
  },
  { _id: false }
);

const guestContactSchema = new mongoose.Schema(
  {
    label: { type: String, required: true },
    hostelType: { type: String, enum: ["general", "boys", "girls"], default: "general" },
    phone: { type: String, required: true },
    hours: { type: String, default: "8:00 AM – 8:00 PM (Daily)" },
    location: { type: String, default: "" },
    note: { type: String, default: "" },
  },
  { _id: false }
);

const hostelProfileSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, default: "aditya-hostels" },
    title: { type: String, required: true },
    sourceUrl: { type: String, default: "" },
    allotmentPolicy: { type: String, default: "" },
    electricityNote: { type: String, default: "" },
    facilities: [{ type: String }],
    feePlans: [feePlanSchema],
    rules: [ruleGroupSchema],
    foodTimings: [foodTimingSchema],
    weeklyMenu: [dailyMenuSchema],
    guestOptions: [guestOptionSchema],
    guestContacts: [guestContactSchema],
    guestPolicyNote: { type: String, default: "" },
    dhobeyInfo: {
      days: { type: String, default: "Monday – Saturday" },
      morningTiming: { type: String, default: "7:30 AM – 9:00 AM" },
      eveningTiming: { type: String, default: "4:00 PM – 6:00 PM" },
      turnaround: { type: String, default: "2 Days" },
      rules: [{ type: String }],
    },
    updatedBy: { type: String, default: "" },
  },
  { timestamps: true, autoIndex: false }
);

module.exports = mongoose.model("HostelProfile", hostelProfileSchema);
