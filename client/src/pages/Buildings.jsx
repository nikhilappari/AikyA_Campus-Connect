import { useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Building2, ChevronRight, Layers, MapPin, Navigation, Search, X, Info } from "lucide-react";
import BuildingModel from "../components/indoor/BuildingModel.jsx";
import FloorPlan from "../components/indoor/FloorPlan.jsx";
import { indoorBuildings, searchableRooms } from "../data/indoorBuildings.js";
import "../components/indoor/indoor.css";

function RoomSearch({ building, onSelect }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const results = query.trim() ? searchableRooms(building, query) : [];
  return <div className="indoor-search" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }} onKeyDown={event => { if (event.key === "Escape") setOpen(false); }}>
    <div className="indoor-search-field"><Search size={19} /><input aria-label="Search rooms and facilities" placeholder="Search rooms and facilities…" value={query} onChange={event => { setQuery(event.target.value); setOpen(true); }} onFocus={() => setOpen(true)} />
      {query && <button type="button" aria-label="Clear room search" onClick={() => { setQuery(""); setOpen(false); }}><X size={16} /></button>}</div>
    {open && query.trim() && <div className="indoor-search-results" aria-label="Room search results">
      {results.length ? results.map(({ floor, room }) => <button type="button" key={`${floor.level}-${room.id}`} onClick={() => { onSelect(floor, room); setQuery(""); setOpen(false); }}><MapPin size={17} /><span>{room.name}<small>{floor.name}</small></span><ChevronRight size={15} /></button>) : <p>No matching rooms. Try a room name or floor.</p>}
    </div>}
  </div>;
}

function Directions({ building, route, level, onFloor, onStop }) {
  const target = route.destination.floor;
  const destination = route.destination.room;
  const origin = building.floors.find(floor => floor.level === route.origin);
  const start = target.rooms.find(room => room.id === route.transport);
  const transport = start.name.toLowerCase();
  const source = route.startRoom ? origin.rooms.find(room => room.id === route.startRoom) : start;
  const alreadyThere = destination.id === route.transport;
  const side = destination.door[0] < start.door[0] ? "left" : "right";
  return <section className="indoor-directions" aria-label="Indoor directions" aria-live="polite">
    <div className="indoor-directions-head"><div><Navigation size={18} /><strong>Directions to {destination.name}</strong></div><button type="button" onClick={onStop}>End route <X size={15} /></button></div>
    <ol>
      <li>Start at the {source.name.toLowerCase()} on {origin.name.toLowerCase()}.</li>
      {origin.level !== target.level && route.startRoom && source.id !== route.transport && <li>Follow the corridor to the {transport}.</li>}
      {origin.level !== target.level && <li>Take the {transport} {target.level > origin.level ? "up" : "down"} to {target.name.toLowerCase()}.</li>}
      {!alreadyThere && target.layout === "u-shaped" && <li>{destination.passage?.[0] === start.passage[0] ? "Follow this wing’s passage" : "Follow the passage to the cross-corridor" + (destination.passage ? ", then continue into the opposite wing" : "")} to {destination.name}.</li>}
      {!alreadyThere && target.layout === "courtyard" && <li>Follow the highlighted corridor around the courtyard to {destination.name}.</li>}
      {!alreadyThere && target.layout !== "u-shaped" && target.layout !== "courtyard" && <li>Enter the common corridor and head {side} toward {destination.name}. {destination.via && "Turn into the restroom passage."}</li>}
      <li>{alreadyThere ? `You are at ${destination.name}.` : `Arrive at the marked doorway for ${destination.name}.`}</li>
    </ol>
    {route.startRoom && origin.level !== target.level && level !== origin.level && <button type="button" className="indoor-text-button" onClick={() => onFloor(origin.level)}>View starting floor <ArrowRight size={15} /></button>}
    {level !== target.level && <button type="button" className="indoor-text-button" onClick={() => onFloor(target.level)}>View destination floor <ArrowRight size={15} /></button>}
  </section>;
}

function BuildingExplorer({ building }) {
  const [level, setLevel] = useState(0);
  const [selected, setSelected] = useState(null);
  const [origin, setOrigin] = useState(0);
  const hostel = building.type === "hostel";
  const sameFloor = building.floors[0].layout === "courtyard" && !hostel;
  const connections = hostel ? building.floors.find(floor => floor.level === origin).rooms
    : sameFloor ? (selected?.floor || building.floors[0]).rooms
    : building.floors[0].rooms.filter(room => ["stairs", "lift"].includes(room.type));
  const [transport, setTransport] = useState(sameFloor || hostel ? "main-gate" : connections[0].id);
  const startId = connections.some(room => room.id === transport) ? transport : connections[0].id;
  const [route, setRoute] = useState(null);
  const floor = building.floors.find(floor => floor.level === level);
  const selectFloor = (nextLevel) => {
    setLevel(nextLevel);
    if (!route) setSelected(null);
  };
  const selectRoom = (nextFloor, room) => {
    setSelected({ floor: nextFloor, room });
    setLevel(nextFloor.level);
    setRoute(null);
  };
  const startRoute = () => {
    setRoute({
      origin: sameFloor ? selected.floor.level : origin,
      transport: hostel && origin !== selected.floor.level ? "stairs" : startId,
      ...(hostel ? { startRoom: startId } : {}),
      destination: selected,
    });
    setLevel(selected.floor.level);
  };
  return <>
    <div className="indoor-tools"><RoomSearch building={building} onSelect={selectRoom} /><span className="indoor-availability"><span /> Indoor map available</span></div>
    <div className="indoor-explorer-grid">
      <section className="indoor-model-panel" aria-label="Building floors">
        <div className="indoor-panel-heading"><div><span className="indoor-kicker"><Building2 size={14} /> Building explorer</span><h2>{building.name}</h2><p>Ground + {building.floors.length - 1} floors</p></div><Layers size={23} /></div>
        <BuildingModel building={building} level={level} onSelect={selectFloor} />
        <div className="indoor-model-selected"><span className="indoor-level-chip">{floor.label}</span><div><strong>{floor.name}</strong><small>{floor.description}</small></div></div>
      </section>
      <section className="indoor-map-panel" aria-label="Interactive floor map">
        <div className="indoor-map-heading"><div><h2>{floor.name}</h2><p>{floor.description}</p></div>
          <div className="indoor-floor-tabs" aria-label="Select floor">{building.floors.map(item => <button type="button" key={item.level} aria-label={`View ${item.name}`} aria-pressed={item.level === level} onClick={() => selectFloor(item.level)}>{item.label}</button>)}</div>
        </div>
        <FloorPlan floor={floor} selected={selected} onSelect={selectRoom} route={route} />
        <div className="indoor-destination" aria-live="polite">
          <div className="indoor-destination-icon"><MapPin size={24} /></div>
          <div className="indoor-destination-name"><strong>{selected ? selected.room.name : "Choose a destination"}</strong><small>{selected ? `${selected.floor.name} · ${building.name}` : "Select a room on the map or search above."}</small></div>
          {selected && <button type="button" className="indoor-clear" aria-label="Clear destination" onClick={() => { setSelected(null); setRoute(null); }}><X size={18} /></button>}
        </div>
        {selected && <div className="indoor-route-controls">
          {!sameFloor && <label>Starting floor<select value={origin} onChange={event => { setOrigin(Number(event.target.value)); if (hostel) setTransport(event.target.value === "0" ? "main-gate" : "stairs"); setRoute(null); }}>{building.floors.map(item => <option value={item.level} key={item.level}>{item.name}</option>)}</select></label>}
          <label>Start at<select value={startId} onChange={event => { setTransport(event.target.value); setRoute(null); }}>{connections.map(room => <option value={room.id} key={room.id}>{room.id === "stairs" && !hostel ? "Central staircase" : room.name}</option>)}</select></label>
          <button className="indoor-primary" type="button" onClick={startRoute}><Navigation size={17} /> {route ? "Show route" : "Start navigation"} <ArrowRight size={17} /></button>
        </div>}
        {sameFloor && selected && <p className="indoor-note"><Info size={16} /> Routes start on {selected.floor.name.toLowerCase()}. Stair and lift locations are pending confirmation.</p>}
        {route && <Directions building={building} route={route} level={level} onFloor={setLevel} onStop={() => setRoute(null)} />}
      </section>
    </div>
    <p className="indoor-note"><Info size={16} /> Schematic floor plans based on the supplied layout. Door positions and dimensions are approximate. Directions use your selected starting point.</p>
  </>;
}

export default function Buildings() {
  const { buildingId = "dott" } = useParams();
  const building = indoorBuildings.find(item => item.id === buildingId);
  if (!building) return <Navigate to="/map" replace />;
  return <div className="indoor-page">
    <nav className="indoor-map-links" aria-label="Campus navigation">
      <Link className="indoor-back" to="/map"><ArrowLeft size={15} /> Campus map</Link>
      <Link className="indoor-back" to={`/map?route=${encodeURIComponent('osm:' + building.mapPlaceIds[0])}`}><Navigation size={15} /> Walking directions to {building.name}</Link>
    </nav>
    <header className="indoor-page-heading"><div><span className="indoor-kicker"><MapPin size={14} /> {building.campus}</span><h1>Explore every floor</h1><p>Find your classroom, hall or facility with AIKYA Spaces.</p></div>
    </header>
    <BuildingExplorer key={building.id} building={building} />
  </div>;
}
