// Schematic coordinates on a 1000 × 440 floor plan. Each room has a doorway
// and, where necessary, a waypoint leading to the shared front corridor.
const room = (id, name, type, x, width, options = {}) => ({
  id, name, type, x, y: 30, width, height: 290,
  door: [x + width / 2, 320], ...options,
});

const centralRooms = [
  room("stairs", "Staircase", "stairs", 430, 78),
  room("lift", "Lift", "lift", 508, 62),
];

const restrooms = [
  room("girls", "Girls restroom", "restroom", 20, 100),
  room("boys", "Boys restroom", "restroom", 120, 115),
];

const floor = (level, description, rooms) => ({
  level, label: level === 0 ? "G" : `L${level}`,
  name: level === 0 ? "Ground floor" : `Level ${level}`,
  description, rooms: [...rooms, ...centralRooms],
});

const hallFloor = (level) => floor(level, "Halls & facilities", [
  ...restrooms,
  room(`hall-${level}-2`, `Hall ${level}.2`, "hall", 235, 195),
  room(`hall-${level}-1`, `Hall ${level}.1`, "hall", 570, 410),
]);

export const indoorBuildings = [{
  id: "dott",
  name: "DOTT",
  mapPlaceIds: ["node/12251987850"],
  campus: "Aditya · Surampalem",
  floors: [
    floor(0, "Open areas & facilities", [
      room("boys", "Boys restroom", "restroom", 20, 130, { height: 145, door: [150, 102], via: [178, 102] }),
      room("girls", "Girls restroom", "restroom", 20, 130, { y: 175, height: 145, door: [150, 247], via: [178, 247] }),
      room("open-left", "Left open area", "open", 205, 225),
      room("open-right", "Right open area", "open", 570, 410),
    ]),
    floor(1, "Entrepreneurship development", [
      room("edc", "EDC Club", "club", 20, 410),
      room("edc-2", "EDC Club 2", "club", 570, 410),
    ]),
    hallFloor(2),
    floor(3, "Staff room & bays", [
      ...restrooms,
      room("staff", "Staff room", "staff", 235, 195),
      ...Array.from({ length: 5 }, (_, i) => room(`bay-${i + 1}`, `Bay ${i + 1}`, "bay", 570 + i * 82, 82)),
    ]),
    hallFloor(4),
    hallFloor(5),
  ],
}];

export const PLAN_WIDTH = 1000;
export const PLAN_HEIGHT = 440;
export const CORRIDOR_Y = 373;

// All directions use the shared hall corridor, entering rooms only at doors.
export function roomRoute(floor, destination, transport) {
  const start = floor.rooms.find(item => item.id === transport).door;
  const end = destination.door;
  if (destination.id === transport) return [start];
  const approach = destination.via || end;
  return [start, [start[0], CORRIDOR_Y], [approach[0], CORRIDOR_Y],
    ...(destination.via ? [approach] : []), end];
}

export function searchableRooms(building, query) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return building.floors.flatMap(floor => floor.rooms.filter(room => {
    const text = `${room.name} ${floor.name} ${floor.label} ${floor.level === 0 ? "ground" : `${floor.level} floor`}`.toLowerCase();
    return words.every(word => text.includes(word));
  }).map(room => ({ floor, room })));
}

export function indoorMapPath(place) {
  const ids = [place._id, place.osmId, place.mappedOsmId, place.id];
  const model = indoorBuildings.find(building => building.mapPlaceIds.some(id => ids.includes(id)));
  return model ? `/map/indoor/${model.id}` : null;
}
