import VisveswarayaModel from "./VisveswarayaModel.jsx";
import CottonBhavanModel from "./CottonBhavanModel.jsx";
import { useState } from "react";
import { RotateCcw, RotateCw } from "lucide-react";

function Facade({ floor, active, onSelect, side = false }) {
  return <button type="button" className={`model-face ${side ? "model-side" : "model-front"}${active ? " model-active" : ""}`}
    onClick={() => onSelect(floor.level)} aria-label={side ? undefined : `Show ${floor.name} on building`}
    aria-pressed={active} tabIndex={side ? -1 : 0} aria-hidden={side || undefined}>
    <span className="model-glass" />
    <span className="model-zigzag" />
    {!side && <><span className="model-core" /><span className="model-floor-label">{floor.label}</span></>}
  </button>;
}

export default function BuildingModel({ building, level, onSelect }) {
  const [angle, setAngle] = useState(-27);
  if (building.floors[0].layout === "courtyard") return <VisveswarayaModel building={building} level={level} onSelect={onSelect} />;
  if (building.id === "cotton-bhavan") return <CottonBhavanModel building={building} level={level} onSelect={onSelect} />;
  return <div className="building-model-wrap">
    <div className="building-stage" style={{ "--floors": building.floors.length }}>
      <div className="model-ground" />
      <div className="building-model" style={{ "--angle": `${angle}deg` }}>
        {[...building.floors].reverse().map((floor, index) => <div key={floor.level} className="model-storey" style={{ "--storey": index }}>
          <Facade floor={floor} active={floor.level === level} onSelect={onSelect} />
          <Facade floor={floor} active={floor.level === level} onSelect={onSelect} side />
          <div className={`model-slab${floor.level === level ? " model-active" : ""}`} />
        </div>)}
        <div className="model-roof"><span /></div>
      </div>
    </div>
    <div className="model-toolbar">
      <button type="button" aria-label="Rotate building left" title="Rotate left" onClick={() => setAngle(value => Math.max(-53, value - 13))} disabled={angle <= -53}><RotateCcw size={16} /></button>
      <span>Select a floor on the building</span>
      <button type="button" aria-label="Rotate building right" title="Rotate right" onClick={() => setAngle(value => Math.min(-1, value + 13))} disabled={angle >= -1}><RotateCw size={16} /></button>
    </div>
  </div>;
}
