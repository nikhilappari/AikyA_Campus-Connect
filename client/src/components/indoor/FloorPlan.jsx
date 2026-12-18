import { useEffect, useRef, useState } from "react";
import { ArrowUpDown, DoorOpen, MapPin, Minus, Plus, Users, Briefcase, Accessibility, MoveUpRight } from "lucide-react";
import { PLAN_WIDTH, PLAN_HEIGHT, roomRoute } from "../../data/indoorBuildings.js";

const ICONS = { restroom: Users, stairs: MoveUpRight, lift: ArrowUpDown, hall: DoorOpen, club: Users, staff: Briefcase, bay: DoorOpen, open: Accessibility };
const position = (x, y) => ({ left: `${x / PLAN_WIDTH * 100}%`, top: `${y / PLAN_HEIGHT * 100}%` });

function RouteLine({ points }) {
  return <div className="indoor-route" aria-hidden="true">
    {points.slice(1).map(([x, y], index) => {
      const [previousX, previousY] = points[index];
      return <span key={index} className={`indoor-route-segment ${x === previousX ? "vertical" : "horizontal"}`} style={{
        ...position(Math.min(x, previousX), Math.min(y, previousY)),
        ...(x === previousX ? { height: `${Math.abs(y - previousY) / PLAN_HEIGHT * 100}%` } : { width: `${Math.abs(x - previousX) / PLAN_WIDTH * 100}%` }),
      }} />;
    })}
    {points.length > 1 && <span className="indoor-route-start" style={position(...points[0])} />}
    <span className="indoor-route-end" style={position(...points.at(-1))}><MapPin size={23} fill="currentColor" /></span>
  </div>;
}

export default function FloorPlan({ floor, selected, onSelect, route }) {
  const [zoom, setZoom] = useState(1);
  const scrollArea = useRef(null);
  useEffect(() => {
    if (selected?.floor.level !== floor.level) return;
    const scroll = scrollArea.current;
    const center = (selected.room.x + selected.room.width / 2) / PLAN_WIDTH;
    scroll.scrollLeft = center * scroll.scrollWidth - scroll.clientWidth / 2;
  }, [selected, floor.level, zoom]);
  const points = route && route.destination.floor.level === floor.level
    ? roomRoute(floor, route.destination.room, route.transport) : null;
  return <>
    <div className="indoor-plan-area">
      <div ref={scrollArea} className="indoor-plan-scroll" tabIndex={0} aria-label={`${floor.name} floor plan, scroll to explore`}>
        <div className="indoor-blueprint" style={{ width: `${zoom * 100}%`, minWidth: `${zoom * 540}px` }}>
          <div className="indoor-footprint" />
          <span className="indoor-wing-label left">LEFT WING</span><span className="indoor-wing-label right">RIGHT WING</span>
          <span className="indoor-corridor">COMMON CORRIDOR</span>
          {floor.rooms.map(room => {
            const Icon = ICONS[room.type];
            const active = selected?.floor.level === floor.level && selected.room.id === room.id;
            const start = route && route.transport === room.id && (route.origin === floor.level || route.destination.floor.level === floor.level);
            return <button type="button" key={room.id} className={`indoor-room room-${room.type}${active ? " selected" : ""}${start ? " route-origin" : ""}`}
              style={{ ...position(room.x, room.y), width: `${room.width / PLAN_WIDTH * 100}%`, height: `${room.height / PLAN_HEIGHT * 100}%` }}
              onClick={() => onSelect(floor, room)} aria-label={room.name} aria-pressed={active}>
              <Icon size={room.type === "stairs" || room.type === "lift" ? 20 : 18} strokeWidth={1.7} />
              <span>{room.type === "stairs" ? "Stairs" : room.name}</span>
              <i className={`indoor-door${room.via ? " side-door" : ""}`} aria-hidden="true" />
            </button>;
          })}
          {points && <RouteLine points={points} />}
        </div>
      </div>
      <div className="indoor-zoom" aria-label="Floor plan zoom">
        <button type="button" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(value => Math.max(1, value - .25))}><Minus size={16} /></button>
        <span>{ Math.round(zoom * 100) }%</span>
        <button type="button" aria-label="Zoom in" disabled={zoom >= 2} onClick={() => setZoom(value => Math.min(2, value + .25))}><Plus size={16} /></button>
      </div>
    </div>
    <div className="indoor-legend"><span><i className="legend-room" /> Room</span><span><i className="legend-facility" /> Facility</span><span><i className="legend-selected" /> Selected</span><span><i className="legend-route" /> Route</span></div>
  </>;
}
