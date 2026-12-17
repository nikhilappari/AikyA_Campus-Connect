import { X, Navigation, ExternalLink, MapPin, Info } from "lucide-react";
import { campusLayout, MAP_COLORS } from "../../lib/campusOsm.js";

function PlaceOutline({ feature }) {
  if (!feature || feature.geometry.type === "Point") return <MapPin size={46} strokeWidth={1.25} />;
  const geometry = feature.geometry;
  const rings = geometry.type === "LineString" ? [geometry.coordinates] : geometry.type === "Polygon" ? geometry.coordinates : geometry.coordinates.flat();
  const points = rings.flat();
  const xs = points.map(point => point[0] * Math.cos(17.09 * Math.PI / 180)), ys = points.map(point => -point[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  const scale = Math.max(Math.max(...xs) - x, Math.max(...ys) - y) || 1;
  const path = rings.map(ring => ring.map((point, index) => `${index ? "L" : "M"}${12 + (point[0] * Math.cos(17.09 * Math.PI / 180) - x) / scale * 76},${12 + (-point[1] - y) / scale * 76}`).join(" ") + (geometry.type === "LineString" ? "" : "Z")).join(" ");
  return <svg viewBox="0 0 100 100" aria-hidden="true"><path d={path} fill={geometry.type === "LineString" ? "none" : "currentColor"} fillOpacity=".17" fillRule="evenodd" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>;
}

export default function MappedPlaceDetail({ place, layout = campusLayout, onClose, onNavigate }) {
  const tags = place.osmTags;
  const details = [["Building", tags.building], ["Road / path", tags.highway], ["Place", tags.amenity || tags.leisure || tags.tourism], ["Sport", tags.sport], ["Access", tags.access], ["On foot", tags.foot], ["Wheelchair", tags.wheelchair], ["Surface", tags.surface], ["Opening hours", tags.opening_hours]].filter(([, value]) => value);
  return <div className="map-detail" role="region" aria-label={`Details for ${place.name}`}>
    <button className="icon-btn map-detail-close" onClick={onClose} aria-label="Close building details"><X size={16} /></button>
    <div className="map-detail-head">
      <div className="campus-place-art" style={{ "--place-color": MAP_COLORS[place.type] }} aria-hidden="true"><span className="campus-art-grid" /><PlaceOutline feature={layout.features.find(feature => feature.id === place.osmId)} /><span className="campus-art-caption">A CLOSER LOOK</span></div>
      <span className="badge badge-info">OpenStreetMap place</span>
      <h2 style={{ paddingRight: 30, marginTop: 10 }}>{place.name}</h2>
      <p className="muted">Mapped by the OpenStreetMap community.</p>
    </div>
    <div className="map-detail-body">
      <dl className="osm-place-facts">{details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value.replaceAll("_", " ")}</dd></div>)}</dl>
      <details className="campus-place-source"><summary><Info size={14} /> About this map location</summary><p className="muted">The outline shows the published map geometry. The destination is a map reference; entrances and indoor rooms are not identified here.</p>
      <p className="muted">Layout downloaded {new Date(layout.importedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST.</p></details>
      <div className="campus-detail-actions">
      <a className="btn btn-soft" href={`https://www.openstreetmap.org/${place.osmId}`} target="_blank" rel="noreferrer"><ExternalLink size={15} /> View mapped feature</a>
      <button className="btn btn-primary" onClick={() => onNavigate(place)}><Navigation size={15} /> Navigate</button>
      </div>
    </div>
  </div>;
}
