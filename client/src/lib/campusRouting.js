import { hasCoordinates } from "./campusInfo.js";

// Local metre projection keeps edge weights and the A* heuristic consistent.
const RADIANS = Math.PI / 180, EARTH = 6371000;
const WALKABLE = new Set(["footway", "path", "pedestrian", "living_street", "residential", "service", "unclassified", "track", "steps", "tertiary", "secondary", "primary", "road", "cycleway"]);
const ALLOW = new Set(["yes", "designated", "permissive", "official", "destination"]);
const BLOCK = new Set(["no", "private", "use_sidepath", "customers", "permit"]);
const EPSILON = 0.001;
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const subtract = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const coordinate = p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
const nodeKey = (p, level) => `${Math.round(p[0] * 100)}:${Math.round(p[1] * 100)}:${level}`;
const grade = tags => `${tags.layer || "0"}/${tags.level || "0"}/${tags.bridge && tags.bridge !== "no" ? "bridge" : tags.tunnel && tags.tunnel !== "no" ? "tunnel" : "ground"}`;

function pedestrian(tags) {
  if (!WALKABLE.has(tags.highway) || tags.area === "yes" || (tags.indoor && tags.indoor !== "no") || tags.construction || tags["foot:conditional"] || tags["access:conditional"]) return false;
  if (BLOCK.has(tags.foot) || (tags.foot && !ALLOW.has(tags.foot))) return false;
  if (!ALLOW.has(tags.foot) && (BLOCK.has(tags.access) || (tags.access && !ALLOW.has(tags.access)))) return false;
  return tags.highway !== "cycleway" || ALLOW.has(tags.foot);
}

function projectOnSegment(p, a, b) {
  const v = subtract(b, a), length2 = v[0] ** 2 + v[1] ** 2;
  const t = length2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * v[0] + (p[1] - a[1]) * v[1]) / length2)) : 0;
  const point = mix(a, b, t);
  return { t, point, distance: distance(p, point) };
}

function splitCrossing(a, b) {
  if (a.level !== b.level) return;
  const r = subtract(a.b, a.a), s = subtract(b.b, b.a), offset = subtract(b.a, a.a);
  const denominator = cross(r, s);
  if (Math.abs(denominator) > 1e-8) {
    const t = cross(offset, s) / denominator, u = cross(offset, r) / denominator;
    if (t >= -1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u <= 1 + 1e-9) {
      a.splits.push(Math.max(0, Math.min(1, t)));
      b.splits.push(Math.max(0, Math.min(1, u)));
    }
  } else {
    // Collinear overlaps and T junctions share nodes without bridging gaps.
    for (const p of [b.a, b.b]) { const snap = projectOnSegment(p, a.a, a.b); if (snap.distance < EPSILON) a.splits.push(snap.t); }
    for (const p of [a.a, a.b]) { const snap = projectOnSegment(p, b.a, b.b); if (snap.distance < EPSILON) b.splits.push(snap.t); }
  }
}

function adjacency(nodes, edges) {
  const result = new Map([...nodes.keys()].map(id => [id, []]));
  for (const edge of edges) {
    if (edge.forward) result.get(edge.a).push({ to: edge.b, edge });
    if (edge.backward) result.get(edge.b).push({ to: edge.a, edge });
  }
  return result;
}

export function buildCampusGraph(layout) {
  const features = (layout?.features || []).filter(f => f.geometry?.type === "LineString" && pedestrian(f.properties || {}));
  const reference = features.flatMap(f => f.geometry.coordinates).find(coordinate) || [82.069, 17.091];
  const scaleX = EARTH * RADIANS * Math.cos(reference[1] * RADIANS), scaleY = EARTH * RADIANS;
  const project = point => [(point.longitude - reference[0]) * scaleX, (point.latitude - reference[1]) * scaleY];
  const unproject = point => ({ longitude: point[0] / scaleX + reference[0], latitude: point[1] / scaleY + reference[1] });
  const nodes = new Map(), edges = [], segments = [];
  const outlines = new Map((layout?.features || []).filter(f => f.properties?.building && ["Polygon", "MultiPolygon"].includes(f.geometry?.type)).map(f => [f.id,
    (f.geometry.type === "Polygon" ? [f.geometry.coordinates[0]] : f.geometry.coordinates.map(p => p[0])).map(ring => ring.filter(coordinate).map(p => project({ longitude: p[0], latitude: p[1] }))) ]));
  const empty = reason => ({ nodes: new Map(), edges: [], adjacency: new Map(), outlines, project, unproject, reason });
  for (const feature of features) {
    const tags = feature.properties, coordinates = feature.geometry.coordinates;
    for (let i = 1; i < coordinates.length; i++) {
      if (!coordinate(coordinates[i - 1]) || !coordinate(coordinates[i])) continue;
      const a = project({ longitude: coordinates[i - 1][0], latitude: coordinates[i - 1][1] });
      const b = project({ longitude: coordinates[i][0], latitude: coordinates[i][1] });
      if (distance(a, b) < EPSILON) continue;
      segments.push({ a, b, level: grade(tags), splits: [0, 1], featureId: feature.id, tags,
        forward: tags["oneway:foot"] !== "-1" && tags["foot:forward"] !== "no",
        backward: !["yes", "1", "true"].includes(tags["oneway:foot"]) && tags["foot:backward"] !== "no" });
      if (segments.length > 4000) return empty("The path network is too large to route locally.");
    }
  }
  // Spatial buckets avoid comparing every segment in a large network.
  const buckets = new Map(), pairs = new Set();
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    const minX = Math.floor(Math.min(segment.a[0], segment.b[0]) / 40), maxX = Math.floor(Math.max(segment.a[0], segment.b[0]) / 40);
    const minY = Math.floor(Math.min(segment.a[1], segment.b[1]) / 40), maxY = Math.floor(Math.max(segment.a[1], segment.b[1]) / 40);
    if ((maxX - minX + 1) * (maxY - minY + 1) > 4096) return empty("The path geometry extends too far beyond campus.");
    for (let x = minX; x <= maxX; x++) for (let y = minY; y <= maxY; y++) {
      const key = `${x}:${y}`, neighbours = buckets.get(key) || [];
      for (const j of neighbours) {
        const pair = `${j}:${i}`;
        if (!pairs.has(pair)) { splitCrossing(segments[j], segment); pairs.add(pair); }
        if (pairs.size > 250000) return empty("The path network is too complex to route locally.");
      }
      neighbours.push(i);
      buckets.set(key, neighbours);
    }
  }
  for (const segment of segments) {
    const splits = [...new Set(segment.splits.map(t => Math.round(t * 1e10) / 1e10))].sort((a, b) => a - b);
    for (let i = 1; i < splits.length; i++) {
      const p = mix(segment.a, segment.b, splits[i - 1]), q = mix(segment.a, segment.b, splits[i]);
      const a = nodeKey(p, segment.level), b = nodeKey(q, segment.level);
      if (a === b || distance(p, q) < EPSILON) continue;
      if (!nodes.has(a)) nodes.set(a, p);
      if (!nodes.has(b)) nodes.set(b, q);
      edges.push({ a, b, length: distance(nodes.get(a), nodes.get(b)), level: segment.level, tags: segment.tags,
        featureId: segment.featureId, forward: segment.forward, backward: segment.backward });
    }
  }
  return { nodes, edges, adjacency: adjacency(nodes, edges), outlines, project, unproject };
}

class MinHeap {
  values = [];
  push(value) {
    const a = this.values; a.push(value);
    let i = a.length - 1;
    while (i > 0) { const parent = Math.floor((i - 1) / 2); if (a[parent].priority <= value.priority) break; a[i] = a[parent]; i = parent; }
    a[i] = value;
  }
  pop() {
    const a = this.values, first = a[0], last = a.pop();
    if (a.length) {
      let i = 0;
      while (2 * i + 1 < a.length) {
        let child = 2 * i + 1;
        if (child + 1 < a.length && a[child + 1].priority < a[child].priority) child++;
        if (a[child].priority >= last.priority) break;
        a[i] = a[child]; i = child;
      }
      a[i] = last;
    }
    return first;
  }
}

function shortestPath(nodes, links, start, finish) {
  const queue = new MinHeap(), costs = new Map([[start, 0]]), previous = new Map();
  queue.push({ id: start, cost: 0, priority: distance(nodes.get(start), nodes.get(finish)) });
  while (queue.values.length) {
    const current = queue.pop();
    if (current.cost !== costs.get(current.id)) continue;
    if (current.id === finish) {
      const ids = [finish], edges = [];
      let at = finish;
      while (at !== start) { const entry = previous.get(at); edges.unshift(entry.edge); ids.unshift(entry.from); at = entry.from; }
      return { ids, edges, length: current.cost };
    }
    for (const { to, edge } of links.get(current.id) || []) {
      const cost = current.cost + edge.length;
      if (cost >= (costs.get(to) ?? Infinity)) continue;
      costs.set(to, cost); previous.set(to, { from: current.id, edge });
      queue.push({ id: to, cost, priority: cost + distance(nodes.get(to), nodes.get(finish)) });
    }
  }
  return null;
}

const pathName = edge => edge.tags.name || (edge.tags.highway === "steps" ? "the steps" : ["path", "footway", "pedestrian"].includes(edge.tags.highway) ? "the campus path" : "the campus road");
function instructions(points, edges) {
  const steps = [];
  let current;
  for (let i = 0; i < edges.length; i++) {
    const outgoing = subtract(points[i + 1], points[i]);
    const incoming = i ? subtract(points[i], points[i - 1]) : outgoing;
    const angle = Math.atan2(cross(incoming, outgoing), incoming[0] * outgoing[0] + incoming[1] * outgoing[1]) / RADIANS;
    const turn = i > 0 && Math.abs(angle) >= 35 && (current?.distanceMeters || 0) >= 5;
    if (!current || turn || pathName(edges[i]) !== current.pathName) {
      const direction = turn ? Math.abs(angle) > 150 ? "uturn" : angle > 0 ? "left" : "right" : "straight";
      current = { direction, pathName: pathName(edges[i]), distanceMeters: 0,
        text: `${turn ? direction === "uturn" ? "Turn back onto" : `Turn ${direction} onto` : i === 0 ? "Start along" : "Continue on"} ${pathName(edges[i])}` };
      steps.push(current);
    }
    current.distanceMeters += edges[i].length;
  }
  return steps.map(step => ({ ...step, distanceMeters: Math.round(step.distanceMeters) }));
}

export function findCampusRoute(graph, origin, destination, { avoidSteps = false, maxSnapMeters = 80 } = {}) {
  const failure = (code, message) => ({ status: "unavailable", code, message, coordinates: [], steps: [] });
  if (!hasCoordinates(origin) || !hasCoordinates(destination)) return failure("coordinates", "Choose a starting point and a destination with a mapped location.");
  const edges = graph.edges.filter(edge => (edge.forward || edge.backward) && (!avoidSteps || (edge.tags.highway !== "steps" && edge.tags.wheelchair !== "no")));
  if (!edges.length) return failure("network", graph.reason || "No usable walking paths are mapped here.");
  const nearest = location => {
    const p = graph.project(location);
    const outline = graph.outlines?.get(location.mappedOsmId || location.osmId);
    let closest;
    for (const edge of edges) {
      const a = graph.nodes.get(edge.a), b = graph.nodes.get(edge.b);
      const candidates = outline ? [] : [projectOnSegment(p, a, b)];
      for (const ring of outline || []) for (let i = 1; i < ring.length; i++) {
        const c = ring[i - 1], d = ring[i];
        candidates.push(projectOnSegment(c, a, b), projectOnSegment(d, a, b));
        candidates.push({ t: 0, point: a, distance: projectOnSegment(a, c, d).distance }, { t: 1, point: b, distance: projectOnSegment(b, c, d).distance });
        const r = subtract(b, a), s = subtract(d, c), den = cross(r, s);
        if (Math.abs(den) > 1e-8) {
          const offset = subtract(c, a), t = cross(offset, s) / den, u = cross(offset, r) / den;
          if (t >= 0 && t <= 1 && u >= 0 && u <= 1) candidates.push({ t, point: mix(a, b, t), distance: 0 });
        }
      }
      for (const snap of candidates) if (!closest || snap.distance < closest.distance) closest = { ...snap, edge, reference: outline ? "building outline" : "map location" };
    }
    return closest;
  };
  const start = nearest(origin), finish = nearest(destination);
  if (start.distance > maxSnapMeters) return failure("origin_off_network", "Your starting point is too far from a mapped campus path. Choose a campus place or move closer to a mapped path.");
  if (finish.distance > maxSnapMeters) return failure("destination_off_network", "No mapped path is close enough to this destination. Its entrance or connecting path still needs mapping.");
  const nodes = new Map(graph.nodes), replacements = new Map();
  for (const snap of [start, finish]) {
    snap.id = snap.t < 1e-8 ? snap.edge.a : snap.t > 1 - 1e-8 ? snap.edge.b : nodeKey(snap.point, snap.edge.level);
    if (!nodes.has(snap.id)) nodes.set(snap.id, snap.point);
    const list = replacements.get(snap.edge) || [{ t: 0, id: snap.edge.a }, { t: 1, id: snap.edge.b }];
    list.push(snap); replacements.set(snap.edge, list);
  }
  const queryEdges = edges.filter(edge => !replacements.has(edge));
  for (const [edge, splits] of replacements) {
    splits.sort((a, b) => a.t - b.t);
    for (let i = 1; i < splits.length; i++) {
      const a = splits[i - 1].id, b = splits[i].id;
      if (a !== b) queryEdges.push({ ...edge, a, b, length: distance(nodes.get(a), nodes.get(b)) });
    }
  }
  const path = shortestPath(nodes, adjacency(nodes, queryEdges), start.id, finish.id);
  if (!path) return failure("disconnected", avoidSteps ? "No connected route was found with mapped steps excluded. Try allowing steps or choose another start." : "These paths are not connected in the map. Choose another starting point; a missing connection needs to be mapped.");
  const points = path.ids.map(id => nodes.get(id));
  return { status: "ready", coordinates: points.map(point => { const p = graph.unproject(point); return [p.latitude, p.longitude]; }),
    distanceMeters: Math.round(path.length), durationMinutes: path.length ? Math.max(1, Math.ceil(path.length / 75)) : 0,
    startOffsetMeters: Math.round(start.distance), destinationOffsetMeters: Math.round(finish.distance),
    destinationReference: finish.reference,
    steps: instructions(points, path.edges), sourceIds: [...new Set(path.edges.map(edge => edge.featureId))],
    start: graph.unproject(start.point), end: graph.unproject(finish.point) };
}
