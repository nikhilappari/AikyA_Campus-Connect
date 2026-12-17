import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useTheme } from "../../app/providers/ThemeContext.jsx";

const BUS_CENTER = { latitude: 17.090662, longitude: 82.069291 };
const BUS_BOUNDS = { minLat: 17.0875, maxLat: 17.0938, minLng: 82.0648, maxLng: 82.0738 };

function buildBusLayoutSvg(dark) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("xmlns", ns);
  svg.setAttribute("viewBox", "0 0 1200 760");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("class", "campus-layout-svg");
  const bg = dark ? "#0b1324" : "#eef3f9";
  const grid = dark ? "rgba(148, 163, 184, 0.1)" : "rgba(15, 23, 42, 0.06)";
  const road = dark ? "#334155" : "#cbd5e1";
  const label = dark ? "rgba(226, 232, 240, 0.6)" : "rgba(15, 23, 42, 0.5)";
  const lines = [];
  for (let x = 100; x < 1200; x += 100) lines.push(`<line x1="${x}" y1="0" x2="${x}" y2="760" stroke="${grid}" stroke-width="1"/>`);
  for (let y = 100; y < 760; y += 100) lines.push(`<line x1="0" y1="${y}" x2="1200" y2="${y}" stroke="${grid}" stroke-width="1"/>`);
  svg.innerHTML = `
    <rect width="1200" height="760" fill="${bg}"/>
    <g>${lines.join("")}</g>
    <rect x="80" y="65" width="1040" height="580" rx="28" fill="none" stroke="${road}" stroke-width="2" stroke-dasharray="8 6"/>
    <path d="M 20 676 H 1180" stroke="${road}" stroke-width="16" fill="none"/>
    <text x="600" y="710" text-anchor="middle" fill="${label}" font-size="12" font-weight="700" letter-spacing="2">ADITYA CAMPUS · SURAMPALEM CORRIDOR</text>
  `;
  return svg;
}

export default function BusTrackingMap({ buses }) {
  const host = useRef(null),
    map = useRef(null),
    layers = useRef(new Map()),
    previous = useRef("");
  const theme = useTheme()?.theme || "light";
  useEffect(() => {
    previous.current = "";
    map.current = L.map(host.current, {
      center: [BUS_CENTER.latitude, BUS_CENTER.longitude],
      zoom: 16,
      scrollWheelZoom: false,
      attributionControl: false,
    });
    return () => {
      map.current.remove();
      map.current = null;
      layers.current.clear();
    };
  }, []);
  useEffect(() => {
    const overlay = L.svgOverlay(
      buildBusLayoutSvg(theme === "dark"),
      [
        [BUS_BOUNDS.minLat - 0.02, BUS_BOUNDS.minLng - 0.02],
        [BUS_BOUNDS.maxLat + 0.02, BUS_BOUNDS.maxLng + 0.02],
      ],
      { interactive: false },
    ).addTo(map.current);
    return () => overlay.remove();
  }, [theme]);
  useEffect(() => {
    const active = new Set();
    const points = [];
    for (const bus of buses) {
      const point = bus.location;
      if (
        !point ||
        !Number.isFinite(point.latitude) ||
        !Number.isFinite(point.longitude) ||
        Math.abs(point.latitude) > 90 ||
        Math.abs(point.longitude) > 180
      )
        continue;
      active.add(bus.busId);
      const coordinates = [point.latitude, point.longitude];
      points.push(coordinates);
      const text = document.createElement("span");
      text.textContent = `Route ${bus.routeNumber} — ${bus.trackingStatus}; accuracy ±${Math.round(point.accuracy)} m`;
      const existing = layers.current.get(bus.busId);
      if (existing) {
        existing.marker.setLatLng(coordinates).setTooltipContent(text);
        existing.circle.setLatLng(coordinates).setRadius(point.accuracy);
      } else {
        const marker = L.marker(coordinates, {
          title: `Bus route ${bus.routeNumber}`,
          icon: L.divIcon({
            className: "bus-tracking-marker",
            html: "<span aria-hidden='true'>BUS</span>",
            iconSize: [44, 34],
            iconAnchor: [22, 17],
          }),
        })
          .bindTooltip(text)
          .addTo(map.current);
        const circle = L.circle(coordinates, {
          radius: point.accuracy,
          color: "#16A8E8",
          weight: 1,
          fillOpacity: 0.1,
        }).addTo(map.current);
        layers.current.set(bus.busId, { marker, circle });
      }
    }
    for (const [key, value] of layers.current)
      if (!active.has(key)) {
        value.marker.remove();
        value.circle.remove();
        layers.current.delete(key);
      }
    const signature = [...active].sort().join(",");
    if (points.length && signature !== previous.current)
      map.current.fitBounds(L.latLngBounds(points), {
        maxZoom: 16,
        padding: [30, 30],
      });
    previous.current = signature;
  }, [buses]);
  return (
    <div
      className="bus-live-map"
      ref={host}
      role="region"
      aria-label="Authorized bus locations map"
    />
  );
}
