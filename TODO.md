# TODO

## Make sneaking and distractions meaningful

Player feedback: it currently feels possible to play without using sneaking or distractions, so these abilities are not earning their place in the gameplay loop.

- [ ] Playtest why normal walking is sufficient: examine patrol timing, hearing range, pursuit pressure, and available routes.
- [x] Improve the trade-off between walking and sneaking. Silence should offer a clear advantage in risky areas that justifies slower movement.
- [ ] Improve distraction usefulness. A well-placed throw should create a readable opportunity to cross a guarded route, reach the objective, or escape a search.
- [x] Make ability feedback clearer: show when the player is sneaking, where a throw can land, and when the guard hears and investigates a sound.
- [x] Slow calm, unconfirmed patrol travel to one tile every four ticks while preserving investigation, chase, and search urgency.
- [ ] Tune the level to introduce safe opportunities to learn each ability, followed by situations where combining them is rewarding. Preserve multiple viable approaches rather than forcing scripted ability use.
- [ ] Compare walk-only, sneak-heavy, and distraction-assisted playthroughs. Verify that deliberate ability use improves the player's options and success rate.

Success criterion: players can explain when and why they chose to sneak or throw a distraction, and can recognize the advantage it created. Distractions must continue to influence the guard through evidence and beliefs rather than directly commanding its destination.

## Guard panic after discovering the stolen data

- [x] Let the guard discover that the data is missing through a legitimate observation, such as inspecting the objective location.
- [x] Trigger a visibly panicked, frantic search when the guard realizes the data has been taken, with increased urgency and clear feedback to the player.
- [ ] Tune the escalation to make extraction more tense while keeping sneaking, distractions, and escape routes useful.
- [x] Keep the search driven by evidence and location beliefs. Discovering the theft must not reveal the player's current position or trigger an instant alert before the guard notices it.

Implemented in v0.2: stronger footstep hearing, separate suspicion, valid-throw feedback, objective-room patrol, and persistent theft-triggered panic. Broader ability balancing and human playtesting remain open.

## Future: clearly signposted guard types

- [ ] Explore guard types with distinct uniforms/icons and explicit behaviour rules, so players can learn differences before taking a risk.
- [ ] Keep one shared behaviour profile for now; avoid hidden personality differences.
- [ ] Introduce types only after testing that their reactions are predictable and readable.

## Future: fear responses to ambiguous sightings

- [ ] Preserve a history of unconfirmed glimpses and their provenance without repeatedly counting one continuous sighting as independent evidence.
- [ ] Add fear as a separate state from suspicion, location belief, recognition progress, and confirmed intrusion.
- [ ] Explore clearly identified guard-type interpretation: repeated unexplained glimpses could frighten a superstitious guard without proving an intruder exists.
- [ ] Explore fleeing, hiding, calling for help, and erratic searches as readable fear responses.
- [ ] Explore extreme panic or mistaken identity leading to attacks on friendly guards, with clear telegraphing and appropriate friendly-unit mechanics.
- [ ] Let players deliberately create frightening glimpses and test whether those tactics are understandable and fun.
- [ ] Test fear decay, recovery, guard independence, and correlated-evidence handling alongside communication; fear-specific report semantics remain future work.

The gradual-detection experiment supplies uncertain glimpse observations as a foundation. The v0.6 personality experiment is retired from gameplay in favour of shared guard behaviour. Fear, superstition, fleeing, and friendly-fire behaviours are not implemented yet.


## v0.4 — Communication and trust

- [x] Delayed radio reports with source, observation time, and reliability.
- [x] Gate calls behind accumulated suspicion or confirmation; suppress repeated alerts until meaningful escalation or a new suspicion episode.
- [x] Per-receiver trust weights and a confirmation threshold; reported locations stay uncertain.
- [x] Evidence provenance, duplicate suppression, and protection against report loops.
- [x] Shared room-search claims with delay, expiry, release, and conflict resolution.
- [x] Sidebar radio toggle, report details, room claims, and visible receipt feedback.
- [x] Regression coverage for communication and a complete mission with radio enabled.
- [ ] Human playtest: are radio alerts and coordinated room searches readable and fair?
- [ ] Tune report delay, trust, and search-claim duration against sneak/distraction strategies.

Radio defaults to on. Trust is configurable but fixed; v0.6 adds personality defaults; adaptive trust remains a future extension.


## v0.5 — Persistent environmental evidence

- [x] Persistent movable supply cases and switchable lamps, with E and nearby-action buttons.
- [x] Independent line-of-sight discovery after the player leaves; restoration before discovery removes the current clue.
- [x] Historical evidence affects suspicion and investigation without revealing a hidden player.
- [x] Stable clue provenance and per-guard deduplication across direct and radio reports.
- [x] Darkness conceals distant players and prevents false empty-area observations.
- [x] Regression coverage and complete extraction with an altered environment.
- [ ] Browser/human playtest: interaction readability, darkness balance, and useful environmental deception.
- [x] Add doors that block movement and sight; guards pause to open them during patrol and search.
- [x] Let guards inspect and restore lamps, remember noticed outages, and grow more suspicious of repeated failures.
- [ ] Browser/human playtest door interactions, repair timing, and repeated-outage tactics.
- [x] Unconfirmed guards close doors after crossing; confirmed guards leave them open, with safe occupied-door handling.
- [ ] Extend environmental interactions with additional missing items or locks.
- [x] v0.6: personality-specific fault checks, bulb replacement, and sabotage interpretations.


## v0.6 — Personalities

- [x] Separate belief assumptions from action policies.
- [x] Add Balanced, Paranoid, Careless, Experienced, Inexperienced, Methodical, and Impulsive presets.
- [x] Per-guard sidebar selection, defaulting to Methodical A and Impulsive B; restart retains choices.
- [x] Vary prior suspicion, evidence interpretation, assumed sensor reliability, and radio trust.
- [x] Vary investigation/radio thresholds, patrol stops, room inspection pacing, and maintenance.
- [x] Extra stationary bulb replacement after repeated noticed outages for practical personalities.
- [x] Regression coverage for inference versus decisions, maintenance, confirmation, and independent guards.
- [ ] Human playtest: verify shared guard behaviour is predictable and compare sneak/distraction opportunities.
- [ ] Tune shared guard thresholds and stop durations for readable, fair difficulty.


## v0.7 — Player behaviour prediction

- [x] Per-guard intent estimates for roaming, seeking data, and escaping.
- [x] Learn movement frequency and recent direction from consecutive confirmed sightings.
- [x] Feed uncertain goal/direction predictions into the existing location filter and search decisions.
- [x] Raise escape estimates only from known theft; never read hidden player inventory or movement.
- [x] Preserve alternative routes, forget old patterns, and avoid learning trajectories from sounds or sight gaps.
- [x] Default-on comparison toggle and sidebar details, with reset on restart or mode switch.
- [x] Regression coverage for inference, actual search targets, hidden-state isolation, independent guards, and full extraction.
- [x] Browser playtest: observed movement/waiting, independent learning, toggle/restart, theft knowledge, and complete extraction (2026-12-24).
- [ ] Human playtest: are anticipation and deliberate reversals readable and fair? Matched browser replay changed beliefs but kept the same planned room-search route.
- [ ] Compare sneak/distraction strategies with prediction enabled and disabled; tune likelihoods and forgetting.
- [ ] Explore joint intent/location filtering, learned routes, and information-gain search only if playtesting supports the added complexity.


## v0.8 — Emergent deception

- [x] Timed distractions with visible countdowns, spent devices, and independent sound identities.
- [x] Combine observed environmental traces with nearby noises to support a plausible false lead.
- [x] Track uncertain, corroborated, checked-empty, and contradicted sound leads per guard.
- [x] Recognise spent devices only through close visual inspection and temporarily distrust later clangs.
- [x] Preserve direct sight priority, permanent alerts, and hidden-player isolation.
- [x] Sidebar evidence history, delay control, and default-on comparison toggle.
- [x] Regression coverage and complete extraction with a delayed distraction heard by guards.
- [ ] Browser/human playtest: compare isolated throws with staged clues and delayed escapes.
- [ ] Tune influence weights, recognition distance, memory windows, and countdown readability.
- [ ] Consider disarming visible armed devices or richer competing explanations after playtesting.


## v0.9 — Level editor and simulation laboratory

- [x] Visual tile editor for terrain, mission markers, guards, ordered patrol stops, doors, lights, and supply cases.
- [x] Configurable map dimensions, scenario seed, guard count, starting facing, and personalities.
- [x] Validated, versioned scenario import/export; isolated drafts and custom-level gameplay.
- [x] Automatic bounded input recordings with scenario/seed/settings and recording import/export.
- [x] Deterministic replay, backward/forward seeking, playback, and per-guard inspection.
- [x] Repeatable multi-seed comparisons for recorded settings, prediction off, and balanced guards.
- [x] Outcome metrics, source-recording export, cancellation, and workload bounds.
- [x] Regression coverage for validation, full-mission replay, backward resets, and experiment determinism.
- [x] Browser playtest editor tools, custom scenarios, timeline controls, imports/exports, and experiment cancellation (2026-12-24).
- [ ] Human playtest scenario authoring and comparison readability.
- [ ] Consider visual room-region editing, multiple saved recordings, persistent draft storage, and adaptive scripted player policies after feedback.


## v1.0 — Playable stealth puzzle campaign

- [x] Four-mission collection: Quiet entry, False alarm, After hours, and False belief.
- [x] Three new maps with authored search rooms; retain the original facility as the finale and sandbox.
- [x] Mission selection with previews, briefings, hints, controls, and progressive unlocks.
- [x] Optional challenges tied to legitimate guard observations and successful extraction.
- [x] Run summaries, next-mission/retry/select actions, and direct recording review.
- [x] Browser-local completion, best ticks, and earned challenges with safe invalid-data handling.
- [x] Preserve editor/lab access and compatibility with v0.9 recordings.
- [x] Tested full extraction and challenge completion for every mission; first-level regression demonstrates a concrete sneaking advantage.
- [x] Browser playtest selection, unlocks, refresh persistence, debrief actions, and campaign recording review (2026-12-24).
- [ ] Human playtest all missions for difficulty, understandable clues, and alternative strategies.
- [ ] Tune patrols, optional hints, and environmental/distraction opportunities based on campaign feedback.


## Single-floor pixel isometric view

- [x] Switch Play between the existing top-down renderer and a single-floor isometric projection.
- [x] Original block-style player/guard sprites, fixtures, textured flooring and shallow walls.
- [x] Keep exposed/shadow player feedback and upright guard reactions, radio messages and investigation labels.
- [x] Screen-relative free movement and projected distraction targets; preserve map-axis grid controls.
- [x] Accept fractional free-movement inputs in saved recordings and test deterministic replay/rewind.
- [x] Inspect a rendered frame; check projection bounds and direction mapping with automated tests.
- [x] Browser playtest (2027-01-01): all eight screen-relative directions, arrows, real-time movement, sneak speed, wall collisions, aiming pause and distraction tile accuracy, view switching, grid/free switching, and replay rewind/end-position consistency. Layout checked at 1280, 800 and 420 px; no console errors or failed requests observed.
- [ ] Human playtest pixel readability and movement feel across the campaign; assess whether narrow screens need zoom controls.
- [ ] Refine the pixel palette, character animation and prop artwork after feedback.
- [ ] Consider optional isometric editing/replay presentation after the gameplay view is validated.


## Isometric follow camera

- [x] Default 1.75× player follow with a movement buffer, gentle easing and map-edge bounds.
- [x] Zoom slider and wheel zoom (1–3×), Fit map and Follow player controls.
- [x] Lock camera motion and zoom while aiming; preserve SVG tile picking and screen-relative controls.
- [x] Keep board layout height stable during zoom, reset framing on restart and preserve zoom preference.
- [x] Automated checks for easing, bounds, aim lock, full-map framing and projected picking at different zoom/display sizes.
- [ ] Browser/human playtest camera feel, mouse-wheel zoom, zoomed distraction clicks and aiming lock.


## Nearby interaction feedback

- [x] Highlight the selected usable fixture and display a fixed-screen-size E/action prompt in both views.
- [x] Use a precise 1.5-tile reach radius and block access through walls/other closed doors.
- [x] Stabilize target selection near multiple objects; E and the prompt use the same target ID.
- [x] Preserve explicit nearby-object buttons, linked switches and occupied-door protection; hide prompts and disable interactions during aiming.
- [x] Test reach boundaries, diagonal cover, closed-door blocking, target hysteresis and live simulation actions.
- [ ] Browser/human playtest prompts at different zoom levels, nearby doors/switches and moving out of reach with an action queued.


## Boundary wall / door prototype

**Direction agreed:** adopt edge-based walls and doors for the game. Versioned boundary serialization and basic editor tools are implemented. The sandbox and campaign have been migrated. Next: direct canvas edge painting; old recordings retain their original geometry.

- [x] Separate Edge walls test with two rooms, thin perimeter/shared walls and one edge door.
- [x] Preserve usable floor on both sides; retain solid tiles for filled spaces.
- [x] Shared boundary blockers for body collision, grid movement, guard routing, sight, throws and lighting.
- [x] Guards open the door, cross and close behind themselves; occupied thresholds remain open.
- [x] Render in both views and place interaction feedback at the door edge.
- [x] Test both movement modes, blocked/open rays, lighting, occupied-door safety and independent game states; inspect rendered prototype.
- [x] Browser playtest (2027-01-01): shared wall and closed-door collision from both sides, perimeter containment, doorway corner clearance, opening/closing via E, occupied-threshold refusal, light/throw blocking, and guard open/cross/close behaviour in free and grid movement. Confirmed guards pursued through the open door and left it open. Both render views and interaction prompts checked; no console errors or failed requests observed.
- [ ] Human playtest the two-room prototype for doorway feel and wall/camera readability.
- [x] Add version 2 boundary scenarios/recordings, compatible version 1 reading, deterministic rewind, and Base layout coordinate/list edge authoring.
- [x] Browser playtest boundary replacement/removal/undo, scenario import/export, recorded takes, replay edits, door rewind, legacy files and invalid door validation.
- [x] Add canvas edge-wall, edge-door and edge-eraser tools with hover highlights and undo.
- [ ] Migrate campaign levels after the prototype and authoring workflow are validated.

- [x] Migrate the sandbox and four campaign maps to edge walls and linked doors, including mission previews and complete room-search coverage.
