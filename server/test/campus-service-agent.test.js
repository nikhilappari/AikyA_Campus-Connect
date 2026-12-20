const assert = require("node:assert/strict");
const { test, before, after } = require("node:test");
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = require("node:crypto").randomBytes(32).toString("hex");
process.env.CLIENT_ORIGIN = "http://localhost:5173";

const { createApp } = require("../src/app");
const { memoryModel } = require("../test-support/memoryModels");
const { createAuditor } = require("../src/services/auditService");

const models = Object.fromEntries(
  [
    "Faculty",
    "Department",
    "PointOfInterest",
    "BusRoute",
    "Event",
    "QueryLog",
    "AuditLog",
    "ShopOwner",
    "ShopFeedback",
    "BusDevice",
    "BusTrip",
    "BusLocation",
  ].map((name) => [name, memoryModel(name)]),
);

let server, base, cottonPoi, visvesvarayaPoi;

before(async () => {
  cottonPoi = await models.PointOfInterest.create({
    type: "block",
    name: "Cotton Bhavan",
    block: "Cotton Bhavan",
    floor: "Ground + 1st Floor",
    latitude: 17.0889,
    longitude: 82.0675,
  });
  visvesvarayaPoi = await models.PointOfInterest.create({
    type: "block",
    name: "Visveswaraya Bhavan",
    block: "Visvesvaraya Bhavan",
    floor: "Ground Floor",
    latitude: 17.0895,
    longitude: 82.0668,
  });
  server = createApp({
    models,
    audit: createAuditor(models.AuditLog),
    limits: { chat: 200 },
  }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

const chatRequest = async (message, serviceContext) => {
  const res = await fetch(`${base}/api/chat`, {
    method: "POST",
    signal: AbortSignal.timeout(10000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message,
      ...(serviceContext ? { serviceContext } : {}),
    }),
  });
  return res.json();
};

test("1. Fee payment routes to Cotton Bhavan, Ground Floor, Fee Room", async () => {
  const res = await chatRequest("I want to pay my college fees.");
  assert.equal(res.status, "planned");
  assert.equal(res.service, "FEE_PAYMENT");
  assert.equal(res.destination.building, "Cotton Bhavan");
  assert.equal(res.destination.floor, "Ground Floor");
  assert.equal(res.destination.room, "Fee Room");
  assert.equal(res.destination.poiId, String(cottonPoi._id));
  assert.equal(res.destination.navigationAvailable, true);
  assert.equal(res.destination.navigationPath, `/map?route=${cottonPoi._id}`);
  assert.match(res.answer, /Fee Room.*Ground Floor.*Cotton Bhavan/i);
});

test("2. Loan payment routes to Accounting Room and is not confused with Fee Room", async () => {
  const res = await chatRequest("Where can I pay my loan?");
  assert.equal(res.status, "planned");
  assert.equal(res.service, "ACCOUNTING_LOAN_PAYMENT");
  assert.equal(res.destination.building, "Cotton Bhavan");
  assert.equal(res.destination.floor, "Ground Floor");
  assert.equal(res.destination.room, "Accounting Room");
  assert.equal(res.destination.poiId, String(cottonPoi._id));
  assert.match(res.answer, /Accounting Room.*Ground Floor.*Cotton Bhavan/i);
});

test("3 & 4. Phone number change and certificate collection route to Office Room", async () => {
  const phoneRes = await chatRequest("I want to change my registered mobile number.");
  assert.equal(phoneRes.status, "planned");
  assert.equal(phoneRes.service, "OFFICE_PHONE_AND_CERTIFICATES");
  assert.equal(phoneRes.destination.building, "Cotton Bhavan");
  assert.equal(phoneRes.destination.floor, "Ground Floor");
  assert.equal(phoneRes.destination.room, "Office Room");
  assert.equal(phoneRes.destination.poiId, String(cottonPoi._id));

  const certRes = await chatRequest("Where can I collect my certificate?");
  assert.equal(certRes.status, "planned");
  assert.equal(certRes.service, "OFFICE_PHONE_AND_CERTIFICATES");
  assert.equal(certRes.destination.room, "Office Room");
  assert.equal(certRes.destination.poiId, String(cottonPoi._id));
});

test("5 & 6. Student ID card requires HOD signature first and preserves context for follow-up", async () => {
  const step1 = await chatRequest("I need a new ID card.");
  assert.equal(step1.status, "planned");
  assert.equal(step1.service, "STUDENT_ID_CARD");
  assert.equal(step1.awaitingStep, "HOD_SIGNATURE");
  assert.equal(step1.steps.length, 2);
  assert.match(step1.steps[0].title, /HOD Signature/i);
  assert.match(step1.steps[1].description, /Transport Department Room.*Visveswaraya Bhavan/i);
  assert.equal(step1.destination, null);

  const notYet = await chatRequest("Not yet", {
    activeService: step1.service,
    awaitingStep: step1.awaitingStep,
  });
  assert.equal(notYet.awaitingStep, "HOD_SIGNATURE");
  assert.equal(notYet.destination, null);
  assert.match(notYet.answer, /Step 1 first/i);

  const step2 = await chatRequest("I have already got my HOD signature.", {
    activeService: step1.service,
    awaitingStep: step1.awaitingStep,
  });
  assert.equal(step2.status, "planned");
  assert.equal(step2.service, "STUDENT_ID_CARD");
  assert.equal(step2.awaitingStep, null);
  assert.equal(step2.destination.building, "Visvesvaraya Bhavan");
  assert.equal(step2.destination.floor, "Ground Floor");
  assert.equal(step2.destination.room, "Transport Department Room");
  assert.equal(step2.destination.poiId, String(visvesvarayaPoi._id));
  assert.equal(step2.destination.navigationPath, `/map?route=${visvesvarayaPoi._id}`);
});

test("7. Certificate application does not claim Office Room handles applications", async () => {
  const res = await chatRequest("Where can I apply for a certificate?");
  assert.equal(res.status, "unavailable");
  assert.equal(res.destination, null);
  assert.match(res.answer, /does not currently confirm where to apply/i);

  const followUp = await chatRequest("Actually I want to collect it", {
    activeService: res.service,
  });
  assert.equal(followUp.status, "planned");
  assert.equal(followUp.destination.room, "Office Room");
});

test("8. Unrelated or unknown campus service does not invent a destination", async () => {
  const res = await chatRequest("Where can I apply for a passport on campus?");
  assert.equal(res.status, "unavailable");
  assert.equal(res.destination || null, null);
});

test("10. Follow-up switch from fee payment to loan payment resolves accurately", async () => {
  const first = await chatRequest("Where do I pay my fees?");
  assert.equal(first.service, "FEE_PAYMENT");
  const second = await chatRequest("What about loan payment?", {
    activeService: first.service,
  });
  assert.equal(second.service, "ACCOUNTING_LOAN_PAYMENT");
  assert.equal(second.destination.room, "Accounting Room");
});

test("Missing building POI in database reports navigationAvailable=false without fake poiId", async () => {
  const emptyModels = Object.fromEntries(
    Object.keys(models).map((name) => [name, memoryModel(name)]),
  );
  const isolatedServer = createApp({
    models: emptyModels,
    audit: createAuditor(emptyModels.AuditLog),
    limits: { chat: 200 },
  }).listen(0, "127.0.0.1");
  await new Promise((resolve) => isolatedServer.once("listening", resolve));
  const isolatedBase = `http://127.0.0.1:${isolatedServer.address().port}`;
  try {
    const res = await (
      await fetch(`${isolatedBase}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "I want to pay my college fees." }),
      })
    ).json();
    assert.equal(res.service, "FEE_PAYMENT");
    assert.equal(res.destination.poiId, null);
    assert.equal(res.destination.navigationAvailable, false);
    assert.equal(res.destination.navigationPath, null);
  } finally {
    await new Promise((resolve) => isolatedServer.close(resolve));
  }
});
