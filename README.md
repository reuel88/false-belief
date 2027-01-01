# False Belief

**Chosen direction:** single-floor pixel isometric presentation with edge-based walls and doors. Boundary-aware level editing and versioned saves/replays are available; the sandbox and all four campaign missions now use edge partitions. Solid tiles remain available for pillars and filled spaces.

Open **Edge walls test** for a separate two-room prototype using walls and a shared door on tile boundaries. Both tiles alongside a partition remain walkable. Use E at the door, watch the guard operate it, and collect the data in the other room before returning to extraction. Existing isometric/top-down views, camera controls and interaction prompts work here. Campaign maps and the sandbox now use boundary walls and doors. The editor supports boundary layouts and version 2 recordings; this experimental tab does not record or update campaign progress.

Boundary geometry is shared by body collision, guard routing, grid movement, vision, throws and light coverage. Closed doors block crossing the edge rather than filling a tile; guard routing includes operable door edges, with opening/closing handled by the existing guard behaviour. Occupied thresholds prevent closing. Solid tiles remain supported. `edge-test-level.ts` authors the prototype; boundary editing and import/export are available in Base layout; the built-in campaign and sandbox use the same format. Scenario and recording version 2 preserve boundary geometry, while version 1 files remain readable.

Nearby usable objects now highlight and show an upright **[E] action** prompt in both Play views. Reach is a 1.5-tile radius from the player's precise position, with walls and intervening closed doors blocking access. The target door itself can be opened. The nearest usable object is selected, retaining the current target until another is at least 0.2 tiles closer or the current one leaves reach. The prompt keeps its screen size while zooming and follows the camera; aiming hides it and disables environmental interactions. Existing nearby-object buttons remain available for choosing another object. Linked lights are operated from their switches, moved cases use their new positions, and occupied doors cannot be closed. Interaction commands still queue until the next simulation decision tick and are revalidated there. Existing recordings use the updated reach checks.

Play now opens in **Isometric · pixel** view with a **1.75× follow camera**. The camera allows small movements inside a central buffer, then eases after the player and stops at the board bounds. Adjust **Zoom** (1–3×), scroll over the board, use **Fit map** for the complete overview, or **Follow player** to restore 1.75×. Following and zoom lock while aiming; zoom preferences survive restart and switching views. Top-down and editor views retain their full-map framing. Use the **Top-down / Isometric · pixel** buttons above the board to compare views without restarting the run. This is a single-floor presentation of the existing simulation: original block sprites, textured floors, shallow walls and upright objects. Walls fade near actors for readability; their collision and sight blocking remain unchanged. The player retains the monochrome-in-shadow / mint-in-light distinction, and guard reaction/radio indicators remain visible.

With Free movement enabled, WASD/arrows follow screen directions in isometric view. Grid mode keeps its original four map axes (diagonal on screen). Movement speeds remain in world tiles per second. Clicking a highlighted diamond throws to the corresponding simulation tile. View switching clears held movement keys; press them again to resume. Lighting, guard cones, sound ripples, interactions, campaign progress and replay simulation use the existing rules. The editor and replay view remain top-down. New free-movement recordings accept bounded fractional directions so screen-relative input replays correctly.

The visual implementation is in `src/rendering/isometric-projection.ts`, `isometric-pieces.tsx` and `pixel-character.tsx`; it adds no 3D engine or asset dependency. Artwork is an initial style study, with smooth lighting/vision overlays retained for clarity. The earlier multi-floor prototype is preserved on local branch `prototype/multi-floor-mansion`.

The previous 0.5× feel is now the **1× baseline**. Physics frames are 40 ms and decision ticks are 440 ms; tick-based waits, detection increments and turning therefore retain their previous real-time pace. Walking defaults to 3 tiles/s, sneaking to 2.5 and guard patrol to 1.5. Overall speed defaults/reset to 1×; 0.5× remains available for extra slow motion. New recordings use engine 1.3; imported 1.2 speed fields are halved once. Frame/tick counts and saved best-tick records remain comparable; elapsed milliseconds now reflect the new baseline (twice the previous simulation-time values).

Search now requires a confirmed intruder. Completing an unconfirmed investigation returns to Patrol, unless repeated disturbances trigger the Suspicious inspection first. Confirmed guards resume Search after investigating a new clue.

Free movement now uses two guard travel speeds: patrols use the separate **Guard patrol speed** control (default 1.5 tiles/s); investigation, search, chase and theft panic match **player walking** (default 3 tiles/s). Player sneaking defaults to 2.5 tiles/s and does not affect guard patrols. Updating player walking updates non-patrol guard movement. The sidebar retains separate turning control, but provides one guard patrol slider and removes the other independent guard travel sliders and chase bonuses. Stationary inspections and authored waits remain. Older recording speed fields remain accepted but no longer affect free-movement guard travel; legacy grid mode retains its tick-based timing.


Current version: **v1.0 — playable stealth puzzle campaign**. The app opens on a four-mission campaign with briefings, optional challenges, debriefs, and saved progress. The original two-guard facility remains the finale and is also available through **Open original sandbox**. The level editor includes layout editing, replay controls, and AI comparisons. Use **Inspect guard** in play to switch the heatmap, patrol route, target, search intent, suspicion, and evidence log; all guard vision fields remain visible.

All guards now use the same Balanced behaviour rules in gameplay, the editor, and replay simulations. Personality controls and the personality comparison experiment have been removed. Legacy personality fields remain readable in saved scenarios, but do not affect gameplay; older recordings may therefore produce different outcomes. Distinct, visibly identifiable guard types are a future idea.

Guards now enter **Suspicious** after discovering repeated reopenings of the same door or repeated light outages. Only after repeated discovered disturbances, they enter **Suspicious**, stop and briefly scan the area. If that check finds nothing, they return directly to Patrol and resume their authored route. New evidence interrupts the check; confirmed intrusion keeps the existing search/chase behaviour. Patrol uses the guard patrol speed setting. Authored facing directions and custom stop wait times are preserved. Only changes each guard actually discovers count; guard-opened doors are excluded. Door discoveries accumulate within 120 simulation ticks. Repeated-disturbance memory can trigger inspection; completing that inspection returns the guard to patrol. An amber marker identifies the state. Suspicion does not confirm an intruder or enable instant detection in shadow; confirmed intrusion still triggers persistent search.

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
| WASD / arrow keys | Move freely; combine directions for diagonals (disable Free movement for four-direction grid steps) |
| E | Interact with the first nearby lamp, supply case, or door; nearby buttons choose a specific object |
| Shift | Toggle sneaking on/off (default); choose hold-to-sneak in the sidebar |
| Q, then click a highlighted tile | Aim and throw a decoy (three per run, max six tiles, clear line required) |
| P | Pause / resume |
| N | Advance one frame while paused; hold a direction to move (20 ms free / 220 ms grid) |
| R | Restart with the same random seed |

The simulation pauses if the browser loses focus. The heatmap is off by default; enable it in the debug panel to inspect guard beliefs. Turn off vision too for a less assisted stealth experience. The amber crosshair is the guard's current destination, not necessarily the most likely exact player tile.

## Speed tuning

Open **Speed tuning** in the gameplay sidebar. Sliders apply live; numeric inputs apply on Enter or when leaving the field. Tune player walking and sneaking, calm patrols, investigation/search, theft panic, chase speed relative to walking, and guard turning. The default chase multiplier is **1.01×**, or 1% faster than walking; the panel displays the resulting chase speed.

**Overall simulation speed** changes the pace of the whole game, including radio and detection timers, in either movement mode. **Aiming slow-motion speed** multiplies that rate when slow-motion aiming is enabled; pause-to-aim stays paused. Individual movement and turning controls require free movement. Values use simulation seconds, so overall speed scales their real-time effect.

Changes preserve the current run and take effect on its next frame. They survive mission restart; **Reset speeds** restores the current defaults without restarting. Recordings include movement/turning changes and reproduce them on replay. Overall and aiming rates are playback controls, so recorded simulation frames replay at normal speed. Settings are session-local and return to defaults when opening a fresh play screen.

## Guard personalities

**Guard personalities** is off by default in the gameplay sidebar. All guards use Balanced behaviour while it is off. Enable it to use each guard's assigned personality and select different profiles. Switching restarts the mission; saved selections are restored when re-enabled. The toggle and selections survive a mission restart. Recordings store the effective profiles used in that run.

## Visual glimpses

Every unconfirmed visual glimpse triggers an investigation, even below a personality's normal suspicion threshold. Guards choose a destination within the reported coarse area, finish identifying visible movement first, then visit and inspect that area. Personality still controls the inspection duration. The lead takes priority over routine light maintenance and closing a door behind the guard; required door opening and radio pauses without confirmed visual contact still apply. A glimpse does not itself confirm an intruder or start a chase, and radio suspicion thresholds remain unchanged.

## Distraction aiming

Aiming with **Q** or **Aim distraction** pauses time by default. Choose a valid landing tile to throw and resume, or press **Q / Esc** to cancel and resume. Invalid targets keep aiming paused. A separate manual pause remains active after throwing or cancelling.

Enable **Slow motion while aiming** in the sidebar to use the previous 25% speed instead. The setting applies immediately and survives restarting the mission. Both free and grid movement use this setting; guards, radio calls, detection, and delayed distractions share the same paused or slowed clock.

## Movement comparison

**Free movement** is on by default in the sidebar under **Gameplay experiment**. It moves both the player and guards continuously. Combine WASD or arrow directions for diagonals; diagonal movement has the same speed as straight movement. Bodies slide along walls and cannot pass through closed doors. The player walks at 6 tiles per second and sneaks at 3. In free movement, chasing guards move at 6.06 tiles per second (1% faster than walking), including when reacquiring a visible player. Patrol, investigation, search and panic speeds retain their existing settings; door pauses still apply, and radio pauses apply only without visual contact. Footsteps occur per tile of actual travel rather than per input frame.

Turn the toggle off to compare the original grid movement without restarting. Changing modes snaps actors to their current tile centres and preserves the run, inventory and guard memories. Restart keeps the selected mode. Maps, objects, patrol waypoints and belief heatmaps remain tile-based; editor placement still snaps to tiles.

Free movement uses fixed 20 ms frames. Guard beliefs, radio delays and inspection timers retain their 220 ms tick cadence. Confirmed guards also check visual contact every movement frame, immediately resume pursuit on reacquisition, and face the observed player rather than their previous search waypoint. Guard vision uses continuous positions, and confirmed guards pursue the observed position within a tile. Vision cones follow the actual moving body and facing. The browser accumulates elapsed time and runs fixed movement frames to catch up short rendering stalls. A 100 ms cap prevents large jumps after a long suspension; losing focus pauses play.

New recordings use engine format 1.2 and store the initial movement mode plus changes during the run. They support 11,000 input frames (about 220 seconds of free movement). Replay controls and edit markers use frames, with elapsed seconds displayed. Existing 0.9–1.1 recordings keep their original grid timing. Editing a facing or route preserves actors’ fractional positions; moving an actor in the editor places it at the chosen tile centre.

## Architecture

React uses native SVG shapes to render the board. No game engine is needed for the tile-based world and continuous actor movement. The simulation and probabilities are independent of React and can be tested headlessly.

```text
src/
  main.tsx                 React entry point
  app/
    workbench.tsx          Navigation, campaign integration and shared draft state
  game/
    world/                 Grid, environment, sound propagation and level types
    ai/                    Perception, beliefs, guard policies and XState actors
    simulation/            World updates, commands/snapshots and timeline edit API
    config/                Gameplay rules and AI tuning
  rendering/
    game-board.tsx         Shared SVG board for gameplay and editor
    guard-marker.tsx       Guard symbols, facing and reaction indicators
    board-geometry.ts     Shared SVG coordinate helpers
  gameplay/
    play-screen.tsx       Gameplay loop, input, controls and intelligence dashboard
    controls/             Keyboard-control state such as toggle/hold sneaking
  editor/                 Layout tools, draggable canvas and timeline interface
  replay/
    recording.ts          Recording format and validation
    replay-session.ts     Deterministic seeking and playback
    timeline.ts           Frame projection, edit patches and take branching
    experiments.ts        Headless AI comparisons
  scenarios/              Scenario validation, authored sandbox levels and game factory
  campaign/               Missions, saved progress and mission selection
  styles/
    app.css               Shared application styles

tests/
  core/                    Mathematical, spatial and architecture tests
  integration/             Guard behaviour, gameplay, editor and replay tests
  instant-game.ts          Compatibility fixture with explicit default test level
```

Source and test filenames use **kebab-case**, including React components (`game-board.tsx`). Component and class names remain PascalCase. Imports point directly to their owning modules rather than compatibility barrels.

`game/` imports only other simulation modules and its XState dependency. It does not import React, UI features, replay tooling or authored scenarios. The `Game` constructor receives an explicit level; the scenario factory supplies maps and guard controllers. Commands and snapshots live in `game/simulation/snapshot.ts`, so consumers can reference their types without depending on the engine implementation.

Gameplay and the editor both render through `rendering/game-board.tsx`. Replay and scenario modules remain headless and are usable by automated tests. The application workbench connects these features. Architecture tests enforce these dependency boundaries and filename conventions.

Small cohesive modules, including the belief calculations and grid operations, stay together. UI overlays remain in the shared board until extracting one has a concrete reuse or maintenance benefit.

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

The sidebar now uses a **Sneaking sound** slider from 0–15 tiles instead of an audible-sneaking checkbox. Set it to 0 for silent movement with a faint dashed ripple; positive values produce footsteps and a gold ripple at the selected range. Sneaking remains half speed. The setting applies to the next successful step, survives restart, and defaults to 3 on reload. Existing ripples and previously heard evidence remain unchanged.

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

## v0.3 — Independent guards

The shared `Game` now owns player input, inventory, objective state, capture/extraction, and time. Each `GuardAgent` owns its XState controller, belief distribution, seeded random stream, suspicion, confirmed sightings, theft knowledge, evidence history, patrol progress, target, visited cells, and room-search coverage/choreography. Agent updates consume perception reports rather than player coordinates. All guards sample the world before any guard moves, and their random streams are keyed by stable guard IDs, so guard iteration order does not change their observations.

`MULTI_GUARD_LEVEL` supplies the default two-guard mission: A follows a roaming patrol and B patrols the eastern rooms. The original `LEVEL` remains a single-guard regression fixture. Additional guard definitions require distinct IDs and distinct controller instances. Either guard can capture the player. Player movement, decoy consumption, and objective collection happen once per tick regardless of guard count. Restart constructs fresh agents, and effect cleanup disposes every XState actor.

In v0.3 (or with radio disabled), there is no guard communication. A guard seeing the player or discovering missing data does not alert the other. Their beliefs and search areas can disagree, and they may independently investigate the same sound. The original v0.3 fixture uses balanced guards; the current browser mission adds personalities and radio coordination. Guards do not block each other's movement, so they can overlap or pass through one another. This avoids doorway deadlocks but is a visible MVP limitation.

Validation: 54 automated tests cover the existing single-guard behaviour plus independent sight/theft knowledge, isolated hearing, per-guard logs and belief arrays, secondary-guard capture, single inventory consumption, restart/disposal, deterministic replay, iteration-order independence, and a complete two-guard mission (tick 155). Type checking and production build pass. The two-guard UI has now passed browser playtesting: full extraction at tick 155, secondary-guard capture, independent states and dashboard selection, aiming slowdown, pause, and rapid restarts. A stale-timer/disposed-actor issue was fixed during testing. Final validation is 55 passing tests plus TypeScript and production build. See PLAYTEST.md for methods and limits. Broader difficulty balancing still benefits from human playtesting.

## Guard pacing and breathing room

Guards now stop at patrol waypoints and turn left, right, then forward before moving on. Normal patrol and sound-location inspections last 6–8 ticks (1.32–1.76 seconds); stable guard-ID offsets give A and B different durations. On losing sight, a guard briefly checks escape directions before searching (3–5 ticks, or two ticks after confirmed theft). Continuous visual chase is not delayed. New visual contact, audible evidence, or theft discovery interrupts a pause immediately.

Room-search viewpoint inspections are more deliberate: three ticks per direction normally, one during panic. Actual perception uses each facing; pauses do not mark unseen cells searched. All pauses advance only with simulation ticks, so manual pause freezes them and distraction aiming slows them with everything else. The board displays “Looking…” when there is no higher-priority reaction badge, and the sidebar shows the guard's current activity.

These changes intentionally alter patrol timing. Updated deterministic completion routes finish the single-guard regression at tick 88 and the two-guard regression at tick 119. Hearing and vision ranges are unchanged. Automated coverage includes stopping, turning, proceeding, staggered timing, sight/sound interruption, and investigation inspection. The new pacing still needs human feedback to establish whether it feels easier; the earlier browser playtest predates these pauses.

Latest browser pacing check: both guards visibly stopped and turned left/right/forward at patrol waypoints with their distinct six/eight-tick pauses, then resumed movement. Sound interrupted A's inspection at tick 81. The updated two-guard UI mission completed at tick 119 without captured runtime errors or warnings. See PLAYTEST.md for details and the distinction between browser checks and automated investigation/sight-interruption tests.

## Gradual visual detection (enabled by default)

The sidebar **Gradual visual detection** experiment replaces immediate recognition with a per-guard temporal sensor. While the player is actually inside the unobstructed field of view, a dark red identification wave advances one tile per simulation tick. It identifies the player when its radius reaches their distance: one tile can identify in one tick, six tiles take six ticks (about 1.32 seconds at normal speed). The guard stops briefly to focus during acquisition. Once a guard confirms an intrusion, its entire current vision cone stays dark red and subsequent visual contact identifies the player immediately, including after losing sight.

The first frame of an unconfirmed contact emits a coarse `glimpse` observation: a small patch of possible locations rather than a perfect location measurement. It raises suspicion modestly, updates location beliefs, cancels look-around pauses, and triggers investigation with a question-mark badge. It does not set confirmed intrusion or `lastConfirmed`. Continuous contact emits one glimpse, not repeated independent Bayesian corrections. Other visible tiles can receive negative evidence, but the glimpse patch is excluded from that empty-area report. Sounds continue to provide separate evidence and can turn the guard toward the player.

Before confirmation, breaking sight fades the wave by two tiles per tick and ends the contact episode. No hidden player position is retained by the detector; after sight is broken the guard investigates its beliefs. A quick reappearance can benefit from residual progress until it fades completely. Re-entering view starts a new glimpse episode. Confirmed intrusion and theft knowledge remain permanent. A guard with confirmed sight or discovered theft bypasses gradual acquisition thereafter; other guards require their own confirmation or a sufficiently trusted radio report (v0.4). Walls, facing, and vision range still limit perception, and confirmation does not reveal a hidden player. Physical contact still captures immediately, and missing-data discovery is unchanged.

The overlay uses the sampled vision footprint and guard origin from the observation that advanced the wave, clipped to visible floor tiles. This keeps walls and the recognition radius aligned; after movement or loss of sight, the fading sampled footprint can lag the current cone by a tick. Hiding the vision overlay affects only rendering. Aiming slowdown and manual pause apply to detection through the shared simulation clock. Switching the experiment resets unconfirmed wave progress on the next tick without clearing confirmation; turning it off restores instant recognition. Its selection survives restart and defaults to on after reload.

Tuning lives in `config.ts`: wave speed, fade rate, glimpse likelihoods, and ambient-glimpse likelihood. Fear, superstition, fleeing, and friendly-fire responses are future ideas tracked in TODO.md; no emotional model is implemented yet. Existing regression fixtures explicitly test instant-detection compatibility, while the new detection suite covers the default gradual mode, distance, occlusion, glimpses, fading, toggles, independent guards, contact capture, and a successful two-guard mission (the current radio-gated route waits 22 ticks and extracts at tick 80). Browser detection and reacquisition checks are recorded in PLAYTEST.md.


## v0.4 — Communication and trust

**Guard radio communication** is enabled by default in the sidebar. Ordinary sounds and brief glimpses stay local while a guard investigates. A guard sends one **Possible intruder** call when accumulated suspicion reaches 80%, and can send another only after calming below 25% and becoming suspicious again. Identifying the player triggers one **Intruder confirmed** call; discovering missing data triggers one **Theft confirmed** call, including when it is new information after a sighting. Reacquiring an already confirmed intruder does not repeat the alert. Reports arrive three simulation ticks later (0.66 seconds at normal speed); pause and aiming slowdown affect this delay. Radios cover the whole map, including through walls, and never relay received reports or copy another guard's belief map.

Reports carry their original source, event ID, observation tick, reliability, and observed location or coarse glimpse region. Receiver trust multiplies sender reliability: defaults are 85% trust and 90% reliability, producing a 76.5% weight. A sight or theft report at or above 70% weighted confidence confirms intrusion; weaker reports raise suspicion without confirmation. Possible-intruder reports prompt investigation but never confirm intrusion, regardless of confidence. Trusted theft reports trigger panic. Radio confirmation keeps the cone dark red and removes future visual acquisition delay, but a report never starts a chase or changes the **Last confirmed location** field: those require direct sight. The confirmation reaches visual perception on the next simulation tick, since all guards sample perception before applying delivered messages.

Location reports are spread by the movement model for their age, then conservatively mixed into the receiver's belief. Only the strongest usable spatial report in a delivery batch is applied. Direct sight and newer personal sightings take precedence. Theft reports establish missing data, not the player's location. Empty observations remain local. Reports older than 20 ticks are discarded. Event IDs deduplicate multiple witnesses and repeat delivery; locally heard events are not counted again over radio. Confirmation alerts are not repeatedly broadcast, and no report loops are possible.

After confirmation, guards also radio their current room-search claim. Teammates prefer other available rooms after the claim arrives. If both choose the same room, the lower guard ID retains it and the other replans; claims refresh every 12 ticks, expire after 36, and are released when the sender leaves room-search mode. A claim does not mark a room cleared. If all remaining rooms are claimed, a guard may still search one rather than become stuck. This is delayed, cooperative room allocation, not omniscient coordination or collision avoidance.

The sidebar shows the selected guard's latest report, receipt tick, weighted confidence, messages in transit, and teammate room claims. Blue **Sending…**, **Receiving…**, or **Radioing…** badges appear above guards during radio exchanges. Sending begins on the observation tick; receiving begins when the delayed report arrives. Both pause movement for three ticks (0.66 seconds normally), even during pursuit, while perception continues. Each guard can begin a new radio pause at most once every eight ticks, so repeated traffic cannot immobilize them. Badges remain for six ticks after the latest radio activity. Routine room-claim refreshes do not interrupt movement. Switching radio off clears radio pauses and badges, pending messages, and room claims on the next tick, but does not erase information already learned. Restart clears communication history and guard knowledge while retaining the toggle preference.

Tuning is in `config.ts`. Level guard definitions optionally override `reportReliability` and receiver `trust` keyed by sender ID. Trust is fixed rather than learned; v0.6 supplies personality defaults, with explicit per-sender overrides taking precedence. Defaults are game-design assumptions, not calibrated probabilities. Existing instant-detection regression fixtures also disable radio to preserve v0.3 isolation checks; new radio integration tests exercise the enabled default, delay, trust, deduplication, sight precedence, search claims, toggle cleanup, deterministic guard-order independence, restart, and a complete default mission. Human playtesting is still needed for communication readability and difficulty.


### Sneak controls

The sidebar **Sneak control** selector offers **Toggle** (default) and **Hold**. Toggle mode switches sneaking on/off with each Shift press; holding the key does not repeatedly toggle. Hold mode sneaks while either Shift key is down. The movement status updates immediately, including while paused; movement remains half speed and uses the existing audible-sneaking setting. Switching modes and restarting clear active sneaking, while restart keeps the selected control mode. Losing browser focus clears held keys and pauses the game; a toggled sneak preference remains active when you resume. Reload defaults to Toggle.


## v0.5 — Persistent environmental evidence

The default mission now includes three switchable lamps, two movable supply cases, and four doors. Stand on or orthogonally beside one and press **E**, or use its named button beneath the board. E selects the first nearby object. Actions happen on the next simulation tick, before movement; while paused, press N to perform the queued action. Interactions are silent. Cases move between two authored positions and can be put back; they are small props that do not block movement. Lamps can be switched back on. Restart restores the environment.

Switching off a lamp removes its illumination; overlapping lamps still light shared floor. Darkness slows identification without reducing vision range. Guard cones retain full reach, blocked by walls and closed doors. Confirmed guards reacquire immediately when facing a player in range, including in darkness. Hearing is unchanged.

Changed objects persist after the player leaves. Guards notice a moved case or disabled lamp only when its current position enters their normal, wall-occluded landmark inspection cone. Fixed landmarks remain inspectable in darkness even where the player could hide. Each guard discovers each revision independently, once; restoring an object before inspection leaves no new clue. Restoring it after discovery does not erase what a guard already learned. A fresh disturbance creates a new revision. Existing missing-data discovery remains confirmed theft; cases and lamps are ambiguous clues, not automatic confirmation.

A discovered clue displays a question-mark reaction, names the object in the observation and evidence log, raises suspicion, and prompts investigation. Location belief receives only a weak, spread-out historical hint around the object. Guards are not told the player's current location or the time the change occurred. Current sight and empty views take precedence over historical clues. Clues can contribute to the existing 80% suspicion radio threshold; ordinary discoveries do not automatically trigger a call. Radio reports preserve the original clue ID and historical uncertainty, and direct/radio rediscovery cannot repeatedly increase confidence in the same clue.

Validation covers interaction reach, persistent changes and restoration, independent discovery, shared provenance, duplicate suppression beyond radio-cache expiry, walls, overlapping lights, dark concealment and negative evidence, close-range sight, direct-sight precedence, radio gating, restart, and complete extraction with the west lamp disabled (tick 80). Browser playtesting verified delayed lamp discovery, moved-case investigation after leaving the area, restoration before inspection, and no repeated clues; see PLAYTEST.md. Difficulty still needs human feedback.

This version implements moved objects and disabled lights alongside the existing stolen-data evidence. Doors and guard light restoration are implemented below. Additional missing-item interactions remain future work; v0.6 adds personality-specific bulb replacement. Light coverage is a discrete tile rule, not a continuous lighting simulation.


### Guard maintenance and doors

The default browser level is `INTERACTIVE_LEVEL`, with doors in the west office, central office, data-room entrance, and storage entrance. Earlier level fixtures remain available for isolated regression tests. Doors start closed. Use **E** or a nearby named button to open/close them. Closed doors block player movement, vision, thrown distractions, and light propagation. They do not currently attenuate sound. A doorway occupied by the player or a guard cannot be closed. Door operations are silent in this version.

Guards route through openable doors, stop for two simulation ticks with **Opening door…**, then continue through. They do not walk through a closed door. Room searches can traverse doors as well. Player-opened doors are ambiguous persistent clues when inspected, with the same provenance and deduplication rules as other environmental changes. Guard-opened doors are considered routine, so neither the opener nor its colleagues generate a false alarm from that opening. Before confirmed intrusion, guards stop for two ticks to close doors after crossing, including doors they found already open. Merely suspicious guards still close doors. Confirmed guards leave them open during pursuit and searches. Confirmation during crossing or closing cancels the closing task. Guards wait beside an occupied doorway with **Waiting for doorway…**, then show **Closing door…** when clear. Occupancy is checked again after all actors move, and a rejected close is retried. Guard-operated doors remain normal activity. Locks and forced entry are not implemented.

After noticing an off lamp, a guard remembers its location, approaches it, and stops for three ticks: **Checking light…**, then **Restoring light…**. Repair restores the actual lighting but does not erase evidence, suspicion, or confirmed intrusion. Direct sight, heard sounds, acquisition, and radio pauses take priority; the guard retains the task and resumes inspection when the interruption ends. It may inspect a lamp another actor already restored, since it cannot know a remote fixture's state without approaching it. Shared door and repair changes commit after all guards have sampled and acted, preventing guard iteration order from changing perception.

Each guard separately remembers outages it actually witnessed during a rolling 120-tick interval. Repeated noticed outages use stronger suspicion evidence and log possible sabotage; unseen on/off flickers are not counted as witnessed failures. The sidebar lists noticed outage counts. These remain uncertain clues and use the existing suspicion threshold for radio calls. Restart clears tasks and history. v0.6 adds personality-specific interpretations, inspection times, and bulb replacement.

Validation includes blocked movement/sight/throws, occupied-door protection, ordinary versus player-opened doors, guard opening pauses, room searches through doors, lamp approach and restoration, repeated outages, sight interruptions, outage-memory expiry, and guard-order independence. The interactive mission has a complete tested extraction route at tick 86 (25-tick opening wait; player opens three doors). Browser playtesting verified both guards closing behind themselves on patrol and A leaving doors open after confirmation; see PLAYTEST.md. Browser playtesting of repair actions and human pacing feedback remain pending.


Door-closing regression tests additionally cover crossing in both directions, already-open doors, suspicious versus confirmed guards, radio confirmation mid-crossing, direct sight during the closing pause, occupied doorways, a new occupant arriving during the closing tick, and two guards crossing a shared doorway without becoming stuck.


### Investigation ghosts

**Investigation ghosts** is enabled by default in the sidebar. A translucent lavender copy of the player marker shows each investigating guard's intended destination, labeled A or B. Shared destinations use one A/B marker. Ghosts follow target changes and disappear when the guard leaves investigation mode, including for patrol or chase. They do not reveal a true player position or change AI behaviour. The selected guard's ordinary target crosshair is hidden while its ghost is shown; disabling ghosts restores the normal destination overlay. The preference survives restart and defaults to on after reload.


## v0.6 — Guard personalities

The browser starts with **Methodical A** and **Impulsive B**. Select a guard, then choose its personality in the sidebar. Changing either personality restarts the mission; ordinary restarts keep both choices. Reloading restores the defaults. Balanced preserves the previous behaviour.

Personality is split into two independent parts in `src/game/ai/personality.ts`:

- **Belief assumptions:** starting suspicion, suspicion decay, ambiguous-evidence strength, assumed missed sightings, sound localization uncertainty, default radio trust, and interpretation of repeated outages.
- **Action policy:** suspicion required to investigate or radio, patrol and investigation stop lengths, room inspection pacing, and light maintenance.

Methodical and Impulsive deliberately share identical belief assumptions. Given the same observations, they reach the same posterior but can choose different actions. Paranoid starts suspicious and interprets recurring outages as possible sabotage. Careless starts relaxed, discounts ambiguous clues, and performs brief checks. Experienced localizes sounds more precisely and considers bulb faults. Inexperienced trusts reports more and inspects uncertain locations slowly. These are fixed game-design assumptions, not learned traits or calibrated probabilities.

Methodical, Experienced, and Inexperienced guards replace a bulb on the second noticed outage within the existing memory window. Replacement takes extra stationary ticks and restores the lamp, with an activity indicator and log entry. Each guard attempts replacement once per lamp per mission; it does not prevent the player switching the lamp off again. Other profiles restore lights without replacing bulbs. All guards can turn toward an audible sound even when they choose not to investigate it.

Personalities do not change physical visibility, hearing range, darkness, or closed-door rules. Direct confirmation always triggers pursuit and permanent alertness. Fear, superstition, fleeing, and friendly fire remain future experiments in TODO.md.

Simulation coverage checks differing decisions from identical beliefs, personality priors and sound uncertainty, radio thresholds, inspection timing, bulb replacement, persistent confirmation, guard-order independence, and a complete extraction. Human playtesting remains necessary to judge difficulty and readability.


### Sound propagation experiment

The sidebar's **Sound passes through walls** toggle defaults to on in the browser. Footsteps and distractions use straight-line circular hearing distance through walls and doors. Footstep rings draw uninterrupted circles, and the guard's sound-location inference uses the same distance rule. Turn it off to restore floor-path hearing around walls. Vision remains blocked by walls and closed doors.

Separate sliders adjust walking and distraction hearing distance from 1–15 tiles, and sneaking from 0–15 tiles (defaults 5, 3, and 9). The distraction slider changes hearing range, not throw range. Set sneaking to 0 for silence; there is no separate audible-sneaking checkbox. Changes affect new sounds immediately, persist on restart, and reset on reload. Existing ripples retain the settings of their original step.


## v0.7 — Player behaviour prediction

**Predict player movement and intent** defaults to on in the browser. Each guard independently estimates whether the player is roaming, heading for the data, or heading for the exit. The sidebar shows these hypotheses, the number of observed transitions, estimated movement frequency, and recent direction. These estimates are conditional on an intruder being present; they do not increase intrusion suspicion by themselves.

`src/game/ai/player-prediction.ts` implements a small intent filter and a mixture of movement models. Consecutive confirmed sightings supply observations of movement or waiting. Moving closer to a known destination increases that intent's weight; moving away reduces it. A Beta-style movement estimate starts at a 50% chance of moving each tick, adapts to observed moves/stops, and remains bounded. Recent direction biases likely next steps, fades over time, and expires after 12 ticks. Estimates gradually forget old behaviour so players can change tactics.

The model changes the prediction stage of the existing location filter. It moves probability to adjacent floor cells, favouring recent direction and plausible goals while retaining alternative directions and the existing uncertainty floor. Sight, sound, and empty-view evidence still correct the result afterward. The resulting belief map influences investigation destinations and which rooms guards search. Direct visual contact still overrides prediction; this does not grant interception coordinates or perfect tracking.

No hidden player position, movement input, or inventory enters the model. Gaps in sight do not invent movement samples. Glimpses, footsteps, decoys, and radio sightings can affect existing location beliefs but do not teach exact movement habits. Theft raises the escape hypothesis only after that guard discovers it or accepts a trusted theft report. Both the objective and extraction location are assumed known map landmarks. Closed doors remain physically enforced; the prediction model, like the original, assumes floor routes may become available as doors open.

Turning prediction off restores the original unbiased movement transition. Switching either direction clears learned habits on the next tick, while retaining current location beliefs, confirmed intrusion, and known theft. Restart clears habits but keeps the toggle choice; reload restores the default. Headless legacy fixtures retain the original model unless `Game.step({playerPrediction:true})` enables the experiment.

This is an approximate factorized intent/location model with fixed likelihood weights and decaying movement counts, not a full joint HMM or POMDP planner. It does not identify player personalities, learn routes across missions, share learned habits over radio, or compute expected information gain. Those remain optional research extensions rather than dependencies.

Tests cover intent learning, waiting, heading expiry, changing tactics, impossible movement, reacquisition gaps, misleading sounds, local versus reported theft, hidden-data isolation, normalization, toggle reset, changed search destinations, guard independence, and complete extraction with all current default experiments enabled. Browser playtesting on 2026-12-24 verified observed movement/waiting, no learning from sounds or glimpses, independent guard histories, fading direction confidence, toggle/reset behaviour, delayed theft knowledge, and a full extraction at tick 66. A matched on/off replay changed location probabilities but retained the same room-search route; the visible effect can be subtle while guards finish planned room checks. Human difficulty and readability tuning remains open.


## v0.8 — Emergent deception

Use **Next distraction delay** in the sidebar to choose immediate sound or a delay of 1–12 simulation ticks. Aim and throw as before, then leave while the timer runs. Gold squares show armed devices and remaining ticks; grey squares show spent devices. Inventory is consumed at placement. Timers stop while paused, use the normal slowed simulation while aiming, and fire once. Sound distance and wall settings apply when the device fires; an emitted wave retains those settings. Multiple timers can fire on the same tick with separate waves and event identities.

The default-on **Compare clues and recognise diversions** experiment gives each guard its own short evidence history:

- An isolated clang is uncertain and has 70% of the original sound influence.
- An independently observed disturbed object within three floor steps and twelve ticks supports the noise, raising its influence to 95%. Try combining a moved case or opened door with a delayed distraction nearby.
- Seeing an old sound location empty marks it checked; two such leads within 24 ticks reduce later clang influence to 45%. An empty check is not proof of a trick: the player might have left.
- A guard recognises a spent device only within two tiles and actual line of sight. This resolves its matching sound as a diversion and lowers later clang influence to 30% for 80 ticks. The matching sound receives 15% influence if heard on the discovery tick.
- Seeing the player elsewhere while a clang sounds resolves that competing lead as a diversion. Direct sight still controls pursuit. Footstep evidence retains its normal influence.

These weights affect both uncertain intrusion evidence and the sound's location correction. They are game-design weights, not calibrated probabilities that an event is fake. Nearby corroboration can outweigh distrust, giving combined deception more value than repeating isolated throws. Sight and theft confirmations remain permanent; finding a decoy never tells the guard where the hidden player went. Spent-device radio reports can raise suspicion but do not inject a current player location. Guards do not share learned distrust over radio.

The **Conflicting evidence** section shows unverified, supported, checked-empty, and diversion leads. Histories hold at most six clangs for 40 ticks. Device recognition is deduplicated per guard; repeatedly seeing the same device does not renew distrust. Only spent devices are inspected in this version. Restoring an environmental object before discovery still removes its current clue, allowing staged evidence to be combined with the existing lamps, doors, and movable cases.

Turning comparison off restores the original sound interpretation and disables new device recognition, while physical timers keep running. Switching clears the comparison memory next tick without clearing existing location beliefs or confirmed alerts. Already inspected devices are not rediscovered on a mode switch. Restart clears world devices and guard histories while retaining the delay and toggle choices. Browser defaults enable the experiment; legacy headless fixtures opt in using `deceptionEnabled:true`.

Regression coverage includes exact timer firing, inventory, invalid throws, simultaneous devices, sound provenance through gradual detection, line-of-sight discovery, corroboration, conflicting sight, empty checks, distrust recovery, non-spatial radio reports, guard independence, and full extraction after an audible delayed distraction. Browser playtesting and human difficulty tuning of v0.8 remain pending.


### Calm patrol movement

A guard on patrol with no confirmed intrusion and suspicion below 25% moves one tile every **4 ticks** (about 0.88 seconds at normal speed), instead of every 2 ticks. Existing waypoint stops, look-around behaviour, and personality inspection durations remain intact. The activity label identifies calm patrol movement.

Investigation and confirmed search retain the 2-tick travel cadence. Chase and theft panic retain their faster movement; radio use, door actions, and inspection pauses still stop movement as before. Light-maintenance travel also keeps its existing cadence. Once an intrusion is confirmed, that guard cannot return to calm patrol speed. Timed extraction regressions use updated routes for the slower patrol rhythm.

Browser checks on 2026-12-24 confirmed both calm guards move at ticks 4, 8, and subsequent four-tick intervals between stops; their personality-specific look-around pauses remain. A heard step switched Guard A to two-tick investigation travel, with door-opening pauses preserved. Walking defaults to 5 tiles and its ring reaches a five-tile radius. The sneaking slider supports 0, 1, and 15; zero produces no hearing evidence and a dashed ripple, while positive settings produce gold ripples and a sufficiently loud step alerts the guard. The removed audible-sneaking checkbox is absent, and the range survives restart. No console errors were observed.

### Sweeping guard vision

Guards now turn their actual viewing direction gradually: at most 45° per tick during patrol, investigation, and ordinary search, or 90° during chase and theft panic. At normal speed, a calm about-face takes four ticks (0.88 seconds), passing through diagonal directions. Sounds, movement, maintenance, and look-around actions all use the same turn limit. Movement remains independent of facing.

Vision rendering, detection, and empty-space observations use the actual facing, never the intended destination of a turn. Patrol and room inspections wait until the guard faces each inspection direction before counting its observation dwell; turning therefore adds time to those stops. Tests cover intermediate bearings, sensing during a turn, shortest-path turns, inspection dwell, and updated full extraction routes. Browser playtesting verified both guards’ intermediate bearings in stepped and real-time play, plus a full extraction at tick 107; see PLAYTEST.md. Walking sound defaults to 5 tiles and sneaking to 1 tile.


### Slower radio calls and quieter walking

Radio transmission and report delivery now take 6 ticks (1.32 seconds at normal speed). Sending and receiving each hold the guard stationary for 6 ticks, with the radio indicator visible. Reports reach teammates only after the transmission delay. Existing suspicion/confirmation thresholds and the protection against indefinitely extended pauses are unchanged. Walking sound now defaults to 3 tiles; sneaking remains at 1 tile. The sidebar describes the configured radio timing. Automated tests cover delayed delivery, stationary calls, indicators, and complete extraction routes; browser playtesting verified six-tick sending/receiving holds, six-tick delivery, the three-tile walking ripple, and successful extraction at tick 107 (see PLAYTEST.md).


## v0.9 — Level editor and simulation laboratory

The workspace has **Missions**, **Play**, and **Level editor** tabs. The editor has one editable canvas and an always-visible timeline; there is no separate Simulation lab tab. Use the Take selector to switch between Base layout, recorded runs, and edited takes.

### Create a scenario

Open **Level editor**, choose a tool, then click tiles to paint walls/floors or place the player, exit, data, guards, patrol stops, doors, lamps, and supply cases. Select a guard to choose its personality and initial facing. Patrol stops are visited in click order; clicking an existing stop removes it. Add up to four guards. Create a blank map with custom dimensions or restore the original draft. Set the scenario name and simulation seed, then choose **Play this scenario**.

The draft is separate from the running scenario. Invalid drafts remain editable but cannot run or export: all floor must connect, markers and patrol stops must be on floor, spawns must be distinct, and every guard needs a patrol stop. Painting walls/floors resets authored search rooms to the connected-floor fallback. The editor explains this change; custom room regions, entrances, viewpoints, trust weights, light radii, and moved-case positions can also be authored in exported JSON. Closed doors are traversable for connectivity validation because actors can open them.

**Export scenario** downloads versioned JSON; **Import scenario** validates it before replacing the draft. Coordinates use row-major cell IDs (`y * width + x`), and rows use `.` for floor and `#` for walls. Maps are limited to 5–32 columns and 5–24 rows. Drafts live in memory: export to keep them across reloads.

### Record and replay

Play automatically records up to 1,000 simulation ticks, including waits, movement, sneaking, interactions, timed distractions, and experiment settings on each tick. Opening the editor or lab captures the current run. Restart or a personality change starts a new recording. The captured scenario includes the actual guard personalities and initial seed.

In **Level editor**, use the timeline, previous/next tick buttons, or playback to inspect and edit a recording. **Review this run** opens its recorded take directly; selecting **Base layout** returns to the authored draft. AI comparisons are available in the expandable **Compare AI configurations** section. The original simulation is rerun deterministically; forward playback reuses its actors, while seeking backward reconstructs the initial world. Guard beliefs, radio messages, doors, device timers, and theft knowledge are recreated rather than restored selectively. Select either guard to inspect its behavior, recent events, and search intent. **Export recording** / **Import recording** transfers the complete scenario and tick inputs. Gameplay recordings target engine version 1.0; edited takes use version 1.1 and include timestamped edit events. Version 0.9 recordings remain compatible because the underlying simulation rules are unchanged; later engine changes may require migration.

Opening another tab ends the live session; returning to Play starts fresh. The previously captured recording remains available until another live run is captured or a recording is imported. Export recordings and experiment results to retain them across reloads. The last retained recording is a bounded prefix when a run exceeds 1,000 ticks.

### Repeatable comparisons

**Run comparisons** executes the same commands under three configurations: recorded settings, prediction disabled, and all guards using the Balanced personality. Choose one to four consecutive seeds, beginning at the recording seed. Every configuration gets identical seeds and commands. Results show completion/capture/unresolved outcome, elapsed ticks, first intrusion confirmation, alerted guards, originated radio reports, and decoys consumed. Exported results include the source recording.

These are matched-command experiments, not adaptive player strategies. An input may become ineffective when a configuration catches the player sooner or changes a door's state. “Playing” means the recorded commands ended before the mission resolved; it is not a win. Experiments yield periodically to keep cancellation and controls responsive, and stop on cancellation or tab exit. Runs are bounded to 12,000 total simulated ticks.

Implementation: `src/scenarios/scenario.ts` validates and compiles scenarios; `src/replay/recording.ts` validates recordings, `src/replay/replay-session.ts` executes playback, and `src/replay/experiments.ts` runs comparisons. `src/editor/editor.tsx` and `src/app/workbench.tsx` supply the interface. The main game and SVG board now take their level explicitly, including map dimensions, objective, exit, and guard definitions. Agents still receive only legitimate observations.

Validation covers malformed imports, custom maps, authored-level round trips, replay of a complete 107-tick extraction, backward seeks, settings changes, deterministic comparisons, and cancellation. Browser playtesting verified an authored 11×9 scenario, exact replay at all 29 positions of its completed run, timeline controls, file round trips, repeatable comparisons, and cancellation. A stale comparison-progress message was fixed and rechecked; see PLAYTEST.md.


## v1.0 — Playable stealth puzzle campaign

The **Missions** screen presents four authored scenarios in order. Select a card to read its briefing and optional hint, then start the mission. Complete extraction to unlock the next mission; optional challenges never gate progression.

| Mission | Focus | Optional challenge |
| --- | --- | --- |
| Quiet entry | One guard, patrol timing, waiting, and quieter footsteps | Extract without any guard confirming an intruder |
| False alarm | A service-door crossing, uncertain sounds, and a movable supply case | Extract after a guard hears a distraction |
| After hours | Two guards, switchable lamps, doors, and maintenance | Extract after a guard discovers a changed light, door, or case |
| False belief | The original two-guard facility, radio reports, and persistent search | Extract after a guard discovers the theft |

The first three maps are new: 13×9, 17×11, and 19×13. The finale retains the original 23×15 facility. Each map has authored room-search regions, entrances, and inspection viewpoints. Guards retain the same observation-driven rules and never receive hidden player coordinates. Missions have multiple physical approaches; no action script or forced ability-use objective dictates a guard's movement.

The in-game briefing and hint remain available above the board. On capture or extraction, the debrief shows elapsed simulation ticks, actual sneaking steps, distractions consumed, and whether an intruder was confirmed. Successful runs show whether the mission's optional challenge was earned. **Next mission**, **Mission select**, retry, and **Review this run** connect the campaign to replay inspection. The last mission returns to selection, where campaign completion is shown.

Progress is stored in this browser under `false-belief-campaign-v1`. Each completed mission retains its best tick count and whether its challenge has ever been earned; these may come from different runs. Captures and abandoned runs do not unlock missions. Invalid/older stored progress is safely ignored. If browser storage is unavailable, progress still works for the session and the mission screen explains that it could not be saved. Clearing browser site data clears campaign progress. Editor scenarios, imported recordings, and lab comparisons do not award campaign completion.

Gameplay experiment controls remain available during missions. Completion and best ticks reflect the settings chosen for that run; this is not a competitive leaderboard. Changing a guard's personality restarts the run, as before. Switching tabs ends the current live session and captures its recording; returning to Play starts a fresh run. The original sandbox is always available without campaign unlocks.

Implementation: `src/campaign/missions.ts` contains scenario and briefing data; `progress.ts` tracks run outcomes, challenges, unlocks, and persistence data; `mission-select.tsx` provides selection and onboarding. Campaign records use replay engine version 1.0, with continued 0.9 compatibility.

Automated validation completes all four missions and their optional challenges at ticks 46, 120, 68, and 107 respectively, using explicit player command sequences. The first mission also verifies a matched walking attempt gets caught while a timed sneaking attempt succeeds without confirmation. Replays reproduce each complete outcome. Additional tests cover locked missions, failed runs, best-result retention, optional challenge requirements, corrupt stored data, and recording compatibility. Browser playtesting completed all four missions and challenges, verified selection/unlocks/debrief actions and recording review, and checked saved completions, best times, and badges across reloads and later failed attempts (see PLAYTEST.md). Human real-time difficulty balancing remains open.

### Patrol stop direction

In the level editor, select a guard and a numbered **Patrol stop** in the sidebar. Choose **Face chosen direction**, then use the eight-direction compass; the map arrow shows where the guard will look. Enable **Custom wait duration** to choose how long it watches at normal speed. Guards turn smoothly before the wait starts, then continue their route; sounds and sightings can interrupt. **Look around** keeps the existing arrival-based scan. Unconfigured stops retain their personality-based timing. These settings are included in scenario exports and recordings.

### Editing on the simulation board

The level editor uses the same board renderer as gameplay, with paused guard vision, fixtures, and patrol routes. **Select / move** lets you drag player spawn, exit, data, guards, fixtures, and the selected guard’s numbered patrol handles. Click a guard or patrol handle to inspect its settings; use **Selected object** to identify overlapping items. Green/red drop previews indicate valid/invalid placement. Player and exit may share a tile, and routes may cross objects. Moving a case preserves a valid adjacent interaction destination.

Wall/floor painting and object placement remain separate tools. Undo/Redo (Cmd/Ctrl+Z and Shift+Cmd/Ctrl+Z) retain up to 100 edits across editor/test navigation, including imports and route settings. Focus a canvas object to move it with arrow keys; Escape cancels a drag. **Test from start** launches a fresh run; **Return to editor** stops that run and makes its recording available on the editable timeline. Select **Base layout** to return to the authored layout. Test movement never overwrites the draft. Export scenarios to keep drafts beyond the current session.

### Editing while scrubbing

Scrub or step to a frame, then drag objects or change a guard’s **Facing now**, patrol route, stop direction, or wait duration. Editing pauses playback and creates a new take. The original remains in the Take selector. Diamond markers identify edit times; click a marker to return to that frame. Undo/Redo switches between edit versions. Export a take to keep its original scenario, commands, and edit events together; takes otherwise remain available for the current session, including when navigating to Play or Missions.

A take reconstructs the same simulation history up to the edit, then applies the changed fields without resetting beliefs, suspicion, radio messages, inventory, or environmental changes. Moving/rotating a guard clears its interrupted local movement/look action and visual acquisition, while preserving confirmed-intruder knowledge. Future player commands are replayed against the edited world, so outcomes may change. Editing earlier discards later edit markers in the new take. Playback past the recorded commands appends waiting ticks with the last experiment settings, up to 1000 ticks. Editing a terminal frame reopens that moment for simulation; it does not award campaign progress.

The first timeline-editing version supports player, guard, fixture, exit and uncollected-data positions, guard facing, and patrol routes/settings. Terrain painting, personalities, and adding/removing objects are available in **Base layout**. Playback is paused when leaving the editor.

### Radio calls during pursuit

In free movement, guards keep moving toward a directly visible, confirmed player while sending or receiving radio reports. The original grid mode retains its radio pauses for compatibility. Radio badges and delivery timing remain active. Without direct visual contact, the existing radio pause still applies; reacquiring the player resumes pursuit immediately. Glimpse identification behaviour is unchanged.

Lighting now comes only from active lamps. Brightness fades with distance within each lamp's radius; overlapping sources add brightness up to full illumination. Walls and closed doors block light, and opening doors allows spill through the doorway. The floor uses smooth radial gradients with the same lamp range and falloff, clipped to unobstructed floor coverage. Detection still samples brightness per tile; overlapping visual gradients blend together, while detection adds their brightness up to full illumination. Tile tooltips show the exact detection brightness. Areas without lamps are dark, including custom levels with no fixtures.

Lighting never reduces guard vision range; walls and closed doors still block sight. With gradual detection enabled, the identification wave travels at 25–100% of its normal speed depending on the player's tile brightness. Confirmed guards still reacquire immediately when they can actually see the player. Turning gradual detection off bypasses acquisition delay and lighting-related delay. Fixed environmental clues retain their existing inspection rules. Lamp radius can be edited in the level editor; this changes both illumination and concealment.

**Detection speed in darkness** in the sidebar adjusts the minimum identification speed from 5–100% (default 25%). Sliders apply live; numeric entries apply on Enter or blur. Dim light blends toward 100% in full light. The setting survives restart, is stored in recordings, and has its own reset button. It works in both movement modes; confirmed guards and instant-detection mode bypass this delay.

The player marker has two appearances: a near-black silhouette with a white outline below 20% illumination (In shadow), and fully green at 20% or above (Exposed). It switches without an intermediate colour fade. This threshold also triggers instant identification in the normal cone or the enabled narrow cone. The status also shows the exact illumination percentage. These labels describe lighting, not invisibility: detection timing still follows brightness and confirmed guards identify immediately. Environment lighting remains smooth. The shared marker also updates in editor and replay views.

**Long-range light recognition** is enabled by default in the gameplay sidebar and can be switched off for comparison. It adds a 30° recognition cone reaching 10 tiles alongside the normal wide, six-tile vision cone. Players at 20% illumination or brighter are identified immediately inside the narrow cone, including where it overlaps normal vision. Players below 20% illumination remain unseen beyond normal range; inside the normal cone they use gradual detection. Exposed players are identified instantly in either cone, even when long-range recognition is disabled for the normal cone. Walls and closed doors block both cones. The narrow extension sweeps with the guard's facing and appears faintly dashed when vision overlays are enabled. The toggle applies live, survives restart, and is included in recordings. Disabling it removes the extension but does not erase existing confirmation.

**Light switches:** the default sandbox has switches near the extraction-room entrance, office door and data-room door. Press E beside a switch to turn its linked lights on/off. Guards that discover a disabled lamp walk to its switch to restore the group; personality-driven bulb replacement still happens at the lamp. Each lamp can have one controlling switch; a switch can control several lamps. Unlinked lamps remain directly interactive for older levels.

In **Level editor → Base layout**, choose **switch**, place it on a floor tile beside a doorway, then select it with **Select / move**. Tick lamps under **Linked lights**; dashed lines show the connections. Empty switches can be placed before lamps are linked. Deleting a lamp removes its links; deleting a switch makes its lamps directly interactive again. Switch placement, links and interactions are included in scenario exports and recordings. In recorded takes switches can be moved, while link editing stays in Base layout.

Exposed players (20% illumination or above) bypass the detection wave in the normal cone as well as the enabled narrow cone. The long-range toggle controls only the extension. Players in shadow still use gradual acquisition within the normal cone; walls, doors and facing remain required.

## Boundary authoring and saved takes

In Level editor → Base layout, open **Edge walls and doors**. Choose a vertical or horizontal unit edge using tile-corner X/Y coordinates, then place/replace a wall or door, or remove the edge. Select an existing edge in the list to edit its coordinates. **Load two-room template** replaces the draft (Undo restores it). Export/import preserves version 2 boundary geometry and linked door fixtures. Play and editor preview create version 2 recordings for these layouts; scrubbing and replay retain the boundaries and door state. Geometry changes belong in Base layout; actor and patrol edits remain available in recorded takes. Boundary doors use the edge panel rather than tile dragging. In Base layout, choose Edge wall, Edge door, or Erase edge, then click or drag across highlighted canvas edges. Each segment supports Undo.

## Furniture and crouching cover

In Base layout, place chairs, counters, solid desks or cabinets. These initial objects occupy one tile. Chairs only block movement; counters and desks conceal crouched players; cabinets block standing and crouching sight. Shift uses the existing sneak toggle/hold preference and lowers the player sprite. Posture changes detection immediately, with a short visual transition. Curved gold stripes inside each guard cone identify low-cover shadows: crouch there to hide from that guard. Other guards may still see you from another angle. Use **Load cover practice** in Edge walls and doors for a small test layout. Multi-tile furniture and rotation remain follow-ups.

## Light heights

Ceiling lights sit at height 3; floor lamps at 1.2. Counters are 1.1 high and tall cabinets 2.4. Lighting rays slope from each source to the floor or the player's posture (0.7 crouched, 1.6 standing). Low furniture can cast short floor shadows under overhead lights, while lamps and tall furniture create longer shadows. Player exposure is calculated separately from the floor and keeps the 20% binary shadow threshold. Chairs do not cast solid furniture shadows. Walls and closed doors remain full-height blockers.

Place **Lamp** in the editor for a directly operated source, or **Ceiling light** for switch-controlled lighting. Linking a lamp to a switch is optional. **Load lighting comparison** in Edge walls and doors provides both sources with a counter and cabinet.
