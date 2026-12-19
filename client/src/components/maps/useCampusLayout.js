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
      const displayName = feature.id === "way/1324024051"
        ? "Flag"
        : feature.id === "node/12252014779" || /^ball canteen$/i.test(place.name || "")
          ? "Canteens"
          : place.name;
      const label = document.createElement("span");
      label.textContent = displayName;
      const position = map.latLngToContainerPoint([place.latitude, place.longitude]);
      const isVerticalLabel = /laund|^canteens$/i.test(displayName || "");
      const span = Math.min(110, Math.max(36, displayName.length * 4.4 + 8));
      const halfW = isVerticalLabel ? 7 : span / 2 + 2;
      const halfH = isVerticalLabel ? span / 2 + 2 : 9;
      const isBuilding = !!feature.properties.building;
      const isNamedArtwork = feature.id === "way/1324024051" || feature.id === "way/1324007509" || feature.id === "node/12252014779";
      const isHiddenLabel = feature.id === "node/12251987840" || /^aditya college of engineering and technology$/i.test(displayName || "");
      const hasLabel = labels && !isHiddenLabel && !!(feature.properties.name || feature.properties["name:en"] || feature.id === "way/1324024051") && !feature.properties.highway;
      const box = {
        left: position.x - halfW,
        right: position.x + halfW,
        top: position.y - halfH,
        bottom: position.y + halfH,
      };
      const inView = box.left >= 0 && box.right <= size.x && box.top >= 0 && box.bottom <= size.y;
      const hitsAny = occupied.some(other => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top);
      // Keep building and monument labels pinned at their own center so they never jump on zoom.
      const permanent = hasLabel && inView && (isBuilding || isNamedArtwork || !hitsAny);
      if (permanent) occupied.push(box);
      featureLayer.unbindTooltip();
      featureLayer.bindTooltip(label, {
        permanent,
        direction: "center",
        offset: [0, 0],
        className: `osm-place-label${isVerticalLabel ? " osm-label-vertical" : ""}${place._id === selectedId ? " osm-label-selected" : ""}`,
        opacity: 1,
      });
      });
    };
    labelPlaces();
    map.on("zoomend moveend resize", labelPlaces);
    return () => { map.off("zoomend moveend resize", labelPlaces); layer.remove(); roadCasing.remove(); };
  }, [mapRef, campusLayout, mappedPlaceIndex, visible, labels, filter, selectedId, onSelect]);
}
