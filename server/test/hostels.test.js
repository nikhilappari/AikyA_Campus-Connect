const assert = require("node:assert/strict");
const { test, before, after } = require("node:test");
const crypto = require("node:crypto");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = crypto.randomBytes(48).toString("hex");
process.env.ADMIN_USERNAME = "hostels-test-admin";
process.env.ADMIN_PASSWORD = crypto.randomBytes(24).toString("hex");
process.env.CLIENT_ORIGIN = "http://localhost:5173";

const { createApp } = require("../src/server");
const { signToken } = require("../src/middleware/auth");
const { createAuditor } = require("../src/services/auditService");
const { memoryModel } = require("../test-support/memoryModels");

const MODEL_NAMES = [
  "Department", "Faculty", "PointOfInterest", "BusRoute", "Event", "QueryLog", "AuditLog",
  "Notification", "NotificationReceipt", "PushSubscription", "NotificationDelivery",
  "HostelProfile", "HostelBooking",
];

const models = Object.fromEntries(MODEL_NAMES.map((name) => [name, memoryModel(name)]));
let server;
let base;
const adminToken = signToken({ role: "admin", sub: "hostels-test-admin", username: "hostels-test-admin" });
const studentToken = signToken({ role: "student", sub: "000000000000000000000011", username: "24b11ai016@adityauniversity.in" });

async function req(path, { method = "GET", token, body } = {}) {
  return fetch(`${base}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

before(async () => {
  await models.PointOfInterest.create({
    type: "shop",
    name: "Girls Hostel Mess — Blocks A & B",
    area: "Girls Hostel",
    isOpenNow: true,
    items: [{ name: "Dosa", price: "Varies by day" }],
  });

  server = createApp({ models, audit: createAuditor(models.AuditLog), limits: { hostel: 50 } }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

test("hostels overview returns official Aditya University fees, rules, food timings, weekly menu, and messes", async () => {
  const res = await req("/api/hostels/overview");
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.profile.feePlans[0].annualFeeInr, 115000);
  assert.equal(data.profile.feePlans[1].annualFeeInr, 130000);
  assert.ok(data.profile.rules.length >= 4);
  assert.equal(data.profile.foodTimings.length, 4);
  assert.equal(data.profile.foodTimings[0].timing, "7:30 AM – 8:30 AM");
  assert.equal(data.profile.weeklyMenu.length, 7);
  assert.equal(data.profile.dhobeyInfo.days, "Monday – Saturday");
  assert.ok(data.profile.guestContacts.length >= 1);
  assert.equal(data.messes.length, 1);
  assert.equal(data.messes[0].name, "Girls Hostel Mess — Blocks A & B");
});

test("parent/visitor booking creation, lookup, RBAC, and admin approval work end-to-end", async () => {
  // Invalid date range rejected
  const badDate = await req("/api/hostels/bookings", {
    method: "POST",
    body: {
      visitorName: "Ramesh Kumar",
      relationship: "Parent",
      phone: "9876543210",
      checkInDate: "2026-12-20",
      checkOutDate: "2026-12-18",
      purpose: "Parent visit",
    },
  });
  assert.equal(badDate.status, 400);

  // Valid visitor booking succeeds
  const createRes = await req("/api/hostels/bookings", {
    method: "POST",
    body: {
      visitorName: "Ramesh Kumar",
      relationship: "Parent",
      phone: "+91 9876543210",
      studentName: "Nikhil Student",
      studentRollNumber: "24B11AI016",
      hostelPreference: "Campus Guest House",
      roomType: "AC Guest Room",
      guestCount: 2,
      checkInDate: "2026-12-20",
      checkOutDate: "2026-12-22",
      purpose: "Parent-Faculty review meeting",
    },
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.match(created.referenceCode, /^HST-\d{4}-[A-F0-9]{6}$/);
  assert.equal(created.status, "pending");

  // Lookup rejects mismatched phone, succeeds on last-10-digits match
  assert.equal((await req(`/api/hostels/bookings/lookup?referenceCode=${created.referenceCode}&phone=9999999999`)).status, 404);
  const foundRes = await req(`/api/hostels/bookings/lookup?referenceCode=${created.referenceCode}&phone=9876543210`);
  assert.equal(foundRes.status, 200);
  assert.equal((await foundRes.json()).visitorName, "Ramesh Kumar");

  // Student cannot approve or list all visitor bookings
  assert.equal((await req(`/api/hostels/bookings/${created._id}`, { method: "PUT", token: studentToken, body: { status: "approved" } })).status, 403);
  const myList = await (await req("/api/hostels/bookings", { token: studentToken })).json();
  assert.equal(myList.length, 0);

  // Admin can list and approve booking with room assignment
  const adminList = await (await req("/api/hostels/bookings", { token: adminToken })).json();
  assert.equal(adminList.length, 1);

  const approveRes = await req(`/api/hostels/bookings/${created._id}`, {
    method: "PUT",
    token: adminToken,
    body: { status: "approved", assignedRoom: "GH-204", adminRemarks: "Confirmed at reception" },
  });
  assert.equal(approveRes.status, 200);
  const approved = await approveRes.json();
  assert.equal(approved.status, "approved");
  assert.equal(approved.assignedRoom, "GH-204");
});
