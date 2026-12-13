import { useState } from "react";
import CampusMap from "../components/maps/CampusMap.jsx";
import AdityaUniversityMap from "../components/maps/AdityaUniversityMap.jsx";
import { Map, MapPinned, ScanLine, ArrowUpRight } from "lucide-react";

const TABS = [
  { id: "live", label: "Campus Map", icon: Map },
  { id: "layout", label: "Illustrated Layout", icon: ScanLine },
];

export default function CampusMapPage() {
  const [tab, setTab] = useState("live");

  return (
    <div className="campus-map-page">
      <header className="campus-page-heading">
        <div>
          <span className="campus-page-eyebrow"><MapPinned size={14} /> ADITYA · SURAMPALEM</span>
          <h1>Campus, <span>unfolded.</span></h1>
          <p>{tab === "live" ? "Find your next class, your favourite bite, or a new corner of campus." : "An illustrated campus overview. Building positions are approximate."}</p>
        </div>
        <div className="campus-view-tabs" role="tablist" aria-label="Map views">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                className={`campus-view-tab${tab === t.id ? " active" : ""}`}
                onClick={() => setTab(t.id)}
              >
                <t.icon size={16} />{t.label}
              </button>
            ))}
        </div>
      </header>

      <div className="campus-page-map">
        {tab === "live"   && <CampusMap mode="page" />}
        {tab === "layout" && <AdityaUniversityMap />}
      </div>
      <footer className="campus-page-footer"><span>A little exploring. A lot to discover.</span><a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Suggest a map correction <ArrowUpRight size={13} /></a></footer>
    </div>
  );
}
