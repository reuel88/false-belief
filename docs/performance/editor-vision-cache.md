# Editor vision geometry cache

Run `NODE_ENV=production bun scripts/benchmark-editor.tsx` from the repository root.
The benchmark uses the original sandbox, ten warmups, and the median of five
30-update batches. Geometry covers six guard cones with newly constructed blocker
sets, as the renderer does. Board render uses React server rendering; this measures
CPU rendering work, not browser layout, paint, interaction latency, or FPS.

Measured on the development machine, with production React for both revisions:

| Workload | Before (ms/update) | Cached (ms/update) |
| --- | ---: | ---: |
| Repeated guard geometry | 1.625 | 0.013 |
| Board server render | 7.024 | 3.289 |

Before is the unchanged vision-shape implementation from commit 8f5a19f. The only
change between these measurements was the geometry cache. These results are warm
cache measurements for stationary actors/world geometry, representative of camera
and selection updates. Cold geometry and constantly moving actors still raycast.
This is over 100x for the geometry kernel, about 2.1x for this render workload,
not a claim of 10x faster end-to-end editor performance.

The cache is weakly owned by immutable Grid instances and bounded to 256 entries
per grid. Keys include origin, facing, range, cone angle, and sorted blocker cells.
New grids, door changes, stance blockers, turning, and movement cannot reuse stale
results. Bounded eviction prevents unbounded growth during playback. The raycaster
and gameplay visibility rules are unchanged.
