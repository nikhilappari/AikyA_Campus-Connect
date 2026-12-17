"""Refresh the bundled campus layout from published OSM data (Python 3, no dependencies).

Run from any directory: python3 client/scripts/import-campus-osm.py
An optional local .osm XML file can be supplied for offline imports.
"""
import json
import sys
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

BBOX = [82.0648, 17.0875, 82.0738, 17.0938]
SOURCE = "https://api.openstreetmap.org/api/0.6/map?bbox=" + ",".join(map(str, BBOX))
TAGS = {"name", "name:en", "alt_name", "building", "highway", "amenity", "leisure", "sport", "tourism", "access", "foot", "wheelchair", "surface", "opening_hours", "layer", "level", "bridge", "tunnel", "indoor", "area", "construction", "oneway:foot", "foot:forward", "foot:backward", "foot:conditional", "access:conditional"}


def convert(root):
    nodes = {n.attrib["id"]: [float(n.attrib["lon"]), float(n.attrib["lat"])] for n in root.findall("node")}
    ways = {w.attrib["id"]: [n.attrib["ref"] for n in w.findall("nd")] for w in root.findall("way")}
    features = []

    def tags(element):
        return {t.attrib["k"]: t.attrib["v"] for t in element.findall("tag") if t.attrib["k"] in TAGS}

    def relevant(t):
        return any(k in t for k in ("building", "highway", "amenity", "leisure", "tourism"))

    def add(element, geometry, t):
        features.append({"type": "Feature", "id": f"{element.tag}/{element.attrib['id']}",
                         "properties": t, "geometry": geometry})

    def rings(parts):
        result = []
        while parts:
            ring = list(parts.pop())
            while ring[0] != ring[-1]:
                for i, part in enumerate(parts):
                    if ring[-1] == part[0]:
                        ring.extend(part[1:])
                    elif ring[-1] == part[-1]:
                        ring.extend(part[-2::-1])
                    else:
                        continue
                    parts.pop(i)
                    break
                else:
                    raise ValueError("Incomplete multipolygon; keep the previous snapshot")
            result.append([nodes[n] for n in ring])
        return result

    def inside(point, ring):
        x, y = point
        result = False
        for a, b in zip(ring, ring[1:]):
            if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]:
                result = not result
        return result

    members = set()
    for rel in root.findall("relation"):
        t = tags(rel)
        if not relevant(t):
            continue
        roles = {"outer": [], "inner": []}
        for member in rel.findall("member"):
            if member.attrib["type"] == "way" and member.attrib["role"] in roles:
                ref = member.attrib["ref"]
                roles[member.attrib["role"]].append(ways[ref])
                members.add(ref)
        outers, inners = rings(roles["outer"]), rings(roles["inner"])
        if not outers:
            raise ValueError("Missing multipolygon outline")
        polygons = [[outer] + [inner for inner in inners if inside(inner[0], outer)] for outer in outers]
        add(rel, {"type": "MultiPolygon", "coordinates": polygons}, t)

    for way in root.findall("way"):
        t = tags(way)
        if way.attrib["id"] in members or not relevant(t):
            continue
        refs = ways[way.attrib["id"]]
        coords = [nodes[n] for n in refs]
        area = refs[0] == refs[-1] and "highway" not in t
        add(way, {"type": "Polygon" if area else "LineString", "coordinates": [coords] if area else coords}, t)

    for node in root.findall("node"):
        t = tags(node)
        if relevant(t):
            add(node, {"type": "Point", "coordinates": nodes[node.attrib["id"]]}, t)

    if not any("building" in f["properties"] for f in features) or not any("highway" in f["properties"] for f in features):
        raise ValueError("Campus buildings or roads missing; keep the previous snapshot")
    return {"type": "FeatureCollection", "source": SOURCE, "bbox": BBOX,
            "importedAt": datetime.now(timezone.utc).isoformat(),
            "license": "ODbL-1.0", "attribution": "© OpenStreetMap contributors", "features": features}


if __name__ == "__main__":
    if len(sys.argv) > 1:
        root = ET.parse(sys.argv[1]).getroot()
    else:
        request = urllib.request.Request(SOURCE, headers={"User-Agent": "AIKYA-campus-layout-import/1.0"})
        with urllib.request.urlopen(request, timeout=45) as response:
            root = ET.fromstring(response.read())
    data = convert(root)
    destination = Path(__file__).resolve().parents[1] / "src/data/campus-osm.json"
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_suffix(".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    temporary.replace(destination)
    print(f"Imported {len(data['features'])} mapped features to {destination}")
