# False Belief

A 2D top-down stealth game prototype about manipulating a guard's beliefs. Its first purpose is to make Bayesian reasoning observable and testable, not to create polished graphics.

## Run locally

Requires Node.js 22.13 or newer. From the project directory:

```sh
pnpm install
pnpm dev
```

Or use `npm install` and `npm run dev`. Open the local URL printed by Vite (normally http://localhost:5173).

```sh
pnpm test       # Core and actual XState integration tests
pnpm test:core  # Dependency-free simulation/math tests; Node 22+ only
pnpm typecheck
pnpm build
```

The pnpm lockfile is included. No secrets, backend, external assets, or API keys are required.

## The mission

You are the green circle. Retrieve the blue diamond and return to the marked exit at the bottom left. The red triangle is the guard. Walls block both movement and vision. Touching the guard loses the mission. The guard moves more slowly outside a chase.

| Control | Action |
| --- | --- |
| WASD / arrow keys | Move in four directions |
| Shift + movement | Sneak silently at half speed |
| Q, then click a highlighted tile | Aim and throw a decoy (three per run, max six tiles, clear line required) |
| P | Pause / resume |
| N | Advance one tick while paused; hold a direction to move |
| R | Restart with the same random seed |

The simulation pauses if the browser loses focus. Turn off the heatmap and vision in the debug panel to try a less assisted stealth experience. The amber crosshair is the guard's current destination, not necessarily the most likely exact player tile.

## Architecture

React uses native SVG shapes to render the board. No game engine is needed for this grid-based MVP. The simulation and probabilities are independent of React and can be tested headlessly.

```text
src/
  main.tsx                 React entry point
  App.tsx                  Board, input, simulation loop and debug dashboard
  style.css                Simple responsive desktop-first interface
  game/
    grid.ts                Grid, BFS, collision, line of sight
    level.ts               Map, patrol route and tuning constants
    perception.ts          Guard's observations from world state, seeded sound error
    belief.ts              Bayesian prediction and correction; probability helpers
    guard.ts               Utility scoring and guard-controller interface
    guardMachine.ts        XState v5 behaviour actor
    game.ts                Fixed-step world orchestration, goals and evidence log
  
tests/
  core/                    Dependency-free mathematical and simulation tests
  integration/             Actual XState actor and its interaction with the game
```

### Simulation loop (220 ms per tick)

1. Apply player input and produce sensory events.
2. Predict a new player-location distribution by propagating probability through legal movement edges.
3. Produce an observation from the guard's current position and facing. The guard can see only its unobstructed field of view and hear only sounds within graph-distance range.
4. Correct the belief distribution using visual contact, audible evidence and/or negative visual evidence.
5. Send an assessment to the XState guard actor.
6. Choose a reachable target from the distribution using a utility score, then take a pathfinding step.
7. Resolve capture/extraction and publish a read-only snapshot for React. The displayed field of view is recomputed for the new guard position; the next observation will occur next tick.

### Bayesian model

The prior is uniform over floor tiles, conditional on an intruder being somewhere in the level. Wall probability is always zero. For a candidate tile `x` and an observation `e`:

```text
predicted(x) = sum over y [P(x | y) * previous(y)]
posterior(x) = predicted(x) * P(e | x) / sum over z [predicted(z) * P(e | z)]
```

- Prediction: 50% stay, 50% split over legal adjacent tiles. Mix in a 0.3% uniform uncertainty floor to avoid irreversible zero probabilities. This floor is an intentional approximation, not an actual teleport action.
- Hearing: likelihood decreases with graph distance from the perceived origin. Footsteps are more precise than clangs; distant sounds may be perceived one tile away. A decoy is evidence of a *possible* player location, not an exact measurement.
- Negative visual evidence: visible tiles get a likelihood of 0.04 when no player is seen. This permits the guard to be uncertain rather than permanently ruling out a tile. The actual game vision sensor is deterministic.
- Direct sight: perfect position measurement for the MVP. Assign mass 1 to the observed tile.
- Simultaneous sound events: use the loudest audible event. Direct visual contact outranks sound.

The numerical likelihoods are game-design assumptions, not empirically calibrated sensor models. Repeated observations and the probability floor can affect calibration. The heatmap highlights cells above the uniform prior and scales relative to the highest probability; the debug panel reports actual percentages.

### Behaviour and utility

XState is deliberately not responsible for the mathematics or the world coordinates. It manages four guard behaviours:

```text
PATROL     -- audible evidence --> INVESTIGATE
INVESTIGATE -- target reached --> SEARCH
INVESTIGATE / SEARCH -- evidence expiry --> PATROL
ANY MODE   -- direct visual contact --> CHASE
CHASE      -- contact lost --> SEARCH (or INVESTIGATE on new noise)
SEARCH     -- new noise --> INVESTIGATE
```

Target selection scores each reachable cell by local probability mass (cell plus weighted neighbours), divided by travel cost, with a penalty for recently visited cells. Retargeting is throttled to reduce oscillation. Breadth-first search is sufficient for a small unweighted grid; replace with A* or a navigation graph later if necessary.

## Tests and validation

The scaffold includes tests for probability normalization, a hand-calculated Bayesian posterior, wall exclusion, prediction, negative evidence, sound ambiguity, occlusion, hidden-player information boundaries, utility scoring, movement, decoy consumption, deterministic replay and mission completion. The core suite uses a controller double so that it can run without React/XState packages. The integration suite exercises the actual XState actor.

Validated locally on 2026-12-23: `pnpm install`, all 23 Node tests (including real XState integration), `pnpm typecheck`, and `pnpm build` passed. Browser playtesting completed a full mission at tick 73 using keyboard events and single stepping. Pause, restart, movement, all seven overlay checkboxes, and a floor-click distraction were exercised. No browser errors were reported in the inspected diagnostics. Browser checks used the shared browser automation tools; there is no Playwright dependency or persisted browser test runner.

React Strict Mode is enabled. Actors are created and stopped inside the same effect lifecycle, and interval cleanup prevents duplicate loops. Restart creates a fresh simulation with seed 42. Snapshots copy belief arrays so UI consumers cannot mutate simulation probabilities.

## Suggested next iterations

1. Tune guard movement and evidence weights after playing the first map. Gameplay values are in `level.ts`; inference and utility assumptions are in `config.ts`.
2. Further calibrate the separate suspicion/intruder-presence model. Location belief remains conditional and sums to one; suspicion is a separate binary posterior.
3. Add multiple guard actors, individual belief maps, and explicit observations shared over radio. Avoid double-counting the same report.
4. Add persistent environmental clues (doors, disturbances, moved objects), including observation timestamps and reliability.
5. Make guard decisions more expressive, e.g. expected information gain from checking a room versus immediate pursuit.
6. Consider continuous movement and Canvas/Phaser only when the SVG/grid prototype is limiting gameplay. Keep the inference engine renderer-agnostic.

## Deliberate MVP limits

One guard, one level, fixed orthogonal movement, desktop keyboard and pointer controls, no animations beyond simple markers, no hiding-place interaction, no procedural generation, no persistence, and no learned player model. The guard does not learn new behaviours by itself; Bayesian inference updates its beliefs about location. A successful route is verified, but difficulty still needs broader human playtesting.

## Evidence and dashboard details

Perception emits a discriminated union of sight, sound, and empty-area evidence with tick-scoped IDs and sensor provenance. Correction consumes those reports; utility receives only the distribution, guard position, geometry, and visit history. Clangs carry no claim about player intent. Sound events exist for one tick and are consumed once; simultaneous sounds are reduced to one report. Each empty-area scan concerns a new time-indexed location variable after Markov prediction, rather than replaying an old scan. The 4% miss likelihood despite deterministic visibility is a deliberate gameplay approximation, not a calibrated sensor model. Contradictory zero-total likelihood preserves the previous valid prior; invalid likelihoods throw instead of producing NaN.

Independent overlays show heat, occluded vision, patrol waypoints, planned path, destination, last confirmed location, and sound rings. Patrol lines connect waypoints schematically; the planned path follows actual walkable cells. The dashboard includes current coordinates, decision policy, latest observation, total mass, peak cells, and Shannon entropy in bits. Entropy describes location uncertainty, not intruder presence. Player/world log entries are separate from guard intel entries.

Known limits: walking and sneaking now have step ripples alongside distraction rings. Speed is configured through the tick constant rather than an in-game speed selector. Evidence IDs are local to each run; persistent or externally supplied reports would need an explicit deduplication store. Unconfirmed investigation can expire after 32 ticks without positive evidence and suspicion below 25%; a confirmed sighting or theft prevents return to patrol. SVG updates are discrete, with no interpolation. The fixed-step loop slows under browser throttling rather than catching up elapsed wall time. No remote changes or Git commits were made; the supplied directory was not a Git repository.

## v0.2 — Suspicion and theft discovery

The guard now maintains a separate binary intruder-presence probability, initially 12%. Sound updates use Bayes' theorem with different likelihoods under intruder-present and intruder-absent hypotheses. Footsteps are stronger evidence than ambiguous clangs. Empty scans reduce presence according to the conditional location mass actually inspected, before location correction. Between ticks, presence relaxes toward the initial prior with retention 0.985, an explicit open-world entry/exit approximation. Location entropy and presence are different dashboard values.

Direct sight confirms presence. Discovering the empty data location confirms theft through the same occluded field of view as other visual observations. The objective report is emitted once per mission; it supplies no player coordinates and does not reset the location distribution. Theft is a latched fact. For this closed mission, the policy conservatively treats the intruder as still present after theft discovery: empty scans change location belief but never erase theft knowledge. This is a gameplay assumption, not proof that a thief cannot have left.

XState adds `panic`: after discovering theft the guard sweeps belief-selected destinations every tick and retargets every three ticks. Direct sight takes priority and starts chase; losing sight returns to panic. Sounds still influence panic destinations through belief correction, allowing distractions during extraction. Routine investigation remains slower. The patrol now explicitly visits the objective room. Walking carries seven graph-distance tiles; sneaking remains silent at half speed. Faint green floor outlines mark valid distraction landings, and the status bar reports walking/sneaking.

Validation: 29 automated tests pass, covering binary Bayes, negative evidence, theft persistence, legitimate discovery, one-time reporting, walking versus sneaking, distraction redirection, and panic/chase transitions. The pre-existing default-map completion regression also passes. Difficulty tuning remains provisional: the verified walk-only route still works, intentionally preserving multiple approaches. Additional human playtesting should measure whether abilities feel useful beyond the controlled scenarios; no claim of a statistically measured success-rate improvement is made.

The v0.2 browser UI was loaded and its version and valid-throw highlighting inspected. The automated browser mission replay timed out and was not counted as a successful v0.2 browser completion; mission completion is covered by the passing headless integration regression.

Distraction aiming: press Q or click **Aim distraction** to reveal valid green landing tiles. Click a valid tile to queue a throw and leave aiming mode. Q toggles aiming; Esc cancels it. Invalid clicks retain aiming without spending a decoy. Restart and focus loss cancel aiming. Aiming runs the simulation at 25% speed (880 ms per tick, configured by `aimTimeScale`). Throwing or cancelling restores normal speed. Manual pause takes priority and single-step still advances exactly one tick while paused, including during aiming.

Step ripples: each successful walking step emits a gold expanding ring, clipped to floor tiles reachable within the seven-tile acoustic graph range. Sneaking emits a small faint dashed ring for movement feedback only and remains completely silent to the guard. Blocked moves and stationary ticks emit nothing. Rings stay at the original step location, fade over five simulation ticks (1.1 seconds at default speed), and freeze while paused. The Sound events toggle controls both step and distraction rings. Visual expansion does not delay hearing: the guard receives footsteps on the movement tick.

Guard reactions appear above the guard: gold **?** for a heard sound, red **!** for visual contact, and red **!!** for discovering the theft. Badges follow the guard without rotating and last six simulation ticks (1.32 seconds), freezing on pause. Fresh reports refresh sound/sight badges; theft discovery remains visible for its full duration. They are driven by actual perception reports, not every player-generated noise, and remain visible when debug sound overlays are disabled.

For A/B playtesting, the sidebar **Audible sneaking (3 tiles)** checkbox switches sneaking between silent and three-tile graph-distance hearing (default). The next successful step uses the chosen setting, including while single-stepping. Walking remains seven tiles and sneaking remains half-speed. Audible sneaking emits an actual footstep observation and a gold three-tile ripple; silent sneaking keeps the tiny dashed movement ripple. Existing ripples keep their original range, and toggling off does not erase evidence the guard already heard. The preference survives mission restart, but resets to enabled on page reload. Sound overlays can be hidden independently without changing hearing.

Sound after pursuit: when visual contact is lost, new audible evidence continues to correct the predicted location belief. It also queues a destination reassessment that survives the sound's one-tick lifetime, with a two-tick retarget cooldown. The evidence log reports whether the new utility calculation changed the destination or retained it. Direct vision remains authoritative while the player is visible; a clang does not automatically override a recent confirmed location. Queued reassessment never reapplies old sound evidence.

When the guard hears a sound without seeing the player, it turns toward the perceived sound origin after its movement step. Its triangle and occluded field of view reflect that facing immediately; new visual detection is evaluated on the next simulation tick. Looking toward a noise does not directly set the movement target, which still comes from belief-based utility. Visible players take priority, and a sound at the guard's own tile leaves its facing unchanged.


## Persistent confirmed-intrusion searches

A direct sighting now latches `intrusionConfirmed` until mission restart. Presence stays at 100% after confirmation: this is a deliberate closed-mission policy that assumes the intruder still needs to be found, rather than treating silence as proof they left. Theft remains a separate fact. XState also records confirmed sightings in its own context, preventing expired evidence from returning a confirmed guard to patrol even after sound interruptions.

After losing sight, the guard performs a methodical sweep of six named map areas (rooms and connecting corridors). Selection ranks remaining location mass against travel cost, with a small coverage incentive. It commits to an area until its reachable tiles have been visually inspected, selecting unseen destinations inside it. Only actual empty-area perception reports mark coverage, while Bayesian negative evidence continues to reduce probabilities there. Once all areas are inspected, coverage resets and another sweep begins. Custom levels without area definitions use their connected floor as one search area.

Sound can interrupt the sweep and request a belief-based investigation; coverage is retained. A fresh sighting resumes chase. Theft discovery switches to the faster panic movement policy while retaining area coverage. No room-search input contains the hidden player position. The sidebar shows confirmation and the selected search area. Restart clears confirmation and coverage.

Validation: 43 tests pass, including 300 expired-evidence assessments without a return to patrol, silent/noise-only patrol recovery, confirmed presence across 498 empty scans, area partitioning, unreachable-cell exclusion, multi-area coverage, repeat sweeps, and the existing default-level mission-completion regression. Type checking and production build also pass. Area boundaries are hand-authored for this map; broader human playtesting remains needed to tune search difficulty.

Latest browser validation supersedes the earlier timed-out v0.2 attempt: a full UI mission completed at tick 73, with chase/search/panic and no return to patrol after confirmation. Capture and distraction-during-search were also exercised. A separate controlled browser search covered all 237 floor tiles across six areas over 1,200 ticks. See `PLAYTEST.md` for methods and limits. The extended sweep is now a regression test; all 44 tests and strict TypeScript pass.

## Deliberate search choreography

Search areas now define doorway/entrance cells and an ordered set of inspection viewpoints. On selecting an area from its belief mass and travel cost, a guard outside it approaches the nearest reachable entrance, then pauses to look in four directions. It follows the area's viewpoints in a stable order, checking remaining unobserved tiles afterward. It commits to each destination until arrival; changing probability weights alone do not make it zigzag between viewpoints.

Ordinary inspection takes two ticks per direction (eight ticks total); panic takes one tick per direction (four total), configured in `config.ts`. The normal simulation perception pass observes each new facing on the following tick. Inspection never marks a room clear by itself: only real empty visual observations contribute coverage. Sound evidence cancels the current sequence so the guard can investigate, while preserving checked tiles; direct sight immediately resumes chase. The sidebar exposes the current intent: entering, checking entrance/corners, or sweeping.

Validation after this change: all 47 tests, strict TypeScript, and production build pass. The 1,200-tick coverage regression now uses the deliberate planner, its pauses and facing changes; it still covers all 237 floor tiles and repeats sweeps through all six areas. Added checks for committed destinations, entrance/viewpoint reachability, four-direction inspection, and shorter panic pauses. The earlier browser playtest predates this choreography; the new motion is ready for manual playtesting.
