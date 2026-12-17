const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { createCampusMapService, convertCampusMap, CACHE_MS, RETRY_MS } = require("../src/services/campusMap");
const createRouter = require("../src/routes/campusMap");

const geometry = coordinates => coordinates.map(([lon, lat]) => ({ lon, lat }));
const rawMap = () => ({ osm3s: { timestamp_osm_base: "2026-12-13T00:00:00Z" }, elements: [
  { type: "relation", id: 1, tags: { type: "multipolygon", building: "university", name: "Test courtyard block" }, members: [
    { type: "way", ref: 10, role: "outer", geometry: geometry([[82.067,17.09],[82.068,17.09],[82.068,17.091],[82.067,17.091],[82.067,17.09]]) },
    { type: "way", ref: 11, role: "inner", geometry: geometry([[82.0672,17.0902],[82.0678,17.0902],[82.0678,17.0908],[82.0672,17.0908],[82.0672,17.0902]]) },
  ] },
  { type: "way", id: 2, tags: { highway: "footway", name: "Test path" }, geometry: geometry([[82.067,17.09],[82.069,17.09]]) },
  { type: "node", id: 3, lat: 17.09, lon: 82.068, user: "Do not expose", tags: { amenity: "food_court", name: "Test canteen", "contact:phone": "Do not expose" } },
] });
const response = () => Response.json(rawMap());

test("live conversion preserves courtyard holes, roads, canteens and excludes contributor metadata", () => {
  const converted = convertCampusMap(rawMap(), "2026-12-13T00:01:00Z");
  const block = converted.features.find(feature => feature.id === "relation/1");
  assert.equal(block.geometry.type, "Polygon");
  assert.equal(block.geometry.coordinates.length, 2);
  assert.equal(converted.features.find(feature => feature.id === "node/3").properties.amenity, "food_court");
  assert.ok(!JSON.stringify(converted).includes("Do not expose"));
  assert.equal(converted.sourceUpdatedAt, "2026-12-13T00:00:00Z");
});

test("partial provider responses and missing geometry are rejected", () => {
  for (const raw of [{ ...rawMap(), remark: "timeout" }, { error: "unavailable" }, { elements: [] }]) assert.throws(() => convertCampusMap(raw));
  const raw = rawMap();
  raw.elements[1].geometry[0] = null;
  assert.throws(() => convertCampusMap(raw));
});

test("walking access, pedestrian direction and bridge/layer tags survive conversion", () => {
  const raw = rawMap();
  Object.assign(raw.elements[1].tags, { foot: "no", "oneway:foot": "yes", layer: "1", bridge: "yes", "foot:conditional": "yes @ (09:00-17:00)" });
  const path = convertCampusMap(raw, new Date().toISOString()).features.find(f => f.id === "way/2");
  assert.equal(path.properties.foot, "no");
  assert.equal(path.properties["oneway:foot"], "yes");
  assert.equal(path.properties.layer, "1");
  assert.equal(path.properties.bridge, "yes");
  assert.equal(path.properties["foot:conditional"], "yes @ (09:00-17:00)");
});

test("authorized custom providers work without exposing server-only URL tokens", async () => {
  let requested;
  const service = createCampusMapService({ endpoint: "https://maps.example.test/interpreter?key=private-test-token", fetchImpl: async url => { requested = url; return response(); } });
  const result = await service.getLayout();
  assert.ok(requested.includes("private-test-token"));
  assert.ok(!JSON.stringify(result).includes("private-test-token"));
  assert.equal(result.status, "live");
  assert.throws(() => createCampusMapService({ endpoint: "http://maps.example.test" }));
});

test("concurrent visitors share one fetch and the cache prevents repeated upstream requests", async () => {
  let calls = 0, time = Date.now(), release;
  const gate = new Promise(resolve => { release = resolve; });
  const service = createCampusMapService({ now: () => time, fetchImpl: async (_url, options) => {
    calls++;
    assert.ok(options.signal);
    assert.ok(options.body.includes("17.0875"));
    await gate;
    return response();
  } });
  const requests = [service.getLayout(), service.getLayout(), service.getLayout()];
  release();
  const results = await Promise.all(requests);
  assert.equal(calls, 1);
  assert.ok(results.every(result => result.status === "live"));
  assert.equal((await service.getLayout()).status, "cached");
  assert.equal(calls, 1);
  time += CACHE_MS + 1;
  assert.equal((await service.getLayout()).status, "live");
  assert.equal(calls, 2);
});

test("outages retain the last good map, back off, and recover", async () => {
  let calls = 0, time = Date.now(), offline = false;
  const service = createCampusMapService({ now: () => time, fetchImpl: async () => {
    calls++;
    if (offline) throw new Error("offline");
    return response();
  } });
  const good = await service.getLayout();
  time += CACHE_MS + 1;
  offline = true;
  const stale = await service.getLayout();
  assert.equal(stale.status, "stale");
  assert.deepEqual(stale.layout, good.layout);
  await service.getLayout();
  assert.equal(calls, 2);
  time += RETRY_MS + 1;
  offline = false;
  assert.equal((await service.getLayout()).status, "live");
  assert.equal(calls, 3);
});

test("HTTP errors, oversize responses and synchronous fetch failures stay retryable", async () => {
  for (const fetchImpl of [
    async () => new Response("busy", { status: 429 }),
    async () => new Response("{}", { headers: { "content-length": "6000000" } }),
    async () => new Response("x".repeat(5 * 1024 * 1024 + 1)),
    () => { throw new Error("offline"); },
  ]) {
    let time = Date.now(), calls = 0;
    const service = createCampusMapService({ now: () => time, fetchImpl: (...args) => { calls++; return fetchImpl(...args); } });
    assert.equal((await service.getLayout()).layout, null);
    await service.getLayout();
    assert.equal(calls, 1);
    time += RETRY_MS + 1;
    await service.getLayout();
    assert.equal(calls, 2);
  }
});

test("map endpoint is public, uses its fixed query, and returns retry guidance on cold outages", async t => {
  const app = express();
  let offline = true;
  app.use("/api/map", createRouter({ getLayout: async () => offline
    ? { layout: null, refreshAfterMs: 59000 }
    : { layout: convertCampusMap(rawMap(), new Date().toISOString()), status: "live" } }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/api/map/layout?bbox=ignored&url=ignored`;
  let result = await fetch(url);
  assert.equal(result.status, 503);
  assert.equal(result.headers.get("retry-after"), "59");
  offline = false;
  result = await fetch(url);
  assert.equal(result.status, 200);
  assert.equal((await result.json()).layout.features.length, 3);
});
