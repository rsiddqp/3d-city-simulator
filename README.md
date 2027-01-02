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
- No secrets, paid APIs, dedicated backend or database. Public service availability/terms can change.

## Street navigation upgrade
- The wide third-person camera is now the default; press C or use View to switch to a closer position.
- Streets, paths, curbs and illustrative lane markings use approximate metre-based widths derived from OpenStreetMap transportation classes (these are not surveyed curb or lane geometries).
- The minimap is drawn locally from loaded vector-tile road/building/park/water features. It stays north-up and displays the player heading, recently travelled trail, and tracked Wiki landmark.
- Tap the bicycle icon or press **B** while on foot or skating to enter first-person e-bike mode. Use the same control to dismount. Hold the middle of the left dial to accelerate, slide sideways to steer, and pull down to brake. Release to coast. Keyboard controls are W, A/D and S or Space. The bike uses the 3D renderer and follows the walking surface and bridge profiles. The speed display uses km/h. Bike access is simulated and does not indicate legal cycling routes.
- Press **T** or tap **Talk** within six metres of a pedestrian on your level while walking or skating. Each attempt rechecks the local event index and Wikipedia. Listings cover a date range, so check the linked source for session times. A saved article or starter guide can fill in offline. Without nearby information the pedestrian offers a greeting.
- Use Track on a nearby story for a straight-line compass direction and distance. It is **not** turn-by-turn pedestrian routing.
- Building colours use OSM colour attributes when available and a height-based palette otherwise.
- Tram/bus stops, bins, bollards, fountains and shelters use mapped OSM point locations; meshes are stylised representations, not exact street furniture designs.
- **Trees:** the world contains a compact snapshot of 23,636 locations from the [City of Melbourne Trees, with species and dimensions (Urban Forest)](https://data.melbourne.vic.gov.au/explore/dataset/trees-with-species-and-dimensions-urban-forest/information/) dataset (CC BY, City of Melbourne; snapshot retrieved December 2026). Positions are quantised to approximately one metre; appearance and height are inferred, not survey measurements. Only nearby trees are instanced for performance. Refresh the snapshot with `python scripts/update-trees.py` when needed.

If GitHub Pages is configured to publish **main / (root)** rather than Actions, the checked-in root index.html, assets/ and trees.bin are a browser-ready fallback. Source HTML lives at app/index.html. Run npm run publish:root and commit the generated root files when changing the source; the Actions workflow always builds fresh dist/ independently.

## Living city arcade update
- Places tab: named OSM POIs plus 6,076 public-facing entries from the **2025** City of Melbourne [CLUE business establishments census](https://data.melbourne.vic.gov.au/explore/dataset/business-establishments-with-address-and-industry-classification/) (CC BY), searchable by name/category. Distances are straight-line; business addresses are census data, not live opening hours. World marker positions may be shifted to approximate street frontage for readability. Select markers, F to inspect a nearby place, or Track for a compass waypoint; map mode shows category-coloured points.
- Activity tab: [pedestrian counts per minute](https://data.melbourne.vic.gov.au/explore/dataset/pedestrian-counting-system-past-hour-counts-per-minute/) and [sensor locations](https://data.melbourne.vic.gov.au/explore/dataset/pedestrian-counting-system-sensor-locations/) are queried directly through the public City of Melbourne API, with an approximately five-minute client refresh and a movement threshold. Counts are aggregated over the last reported hour, not unique people or individual locations; the publisher updates approximately every 15 minutes. Data more than 45 minutes old is marked delayed. The simulation blends up to four recent counters within 450 metres, weighted by distance. When no recent readings are available, Melbourne time, weekday, station peaks, retail and park activity, rain and nearby listings shape the estimate. Maximum local targets are 108 walkers on desktop and 68 on small or touch screens. Counts represent simulated street activity. Dogs, magpies and rainbow lorikeets are decorative and their positions are simulated. Known source duplicates/outages may affect measured totals.
- Historical road activity: [Transport Activity Counts](https://data.melbourne.vic.gov.au/explore/dataset/transport-activity-counts-copy/) (CC BY), 43 road count lines, 29 April–5 May 2026 local dates (6 May exclusive). Recent available seven-day totals are divided by 168 nominal hours, not guaranteed complete observations. Animated car density is calibrated approximately from nearest historical mean and an illustrative time-of-day multiplier. No authenticated live traffic API or vehicle tracking; link to VicTraffic for current disruptions.
- NPC pedestrians, cars and trams are **simulated**; see the persistent simulation update below for continuous routing and collisions. Trams and buses use static timetables, with no live vehicle location feed. Procedural windows and shopfront-like glazing are illustrative, not real facade surveys. Nearby-only rendering retains a lightweight static build.
- Source refresh: python scripts/update-businesses.py and python scripts/update-traffic-profile.py, then npm run publish:root to regenerate the root fallback. OpenFreeMap and City of Melbourne data attribution remains accessible. No keys or dedicated server.

## Drive and street-detail update
- Press G or the transport button to summon and enter a car on a nearby suitable road, switch to skateboard, then return to walking. No parked-car approach is needed; the car is returned on switching modes. If no suitable road is available, the skateboard is supplied directly.
- In vehicle mode use W/S to accelerate or reverse, A/D to steer, Space or Shift to brake. On touch screens, slide the left steering pad and hold GO, STOP or REV with your right thumb. The dashboard shows speed in km/h and direction (N/D/R), and the maximum speed is 55 km/h. C switches the chase camera; M retains map mode. Reset returns to the start on foot. Travel distance in drive mode is separate from walked distance.
- The car uses original procedural geometry, tapered cabin, steerable rotating wheels and brake lights, with acceleration, coasting, reverse, road-edge and building-footprint checks. NPC vehicles react approximately to other road users and select mapped connected segments where available. There is no full crash/traffic-law physics, verified lane topology or real-time vehicle position.
- New layered street treatment includes aggregate asphalt grain, pavement joints, kerbs, illustrative signals and crossings around mapped intersections, street lamps, blue daylight sky, more detailed glazing, window trim, shopfront awnings and nearby venue-name boards. Venue names come from the existing public datasets; exact façade, sign, crossing, streetlight and road dimensions are **procedural approximations**, not photogrammetry or surveyed assets.
- All additions run in the browser using the existing map and Three.js stack; no new server, API key or paid dependency.

## Dedicated driving renderer
Driving now uses a separate hardware-accelerated Three.js perspective camera and metre-scaled terrain, rather than a high-pitch MapLibre camera. Road and building geometry is batched from OpenFreeMap/OpenStreetMap vector features in a roughly 570 m local window with far-field fog, ground texture, repeated illustrative façade materials and a 1,300 m camera far plane. The hidden MapLibre viewport loads geography on demand and is recentered only after travelling about 125 m; world buffers are replaced together on movement, not each frame. The walking view now shares the perspective renderer; aerial mode uses MapLibre. If the second WebGL context fails, driving falls back to the original map renderer.

Chase camera heading, distance, height and look-ahead are damped independently of frame rate; the camera pulls inward when a building obstructs it. The closer and wider views work with C, and portrait screens receive a wider framing. The driving HUD has a Quality button: Auto starts at a conservative resolution and lowers it only after sustained slow frames, Smooth lowers the resolution cap, High uses the device's higher available resolution. Real frame rates depend on the browser and GPU. Building geometry and storefronts remain approximate.


## Unified street simulation
- Walking and driving use the same metre-scale perspective world and damped camera, with no viewport swap when entering or exiting your car. Map mode remains available; graphics quality is accessible in either mode.
- Continuous actor paths use connected geographic street edges with sampled curved junction connectors and independent stable IDs. Left-hand lanes, mapped one-way flags, following distances, and illustrative traffic-signal cycles affect simulated vehicles. Tile refresh and density changes retain existing actors; district-edge replenishment avoids nearby spawning. Intersections are inferred, not surveyed, and traffic signals do not represent live Melbourne signals.
- Collision substeps handle building/road boundaries and contact with AI cars, trams and pedestrians. Impacts slow or deflect arcade vehicles, damage the player car cosmetically, and temporarily make NPCs stop or stumble without graphic injury. R or Repair restores condition when stopped. Pavements near roads are drivable at reduced speed; this is not a professional traffic or crash simulator.
- The guide starts collapsed, floating venue labels show a small set of nearby visible places and the tracked place where screen space permits, and F opens the nearest relevant venue. Dedicated guide tabs retain searchable businesses, Wikipedia stories and historical/recent sensor data. Surface textures, storefront ground floors, irregular tree crowns, kerbs, rail wires, contact shadows and traffic models are procedural approximations.
- Automated tests cover continuity at connected edges, persistence on map/density updates, one-way routing, signal cycles, and bounded collision impulse. GPU performance varies; select Smooth if necessary.

## Surveyed Melbourne CBD and reliable street activity
The initial view starts on a surveyed footway at Flagstaff Gardens. The bundled City of Melbourne snapshot covers 144.933–144.982 E and 37.832–37.797 S, including 18,784 simplified building parts and 45,503 road and footpath polygons. OSM supplies geometry beyond it. The 2023 buildings may omit later developments. Local slopes use smoothed building-base elevations, so they approximate the grade under the player. They do not reconstruct distant hills. Facades, roof profiles, harbour craft, landmark details and sky reflections are procedural approximations.

Try `?start=latrobe`, `?start=library`, `?start=stadium`, `?start=docklands`, `?start=southbank` and `?start=arts`. For the rail yard crossing use `?start=spencer` and press B to ride west. Parallel lanes on the same layer with closely matching endpoints share one ramp profile. Road levels are estimated. The regression fixture in tests/fixtures/latrobe.json uses OpenFreeMap z14 transport lines, © OpenStreetMap contributors (ODbL), 20 December 2026.

- Building footprints: [City of Melbourne 2023 Building Footprints](https://data.melbourne.vic.gov.au/explore/dataset/2023-building-footprints/), CC BY.
- Streets: [City of Melbourne Road segments, with surface type](https://data.melbourne.vic.gov.au/explore/dataset/road-segments-with-surface-type/) and [Footpaths](https://data.melbourne.vic.gov.au/explore/dataset/footpaths/), CC BY. Surveyed paths are preferred for walking, with mapped OSM paths and inferred unobstructed routes as fallback.
- Traffic lights: [Victorian Traffic Signals](https://opendata.transport.vic.gov.au/dataset/victorian-traffic-signals), Department of Transport and Planning, CC BY 4.0, inventory dated 12 August 2026. 344 intersection/pedestrian-operated signal sites within the broader playable district are bundled. Approaches are deduplicated and poles rendered on suitable footways. Signal phases are simulated, not SCATS data. 
- Nearby actors have independent crowd/traffic targets; replacement is behind the player, around corners or in the distance, and existing actors retain their positions across tile updates. Traffic follows its route, yields at intersections and can recover from disconnected route segments. World-space cars, trams and pedestrians are simulated, not individual live locations.
- Run `python scripts/update-city-detail.py` to regenerate `public/city-detail.json.gz` from public datasets. The approximately 1.6 MB compressed snapshot is loaded locally and requires no API key. An OSM-only fallback remains available.
- Regression tests use an extracted nearby OpenFreeMap/OpenStreetMap transport network fixture (OSM contributors, ODbL) and the exact bundled city data to verify initial and sustained activity and mapped signals; this fixture is not used as a runtime map.


## Discovery pointers and instant transport
- Named world pointers are now enabled by default in pedestrian, skateboard and car views. Categories and search affect the pointers; clicking a label opens its real-world place card with address (where known), mapping/source links and a track action. The flag button or L toggles pointers and saves the setting locally. A direction arrow identifies a nearby place when no full label fits. Closing the guide restores the general discovery view. Labels are projected from mapped coordinates or approximate street frontage, not exact shop doors; a screen-space collision budget avoids clutter and overlapping HUD panels.
- The Events filter and What's on shortcut show current-date and upcoming [City of Melbourne What's On](https://whatson.melbourne.vic.gov.au/) listings within 1.8 km, with geographically anchored event pointers and source links. The index contains only published event title, venue/address, map coordinates, dates and link, and is a selected subset of public featured/today/weekly listings. A scheduled Pages build refreshes hourly (GitHub schedules may be delayed); the browser checks the index every five minutes and hides expired events using Melbourne's calendar date. The guide displays the retrieval timestamp; a failed scheduled refresh leaves the last successful deployment online, not fictional events. Date ranges do not guarantee an event is open at this moment. Run python scripts/update-events.py for a manual refresh.
- G cycles walk → summon/enter a car at the nearest usable road → skateboard → walk. When the car is moving, G brakes before changing mode. Shift+G equips the skateboard directly from walking. Skateboard movement uses momentum, a visible board and riding pose, Shift to push up to 11 m/s, J to jump, Space to brake. Search Places for “skate park” to track Riverslide or Graham Street. The low rails and ledges use illustrative layouts. Both car and skateboard use loaded building-footprint checks; transport selection is an arcade convenience, not actual vehicle hire or ride service.

## Live Melbourne environment
- Official [hourly Transport Activity Counts](https://data.melbourne.vic.gov.au/explore/dataset/transport-activity-counts/) (City of Melbourne, CC BY) are fetched directly every seven minutes. Current records may omit geometry: matching count-line ID **and** name to previously published geometry supplies approximate locations. The committed index contains 191 lines, geometry dated October 2026. The scheduled build checks for newer coordinates daily; manual dispatch also refreshes them. Counts are per reported hour, not instantaneous traffic positions, speeds or congestion. Nearby fresh observations drive traffic density and distribution; stale/missing local counts revert to clearly labelled time-based estimates. A Google Maps traffic link opens the live overlay separately. No Google traffic extraction, key, or individual vehicle feed is used.
- City pedestrian sensor counts update approximately every 15 minutes; the browser checks every five minutes or after movement. Staleness is determined from each local reading, not from the last network request. Known duplicate sensor IDs 67, 68 and 69 are excluded. Crowd density and neighborhood distribution use nearby recent counts, not individual people tracking.
- The browser calculates Melbourne's local date/time (Australia/Melbourne, including DST) and approximate solar elevation/azimuth, so dusk, night, sunrise and seasonal daylight occur naturally. Street lights, headlights and building windows illuminate at night. [Open-Meteo](https://open-meteo.com/) model-based current weather is checked every five minutes: clouds, rain, wet roads, fog and lighting respond to fresh observations; adverse weather reduces simulated driving speed. Stale weather stops controlling precipitation. Weather data is licensed CC BY 4.0; the free API is intended for noncommercial use.
- The Activity panel lists recent readings, observation age, source links, weather and event retrieval timestamp, plus a manual refresh. Browser checks run while the page is open and resume on focus/network recovery. The hourly GitHub Actions deployment refreshes a selected subset of published What's On listings even when no player is online; a failed refresh leaves the previous successful deployment accessible. GitHub schedules may be delayed or disabled after repository inactivity; Pages must use the Actions deployment for unattended event updates. Event dates are not verified live attendance, opening times or cancellations.
- Trams and signal phases remain simulations: actual tram positions require the Victorian transport authenticated feed and Google Maps does not offer a public feed of individual cars or people. Geometry, vehicle motion, people and weather effects remain illustrative, not a full-fidelity digital twin. No backend, secret or paid service has been added.


## Smoother city and western districts
- Geography queries, collision indexing and static scene reconstruction are staged across frames; complete scenery is swapped atomically. The native view avoids drawing hidden map layers, repeats fewer terrain/tree/shopfront rebuilds, and reuses cached traffic information. Auto quality lowers resolution after sustained slow frames rather than cycling it up and down; Smooth is a fixed lower-resolution option. Actual frame rates vary by device and browser.
- Traffic actors retain their routes across local geography changes, remember recently visited roads, prefer forward routes without routine U-turns, and retire off-camera when a route is exhausted. Replenishment is staggered, with smaller budgets for mobile devices. One-way tags, simulated lane following and mapped signal sites remain in use.
- Reset and first load start on the William Street side of Flagstaff Gardens, near the mapped footway. The western city boundary extends to include more of Docklands. Original models add Flagstaff benches, lamps, rose beds, heritage monument and park equipment; Southern Cross has a wave-shaped roof over its mapped footprint and an entrance treatment; Victoria Harbour/NewQuay have water surfaces, piers, promenade scenery, and illustrative moored boats. Water restricts ground vehicles and pedestrians outside mapped piers.
- Night illumination uses a brighter ambient/moon fill, lit windows, warmer street lamps and actual player headlight beams without expensive dynamic shadow passes. The landmark props are approximate, not surveyed facade/asset models; boats are not live tracked vessels and there is no boat driving mode. The simulation retains its flat ground baseline.
- The production bundle and unit tests are checked on each Pages deployment. Live activity, weather, Wikipedia and scheduled event refresh remain separate from the rendering loop; code pushes preserve a newer published event/road index if available.


### Crossings and street clearance

Road, tram and footbridge segments come from the OpenFreeMap transportation layer. Vehicles require a road deck to cross water. Street objects are checked against road and rail centreline widths and available surveyed surfaces. Road decks take precedence over overlapping ground footprints. The 3D view estimates a vertical profile for mapped bridges. The transportation layer supplies bridge tags and relative layers. It does not supply surveyed heights. The model budgets 5.6 metres per layer, eases each approach and reduces the peak on shorter spans. Meshes, driving, skating, walking and simulated traffic use the same profiles. Traffic interactions ignore actors more than 2.4 metres apart vertically.

Overlapping tile fragments are stitched before grading. For known clipped spans, src/bridge-seams.ts supplies complete centre lines while neighbouring tiles load. Connected ramps share endpoint heights across layer changes. The Charles Grimes Bridge Road regression tests cover both tile orders and single-tile approaches.

Try Queens Bridge over the Yarra or Graham Street Skate Park in Port Melbourne. The latter stays at ground level beneath the roadway. Terrain outside these spans, independent hills, tunnels and multi-level interchanges remain approximate or incomplete. Approaches can differ where map segments are missing or clipped at a tile boundary.

[Road review map](docs/road-review.geojson) records the first potential footprint or water overlap on each flagged segment. The December 2026 check sampled the centreline every five metres on 16,260 in-bounds road segments from nine OpenFreeMap zoom-14 tiles, with City of Melbourne footprints where available. The map flags 150 service and 21 local segments for inspection. Tile overlaps can repeat a street. A flagged point can be a covered entrance, a loading bay or a data mismatch. An unflagged road can still have clearance issues at its edges. These points are for simulator QA only.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL via [OpenFreeMap](https://openfreemap.org/), with [City of Melbourne](https://data.melbourne.vic.gov.au/) building data under CC BY.

### E-bike handling and birds

The bike uses speed-dependent steering, a damped lean and a more upright head camera. Braking and cornering share a grip limit. Rain reduces traction, while mapped grass and bluestone add rolling resistance and handlebar vibration. Bridge decks override the ground beneath them.

Ride straight ahead from the Flagstaff Gardens spawn to scatter the pigeons. Daytime flocks include cockatoos above the gardens and gulls around Docklands and the Yarra. Their locations and movements are simulated.

### Procedural precinct demos

- [Flinders Street Station](https://rsiddqp.github.io/3d-city-simulator/?start=flinders) starts across the intersection from the clock entrance.
- [Federation Square](https://rsiddqp.github.io/3d-city-simulator/?start=federation) starts on the plaza facing ACMI and the screen.

The normal start and Reset use Flagstaff Gardens. Both demos use the same municipal footprints, height sections and procedural materials as the rest of the 3D scene. The station corner, roof profiles, canopy, plaza paving and signs are approximations built in metres. Clock faces and screen artwork are decorative. No photogrammetry files or separate mesh loader are needed.

The entrance and stage use shared tread dimensions for geometry and player height in `src/precinct-steps.ts`. The architectural details in `src/precinct.ts` join the terrain batches in `src/drive-world.ts`. Reference material includes [Fed Square history and design](https://fedsquare.com/history-design) and the [ACMI visual guide](https://acmi-website-media-prod.s3.ap-southeast-2.amazonaws.com/media/documents/ACMI_Visual_Story_-_January_2024.pdf).

### Swanston Street and scheduled transport

[Visit the library](https://rsiddqp.github.io/3d-city-simulator/?start=swanston), [look along the tram corridor](https://rsiddqp.github.io/3d-city-simulator/?start=trams) or [visit Lonsdale Street](https://rsiddqp.github.io/3d-city-simulator/?start=buses). The default start is still Flagstaff Gardens. Use Pins for a clear view. Times and service frequency follow Melbourne local time, including late-night trips from the prior service day.

The simulator uses an adapted [GTFS Schedule](https://opendata.transport.vic.gov.au/dataset/gtfs-schedule) from the Victorian Department of Transport and Planning, © State of Victoria, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The bundled 18 December 2026 export includes 293 tram and 217 bus stop records within the game boundary, including directional platforms. Nearby stop markers can share a location. The extract clips shapes and stopping patterns, compresses service dates into masks and groups matching trips. Run `python3 scripts/update-transit.py` with an optional local GTFS.zip path to regenerate it. The existing Pages build checks for a newer published copy and scheduled builds attempt a refresh once the snapshot is a week old. The static site never downloads the statewide archive. Regenerate branch-hosted assets with `npm run publish:root`.

Vehicles follow scheduled paths and align with nearby compatible rails or lanes where possible. Timings between stops, minimum dwell times, braking and boarding areas are approximations. The display uses the same weekday if the calendar expires. No live disruptions or individual passenger data are included. If the extract fails to load, local simulated trams remain available. Buses require the extract. Cyclists use the existing pedestrian path network. Road users estimate the player's velocity and closing distance and can brake or step aside. Sudden turns, narrow footways and map mismatches can still lead to collisions.

The measured city layer now reaches latitude -37.797. Architectural details use surveyed footprint edges with illustrative columns, cladding, clocks and signs. Selected façades include the library, Melbourne Central, City Baths, RMIT, Town Hall and the university area. Interiors and exact shop elevations are outside this model.

### Street and traffic checks

Run `npm test` for the movement and geometry regressions. The compressed
`tests/fixtures/car-lanes.json.gz` fixture contains nearby OpenFreeMap
transportation segments for Swanston Street, the State Library, Southern Cross
and Docklands (27 December 2026 tiles, © OpenStreetMap contributors, ODbL).
The tests compare the wheel positions with the City of Melbourne road survey
and check the first eight metres after summoning a car.

Refresh the core survey with `python3 scripts/update-city-detail.py` and the
peripheral survey with `python3 scripts/update-city-detail.py --extension`.
The latter adds City of Melbourne 2023 building footprints, road segments
with surface type and footpath records (CC BY) to the south and east. The
terrain height grid still comes from the core survey. Missing outer survey
records use OpenFreeMap geometry. Run `npm run publish:root` to rebuild the
branch-source copy and prune obsolete generated bundles. Pages builds from
source in CI.

In a running 3D view, inspect `#app` for `data-streets="worker"` and
`#drive-viewport` for the active preset, post-processing mode, frame time
and frame rate. The compact graphics button displays A·L, A·M or A·H when
automatic selection is enabled. Low uses an 8-bit colour pass with edge
smoothing. Medium and High use HDR on supported hardware.


## Google Analytics

The hosted simulator loads GA4 (G-657QTB400B) automatically with analytics and advertising storage denied. Cookieless measurement limits returning visitor and session reporting. Development and perf=1 sessions are excluded. The initial configuration sends a page view. Custom events include simulator_ready, transport_change (travel_mode), view_change (view_mode), camera_change (camera_mode), guide_open (guide_tab), place_tracking (action), map_relocate and simulator_reset. Register the parameters as event-scoped custom dimensions to break down GA4 reports. Custom events exclude coordinates, place names, chat and search terms.

## Courier runs and sound

Open **City Guide → Places → Start courier run**. Follow the straight-line guide to three mapped venues. Stop within 35 metres to earn 100 XP per delivery. Finish a run to unlock gold car paint. XP and the paint unlock are saved in this browser when local storage is available. Clearing the guide, selecting another destination, resetting or relocating ends the current run.

Enable **? → City sounds** to load the optional Howler audio. The engine follows vehicle speed, and nearby simulated tram bells pan relative to the camera. Audio pauses when the tab is hidden. The three original effects under `public/audio` were generated with Sound.

For a repeatable driving check, append `?perf=1&pilot=car` to the game URL. Check slow frames during street and storefront updates as well as average FPS. The pilot bypasses normal player steering and courier scoring.
