import { Fullscreen, Minimize } from "lucide-react";

export default function MapFullscreenBar({ title, fullscreen }) {
  return <div className="map-fullscreen-bar">
    <span>{title}</span>
    <button className="btn btn-soft" onClick={fullscreen.toggleFullscreen} aria-pressed={fullscreen.isFullscreen}>
      {fullscreen.isFullscreen ? <Minimize size={16} /> : <Fullscreen size={16} />}
      {fullscreen.isFullscreen ? "Exit full screen" : "Full screen"}
    </button>
  </div>;
}
