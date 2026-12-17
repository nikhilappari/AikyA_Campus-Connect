const { z, text } = require("../validation");

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD");
const phoneStr = z.string().trim().regex(/^[0-9+\-\s()]{7,18}$/, "Enter a valid contact phone number");

const hostelBookingCreateBody = z.strictObject({
  visitorName: text(120).min(2),
  relationship: z.enum(["Parent", "Guardian", "Visitor", "Alumni"]).optional().default("Parent"),
  phone: phoneStr,
  email: z.union([z.literal(""), z.email().max(254)]).optional().default(""),
  studentName: text(120).optional().default(""),
  studentRollNumber: text(40).optional().default(""),
  hostelPreference: z.enum(["Campus Guest House", "Boys Hostel", "Girls Hostel"]).optional().default("Campus Guest House"),
  roomType: z.enum(["Non-AC Guest Room", "AC Guest Room"]).optional().default("Non-AC Guest Room"),
  guestCount: z.coerce.number().int().min(1).max(4).optional().default(1),
  checkInDate: dateStr,
  checkOutDate: dateStr,
  purpose: text(400).min(3),
}).refine((b) => b.checkOutDate >= b.checkInDate, {
  message: "Check-out date must be on or after check-in date",
  path: ["checkOutDate"],
});

const hostelBookingLookupQuery = z.strictObject({
  referenceCode: z.string().trim().min(4).max(32),
  phone: phoneStr,
});

const hostelBookingListQuery = z.strictObject({
  status: z.enum(["pending", "approved", "rejected", "checked_in", "completed", "cancelled"]).optional(),
});

const hostelBookingUpdateBody = z.strictObject({
  status: z.enum(["pending", "approved", "rejected", "checked_in", "completed", "cancelled"]),
  assignedRoom: text(80).optional().default(""),
  adminRemarks: text(500).optional().default(""),
});

const hostelProfileUpdateBody = z.strictObject({
  title: text(160).min(2).optional(),
  allotmentPolicy: text(500).optional(),
  electricityNote: text(500).optional(),
  facilities: z.array(text(160).min(1)).max(20).optional(),
  feePlans: z.array(z.strictObject({
    code: text(40).min(1),
    title: text(120).min(1),
    annualFeeInr: z.coerce.number().min(0).max(10000000),
    sharing: text(120).min(1),
    roomType: text(80).min(1),
    inclusions: z.array(text(160).min(1)).max(15),
    notes: text(400).optional().default(""),
  })).max(10).optional(),
  rules: z.array(z.strictObject({
    category: text(100).min(1),
    items: z.array(text(400).min(1)).max(20),
  })).max(10).optional(),
  foodTimings: z.array(z.strictObject({
    meal: text(60).min(1),
    timing: text(80).min(1),
    days: text(60).optional().default("Daily"),
    note: text(240).optional().default(""),
  })).max(8).optional(),
  weeklyMenu: z.array(z.strictObject({
    day: z.enum(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]),
    breakfast: z.array(text(120).min(1)).max(15),
    lunch: z.array(text(120).min(1)).max(15),
    snacks: z.array(text(120).min(1)).max(15),
    dinner: z.array(text(120).min(1)).max(15),
  })).max(7).optional(),
  guestContacts: z.array(z.strictObject({
    label: text(120).min(1),
    hostelType: z.enum(["general", "boys", "girls"]).optional().default("general"),
    phone: phoneStr,
    hours: text(120).optional().default("8:00 AM – 8:00 PM (Daily)"),
    location: text(200).optional().default(""),
    note: text(300).optional().default(""),
  })).max(10).optional(),
  guestPolicyNote: text(500).optional(),
  dhobeyInfo: z.strictObject({
    days: text(80).min(1),
    morningTiming: text(80).min(1),
    eveningTiming: text(80).min(1),
    turnaround: text(60).min(1),
    rules: z.array(text(400).min(1)).max(15),
  }).optional(),
}).refine((b) => Object.keys(b).length > 0, "No changes supplied");

module.exports = {
  hostelBookingCreateBody,
  hostelBookingLookupQuery,
  hostelBookingListQuery,
  hostelBookingUpdateBody,
  hostelProfileUpdateBody,
};
