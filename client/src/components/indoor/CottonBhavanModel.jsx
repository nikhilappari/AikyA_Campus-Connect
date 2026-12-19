import { useState } from "react";
import { Camera, Box, RotateCcw, RotateCw } from "lucide-react";
import courtyardPhoto from "../../assets/cotton-bhavan-courtyard.png";

function Balcony({ floor, active, onSelect, main }) {
  const content = <><span className="cotton-openings" /><span className="cotton-columns" />
    {floor.level > 0 && <span className="cotton-balustrade" />}
    {main && <span className="cotton-level">{floor.label}</span>}</>;
  const className = `cotton-balcony${active ? " is-selected" : ""}`;
  return <button className={className} type="button" onClick={() => onSelect(floor.level)}
    aria-label={`Show ${floor.name} on building`} aria-pressed={active}
    tabIndex={main ? 0 : -1} aria-hidden={!main || undefined}>{content}</button>;
}

export default function CottonBhavanModel({ building, level, onSelect }) {
  const [angle, setAngle] = useState(0);
  const [photo, setPhoto] = useState(false);
  const floors = [...building.floors].reverse();
  return <div className="building-model-wrap">
    <div className="cotton-stage" aria-label="Cotton Bhavan courtyard">
      {photo ? <img className="cotton-photo" src={courtyardPhoto} alt="Cotton Bhavan’s white balcony wings around a garden and central walkway" /> :
        <div className="cotton-model" style={{ "--turn": `${angle}deg` }}>
          <div className="cotton-garden"><span /></div>
          {["back", "left", "right"].map(wall => <div key={wall} className={`cotton-wall cotton-${wall}`}>
            <div className="cotton-parapet" />
            {floors.map(floor => <Balcony key={floor.level} floor={floor}
              active={floor.level === level} main={wall === "back"} onSelect={onSelect} />)}
          </div>)}
        </div>}
    </div>
    <div className="model-toolbar">
      <button type="button" aria-label="Rotate building left" disabled={photo || angle <= -24} onClick={() => setAngle(angle - 8)}><RotateCcw size={16} /></button>
      <button type="button" onClick={() => setPhoto(!photo)}>{photo ? <Box size={15} /> : <Camera size={15} />}{photo ? "Building model" : "Courtyard photo"}</button>
      <button type="button" aria-label="Rotate building right" disabled={photo || angle >= 24} onClick={() => setAngle(angle + 8)}><RotateCw size={16} /></button>
    </div>
  </div>;
}
