# Unwalked — Melbourne
A lightweight browser-based third-person city explorer for Melbourne, Australia. Your character walks through a stylised 3D map built from real geographic data and discovers nearby Wikipedia articles.

## Run locally
Requires Node.js 22+ and npm.
```sh
npm ci
npm run dev
```
Use the URL printed by Vite. `npm test` exercises geographic movement and building collision calculations; `npm run build` type-checks and creates the static site in `dist/`.

## Controls
- WASD or arrow keys: walk (relative to camera).
- Q/E or drag the city: rotate the camera.
- Shift: run.
- M: toggle aerial map; click an open area to relocate.
- On touch devices, hold the directional buttons; the discovery panel is collapsible.
- Reset returns to Federation Square. Discovery count is retained locally.

## Architecture
- Vite + TypeScript, vanilla HTML/CSS interface.
- MapLibre GL JS + OpenFreeMap (OpenStreetMap/OpenMapTiles): real-world vector tiles, buildings, roads, parks, water and labels.
- Three.js custom MapLibre layer: original procedural humanoid avatar, animated legs/arms, map-space model transform, lighting and ground ring. The camera is physically offset behind the player using MapLibre camera coordinates.
- Great-circle movement and polygon collision checks against loaded building footprints. CMS-free and serverless.
- MediaWiki Geosearch + article extracts: nearby article discovery using virtual latitude/longitude. Geosearch is triggered after movement of 150 m or 15 minutes, rate-limited to one automatic lookup per 15 seconds. Cache stored in localStorage; starter landmark descriptions are clearly labelled as fallback.
- GitHub Actions: tests, production build and deployment to Pages.

## Deployment
In the GitHub repository, go to **Settings → Pages → Build and deployment → Source → GitHub Actions**. Push to main or run the included **Deploy simulator to GitHub Pages** workflow. The expected project URL is https://rsiddqp.github.io/3d-city-simulator/ after Pages is successfully enabled and deployed.

## Data and limitations
- Mapping courtesy of [OpenFreeMap](https://openfreemap.org/), [OpenMapTiles](https://openmaptiles.org/), and [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Map attribution remains visible.
- Wikipedia extracts are credited with links to source articles, under applicable [Wikimedia terms](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use).
- "Live" means information retrieved from the public source when exploring, not live video, verified opening hours or real-time physical changes.
- Early prototype: stylised extrusions rather than photogrammetry; collision checks loaded building footprints and simulated road users in the current release, but not water or every obstacle. Aerial relocation may rely on incomplete footprints until relevant tiles load.
- Map and live Wiki APIs require internet access and can fail or be rate limited. The app uses an offline starter list for the Wiki panel; it does not ship offline map tiles.
- No secrets, paid APIs, analytics, dedicated backend or database. Public service availability/terms can change.

## Street navigation upgrade
- The wide third-person camera is now the default; press C or use View to switch to a closer position.
- Streets, paths, curbs and illustrative lane markings use approximate metre-based widths derived from OpenStreetMap transportation classes (these are not surveyed curb or lane geometries).
- The minimap is drawn locally from loaded vector-tile road/building/park/water features. It stays north-up and displays the player heading, recently travelled trail, and tracked Wiki landmark.
- Use Track on a nearby story for a straight-line compass direction and distance. It is **not** turn-by-turn pedestrian routing.
- Building colours use OSM colour attributes when available and a height-based palette otherwise.
- Tram/bus stops, bins, bollards, fountains and shelters use mapped OSM point locations; meshes are stylised representations, not exact street furniture designs.
- **Trees:** the world contains a compact snapshot of 23,636 locations from the [City of Melbourne Trees, with species and dimensions (Urban Forest)](https://data.melbourne.vic.gov.au/explore/dataset/trees-with-species-and-dimensions-urban-forest/information/) dataset (CC BY, City of Melbourne; snapshot retrieved December 2026). Positions are quantised to approximately one metre; appearance and height are inferred, not survey measurements. Only nearby trees are instanced for performance. Refresh the snapshot with `python scripts/update-trees.py` when needed.

If GitHub Pages is configured to publish **main / (root)** rather than Actions, the checked-in root index.html, assets/ and trees.bin are a browser-ready fallback. Source HTML lives at app/index.html. Run npm run publish:root and commit the generated root files when changing the source; the Actions workflow always builds fresh dist/ independently.

## Living city arcade update
- Places tab: named OSM POIs plus 6,076 public-facing entries from the **2025** City of Melbourne [CLUE business establishments census](https://data.melbourne.vic.gov.au/explore/dataset/business-establishments-with-address-and-industry-classification/) (CC BY), searchable by name/category. Distances are straight-line; business addresses are census data, not live opening hours. World marker positions may be shifted to approximate street frontage for readability. Select markers, F to inspect a nearby place, or Track for a compass waypoint; map mode shows category-coloured points.
- Activity tab: [pedestrian counts per minute](https://data.melbourne.vic.gov.au/explore/dataset/pedestrian-counting-system-past-hour-counts-per-minute/) and [sensor locations](https://data.melbourne.vic.gov.au/explore/dataset/pedestrian-counting-system-sensor-locations/) are queried directly through the public City of Melbourne API, with an approximately five-minute client refresh and a movement threshold. Counts are aggregated over the last reported hour, not unique people or individual locations; the publisher updates approximately every 15 minutes. Data more than 45 minutes old is marked delayed. Missing readings trigger local-time-based crowd estimates. Known source duplicates/outages may affect measured totals.
- Historical road activity: [Transport Activity Counts](https://data.melbourne.vic.gov.au/explore/dataset/transport-activity-counts-copy/) (CC BY), 43 road count lines, 29 April–5 May 2026 local dates (6 May exclusive). Recent available seven-day totals are divided by 168 nominal hours, not guaranteed complete observations. Animated car density is calibrated approximately from nearest historical mean and an illustrative time-of-day multiplier. No authenticated live traffic API or vehicle tracking; link to VicTraffic for current disruptions.
- NPC pedestrians, cars and trams are **simulated**; see the persistent simulation update below for continuous routing and collisions. No live vehicle positions or schedules. Procedural windows and shopfront-like glazing are illustrative, not real facade surveys. Nearby-only rendering retains a lightweight static build.
- Source refresh: python scripts/update-businesses.py and python scripts/update-traffic-profile.py, then npm run publish:root to regenerate the root fallback. OpenFreeMap and City of Melbourne data attribution remains accessible. No keys or dedicated server.

## Drive and street-detail update
- Press G or the transport button to summon and enter a car on a nearby suitable road, switch to skateboard, then return to walking. No parked-car approach is needed; the car is returned on switching modes. If no suitable road is available, the skateboard is supplied directly.
- In vehicle mode use W/S to accelerate or reverse, A/D to steer, Space or Shift to brake. Touch direction controls also work; RUN becomes BRAKE. The dashboard shows speed in km/h and direction (N/D/R), and the maximum speed is 55 km/h. C switches the chase camera; M retains map mode. Reset returns to the start on foot. Travel distance in drive mode is separate from walked distance.
- The car uses original procedural geometry, tapered cabin, steerable rotating wheels and brake lights, with acceleration, coasting, reverse, road-edge and building-footprint checks. NPC vehicles react approximately to other road users and select mapped connected segments where available. There is no full crash/traffic-law physics, verified lane topology or real-time vehicle position.
- New layered street treatment includes aggregate asphalt grain, pavement joints, kerbs, illustrative signals and crossings around mapped intersections, street lamps, blue daylight sky, more detailed glazing, window trim, shopfront awnings and nearby venue-name boards. Venue names come from the existing public datasets; exact façade, sign, crossing, streetlight and road dimensions are **procedural approximations**, not photogrammetry or surveyed assets.
- All additions run in the browser using the existing map and Three.js stack; no new server, API key or paid dependency.

## Dedicated driving renderer
Driving now uses a separate hardware-accelerated Three.js perspective camera and metre-scaled terrain, rather than a high-pitch MapLibre camera. Road and building geometry is batched from OpenFreeMap/OpenStreetMap vector features in a roughly 570 m local window with far-field fog, ground texture, repeated illustrative façade materials and a 1,300 m camera far plane. The hidden MapLibre viewport loads geography on demand and is recentered only after travelling about 85 m; world buffers are replaced together on movement, not each frame. The walking view now shares the perspective renderer; aerial mode uses MapLibre. If the second WebGL context fails, driving falls back to the original map renderer.

Chase camera heading, distance, height and look-ahead are damped independently of frame rate; the camera pulls inward when a building obstructs it. The closer and wider views work with C, and portrait screens receive a wider framing. The driving HUD has a Quality button: Auto adapts render resolution to frame time, Smooth lowers the resolution cap, High uses the device's higher available resolution. Real frame rates depend on the browser and GPU. All geometry and storefront details remain approximate, flat-terrain procedural representations, not a photorealistic reconstruction.


## Unified street simulation
- Walking and driving use the same metre-scale perspective world and damped camera, with no viewport swap when entering or exiting your car. Map mode remains available; graphics quality is accessible in either mode.
- Continuous actor paths use connected geographic street edges with sampled curved junction connectors and independent stable IDs. Left-hand lanes, mapped one-way flags, following distances, and illustrative traffic-signal cycles affect simulated vehicles. Tile refresh and density changes retain existing actors; district-edge replenishment avoids nearby spawning. Intersections are inferred, not surveyed, and traffic signals do not represent live Melbourne signals.
- Collision substeps handle building/road boundaries and contact with AI cars, trams and pedestrians. Impacts slow or deflect arcade vehicles, damage the player car cosmetically, and temporarily make NPCs stop or stumble without graphic injury. R or Repair restores condition when stopped. Pavements near roads are drivable at reduced speed; this is not a professional traffic or crash simulator.
- The guide starts collapsed, floating venue labels show a small set of nearby visible places and the tracked place where screen space permits, and F opens the nearest relevant venue. Dedicated guide tabs retain searchable businesses, Wikipedia stories and historical/recent sensor data. Surface textures, storefront ground floors, irregular tree crowns, kerbs, rail wires, contact shadows and traffic models are procedural approximations.
- Automated tests cover continuity at connected edges, persistence on map/density updates, one-way routing, signal cycles, and bounded collision impulse. GPU performance varies; select Smooth if necessary.

## Surveyed Melbourne CBD and reliable street activity
The initial view starts on a surveyed footway opposite Federation Square by St Paul’s Cathedral, facing toward Flinders Street Station. The native city renderer uses a bundled, simplified 2023 municipal building-footprint snapshot (7,184 building parts, including tower/podium elevations), 16,611 road-surface polygons and 3,499 legacy footpath polygons for routing. The CBD coverage is roughly 144.953–144.982 E, 37.825–37.804 S; beyond it the existing OSM geometry is used. The 2023 buildings are not a live development inventory. The ground remains flat and facade materials, entrances, roofs, spires and copper dome are original approximate architectural treatments rather than photogrammetry. 
- Building footprints: [City of Melbourne 2023 Building Footprints](https://data.melbourne.vic.gov.au/explore/dataset/2023-building-footprints/), CC BY.
- Streets: [City of Melbourne Road segments, with surface type](https://data.melbourne.vic.gov.au/explore/dataset/road-segments-with-surface-type/) and [Footpaths](https://data.melbourne.vic.gov.au/explore/dataset/footpaths/), CC BY. Surveyed paths are preferred for walking, with mapped OSM paths and inferred unobstructed routes as fallback.
- Traffic lights: [Victorian Traffic Signals](https://opendata.transport.vic.gov.au/dataset/victorian-traffic-signals), Department of Transport and Planning, CC BY 4.0, inventory dated 12 August 2026. 344 intersection/pedestrian-operated signal sites within the broader playable district are bundled. Approaches are deduplicated and poles rendered on suitable footways. Signal phases are simulated, not SCATS data. 
- Nearby actors have independent crowd/traffic targets; replacement is behind the player, around corners or in the distance, and existing actors retain their positions across tile updates. Traffic follows its route, yields at intersections and can recover from disconnected route segments. World-space cars, trams and pedestrians are simulated, not individual live locations.
- Run `python scripts/update-city-detail.py` to regenerate `public/city-detail.json.gz` from public datasets. The approximately 1.2 MB compressed snapshot is loaded locally and requires no API key. An OSM-only fallback remains available.
- Regression tests use an extracted nearby OpenFreeMap/OpenStreetMap transport network fixture (OSM contributors, ODbL) and the exact bundled city data to verify initial and sustained activity and mapped signals; this fixture is not used as a runtime map.


## Discovery pointers and instant transport
- Named world pointers are now enabled by default in pedestrian, skateboard and car views. Categories and search affect the pointers; clicking a label opens its real-world place card with address (where known), mapping/source links and a track action. L switches pointers off/on. Labels are projected from mapped coordinates or approximate street frontage, not exact shop doors; a screen-space collision budget avoids clutter and overlapping HUD panels.
- The Events filter and What's on shortcut show current-date and upcoming [City of Melbourne What's On](https://whatson.melbourne.vic.gov.au/) listings within 1.8 km, with geographically anchored event pointers and source links. The index contains only published event title, venue/address, map coordinates, dates and link, and is a selected subset of public featured/today/weekly listings. A scheduled Pages build refreshes hourly (GitHub schedules may be delayed); the browser checks the index every five minutes and hides expired events using Melbourne's calendar date. The guide displays the retrieval timestamp; a failed scheduled refresh leaves the last successful deployment online, not fictional events. Date ranges do not guarantee an event is open at this moment. Run python scripts/update-events.py for a manual refresh.
- G cycles walk → summon/enter a car at the nearest usable road → skateboard → walk. When the car is moving, G brakes before changing mode. Shift+G equips the skateboard directly from walking. Skateboard movement uses momentum, a visible board and riding pose, Shift to push, Space to brake. Both car and skateboard use loaded building-footprint checks; transport selection is an arcade convenience, not actual vehicle hire or ride service.

## Live Melbourne environment
- Official [hourly Transport Activity Counts](https://data.melbourne.vic.gov.au/explore/dataset/transport-activity-counts/) (City of Melbourne, CC BY) are fetched directly every seven minutes. Current records may omit geometry: matching count-line ID **and** name to previously published geometry supplies approximate locations. The committed index contains 191 lines, geometry dated October 2026. The scheduled build checks for newer coordinates daily; manual dispatch also refreshes them. Counts are per reported hour, not instantaneous traffic positions, speeds or congestion. Nearby fresh observations drive traffic density and distribution; stale/missing local counts revert to clearly labelled time-based estimates. A Google Maps traffic link opens the live overlay separately. No Google traffic extraction, key, or individual vehicle feed is used.
- City pedestrian sensor counts update approximately every 15 minutes; the browser checks every five minutes or after movement. Staleness is determined from each local reading, not from the last network request. Known duplicate sensor IDs 67, 68 and 69 are excluded. Crowd density and neighborhood distribution use nearby recent counts, not individual people tracking.
- The browser calculates Melbourne's local date/time (Australia/Melbourne, including DST) and approximate solar elevation/azimuth, so dusk, night, sunrise and seasonal daylight occur naturally. Street lights, headlights and building windows illuminate at night. [Open-Meteo](https://open-meteo.com/) model-based current weather is checked every five minutes: clouds, rain, wet roads, fog and lighting respond to fresh observations; adverse weather reduces simulated driving speed. Stale weather stops controlling precipitation. Weather data is licensed CC BY 4.0; the free API is intended for noncommercial use.
- The Activity panel lists recent readings, observation age, source links, weather and event retrieval timestamp, plus a manual refresh. Browser checks run while the page is open and resume on focus/network recovery. The hourly GitHub Actions deployment refreshes a selected subset of published What's On listings even when no player is online; a failed refresh leaves the previous successful deployment accessible. GitHub schedules may be delayed or disabled after repository inactivity; Pages must use the Actions deployment for unattended event updates. Event dates are not verified live attendance, opening times or cancellations.
- Trams and signal phases remain simulations: actual tram positions require the Victorian transport authenticated feed and Google Maps does not offer a public feed of individual cars or people. Geometry, vehicle motion, people and weather effects remain illustrative, not a full-fidelity digital twin. No backend, secret, paid service or analytics has been added.
