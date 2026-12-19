import { useRef, useState } from "react";
import CampusMap from "../components/maps/CampusMap.jsx";
import AdityaUniversityMap from "../components/maps/AdityaUniversityMap.jsx";
import useMapFullscreen from "../lib/useMapFullscreen.js";
import { Map, ScanLine, Fullscreen, Minimize, MapPin } from "lucide-react";

const TABS = [
  { id: "live", label: "Campus Map", icon: Map },
  { id: "layout", label: "Illustrated Layout", icon: ScanLine },
];

export default function CampusMapPage() {
  const [tab, setTab] = useState("live");
  const mapStageRef = useRef(null);
  const fullscreen = useMapFullscreen(mapStageRef);

  return (
    <div className="campus-map-page">
      <header className="campus-page-heading">
        <div className="campus-page-title-row">
          <h1>Campus <span>Map</span></h1>
          <span className="campus-page-location"><MapPin size={12} /> ADITYA UNIVERSITY, Surampalem</span>
        </div>
        <div className="campus-page-actions">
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
          <button
            type="button"
            className="campus-fullscreen-btn"
            onClick={fullscreen.toggleFullscreen}
            aria-pressed={fullscreen.isFullscreen}
          >
            {fullscreen.isFullscreen ? <Minimize size={15} /> : <Fullscreen size={15} />}
            {fullscreen.isFullscreen ? "Exit full screen" : "Full screen"}
          </button>
        </div>
      </header>

      <div
        ref={mapStageRef}
        className={`campus-page-map${fullscreen.expanded ? " map-expanded" : ""}`}
        role={fullscreen.expanded ? "dialog" : undefined}
        aria-modal={fullscreen.expanded || undefined}
        aria-label={fullscreen.expanded ? "Campus map" : undefined}
      >
        {fullscreen.isFullscreen && (
          <button
            type="button"
            className="campus-fullscreen-exit"
            onClick={fullscreen.toggleFullscreen}
            aria-label="Exit full screen"
          >
            <Minimize size={15} /> Exit full screen
          </button>
        )}
        {tab === "live"   && <CampusMap mode="page" hideFullscreenBar externalFullscreen={fullscreen} />}
        {tab === "layout" && <AdityaUniversityMap />}
      </div>
    </div>
  );
}
