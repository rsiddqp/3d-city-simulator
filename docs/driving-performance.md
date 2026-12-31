# Driving performance

Run `npm ci` and `npm run dev`. Append `?perf=1` to the local URL for manual play. Use `?perf=1&pilot=car` or `?perf=1&pilot=bike` for scripted playback. Reload to restart. The route follows samples derived from bundled road polygons through the CBD, Southbank and Docklands. It uses the same path at 32 and 10 m/s respectively. It overrides controls and collisions, so use manual play to check handling and rail contacts.

Each console line beginning with `slow` describes the interval from one animation callback to the next when it exceeds 33 ms. Values are milliseconds of elapsed CPU-side work. Map and shadow entries record events. A shadow pass is included in render time. Query and swap are nested within larger jobs, so adding all fields double-counts work. The panel ranks cumulative time. It cannot attribute GPU stalls or time waiting for the browser compositor.

## Baseline

Instrumentation commit 5fd0d5a, Chromium with SwiftShader, 720 × 460, development build. The original diagnostic path used coarse waypoints. The later road-derived path corrects a building crossing. The following bike sample covers 121 slow intervals containing a Three.js render, excluding the first render. It covers part of the route. The first car capture ended during startup.

| Measured scope | Intervals | Total ms | Peak ms |
| --- | ---: | ---: | ---: |
| Traffic | 121 | 1975.5 | 175.3 |
| Render submission | 121 | 1125.0 | 80.2 |
| Geography | 113 | 962.8 | 236.6 |
| HUD | 92 | 522.5 | 41.3 |
| Terrain | 57 | 127.0 | 77.2 |

The covered MapLibre view rendered four times including entry. Three of those events fell in the sample above. The renderer requested shadows on all 121 intervals and changed quality once. The initial geography interval included 1369.6 ms of work, with a 1.4 ms mesh swap. The initial render took 1145.4 ms. The software renderer dominated wall time, so these rankings describe measured scopes only.

## Implementation and limits

- The worker clips triangles to 192 m squares, transfers typed attributes and bounds, and keeps a separate survey index. This trades additional memory for less foreground processing.
- Compact, medium and high terrain budgets are 185 / 300 / 440 calls and 240k / 480k / 750k triangles per primary view. Actors, landmark groups, shadows and postprocessing are additional. The budget can suppress geometry in dense areas.
- The scheduler limits admissions to one tile per update. Initial warmup prepares nine tiles. WebGL defers uploads until meshes become visible. An admission limit cannot guarantee one physical upload.
- The per-tile query adapter follows MapLibre 4.7.1 internals. Recheck it when upgrading. A single tile query, message deserialization, actor network refresh or buffer upload can still exceed 3 ms. Existing tiles retain their data until eviction.
- Vehicle simulation uses a 60 Hz accumulator with collision substeps, discards gaps above 250 ms and caps catch-up at six ticks. Tests cover constant-speed interpolation at 30, 60 and 120 Hz, wraparound and a simulated suspension. They do not establish delivered display rates.
- Full-route top-speed visual continuity, real WebKit recovery, hardware frame pacing and zero allocations remain unverified.

## Production smoke checks

Chromium with SwiftShader, 480 × 320. Both vehicles reached the driving canvas on the road-derived path. These short captures use different builds and viewport sizes from the baseline and cannot establish a speedup. The bike check preceded the last source-query batching change. The car check includes it.

| Car scope after entry | Samples | Median ms | Peak ms |
| --- | ---: | ---: | ---: |
| Tile admission | 14 | 0.4 | 1.6 |
| Terrain update including admission | 23 | 0.3 | 25.7 |
| Geography including source queries | 23 | 0.9 | 84.1 |
| Source queries | 22 | 0.9 | 9.1 |
| Traffic | 23 | 8.3 | 48.0 |
| Render submission | 23 | 9.0 | 59.7 |

These are slow frames containing a render after the initial render. The 3 ms streaming target was missed. On the bike, eight admissions had a median of 0.4 ms and a peak of 0.7 ms. The car and bike simulation tests also compare final state after four seconds of turning at all three presentation rates. Test inputs bypass external traffic.
