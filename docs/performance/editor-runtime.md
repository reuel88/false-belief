# Editor runtime performance

The dominant avoidable cost was rebuilding and reconciling the complete SVG world
on camera and selection updates. A stationary level repeatedly raycast vision cones,
rebuilt lighting/actor JSX, and recreated every editing handle. Selection also reran
full scenario validation despite the draft not changing.

## Changes

- Separate memoized world layers from the camera and editable overlay. Preserve SVG
  drawing order and all world inputs; no custom comparator ignores changed props.
- Keep preview snapshots, overlays, and default facing references stable.
- Retain the editing surface through camera-only updates; refresh it on draft,
  playback, selection, tool, drag, stroke, or callback changes.
- Validate scenarios only when the draft changes.
- Avoid same-cell drag/paint updates and unchanged context-anchor updates.
- Cache bounded vision geometry; see [cache details](editor-vision-cache.md).

## Measured result

Mounted production React editor, original sandbox, isolated headless Chrome 159,
1440×1000 viewport on the development Mac. Each workload has 10 warmups and seven
batches of 40 actions; values below are medians in milliseconds per action.

| Workload | Before | After | Speedup |
| --- | ---: | ---: | ---: |
| Pan buttons | 7.205 | 0.160 | 45.0× |
| Zoom buttons | 7.093 | 0.203 | 35.0× |
| Alternate furniture selections | 16.140 | 2.635 | 6.1× |

A separate optimized run measured 0.163 ms for pan; results are not a single lucky
sample. [Raw batches and browser checks](editor-runtime-results.json) are retained.
Before used the pre-optimization files, including the existing uncommitted
multi-object editor feature. After includes both scene isolation and the cone cache.

These timings include event dispatch, synchronous React rendering/commit, and a
forced SVG layout read. They exclude asynchronous camera interpolation and GPU
paint. This is a 10×+ win for editor navigation update CPU work, **not** a claim of
10× FPS, loading speed, every editing action, or simulation speed. Changes to level
geometry and replay frames still rebuild the scene correctly. Cold cones still raycast.

## Reproduce

```sh
bun scripts/run-editor-runtime-benchmark.ts /tmp/editor-after.json
```

Chrome defaults to the macOS application path; set `CHROME_BIN` elsewhere. It uses
its own temporary profile, no existing tabs, and removes the profile on exit.
No server or new dependency is required. Timing uses the real browser clock, not
Chrome virtual time (which would produce misleading zero-duration batches).

To compare a saved baseline without replacing worktree files, put the old
`editor.tsx`, `editor-canvas.tsx`, `game-board.tsx`, and `vision-shape.ts` in a folder:

```sh
EDITOR_BENCH_BASELINE=/path/to/baseline bun scripts/run-editor-runtime-benchmark.ts /tmp/editor-before.json
```

The runner substitutes only those four modules at bundle time. Run comparisons
sequentially with other builds/tests stopped. The harness also asserts vision
invalidation/restoration after turning a guard, lamp removal/restoration, selection
highlight updates, and furniture deletion/restoration. The regular suite passes
393 tests, including geometry cache invalidation/eviction and editor group operations;
TypeScript and the production build pass.
