# Runtime benchmark

Run `node --experimental-strip-types benchmarks/compare-runtime.ts` from the repository root.
It exports baseline commit `ae88482` into a temporary directory, uses the installed
dependencies, compares deterministic simulation traces, and measures both versions.
The working branch and files are not modified; only `runtime-results.json` is written.
An optional first argument selects a different baseline commit.

For a quick measurement of the current tree, run
`node --experimental-strip-types benchmarks/runtime.ts`.

## Results

Original edge-wall sandbox, two guards, seed 42, free movement. Reported times
are the median of 15 batches across three fresh processes per version, alternating
baseline/current order. Each process warms up for 20 calls per workload.
The frame workload advances through 520 waiting frames, including AI ticks and
door operations, and rejects terminal game states. These are simulation CPU
timings, not React/SVG paint costs or browser FPS.

| Workload | Before (ms) | After (ms) | Improvement |
| --- | ---: | ---: | ---: |
| Two-guard snapshot | 9.060 | 0.342 | 26.5× |
| Free-movement frame | 13.795 | 0.544 | 25.3× |

Unchanged illumination dropped from 2.331 ms to a cache lookup;
the lookup is too short for a useful speedup claim. Raw samples, runtime version,
and the equivalence trace digest are saved in [runtime-results.json](runtime-results.json).
Timings vary by hardware and runtime; initial lighting and edits still incur
recomputation. These gains are for the measured sandbox, not a guarantee for every map.

## What changed

- Lighting previously recomputed whole-map coverage several times per frame.
  Environment now retains up to eight height layers until its immutable fixture
  array changes. Results are frozen; switches, doors, repairs, and replay fixture
  relocations invalidate them. Switch mounting is cached per grid and cell.
- Boundary IDs and locations are indexed once. Visibility rays visit crossed
  grid lines instead of every boundary. The original exact intersection predicate
  still decides tangencies and collinear intersections.
- Guard snapshots previously computed visibility that Game immediately discarded.
  Game now supplies the correct environment-aware visibility directly.
- Snapshot paths previously ran a fresh BFS for every path step. One distance
  field now reconstructs the whole path with the same neighbour tie ordering.
- Free movement no longer builds an unused intermediate snapshot on AI ticks.
  Throw-target enumeration reuses one blocker set for all candidate tiles.

## Correctness evidence

The comparison hashes every complete snapshot from a separate 600-frame scenario
against the committed baseline. It exercises movement, sneaking, distractions,
light/door interaction attempts, fixture relocation, guard repositioning, and
patrol/investigate/chase/search transitions. All snapshots match exactly, including
belief arrays, visibility sets, lighting, logs, and radio state.

Regression tests independently compare cached illumination with fresh coverage
after switches, door operations, repairs, and relocations; indexed rays with
exhaustive intersections; and whole paths with repeated next-step traversal.
All 328 tests and the production build pass. The existing bundle-size warning remains.
