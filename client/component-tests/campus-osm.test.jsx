import { campusLayout, mappedPlaces, featureToPlace, resolveMapPlaces, rankMapMatches } from "../src/lib/campusOsm.js";

test("published layout retains courtyard holes and valid geographic coordinates", () => {
  for (const id of ["relation/23053826", "relation/23053827"]) {
    const building = campusLayout.features.find(feature => feature.id === id);
    expect(building.geometry.type).toBe("MultiPolygon");
    expect(building.geometry.coordinates[0]).toHaveLength(2);
    for (const ring of building.geometry.coordinates[0]) expect(ring[0]).toEqual(ring.at(-1));
  }
  expect(new Set(mappedPlaces.map(p => p._id)).size).toBe(mappedPlaces.length);
  for (const place of mappedPlaces) {
    expect(place.latitude).toBeGreaterThan(17.08);
    expect(place.latitude).toBeLessThan(17.10);
    expect(place.longitude).toBeGreaterThan(82.06);
    expect(place.longitude).toBeLessThan(82.08);
  }
});

test("unique building names use OSM geometry while retaining directory IDs and details", () => {
  const original = { _id: "directory-ramanujan", type: "block", name: "Ramanujan Bhavan", latitude: 17.0898, longitude: 82.067, floor: "4th Floor" };
  const places = resolveMapPlaces([original]);
  const result = places.find(place => place._id === original._id);
  const source = mappedPlaces.find(place => place.name === original.name);
  expect(result.latitude).toBe(source.latitude);
  expect(result.longitude).toBe(source.longitude);
  expect(result.mappedOsmId).toBe(source.osmId);
  expect(result.floor).toBe("4th Floor");
  expect(places.filter(place => place.name === original.name)).toHaveLength(1);
  expect(original.latitude).toBe(17.0898);
});

test("unmatched or ambiguous names never position an unverified directory record", () => {
  const unmapped = { _id: "unknown", name: "Different Building", latitude: 17.09, longitude: 82.067 };
  expect(resolveMapPlaces([unmapped])[0].latitude).toBeNull();
  const source = mappedPlaces.find(place => place.name === "Ramanujan Bhavan");
  const ambiguous = { ...unmapped, name: source.name };
  const duplicate = { ...source, _id: "osm:way/duplicate", osmId: "way/duplicate" };
  expect(resolveMapPlaces([ambiguous], [source, duplicate])[0].latitude).toBeNull();
  expect(resolveMapPlaces([{ ...unmapped, coordinateVerification: { status: "verified", source: "Synthetic survey", verifiedAt: "2020-01-01" } }])[0].latitude).toBe(17.09);
});

test("name matches rank before incidental references to the building", () => {
  const building = mappedPlaces.find(place => place.name === "Ramanujan Bhavan");
  const office = { _id: "office", name: "Training Centre", description: "Ramanujan Bhavan", latitude: null, longitude: null };
  expect(rankMapMatches([office, building], "Ramanujan")[0]).toBe(building);
});

test("mapped places preserve source names without inventing opening status or entrances", () => {
  const feature = { id: "node/1", properties: { name: "<b>Example canteen</b>", amenity: "food_court" }, geometry: { type: "Point", coordinates: [82.069, 17.091] } };
  const place = featureToPlace(feature);
  expect(place.name).toBe("<b>Example canteen</b>");
  expect(place.type).toBe("shop");
  expect(place.latitude).toBe(17.091);
  expect(place.longitude).toBe(82.069);
  expect(place.isOpenNow).toBeUndefined();
  expect(place.coordinateVerification).toBeUndefined();
});
