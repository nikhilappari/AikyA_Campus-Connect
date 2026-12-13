# Campus map sources and coverage

Research checked on 13 December 2026 for the Aditya Surampalem campus. This is a source inventory, not a survey of every operating campus outlet.

| Source | What it supports | Use in the app |
| --- | --- | --- |
| [OpenStreetMap campus](https://www.openstreetmap.org/#map=17/17.0913/82.0690) | Published geographic buildings, paths and places | Clickable geometry, search positions and labels; source attribution retained |
| [Aditya University facilities](https://www.adityauniversity.in/facilities) | Campus food stalls and retail facilities | Confirms the general facility types, not individual coordinates |
| [ACET canteens and food courts](https://acet.ac.in/?p=Canteen-Food-Courts) | Canteen and food-court facilities at Surampalem | Does not establish each outlet's current position |
| [ACET Green Campus](https://moodle.aec.edu.in/?p=Greencampus) | Names Ball Canteen, Viswesvaraya Bhavan Canteen and Food Court | Adds the named Viswesvaraya Bhavan listing without coordinates |
| [AEC environmental audit, 2020–21](https://aec.edu.in/NAAC/criterias/7/Audi%20Report.pdf#page=59) | Historical map labels including P2 canteen and Eat And Play | P2 is searchable with a source link and location-unconfirmed notice; historical imagery is not traced or copied |
| [AEC energy audit](https://www.aec.edu.in/criteria_SSR/7/7.1.6_Audit%20Reports-27-59.pdf#page=8) | Names Cotton, K. L. Rao, Bill Gates, Abdul Kalam and Ratan Tata buildings | Adds the missing Abdul Kalam listing; historical department assignments are not treated as current |
| Project food/shop master list (`server/src/seed/foodAndShopsData.js`) | 29 named directory entries | Offline name/area catalog, with no coordinates, prices or live stock claims |

The bundled geometry contains **104 features: 26 building geometries and 56 roads/paths**, plus grounds, campus areas and other places. Named food locations include **Ball Canteen** and **Pencil Canteen**. The catalog includes the project's numbered Ball Canteen and Eat n Play entries, hostel messes, shops and stalls. A numbered outlet is not automatically assigned to a similarly named OSM point. The catalog can contain historical or duplicate physical locations where the sources cannot resolve identity; its count is a count of records, not a verified count of operating outlets.

Only unique exact-name matches, ignoring punctuation, case and spaces, join catalog/database details to OSM geometry. A database record with verified coordinates keeps those coordinates when no exact map match exists. Other entries stay searchable with **Location unconfirmed**. The illustrated layout remains a prototype; it is not used to derive geographic positions.

## API and provider behavior

`GET /api/map/layout` returns `{ layout, status, checkedAt, refreshAfterMs, message }`. `status` is `live` for a successful download, `cached` within the 15-minute cache window, or `stale` when an update fails but a previous result exists. If no successful download exists, the endpoint returns HTTP 503 and a `Retry-After` header. The client retains its saved layout. No user coordinates or arbitrary client-supplied geographic queries go to Overpass.

The query is fixed to the campus bounding box and includes buildings, highways, amenities, leisure, tourism and shops. The converter preserves polygon holes and strips contributor metadata. Partial, oversized and malformed responses cannot replace the last successful result. The client also validates geometry, IDs and timestamps before drawing it.

The default [Overpass service](https://wiki.openstreetmap.org/wiki/Overpass_API) rejected this environment's research requests. No newer snapshot was claimed or substituted. The API supports an authorized hosted/self-hosted interpreter through `CAMPUS_MAP_OVERPASS_URL`; the default is best-effort and may be unavailable in a deployment. Refreshing does not imply current imagery, shop stock, indoor routes or entrance verification.

Street tiles retain the [OSM attribution and tile policy](https://operations.osmfoundation.org/policies/tiles/). Esri satellite imagery retains its separate attribution. The app requests viewport tiles only. GPS is opt-in, stays in the browser, expires after two minutes without a valid fix, and stops when the user presses the stop control or leaves the map.

## Verification

- Server tests cover conversion and courtyard holes, shared requests, cache expiry, stale fallback/recovery, cold outages, payload limits and partial responses.
- Client tests cover snapshot fallback, corrupt geometry, retry, cancellation, catalog precedence, GPS opt-in/movement/stop, permission denial and stale fixes.
- The browser smoke uses synthetic map API responses and tile fixtures to check actual Leaflet rendering, refresh/recovery, canteen search, source-only listings, GPS movement, fullscreen and mobile layouts. It does not verify external provider uptime or campus facts.

Verification completed: the full client/server suite passed; the additional GPS recovery, cancellation and custom-provider checks passed after the final fixes. The production client build, server syntax checks and browser smoke passed. Browser screenshots are local synthetic-fixture artifacts in `/tmp/aikya-map-artifacts`.

The dependency audit found no advisory against the added map converter or its overridden XML parser. It did report existing critical findings in the MongoDB/Mongoose dependency chain; those database upgrades remain separate work.

## Walking routes

The map now builds a local graph from eligible road and footpath `LineString` features and searches it with **A***. The bundled geometry produces **133 nodes and 143 edge segments**. Segments split at same-level crossings, T junctions and collinear overlaps; centimetre-rounded coordinate keys identify shared nodes. Nearby disconnected ends are never joined by fabricated roads. Different layer, level, bridge and tunnel signatures remain separate, so a missing connection produces an unavailable route rather than an inferred crossing. Explicitly mapped transitions between different levels are not yet modelled.

Distances use a campus-centred metre projection. A binary min-heap prioritizes distance-so-far plus the straight-line lower bound; results follow the complete sequence of path segments. Endpoint projection adds query-only nodes in the middle of an edge without mutating the shared graph. Both endpoints on the same edge can therefore route directly along that portion, respecting pedestrian direction.

The route draws **only the mapped path portion**. Starting and destination references snap at most 80 metres to eligible segments. For identified building polygons, snapping measures from the exterior outline; it does not assume an entrance or traverse the interior. Off-network positions and disconnected components show an unavailable message. The panel reports the remaining offset and labels the final step as reaching a path near the destination. The main-gate reference is still unverified. An A* result establishes connectivity in this map, not current physical access.

Access handling follows [OSM pedestrian access tags](https://wiki.openstreetmap.org/wiki/Key:foot), and walking direction uses [oneway:foot](https://wiki.openstreetmap.org/wiki/Key:oneway:foot) rather than vehicle one-way rules. The importer and live API preserve walking access, construction, conditional-access, indoor, direction, bridge, tunnel, level and [layer](https://wiki.openstreetmap.org/wiki/Key:layer) tags. Unresolved conditional-access links are excluded conservatively. **Avoid mapped steps** excludes steps and `wheelchair=no`; it does not promise a wheelchair-accessible route.

Walking estimates assume 75 metres/minute on the drawn network, rounded up to whole minutes. Turns come from changes in segment direction and path names; they are not lane-level instructions. GPS updates recalculate the route without continually resetting the camera. **Show whole route** fits it explicitly. **Show path nodes** exposes the graph, and **Minimize directions** keeps the route visible under a compact summary. Leaving navigation removes the route and node overlay.

Routing tests cover weighted shortest paths, bends, intersections, T junctions, overlaps, disconnected components, grade separation, directional restrictions, access restrictions, step avoidance, mid-edge snapping, building-outline endpoints, invalid/distant coordinates, same-point routes and real bundled canteen routes. Browser checks cover the multi-segment SVG path, node overlay, minimization and GPS controls. The full client/server suite passes with 212 tests; production build and server syntax checks also pass.
