const osmToGeoJSON = require("osmtogeojson");

const ENDPOINT = "https://overpass-api.de/api/interpreter";
const BBOX = [82.0648, 17.0875, 82.0738, 17.0938];
const QUERY = '[out:json][timeout:10];nwr[~"^(building|highway|amenity|leisure|tourism|shop)$"~"."](17.0875,82.0648,17.0938,82.0738);out body geom;';
const TAGS = new Set(["name", "name:en", "alt_name", "building", "highway", "amenity", "leisure", "sport", "tourism", "shop", "access", "foot", "wheelchair", "surface", "opening_hours", "layer", "level", "bridge", "tunnel", "indoor", "area", "construction", "oneway:foot", "foot:forward", "foot:backward", "foot:conditional", "access:conditional"]);
const CACHE_MS = 15 * 60 * 1000;
const RETRY_MS = 60 * 1000;
const MAX_BYTES = 5 * 1024 * 1024;

function convertCampusMap(raw, fetchedAt) {
  if (raw?.remark || raw?.error || !Array.isArray(raw?.elements) || raw.elements.length > 25000) throw new Error("Incomplete map response");
  const converted = osmToGeoJSON(raw, { flatProperties: false });
  const features = converted.features.filter(feature => {
    const tags = feature.properties.tags || {};
    return ["building", "highway", "amenity", "leisure", "tourism", "shop"].some(key => tags[key]);
  }).map(feature => {
    if (feature.properties.tainted || !["Point", "LineString", "Polygon", "MultiPolygon"].includes(feature.geometry?.type)) throw new Error("Incomplete map geometry");
    const check = coordinates => {
      if (!Array.isArray(coordinates) || !coordinates.length) throw new Error("Empty geometry");
      if (typeof coordinates[0] === "number") {
        const [lng, lat] = coordinates;
        // Ways intersecting the campus can extend beyond its bounding box.
        if (coordinates.length !== 2 || !Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lng) > 180 || Math.abs(lat) > 90) throw new Error("Invalid coordinates");
      } else coordinates.forEach(check);
    };
    check(feature.geometry.coordinates);
    return { type: "Feature", id: feature.id, geometry: feature.geometry,
      properties: Object.fromEntries(Object.entries(feature.properties.tags || {}).filter(([key, value]) => TAGS.has(key) && typeof value === "string")) };
  });
  if (!features.some(feature => feature.properties.building) || !features.some(feature => feature.properties.highway)) throw new Error("Campus buildings or roads missing");
  return { type: "FeatureCollection", bbox: BBOX, source: ENDPOINT, importedAt: fetchedAt,
    sourceUpdatedAt: raw.osm3s?.timestamp_osm_base || null,
    license: "ODbL-1.0", attribution: "© OpenStreetMap contributors", features };
}

async function readBoundedJSON(response) {
  if (Number(response.headers.get("content-length")) > MAX_BYTES) {
    await response.body?.cancel();
    throw new Error("Map response too large");
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error("Map response too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function createCampusMapService({ fetchImpl = global.fetch, now = Date.now, endpoint = process.env.CAMPUS_MAP_OVERPASS_URL || ENDPOINT } = {}) {
  const provider = new URL(endpoint);
  if (provider.protocol !== "https:" || provider.username || provider.password) throw new Error("CAMPUS_MAP_OVERPASS_URL must be an HTTPS URL without embedded credentials");
  let cached = null, nextAttempt = 0, pending = null, unavailable = false;
  const result = status => ({ layout: cached, status, checkedAt: cached?.importedAt || null,
    refreshAfterMs: Math.max(0, nextAttempt - now()),
    message: unavailable ? "Live map updates are unavailable. Showing the last downloaded layout." : null });
  return {
    async getLayout() {
      if (pending) return pending;
      if (now() < nextAttempt) return result(unavailable ? "stale" : "cached");
      pending = Promise.resolve().then(async () => {
        try {
          const response = await fetchImpl(provider.href, { method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "AIKYA-Campus-Connect/1.0" },
            body: new URLSearchParams({ data: QUERY }).toString(), signal: AbortSignal.timeout(12000), redirect: "error" });
          if (!response.ok) { await response.body?.cancel(); throw new Error("Map provider unavailable"); }
          const layout = convertCampusMap(await readBoundedJSON(response), new Date(now()).toISOString());
          // Custom provider URLs may contain API keys; never send them to browsers.
          layout.source = "https://www.openstreetmap.org";
          cached = layout;
          unavailable = false;
          nextAttempt = now() + CACHE_MS;
          return result("live");
        } catch {
          unavailable = true;
          nextAttempt = now() + RETRY_MS;
          return result("stale");
        } finally { pending = null; }
      });
      return pending;
    },
  };
}

module.exports = { createCampusMapService, convertCampusMap, CACHE_MS, RETRY_MS };
