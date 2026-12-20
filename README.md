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
- Early prototype: stylised extrusions rather than photogrammetry; collision only checks loaded building footprints (not pedestrians, vehicles, water or every obstacle). Aerial relocation may rely on incomplete footprints until relevant tiles load.
- Map and live Wiki APIs require internet access and can fail or be rate limited. The app uses an offline starter list for the Wiki panel; it does not ship offline map tiles.
- No secrets, paid APIs, analytics, dedicated backend or database. Public service availability/terms can change.
