import { useEffect, useState } from "react";
import { X, Minus, LocateFixed, Accessibility, ExternalLink, Footprints, Route, ArrowUp, CornerUpLeft, CornerUpRight, RotateCcw, Flag, Focus, Network, Volume2, VolumeX, Copy, Check, ChevronLeft, ChevronRight } from "lucide-react";
import { hasCoordinates, isVerified } from "../../lib/campusInfo.js";
import { Link } from "react-router-dom";
import { indoorMapPath } from "../../data/indoorBuildings.js";
import { useGeolocation } from "../../lib/useGeolocation.js";

export default function DirectionsPanel({ target, origin: originProp, onLocate, onClose, route,
  startId = "gate", startPlaces = [], onStartChange, routeOrigin,
  avoidSteps = false, onAvoidStepsChange, showNodes = false, onToggleNodes,
  onFitRoute, onRequestLocation, locating, locationError, onMinimize, usingGateFallback = false }) {
  const [accessible, setAccessible] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [voiceOn, setVoiceOn] = useState(false);
  const [copied, setCopied] = useState(false);
  const geo = useGeolocation();
  useEffect(() => { if (geo.location || geo.error) onLocate?.(geo.location); }, [geo.location, geo.error, onLocate]);
  useEffect(() => { setActiveStep(0); }, [target?._id, startId, route?.distanceMeters]);
  const origin = originProp || geo.location;
  const indoorPath = indoorMapPath(target);
  const ready = route?.status === "ready";
  const start = routeOrigin || origin;
  const mapsHref = hasCoordinates(target) ? `https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=${hasCoordinates(start) ? `${start.latitude},${start.longitude}` : ""};${target.latitude},${target.longitude}` : null;
  const turnIcon = { left: CornerUpLeft, right: CornerUpRight, uturn: RotateCcw, straight: ArrowUp };
  const totalSteps = ready ? (route.steps?.length || 0) + 1 : 0;

  function speakText(text) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.0;
    window.speechSynthesis.speak(utter);
  }

  function selectStep(idx) {
    setActiveStep(idx);
    if (!voiceOn || !ready) return;
    if (idx < route.steps.length) {
      const s = route.steps[idx];
      speakText(`${s.text}, for ${s.distanceMeters} meters`);
    } else {
      speakText(`Arrive near ${target.name}`);
    }
  }

  function toggleVoice() {
    const next = !voiceOn;
    setVoiceOn(next);
    if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    } else if (next && ready) {
      const first = route.steps[activeStep];
      speakText(first ? `${first.text}, for ${first.distanceMeters} meters` : `Arrive near ${target.name}`);
    }
  }

  async function copyRouteSummary() {
    if (!ready || typeof navigator === "undefined" || !navigator.clipboard) return;
    const lines = [
      `Route to ${target.name} (~${route.durationMinutes || 1} min, ${route.distanceMeters} m):`,
      ...route.steps.map((s, i) => `${i + 1}. ${s.text} (${s.distanceMeters} m)`),
      `${route.steps.length + 1}. Reach ${target.name}`,
    ].join("\n");
    await navigator.clipboard.writeText(lines).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return <div className="map-detail directions-detail" role="region" aria-label={`Directions to ${target.name}`}>
    <button className="icon-btn map-detail-close" onClick={onClose} aria-label="Close directions"><X size={16} /></button>
    {onMinimize && <button className="icon-btn campus-directions-minimize" onClick={onMinimize} aria-label="Minimize directions" title="Minimize directions"><Minus size={16} /></button>}
    <div className="map-detail-head">
      <div className="campus-route-kicker"><Footprints size={15} /> ON FOOT</div>
      <h2>{target.name}</h2>
      <p className="muted">{target.mappedOsmId || target.osmId ? "Follow mapped campus roads and footpaths." : !hasCoordinates(target) ? "A map location has not been confirmed for this entry." : `Destination coordinates ${isVerified(target.coordinateVerification) ? "verified" : "unverified"}.`}</p>
      {ready && <div className="campus-route-summary" aria-label="Walking route summary">
        <div><strong>{route.durationMinutes ? `~${route.durationMinutes} min` : "Nearby"}</strong><span>Estimated walking time</span></div>
        <div><strong>{route.distanceMeters >= 1000 ? `${(route.distanceMeters / 1000).toFixed(1)} km` : `${route.distanceMeters} m`}</strong><span>On mapped paths</span></div>
      </div>}
    </div>
    <div className="map-detail-body">
      <div className="campus-route-endpoints">
        <div><span className="route-letter">A</span><label>Starting point{onStartChange ? <select aria-label="Starting point" value={startId} onChange={e => onStartChange(e.target.value)}>
          <option value="gate">Main gate reference</option><option value="gps">Your location (automatic)</option>
          <optgroup label="Mapped campus places">{startPlaces.map(place => <option key={place._id} value={String(place._id)}>{place.name}</option>)}</optgroup>
        </select> : <strong>{start?.name || "Main gate reference"}</strong>}</label></div>
        <div><span className="route-letter destination">B</span><div><small>Destination</small><strong>{target.name}</strong></div></div>
      </div>
      <button className="btn btn-soft" onClick={onRequestLocation || geo.locate} disabled={locating ?? geo.locating}><LocateFixed size={14} /> {(locating ?? geo.locating) ? "Locating…" : "Use my location"}</button>
      {(locationError || geo.error) && <p role="alert">{locationError || geo.error}</p>}
      {origin && <p className="muted" role="status">GPS accuracy: {origin.accuracy == null ? "unknown" : `±${Math.round(origin.accuracy)} m`}{origin.accuracy > 50 ? ". Low precision; not suitable for room-level positioning." : ". Outdoor estimate only."}</p>}
      {usingGateFallback && <p className="muted" role="status">{locating ? "Detecting your location. Showing a route from the main gate in the meantime." : "Your location is unavailable. Showing a route from the main gate until GPS is available."}</p>}
      {startId === "gate" && <p className="muted">Starting from the existing main-gate reference; its exact position is unverified.</p>}
      <div className="campus-route-options">
        {onAvoidStepsChange && <label><input type="checkbox" checked={avoidSteps} onChange={e => onAvoidStepsChange(e.target.checked)} /> Avoid mapped steps</label>}
        {onToggleNodes && <label><input type="checkbox" checked={showNodes} onChange={e => onToggleNodes(e.target.checked)} /><Network size={13} /> Show path nodes</label>}
      </div>
      {ready ? <>
        <div className="campus-route-steps-heading">
          <h3>Your walking route</h3>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <button type="button" className="icon-btn" onClick={toggleVoice} aria-label={voiceOn ? "Mute voice guidance" : "Voice guidance"} title={voiceOn ? "Mute voice guidance" : "Voice guidance"}>
              {voiceOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
            </button>
            <button type="button" className="icon-btn" onClick={copyRouteSummary} aria-label="Copy route steps" title="Copy route steps">
              {copied ? <Check size={15} /> : <Copy size={15} />}
            </button>
            <button className="icon-btn" onClick={onFitRoute} aria-label="Show whole route" title="Show whole route"><Focus size={16} /></button>
          </div>
        </div>
        {totalSteps > 1 && (
          <div className="campus-step-nav">
            <button type="button" className="btn btn-soft" disabled={activeStep <= 0} onClick={() => selectStep(activeStep - 1)} aria-label="Previous step">
              <ChevronLeft size={14} /> Prev
            </button>
            <span className="muted" style={{ fontSize: 11 }}>Step {activeStep + 1} of {totalSteps}</span>
            <button type="button" className="btn btn-soft" disabled={activeStep >= totalSteps - 1} onClick={() => selectStep(activeStep + 1)} aria-label="Next step">
              Next <ChevronRight size={14} />
            </button>
          </div>
        )}
        <ol className="campus-route-steps">{route.steps.map((step, index) => {
          const Icon = turnIcon[step.direction] || ArrowUp;
          return <li key={index} className={activeStep === index ? "active-step" : ""} onClick={() => selectStep(index)}><span className="route-step-icon"><Icon size={17} /></span><div><strong>{step.text}</strong><small>{step.distanceMeters} m</small></div></li>;
        })}<li className={activeStep === route.steps.length ? "active-step" : ""} onClick={() => selectStep(route.steps.length)}><span className="route-step-icon destination"><Flag size={17} /></span><div><strong>Reach the path near {target.name}</strong><small>{route.destinationOffsetMeters} m from the {route.destinationReference || "map location"}. Check the entrance on arrival.</small></div></li></ol>
        <p className="muted">The route starts on a mapped path, {route.startOffsetMeters} m from your starting reference. Distance and time cover mapped paths only; entrances and current closures are not verified.</p>
      </> : <div className="campus-route-unavailable"><Route size={22} /><strong>Walking route unavailable</strong><p>{route?.message || "A connected walking route could not be calculated for these locations."}</p></div>}
      <button className="btn btn-soft" onClick={() => setAccessible(value => !value)} aria-pressed={accessible}><Accessibility size={16} /> Accessibility information</button>
      {accessible && <p className="muted">No verified ramp, lift or step-free route data is recorded. Avoiding mapped steps does not guarantee accessible entry.</p>}
      {indoorPath ? <Link className="btn btn-soft" to={indoorPath}>Open indoor directions for {target.name}</Link> : <p className="muted">Floor: {target.floor || "not recorded"}. Indoor routes are not mapped.</p>}
      {mapsHref ? <a className="btn btn-soft" href={mapsHref} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Open directions in OpenStreetMap</a> : <p role="status">Valid destination coordinates are not available. Use the recorded building/floor details.</p>}
    </div>
  </div>;
}
