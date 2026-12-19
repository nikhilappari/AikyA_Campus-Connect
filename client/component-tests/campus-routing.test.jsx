import { buildCampusGraph, findCampusRoute } from "../src/lib/campusRouting.js";
import { campusLayout, mappedPlaces } from "../src/lib/campusOsm.js";

const coords = (x, y) => [82.069 + x / (111194.9266 * Math.cos(17.09 * Math.PI / 180)), 17.09 + y / 111194.9266];
const place = (x, y) => { const [longitude, latitude] = coords(x, y); return { latitude, longitude }; };
const way = (id, points, tags = {}) => ({ type: "Feature", id: `way/${id}`, properties: { highway: "footway", ...tags }, geometry: { type: "LineString", coordinates: points.map(([x, y]) => coords(x, y)) } });
const graph = (...features) => buildCampusGraph({ type: "FeatureCollection", features });
const route = (g, from, to, options) => findCampusRoute(g, place(...from), place(...to), options);

test("A* follows a bending path rather than the direct origin/destination chord", () => {
  const g = graph(way(1, [[0,0],[0,100],[100,100]]));
  const result = route(g, [0,0], [100,100]);
  expect(result.status).toBe("ready");
  expect(result.coordinates).toHaveLength(3);
  expect(result.distanceMeters).toBe(200);
  expect(result.steps.some(step => step.direction === "right")).toBe(true);
});

test("shortest means distance, not the fewest nodes, and a dead end is not selected", () => {
  const g = graph(way(1, [[0,0],[0,100],[100,100],[100,0]]), way(2, [[0,0],[20,0],[40,0],[60,0],[80,0],[100,0]]), way(3, [[20,0],[20,-30]]));
  const result = route(g, [0,0], [100,0]);
  expect(result.distanceMeters).toBe(100);
  expect(result.sourceIds).toEqual(["way/2"]);
});

test("crossings, T junctions and collinear overlaps are split into usable nodes", () => {
  for (const link of [way(2, [[50,-50],[50,50]]), way(2, [[50,0],[50,50]]), way(2, [[25,0],[50,0],[50,50]])]) {
    const g = graph(way(1, [[0,0],[100,0]]), link);
    const result = route(g, [0,0], [50,50]);
    expect(result.status).toBe("ready");
    expect(result.distanceMeters).toBe(100);
    expect(result.coordinates.length).toBeGreaterThan(2);
  }
});

test("nearby disconnected roads and grade-separated crossings never get invented connectors", () => {
  const gap = graph(way(1, [[0,0],[50,0]]), way(2, [[52,0],[100,0]]));
  expect(route(gap, [0,0], [100,0]).code).toBe("disconnected");
  for (const tags of [{ layer: "1", bridge: "yes" }, { tunnel: "yes" }, { level: "1" }]) {
    const g = graph(way(1, [[0,0],[100,0]]), way(2, [[50,-50],[50,50]], tags));
    expect(route(g, [0,0], [50,50]).code).toBe("disconnected");
  }
});

test("start and end snap to the middle of an edge, with no detour to its endpoint", () => {
  const g = graph(way(1, [[0,0],[100,0]]));
  const first = route(g, [20,5], [70,-8]);
  expect(first.status).toBe("ready");
  expect(first.distanceMeters).toBe(50);
  expect(first.startOffsetMeters).toBe(5);
  expect(first.destinationOffsetMeters).toBe(8);
  expect(first.coordinates).toHaveLength(2);
  expect(route(g, [70,0], [20,0]).distanceMeters).toBe(50);
  expect(g.nodes.size).toBe(2); // Query-only nodes never mutate the shared graph.
  expect(g.edges).toHaveLength(1);
});

test("pedestrian one-way restrictions apply, while a vehicle one-way is not assumed to restrict walking", () => {
  for (const tags of [{ "oneway:foot": "yes" }, { "foot:backward": "no" }]) {
    const g = graph(way(1, [[0,0],[100,0]], tags));
    expect(route(g, [20,0], [70,0]).status).toBe("ready");
    expect(route(g, [70,0], [20,0]).code).toBe("disconnected");
  }
  const reverse = graph(way(1, [[0,0],[100,0]], { "oneway:foot": "-1" }));
  expect(route(reverse, [70,0], [20,0]).status).toBe("ready");
  expect(route(reverse, [20,0], [70,0]).code).toBe("disconnected");
  const vehicle = graph(way(1, [[0,0],[100,0]], { oneway: "yes" }));
  expect(route(vehicle, [70,0], [20,0]).status).toBe("ready");
});

test.each([{ foot: "no" }, { access: "private" }, { highway: "construction" }, { "foot:conditional": "yes @ (09:00-17:00)" }, { indoor: "yes" }, { highway: "motorway" }])("unusable links are excluded: %j", tags => {
  const g = graph(way(1, [[0,0],[100,0]], tags));
  expect(g.edges).toHaveLength(0);
});

test("specific pedestrian permission overrides general access and avoiding steps chooses the longer path", () => {
  expect(graph(way(1, [[0,0],[100,0]], { access: "private", foot: "yes" })).edges.length).toBeGreaterThan(0);
  const g = graph(way(1, [[0,0],[100,0]], { highway: "steps" }), way(2, [[0,0],[0,50],[100,50],[100,0]]));
  expect(route(g, [0,0], [100,0]).distanceMeters).toBe(100);
  expect(route(g, [0,0], [100,0], { avoidSteps: true }).distanceMeters).toBe(200);
});

test("building routes end near the exterior outline rather than extending through the building", () => {
  const building = { type: "Feature", id: "way/9", properties: { building: "yes" }, geometry: { type: "Polygon", coordinates: [[[20,10],[80,10],[80,190],[20,190],[20,10]].map(([x,y]) => coords(x,y))] } };
  const g = graph(way(1, [[0,0],[100,0]]), building);
  const result = findCampusRoute(g, place(0,0), { ...place(50,100), osmId: "way/9" });
  expect(result.status).toBe("ready");
  expect(result.destinationOffsetMeters).toBe(10);
  expect(result.destinationReference).toBe("building outline");
  expect(result.coordinates.every(([lat]) => Math.abs(lat - 17.09) < 1e-8)).toBe(true);
});

test("invalid coordinates, distant destinations, empty networks, and same-point routes are explicit", () => {
  const g = graph(way(1, [[0,0],[100,0]]));
  expect(findCampusRoute(g, { latitude: NaN, longitude: 82 }, place(0,0)).code).toBe("coordinates");
  expect(route(g, [0,0], [0,500]).code).toBe("destination_off_network");
  expect(route(g, [0,500], [0,0]).code).toBe("origin_off_network");
  expect(route(graph(), [0,0], [1,1]).code).toBe("network");
  const same = route(g, [50,0], [50,0]);
  expect(same.status).toBe("ready");
  expect(same.distanceMeters).toBe(0);
  expect(same.coordinates).toHaveLength(1);
});

test("the bundled campus produces actual multi-segment routes to both mapped canteens and Cotton Bhavan", () => {
  const g = buildCampusGraph(campusLayout);
  expect(g.nodes.size).toBeGreaterThan(100);
  const gate = { latitude: 17.0886, longitude: 82.069291 };
  for (const name of ["Ball Canteen", "pencil canteen", "Cotton Bhavan"]) {
    const destination = mappedPlaces.find(place => place.name === name);
    const result = findCampusRoute(g, gate, destination);
    expect(result.status).toBe("ready");
    expect(result.coordinates.length).toBeGreaterThan(3);
    expect(result.distanceMeters).toBeGreaterThan(100);
    expect(result.sourceIds.length).toBeGreaterThan(1);
  }
});

test("the mapped A–H hostel blocks are reachable from the main gate", () => {
  const graph = buildCampusGraph(campusLayout);
  const gate = { latitude: 17.0886, longitude: 82.069291 };
  for (const letter of "ABCDEFGH") {
    const destination = mappedPlaces.find(place => place.name.toLowerCase() === `${letter.toLowerCase()} block`);
    expect(destination.type).toBe("hostel");
    expect(findCampusRoute(graph, gate, destination).status).toBe("ready");
  }
});
