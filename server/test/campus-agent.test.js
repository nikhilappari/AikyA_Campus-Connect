const assert = require("node:assert/strict");
const { test } = require("node:test");
const { matchAgentKnowledge } = require("../src/services/campusAgent");

test("fee payment query returns Cotton Bhavan ground floor fee room plan and navigation", () => {
  const match = matchAgentKnowledge("Where can I do my fee payment?");
  assert.ok(match);
  assert.equal(match.kind, "procedure");
  assert.equal(match.id, "fee-payment");
  assert.match(match.answer, /Cotton Bhavan/i);
  assert.match(match.answer, /Fee Room/i);
  assert.equal(match.plan.destination.path, "/map?route=Cotton%20Bhavan");
  assert.equal(match.plan.destination.indoorPath, "/map/indoor/cotton-bhavan");
  assert.ok(match.plan.steps.length >= 3);
});

test("ID card application query requires HOD signature first and navigates to Visveswaraya Bhavan transport dept", () => {
  const match = matchAgentKnowledge("How to apply for ID card?");
  assert.ok(match);
  assert.equal(match.kind, "procedure");
  assert.equal(match.id, "id-card-apply");
  assert.match(match.answer, /HOD/i);
  assert.match(match.answer, /Transport Dept/i);
  assert.match(match.answer, /Visveswaraya Bhavan/i);
  assert.equal(match.plan.destination.path, "/map?route=Visveswaraya%20Bhavan");
  assert.equal(match.plan.destination.indoorPath, "/map/indoor/visveswaraya-bhavan");
  const hodIndex = match.plan.steps.findIndex((s) => /HOD/i.test(s.text));
  const transportIndex = match.plan.steps.findIndex((s) => /Transport Dept/i.test(s.text));
  assert.ok(hodIndex >= 0 && transportIndex > hodIndex);
});

test("direct bhavan names including spelling variants return immediate navigation", () => {
  const vis = matchAgentKnowledge("visweshara bhavan");
  assert.ok(vis);
  assert.equal(vis.kind, "bhavan");
  assert.equal(vis.plan.destination.path, "/map?route=Visveswaraya%20Bhavan");
  assert.equal(vis.plan.destination.indoorPath, "/map/indoor/visveswaraya-bhavan");

  const cotton = matchAgentKnowledge("cotton bhavan");
  assert.ok(cotton);
  assert.equal(cotton.plan.destination.path, "/map?route=Cotton%20Bhavan");
  assert.equal(cotton.plan.destination.indoorPath, "/map/indoor/cotton-bhavan");

  const ratan = matchAgentKnowledge("ratan tata bhavan");
  assert.ok(ratan);
  assert.equal(ratan.plan.destination.path, "/map?route=Ratan%20Tata%20Bhavan");
  assert.equal(ratan.plan.destination.indoorPath, "/map/indoor/ratan-tata-bhavan");
});
