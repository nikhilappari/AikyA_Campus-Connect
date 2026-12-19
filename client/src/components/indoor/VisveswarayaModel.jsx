import { useState } from "react";
import { RotateCcw, RotateCw } from "lucide-react";

function Storey({ floor, selected, onSelect }) {
  const active = selected === floor.level;
  return <div className="vis-model-storey" style={{ "--level": floor.level }}>
    {["front", "back", "left", "right"].map(side => {
      const facade = `vis-facade vis-${side}${active ? " is-selected" : ""}`;
      const content = <><span className="vis-windows" />{side === "front" && <span className="vis-floor-label">{floor.label}</span>}</>;
      return <button key={side} type="button" className={facade}
        aria-label={`Show ${floor.name} on building`} aria-pressed={!!active} tabIndex={side === "front" ? 0 : -1}
        aria-hidden={side !== "front" || undefined} onClick={() => onSelect(floor.level)}>{content}</button>;
    })}
  </div>;
}

export default function VisveswarayaModel({ building, level, onSelect }) {
  const [angle, setAngle] = useState(-18);
  return <div className="building-model-wrap">
    <div className="vis-model-stage" aria-label={`${building.name} architectural model`}>
      <div className="vis-model-scene" style={{ "--turn": `${angle}deg`, "--storeys": building.floors.length }}>
        <div className={`vis-model-ground${building.type === "hostel" ? " hostel-model-ground" : ""}`}><span /><i /><i /><i /><i /></div>
        {building.floors.map(floor => <Storey key={floor.level}
          floor={floor} selected={level} onSelect={onSelect} />)}
        <div className="vis-roof" aria-hidden="true">
          {["front", "back", "left", "right"].map(side => <div key={side} className={`vis-roof-wing roof-${side}`}><span /></div>)}
        </div>
      </div>
    </div>
    <div className="model-toolbar">
      <button type="button" aria-label="Rotate building left" onClick={() => setAngle(value => Math.max(-54, value - 12))} disabled={angle <= -54}><RotateCcw size={16} /></button>
      <span>Select a mapped floor</span>
      <button type="button" aria-label="Rotate building right" onClick={() => setAngle(value => Math.min(54, value + 12))} disabled={angle >= 54}><RotateCw size={16} /></button>
    </div>
  </div>;
}
