import { useEffect, useMemo } from "react";
import L from "leaflet";
import { campusLayout as savedLayout, featureToPlace, OSM_ATTRIBUTION, MAP_COLORS } from "../../lib/campusOsm.js";

export default function useCampusLayout(mapRef, { layout: campusLayout = savedLayout, visible, labels = true, filter = "all", selectedId, onSelect }) {
  const mappedPlaceIndex = useMemo(() => new Map(campusLayout.features.map(feature => [feature.id, featureToPlace(feature)])), [campusLayout]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !visible) return;
    const roadCasing = L.geoJSON(campusLayout, {
      filter: feature => !!feature.properties.highway,
      interactive: false,
      style: feature => ({ color: "#fff", weight: ["path", "footway", "steps"].includes(feature.properties.highway) ? 5 : 8, opacity: 0.85 }),
    }).addTo(map);
    const layer = L.geoJSON(campusLayout, {
      attribution: OSM_ATTRIBUTION,
      filter: feature => filter === "all" || mappedPlaceIndex.get(feature.id).type === filter || !!feature.properties.highway,
      style: feature => {
        const place = mappedPlaceIndex.get(feature.id);
        const selected = place._id === selectedId;
        const road = !!feature.properties.highway;
        const path = ["path", "footway", "steps"].includes(feature.properties.highway);
        const campus = !feature.properties.building && ["college", "university"].includes(feature.properties.amenity) && place.type === "block";
        return {
          className: `osm-feature osm-${road ? "road" : "area"}${feature.properties.building ? " osm-building" : ""}${selected ? " osm-selected" : ""}`,
          color: selected ? "#e3993c" : road ? (path ? "#b59b76" : MAP_COLORS.road) : MAP_COLORS[place.type],
          weight: selected ? 3.5 : road ? (path ? 2 : 3) : campus ? 1 : 1.8,
          fillOpacity: selected ? 0.5 : campus ? 0.035 : 0.3, opacity: 0.95,
          dashArray: path || campus ? "5 5" : undefined,
        };
      },
      pointToLayer: (feature, latlng) => L.circleMarker(latlng, { radius: 7, color: "#fff", weight: 2, fillColor: MAP_COLORS[mappedPlaceIndex.get(feature.id).type], fillOpacity: 1, className: "osm-feature osm-point" }),
      onEachFeature: (feature, featureLayer) => {
        const place = mappedPlaceIndex.get(feature.id);
        featureLayer.on("click", event => {
          if (event.originalEvent) L.DomEvent.stopPropagation(event.originalEvent);
          onSelect(place);
        });
        featureLayer.options.bubblingMouseEvents = false;
        featureLayer.on("add", () => {
          const element = featureLayer.getElement?.();
          if (!element) return;
          element.setAttribute("tabindex", "0");
          element.setAttribute("role", "button");
          element.setAttribute("aria-label", `Show ${place.name}`);
          L.DomEvent.on(element, "keydown", event => {
            if (event.key === "Enter" || event.key === " ") {
              L.DomEvent.stop(event);
              onSelect(place);
            }
          });
        });
      },
    }).addTo(map);
    const labelPlaces = () => {
      const occupied = [];
      const size = map.getSize();
      const layers = layer.getLayers().sort((a, b) => {
        const priority = feature => mappedPlaceIndex.get(feature.id)._id === selectedId ? 0 : feature.properties.building ? 1 : 2;
        return priority(a.feature) - priority(b.feature);
      });
      layers.forEach(featureLayer => {
      const feature = featureLayer.feature;
      const place = mappedPlaceIndex.get(feature.id);
      const label = document.createElement("span");
      label.textContent = place.name;
      const position = map.latLngToContainerPoint([place.latitude, place.longitude]);
      const width = Math.min(148, Math.max(65, place.name.length * 6 + 16));
      const box = { left: position.x - width / 2 - 5, right: position.x + width / 2 + 5, top: position.y - 22, bottom: position.y + 22 };
      const visibleInMap = box.left >= 0 && box.right <= size.x && box.top >= 0 && box.bottom <= size.y;
      const overlaps = occupied.some(other => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top);
      const permanent = labels && !!(feature.properties.name || feature.properties["name:en"]) && !feature.properties.highway && visibleInMap && !overlaps;
      if (permanent) occupied.push(box);
      featureLayer.unbindTooltip();
      featureLayer.bindTooltip(label, {
        permanent,
        direction: "center", className: `osm-place-label${place._id === selectedId ? " osm-label-selected" : ""}`, opacity: 1,
      });
      });
    };
    labelPlaces();
    map.on("zoomend moveend resize", labelPlaces);
    return () => { map.off("zoomend moveend resize", labelPlaces); layer.remove(); roadCasing.remove(); };
  }, [mapRef, campusLayout, mappedPlaceIndex, visible, labels, filter, selectedId, onSelect]);
}
