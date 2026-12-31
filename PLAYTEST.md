# Browser playtest — current v0.2

## Full UI mission

Played through the actual React/SVG interface using keyboard events and the pause/single-step controls. Automatic interval scheduling was disabled in the test tab to avoid background-browser timing delays; simulation rules and game state were not altered.

- Restarted at tick 0, waited 15 ticks, then followed a shortest path to the data and back to extraction.
- Won at tick 73. Observed patrol, investigate, chase, search, and panic.
- Search areas included Central office, Data room, and Central corridor.
- No return to patrol after the first confirmed sighting.
- A separate run starting later in the patrol cycle ended in capture at tick 68, confirming the loss flow.
- Replayed to tick 47, entered aiming mode, and clicked a valid distraction tile. At tick 48 inventory decreased to two, the guard displayed its sound reaction badge, and search transitioned to investigation. The evidence log explained that reassessment retained the current best destination. Hearing a sound does not guarantee a destination change.
- No runtime errors were captured by the test tab's error listener.

## Extended room-search check

Separately ran the room-search component inside the browser for 1,200 ticks on the default level, using actual Markov prediction, empty-view correction, occluded vision, BFS movement, and normal search cadence. This was a controlled empty-map component test, not a 1,200-tick player survival run.

- All six named areas selected.
- All 237 walkable tiles visually inspected.
- Continued into repeated sweeps without getting stuck.
- Added this scenario to the automated suite: 44 tests pass; strict TypeScript passes.

## Assessment

No room-search correctness issue reproduced. Area selection, coverage, repeat sweeps, sound interruptions, and persistent confirmation behave as intended. Areas are hand-authored room/corridor groups, so the movement is less explicitly doorway-to-doorway than a bespoke room-clearing animation. This verifies functionality, not long-term difficulty or player enjoyment. Real-time responsiveness and broader route balancing still benefit from human playtesting.

# v0.3 two-guard browser playtest

- Completed a full UI mission at tick 155 after a 97-tick wait, using keyboard movement and single-step controls. Automatic interval scheduling was disabled only in this deterministic playback tab.
- Observed A chase while B remained on patrol, followed by independent investigation, search, chase, and panic states. At extraction, A was searching the Data room in panic while B was chasing near extraction.
- Switching A/B changed the dashboard heading, position, target, search area, heatmap values, and evidence log. Both labeled markers were present.
- In a separate run, stopping at (14,10) allowed B to capture the player at tick 142 while A remained in search.
- Found and fixed a restart/Strict Mode lifecycle issue: stale interval callbacks could update already-disposed actors. Disposed games now ignore further steps, and disposal is idempotent. Added regression coverage.
- After the fix and a fresh navigation, five rapid restarts produced no captured errors or actor warnings. Both guards reset to patrol.
- With ordinary browser timers restored, aiming advanced two ticks in 1.9 seconds; normal play advanced four in 1.1 seconds; manual pause advanced zero ticks in 0.5 seconds. No captured runtime errors or warnings during these checks.
- One intermediate automation-only failure came from restoring a native timer with the wrong JavaScript receiver. That test tab was reloaded and the timing checks were rerun without timer wrappers; it was not an application defect.
- Final validation: 55 automated tests, TypeScript, and production build pass. Guard overlap remains the documented non-blocking movement limitation.

# Guard-pacing browser playtest

Verified the rendered guard positions, SVG rotations, and Looking… labels through the actual UI using keyboard single-step controls:

- Both guards reached their first patrol waypoint at tick 4.
- A stayed at (13,3) for its eight-tick inspection (ticks 5–12), facing left, right, then forward; it moved toward the next waypoint at tick 14.
- B stayed at (21,13) for its six-tick inspection (ticks 5–10), then moved at tick 12. Its next inspection occurred at ticks 17–22, while A was travelling. The guards were not locked into a shared pause cycle.
- Manual pause preserved both guard positions and rotations over a 700 ms wait.
- Full two-guard UI mission completed at tick 119 using the updated 61-tick opening wait. A's patrol inspection was interrupted by heard evidence at tick 81, transitioning to investigation.
- No captured runtime errors or warnings in the completed playback. One long automation call hit the 15-second tool timeout; that tab was reloaded and the mission rerun successfully in ten-tick batches.

No implementation fix was needed. Investigation-specific pause duration and immediate sight interruption remain covered by the automated tests; this browser run directly exercised patrol pauses, audible interruption, continued pursuit, and successful extraction. The test checks behaviour, not whether the game now feels easy enough for every player.

# Gradual-detection browser playtest

Used the actual UI, keyboard movement, and single-step controls with automatic interval scheduling disabled only in the test tab. This checks simulation and rendering behaviour, not real-time difficulty.

- Confirmed gradual detection and audible sneaking start enabled, with the heatmap now disabled by default.
- Guard A first glimpsed the player at tick 33: the rendered dark-red wave had a one-tile radius, the question-mark badge appeared, and A investigated. The wave grew to two tiles at tick 34, then identification triggered chase at tick 35.
- Breaking sight reduced A's wave from four tiles at tick 36 to two at tick 37, then zero. A fresh glimpse at tick 39 restarted a one-tile wave.
- Both guards acquired independently at tick 43. A lost contact before identification while B's wave grew through ticks 44–47 and triggered chase at tick 47.
- Completed retrieval and extraction at tick 79 after a 21-tick opening wait, with gradual detection enabled throughout.
- Replayed to the partial wave at tick 33 and disabled gradual detection through the sidebar. On the next step A immediately identified the visible player, entered chase, and the wave disappeared. Re-enabling restarted acquisition at radius one on the next step.
- Visually inspected the partial wave, field of view, glimpse badge, and sidebar explanation. No captured browser runtime errors or warnings.
- All 68 automated tests pass, including distance-dependent timing, wall occlusion, quick crossings, independent guards, and toggle reset. TypeScript and production build pass.

No gradual-detection defect reproduced. The only implementation change in this check is the requested heatmap default.

# Confirmed-guard reacquisition browser playtest

Played the default two-guard mission through the actual UI with gradual detection enabled, using keyboard movement and single-step controls. Automatic interval scheduling was disabled only in the test tab to inspect every tick; no guard or perception state was overridden.

- A first identified the player at tick 35. It lost visual contact at ticks 37–38, reported only footsteps, and immediately returned to chase on visual contact at tick 39. Its dark-red cone remained rendered during the loss of sight, with no acquisition wave.
- At tick 43, confirmed A immediately chased while unconfirmed B began gradual acquisition. B investigated unidentified movement through tick 46 and first confirmed sight at tick 47.
- B lost sight at tick 51, reporting footsteps and entering panic following theft discovery. On tick 52 it immediately returned to chase on visual contact, without a wave or glimpse delay.
- Repeated reacquisitions later in the mission also immediately produced chase, including B at ticks 67, 70, 74, and 77. Hidden periods produced sound or empty-view observations rather than visual contact.
- Both guards kept confirmation independently; after both confirmed, no acquisition circles appeared for the rest of the run. Dark-red visible tiles persisted while guards searched.
- Completed extraction at tick 79. No captured browser runtime errors or warnings. No implementation fix was needed.

This verifies tick-by-tick reacquisition and the rendered cone states, not subjective real-time difficulty.

# v0.4 radio-alert gating browser playtest

Played a complete mission through the actual browser UI, with radio and gradual detection enabled. Used keyboard movement and single-step controls, disabling automatic interval scheduling only in the test tab. Guard beliefs, thresholds, and perception were not overridden.

- No reports during the initial patrol. At tick 33, A heard footsteps and investigated at 50.78% suspicion with zero pending reports and no radio badge.
- At tick 34, A reached 95.45% suspicion from further local evidence, sent one possible-intruder report, and displayed Sending… while standing still through tick 36. Continued evidence at ticks 35–36 did not queue repeated suspicion calls.
- B received that report at tick 37, displayed Receiving…, and investigated at 49.11% suspicion without confirming intrusion. Its receiving pause lasted through tick 39.
- A visually confirmed the player at tick 37 and sent a separate confirmation alert. B received it at tick 40 and became confirmed. The eight-tick pause cooldown prevented these closely spaced escalation messages from extending the pauses indefinitely.
- A's theft discovery at tick 57 produced a theft alert received by B at tick 60. B's own first visual confirmation at tick 65 produced an alert received by A at tick 68.
- The full run produced those four received reports only: one possible-intruder call, two first-sighting calls, and one theft call. Repeated footsteps and subsequent visual reacquisitions did not generate more calls.
- Completed extraction at tick 80 after a 22-tick opening wait. Restart cleared radio history and confirmation. Replayed to tick 37 and visually inspected both sending/receiving badges and the receiver's sidebar report.
- No captured browser runtime errors or warnings. No implementation fix was needed. Latest automated validation: 94 tests, TypeScript, and production build pass.

This checks tick-by-tick behaviour and UI feedback. Suspicion rearming after calming below 25% is covered by automated tests; subjective real-time difficulty remains for human playtesting.

# v0.5 environmental-discovery browser playtest

Used actual keyboard interactions (E), movement, guard selection, and single-step controls in the browser. Automatic interval scheduling was disabled only in the test tab. No environment or guard state was injected. Compared discovery ticks with line of sight calculated from the rendered guard position/facing immediately before each step.

- Disabled the west lamp at tick 1. Neither guard learned about it remotely. B discovered it at tick 76, when the lamp first entered its inspection view in this run, and logged `environment:west-light:1` once. Completed extraction at tick 80 with the lamp still off; no repeated discovery before extraction.
- A first moved-case mission attempt left the case out of view and ended in capture at tick 65, with no environmental discovery. This was a failed player route, not a discovery defect.
- In the dedicated case run, switched the west lamp off at tick 1 and restored it at tick 2. Moved the west supply case at tick 11, then returned to (2,13) by tick 19 and remained there.
- A did not see the displaced case at tick 151. It entered A's inspection view at tick 152 and was discovered immediately. A showed the environmental-clue question mark, logged the case and its stable event ID, and changed from patrol to investigate. Suspicion rose from 6.90% to 10.41%, with no confirmed intrusion or radio call from the clue. B remained on patrol.
- Continued through tick 182. A retained exactly one discovery entry for the case; B had none. The restored lamp entered inspection view starting at tick 167 and produced no disabled-light clue. Later direct player sightings correctly triggered confirmation separately.
- Visually inspected the moved-case marker, old-position outline, guard clue badge, and sidebar explanation. Restart restored the lamp and case states.
- No captured browser runtime errors or warnings. No implementation fixes were needed. Existing automated coverage remains 104 passing tests, TypeScript, and production build.

This verifies discovery, persistence, restoration, and duplicate suppression through the UI. Darkness balance and subjective real-time play remain for human feedback.

# Door-closing browser playtest

Used actual UI keyboard single-stepping, movement, and nearby door-action buttons. Disabled automatic interval scheduling only in the test tab; no guard state or door state was injected.

- On an undisturbed patrol, A opened the central-office door at tick 22, entered the doorway at tick 24, and cleared it at tick 26. It remained at (11,7) while showing Closing door… on ticks 27–28; the door closed at tick 28. A resumed movement at tick 30.
- B opened storage at tick 24, entered at tick 26, cleared the doorway at tick 28, and stood at (19,10) while closing on ticks 29–30. Storage closed at tick 30. Both guards were unconfirmed throughout these crossings.
- Visually inspected B's closing label and the closed door behind it. The door stayed open while each guard occupied its doorway.
- Restarted and completed the interactive mission with the 25-tick opening wait, opening three doors using their nearby-action buttons. Extracted at tick 86.
- After confirmation, A exited the central-office doorway at tick 50 and the data-room doorway at tick 65. Both doors remained open without a closing pause, and stayed open through extraction. Neither guard entered Closing door… after confirmation in this run.
- No captured browser runtime errors or warnings. No implementation fix was needed. Existing validation remains 121 automated tests plus TypeScript and production build.

This browser run directly checks normal closing for both guards and confirmed crossings for A. Shared-door occupancy races and alerts arriving mid-crossing remain covered by the automated tests. Real-time pacing was not assessed by this single-step playback.

# Investigation-ghost browser playtest

Used actual keyboard movement, single-step controls, nearby door buttons, guard selection, and the Investigation ghosts checkbox. Automatic interval scheduling was disabled only in the test tab; no guard modes or targets were injected.

- Verified the overlay defaults on and shows no ghosts during patrol.
- Across the complete 86-tick mission, compared each rendered ghost's coordinates and A/B label with the corresponding guard's sidebar target and investigation state on every step. No mismatches occurred.
- At tick 40, A's ghost appeared at (8,7), matching its target. Switching ghosts off removed it and restored the selected guard's crosshair; switching on restored the ghost and suppressed the duplicate crosshair without advancing the tick or changing the target.
- At tick 41, A entered chase and its ghost disappeared while B's investigation ghost remained.
- At tick 44, both guards targeted (11,7), producing one A/B investigating marker. At tick 50, their separate targets produced two correctly labeled markers. Visually inspected the single and separate markers in the browser.
- Ghosts followed subsequent target changes and disappeared in panic/chase. Computed pointer-events was none, keeping the overlays from intercepting board interactions.
- Completed extraction at tick 86. The disabled overlay preference survived restart, and restart cleared the prior investigation markers.
- No captured runtime errors, warnings, or marker/crosshair validation failures. No implementation fix was needed.

This verifies rendering and UI behaviour with deterministic single-step play, not subjective real-time readability under pressure.

# Sweeping vision and sound defaults — 2026-12-24

Used the browser UI, actual keyboard movement, nearby door buttons, and Pause/Step controls; no simulation state was injected.

- Tracked both rendered guard bearings for 75 patrol ticks. Both turned through diagonals in steps no larger than 45°. Guard B's about-face at ticks 20–23 passed down-left, left, up-left, then up. Visually checked the rendered vision tiles against the guard direction.
- Observed normal real-time playback as well: both guards turned through intermediate bearings and held inspection directions before moving onward. Rotation remains tick-based, rather than continuously animated between ticks.
- Completed a full extraction at tick 107 with the default experiments enabled, using a 46-tick opening wait. Both guards investigated sounds, chased, and entered panic; A also entered search. Across this run, each guard's largest ordinary turn was 45°, and its largest chase/panic turn was 90°.
- Fresh load and restart showed Walking sound 5 and Sneaking sound 1. Walking and sneak movement emitted separate gold ripples scaled to their respective ranges, and Shift still toggled sneaking.
- No runtime errors were shown in the browser diagnostics. No cone fix was needed during this playtest.

# Slower radio and walking sound — 2026-12-24

Browser checks used normal keyboard movement, nearby door buttons, and paused single-step controls. No simulation state was injected.

- Fresh load and restart show walking sound 3 tiles and sneaking sound 1 tile. Sidebar radio help shows six ticks / approximately 1.3 seconds.
- A single walking step produced a gold ripple expanding to 96 SVG units, exactly three 32-unit tiles, over its five displayed frames.
- Guard A sent a possible-intruder report at tick 64, remained at (12,8) with Sending visible through tick 69, then resumed movement at tick 70. Guard B remained on patrol until receiving that report at tick 70: a six-tick delivery delay.
- In an isolated receiving check, the player stopped at (13,4) after tick 68. Guard B remained at (19,6), with Receiving and the stationary radio activity shown, for ticks 70–75. At tick 76 the badge cleared and B moved to (19,5).
- The full route completed extraction at tick 107. B's reports from ticks 73, 77, and 78 arrived at A at ticks 79, 83, and 84 respectively. Overlapping calls retain the existing cooldown behavior; they do not indefinitely extend a stationary pause.
- An earlier receiving check stopped the player too close to A and ended in capture at tick 74; terminal frames were excluded from timing checks. The repeated check above completed the receiving pause while the mission remained active.
- No runtime errors were shown in browser diagnostics. No implementation changes were needed. These timing checks use simulation steps; subjective real-time pacing remains a playtesting preference.

# v0.9 editor and simulation laboratory — 2026-12-24

Used the actual editor controls, file upload/download controls, gameplay keyboard inputs, door/lamp buttons, replay timeline, and experiment buttons. No game state was injected.

- Created an 11×9 blank draft, named it Browser lab check, and set seed 123. Painted/erased walls and floors; moved player/exit/data markers; placed two guards with Methodical/Careless personalities and right-facing starts; added/removed patrol stops; added/removed a third guard; placed a door, lamp, and case; erased a test lamp.
- Walls over occupied markers were rejected with a useful error. Removing a guard's only patrol stop disabled Play and displayed validation feedback; adding it back restored validity.
- Exported the scenario, changed the draft name, and imported the exported file. The original name, dimensions, seed, guards, and fixtures returned. An invalid-version import displayed an error and preserved the valid draft.
- Played the custom scenario with the correct 352×288 SVG viewBox. Waited 20 ticks, switched off the lamp, opened the door, collected the data, and extracted at tick 28. Both guard markers, vision, and environment interactions rendered correctly on the custom grid.
- Captured the recording in the laboratory. Compared the DOM-rendered player, both guard positions/facings, fixtures, and visible tiles at every replay position (0–28) against the original live snapshots: zero mismatches. Rewinding past the lamp interaction restored it, and stepping forward turned it off again. Guard selection changed the inspection panel.
- Playback advanced automatically, paused without advancing further, and stopped at the end. Previous/next tick, rewind, and timeline seeking worked. Exporting and importing the recording reset the cursor to zero and reproduced the same final state. Invalid recording import retained the existing recording.
- Ran all three comparison configurations over seeds 123–125. Nine results completed and a repeated batch produced identical rows. This deliberately easy custom scenario won in 28 ticks for every configuration; it checks repeatability, not whether personalities have equal difficulty.
- Downloaded scenario, recording, and experiment JSON files. Scenario and recording downloads passed browser re-import checks. The results download completed; its file contents were not independently checked before the preview closed.
- Cancelled a running comparison and confirmed controls were usable with no partial result table. Navigating to the editor during another batch also stopped it, and returning allowed a fresh batch.
- Fixed a minor UI issue: cancellation and recording import retained old comparison progress text. Cancellation now says Comparisons cancelled; importing clears progress. Both paths were rechecked in the browser.
- Visually inspected editor and comparison layouts at 1280×800; no horizontal page overflow or runtime errors were observed. Drafts/recordings remain export-based rather than persisted across reloads, as documented.

Regression verification after the UI fix: all 189 tests passed, the production build passed, and git diff --check passed.

# v1.0 campaign and saved progress — 2026-12-24

Used an isolated private browser profile so the user's normal campaign save was untouched. All mission outcomes came from actual keyboard movement, waiting, sneaking, distraction throws, and nearby interaction buttons; no game state or completion data was injected. Routes used Pause/Step for repeatable timing.

- Fresh profile started at 0/4. Mission one was available; selecting mission two showed its briefing but disabled Start with Complete Quiet entry first. Later missions stayed locked.
- Walked straight into capture on Quiet entry at tick 6. The debrief showed failure and the stored completion map remained empty. Retry reset the run correctly.
- Completed Quiet entry at tick 46 after a 14-tick wait and sneaking. The debrief counted 16 quiet steps, no confirmation, and its optional challenge. Mission two unlocked. Reloading restored the completion, best tick count, badge, and selection of the next available mission.
- Completed False alarm at tick 120 with one distraction. The guard heard the clang at tick 53; the distraction challenge was awarded. Next mission opened After hours with the correct map/title and fresh run.
- Completed After hours at tick 68 with light/door interactions and the environmental-discovery challenge. Review this run opened the correct 68-tick recording; seeking to its end reproduced the win, collected data, guard search state, and final event log. Viewing the replay did not change campaign progress.
- Completed False belief at tick 107 after theft discovery. Its challenge was awarded. The finale correctly omitted Next mission; Mission select showed 4/4 complete and all four earned badges.
- Reloaded again and verified all four completions and best times (46, 120, 68, 107) persisted.
- Replayed Quiet entry with a faster, confirmed-intruder route and won at tick 17. Its best time improved to 17 while its previously earned unseen challenge stayed earned. A subsequent tick-6 capture did not alter any saved completion, time, or badge.
- Visually checked mission cards, previews, locked-state messaging, debrief controls, and the completed campaign at 1280×800. No horizontal overflow or runtime errors were observed.

No implementation fixes were needed. This verifies the campaign flow and local storage across page reloads; subjective real-time difficulty and storage behavior across browser/device migration remain outside this playtest.

# Editable replay timeline — 2026-12-24

Browser playtest at localhost:5173 in the private preview profile, using the actual editor, native pointer drags/selects/clicks, and DOM input events for timeline scrubbing. No game state or recording state was injected. Recorded a 32-tick sandbox run through Test from start and returned to the editor.

- Scrubbed to tick 8 and moved guard A from (13,3) to (12,2), then changed its facing to Down. Each change created a take and marker. Tick 7 retained the original history; tick 8 reapplied the edits.
- Undo restored the original guard position/take; redo restored the edited take. Dropping the guard onto a wall showed an error and created no take.
- Playback advanced from the edited frame. Clicking guard B paused it at tick 14; it remained there during a subsequent pause check.
- Dragged patrol stop 2 to (12,8) and stop 1 to (13,2). Set stop 1 to face Down with a 1.98-second wait. Guard A arrived by tick 12, faced Down and stayed at the stop at ticks 16 and 20, then continued by tick 24.
- Moved the west lamp from (3,13) to (4,13). Scrubbing backward/forward retained the expected edit boundary.
- Re-selected the original recording at tick 8: original guard positions/facing, lamp position, patrol stop and absence of markers were unchanged.
- Exported the edited take and imported the downloaded JSON through the recording picker. At tick 8, guard positions/facing, moved lamp, patrol stop, wait duration and all seven edit markers matched the exported take.
- Edited the imported take at tick 4: the new take contained only the new tick-4 marker, discarding later markers while preserving the imported source.
- Stepped past the recording end into a new extended take (tick 33), then played onward. Navigating to Missions stopped playback at tick 37; returning retained the take and cursor. Marker buttons jumped back to their edit tick.
- Base layout remained unchanged and still exposed wall/floor/object painting tools. No horizontal overflow at 1280×800 and no browser runtime errors were observed.

Two real pointer-interaction problems were found and fixed during this playtest:

1. A fixture's invisible handle could cover a guard sharing the tile. Handles now follow visual priority, with the selected object on top, so the object selector can disambiguate overlaps.
2. Bringing a newly selected handle to the front could move its DOM node and release pointer capture mid-drag. Capture and move/up handlers now live on the stable canvas overlay. Native drags of newly selected patrol stops and fixtures passed after the fix.

Regression verification: 220 automated tests, production build, and git diff --check passed. This browser check covers the desktop mouse workflow; touch input and long recordings near the 1000-tick limit were not exercised.

# Architecture and kebab-case refactor regression — 2026-12-24

Tested the restructured application at localhost:5173 in the private preview profile, at 1280×800. Used real UI controls, native pointer dragging, keyboard events, and DOM input events for repeatable stepping/scrubbing. No simulation state or campaign completion data was injected.

- Application booted and all four mission maps loaded with their expected dimensions and guard counts: Quiet entry (13×9, one), False alarm (17×11, one), After hours (19×13, two), and False belief (23×15, two). False alarm and After hours received load checks, not full completion playthroughs in this pass.
- Completed Quiet entry at tick 46 using the established 14-tick wait and sneaking route. The debrief reported 16 quiet steps, no confirmation, and the optional challenge. A separate direct walking attempt was captured at tick 6 with a failure debrief; existing campaign progress remained unchanged.
- Saved campaign completion, best times, and badges were identical after a page reload. The normal browser profile was not used.
- Review this run opened the correct 46-tick recording. Scrubbing to its end reproduced the win. A facing edit at tick 10 created a take/marker; undo/redo worked, tick 9 retained the earlier facing, and tick 10 reapplied Up.
- In Base layout, painted a wall at (2,2), changed it back to floor, placed a lamp, and natively dragged it to (3,2). Scenario export/import preserved the placement. The original and edited level dimensions rendered through the shared board correctly.
- Tested the edited sandbox: switched off the nearby west lamp, aimed and threw a distraction, and advanced the simulation. Throw outlines appeared only during aiming; inventory decreased from three to two. Walking produced visible sound ripples. Sound defaults remained walking 3, sneaking 1, distraction 9.
- Selected guard B in the intelligence dashboard and enabled its heatmap. The heading and rendered probabilities updated. Restart restored player spawn, three distractions, and the lamp's initial on state.
- Exported an edited take and imported it through the recording picker. Repeated the import after a full reload, then scrubbed to tick 10: the facing edit and marker remained intact.
- Ran the three AI comparison configurations on the edited recording. All completed and displayed results (recorded/prediction-off captured at tick 30; balanced guards won at tick 46). This checks the extracted experiments module and UI wiring, not relative AI difficulty.
- Checked the browser console and resource diagnostics: no runtime errors or failed resource requests. No horizontal overflow was present at the tested desktop size.

No implementation fixes were needed. The refactor's 223 automated tests and production build had already passed; git diff --check also passed. This is a representative desktop regression pass, not exhaustive coverage of every mission route, device size, or long recording.

## 2026-12-24 — faster free movement and confirmed pursuit

Browser: shared T3 preview, local Vite server, 1280×800. Used actual gameplay controls, keyboard events and paused frame stepping. Imported a temporary 24×14 scenario through the editor with two guards and a solid central obstacle; no simulation internals were modified.

- Default free movement enabled. In the original sandbox, 20 frames moved the player 2.4 tiles walking and 1.2 tiles sneaking (6 and 3 tiles per simulation second). Ten diagonal frames travelled 1.2 tiles, with no diagonal speed advantage.
- Guard A initially identified the player at tick 3, followed to the east, and lost contact behind the obstacle at tick 8. On returning around the obstacle, the guard changed from investigation to chase between two movement frames within tick 12. It moved immediately toward the player and kept its cone facing the player during subsequent stepped and live pursuit. The spinning issue was not reproduced.
- A stationary player was caught during pursuit. Hidden movement did not maintain a chase through the obstacle.
- With radios enabled, A stood still while sending at ticks 3–8, resumed movement at tick 9, and B displayed the receiving indicator. These intentional pauses were distinct from the earlier turning problem.
- Found live-speed drift with the interval-driven browser loop under rendering load. Replaced the free-movement interval with elapsed-time accumulation using animation frames, preserving fixed 20 ms simulation steps, with a 100 ms suspension cap. Rechecked live movement and pursuit after the fix. A warmed-up sample travelled 5.4 tiles over 0.94 wall-clock seconds (~5.75 tiles/s); DOM sampling and render boundaries introduce measurement error. Long stalls remain capped deliberately.
- Pause held position, aiming still slowed movement, and switching back and forth produced one-tile grid steps and 0.12-tile free steps. Updated outdated campaign help text that still described movement as tile-only.
- Final inspected browser diagnostics contained no console errors or failed requests. Production build passed. No campaign completions or progress changes were made during this check.

## 2026-12-24 — glimpse investigations and personality toggle

Used the shared browser at localhost:5173 with actual sidebar controls, editor scenario import, keyboard movement and paused frame stepping. Tested the default two-guard sandbox and a temporary 24×12 level with a narrow opening that allowed one brief glimpse followed by occlusion.

- On initial load, Guard personalities was unchecked, the personality selector was disabled, and both guards showed the Balanced profile and description.
- Enabling restored the sandbox's Methodical A / Impulsive B profiles. Changing A to Careless, disabling and re-enabling restored Careless. Restart preserved the enabled toggle and the chosen profile; switches reset the run as advertised.
- With personalities off, Balanced changed patrol → investigate at the first glimpse. After the player left view, the guard moved to the marked glimpsed area and displayed “Inspecting the glimpsed area” at tick 10, without confirmation.
- With personalities on, Careless investigated at 8.91% suspicion (below its ordinary 40% threshold). It reached the area at tick 10, finished its inspection at tick 22, then searched without confirming an intruder.
- Methodical investigated at 20.71% suspicion (below its ordinary 35% threshold). With the same path and hidden player, it inspected from tick 10 until tick 28, longer than Careless, then searched and eventually returned to patrol. No chase or confirmation occurred during that run.
- Investigation ghosts and logs identified the visited area. No console errors or failed requests appeared in final inspected diagnostics. No code fixes were needed and campaign progress was not changed.

## 2026-12-25 — chasing while radioing

Shared browser, localhost:5173, 1280×800. Restarted the local dev server, then imported two temporary 32×14 scenarios through the editor. Used the gameplay UI, keyboard movement, paused frame stepping and live playback; simulation internals were not modified. Free movement and radios were enabled; personalities were off.

- In an open room, A confirmed at tick 5 and B at tick 6. Both moved while their Sending indicators were visible. After delayed delivery, both also moved while showing Receiving indicators and remaining in chase. No stationary chase frames were found during radio activity in the sampled run.
- Movement during pursuit was 4.032 SVG pixels per 20 ms frame: 0.126 tiles/frame, matching 6.3 tiles/s (5% above the player's 6 tiles/s).
- Live playback also kept both guards moving while receiving reports.
- With a wall and narrow opening, A sent its confirmation while pursuing. After the player hid, A entered search and stood still during the remaining call at tick 7. When the player reappeared, A resumed movement between two frames within tick 8, retaining its Sending indicator and “Pursuing visible player while radioing” activity. It did not wait for the radio timer to expire or spin away.
- Continued pursuit captured the stationary player at tick 11. Radio badges, facing and the sidebar activity were visually inspected. Final diagnostics contained no console errors or failed requests.
- No code fixes were needed. Campaign progress was unchanged; temporary preview tab closed after testing.

## 2026-12-26 — live speed controls

Shared T3 browser at localhost:5173, 1280×800. Used sidebar inputs, keyboard movement, paused 20 ms frame stepping, live playback, and temporary scenarios imported through the level editor. No simulation internals were modified.

- Walking at 8 tiles/s moved 1.6 tiles in 10 frames; sneaking at 1.5 moved 0.3 tiles. Numeric entry committed on Enter.
- Calm patrol at 2 moved 0.4 tiles in 10 frames; changing to 4 mid-stride moved 0.4 tiles in five frames.
- A thrown distraction triggered investigation. Search speed 3 moved 0.3 tiles in five frames; changing to 4 moved 0.08 tiles on the next frame.
- After collecting data and retreating behind an occluding wall, the guard entered theft panic. Panic speed 6 moved 0.12 tiles per frame.
- Confirmed pursuit with walking 8 and chase multiplier 1.25 moved 0.4 tiles in two frames. Changing to 1.05 immediately moved 0.168 tiles on the next frame, matching the displayed 8.4 tiles/s.
- Turning at 0.5× swept 2.045 degrees per frame; changing to 2× swept 8.182 degrees on the next frame.
- Live overall-speed samples at 0.5×, 1× and 2× travelled 0.84, 1.64 and 3.36 tiles respectively over approximately equal 0.95-second observation windows. Wall-time samples include rendering/sampling overhead.
- Default paused aiming held the guard stationary. With slow-motion aiming enabled, equal-duration samples at 0.25× and 0.5× travelled 0.44 and 0.96 tiles respectively.
- Entering walking speed 99 clamped to 12, which survived Restart. Empty numeric entry restored the current value. Reset restored all nine defaults. Grid mode disabled individual free-movement controls while leaving overall speed enabled.
- Fixed native range step rounding that made slider values disagree with precise defaults/numeric entry. Sliders now retain the exact current value; arrow keys retain each control's configured increment. Rechecked reset values and an arrow-key change from 2 to 2.05 in both inputs.
- Visually inspected the speed panel. Final inspected diagnostics showed no console errors or failed requests. All 244 automated tests and the production build passed after the UI fix. Campaign progress was unchanged.

## 2026-12-27 — lighting and darkness detection

Shared T3 browser, temporary scenarios imported through the editor, normal sidebar interactions and paused frame stepping. No simulation internals were changed.

- With no lamps, a player four tiles in front of a guard remained unseen through six AI ticks; floor light read 0% and guard remained on patrol.
- At 100% brightness the same separation produced chase by tick four. At 33% brightness the guard was still investigating at tick four and chasing by tick eight.
- A player two tiles away in darkness was investigated and then confirmed by tick nine: darkness does not provide close-range invisibility.
- Lamp centre read 100%, adjacent floor 82%. A closed doorway blocked illumination beyond it (0%); opening it raised that floor to 45%, while floor behind the solid wall stayed at 0%.
- Switching the lamp off returned its centre and the floor beyond the open doorway to 0%.
- Two overlapping lamps produced 100% at their shared midpoint, compared with 56% on an outer tile lit by only one source.
- Visually inspected floor tint, lamp markers and vision overlay. Brightness currently changes per tile, so the falloff has visible square steps rather than a smooth continuous gradient. Functional lighting checks passed; no code changes were made during this playtest.
- Final inspected diagnostics showed no console errors or failed requests. Campaign progress was not changed. Temporary preview tab and development server were closed afterward.

## 2026-12-28 — smooth lighting gradients

Browser-tested temporary editor scenarios with two overlapping lamps and a dividing wall/door, using normal interaction buttons and paused frame stepping.

- Found square cutoffs at lamp perimeters despite smooth interiors. Expanded the rendering clip coverage to include all tiles intersecting the fading circle; walls and closed doors still occlude it. The simulation's lighting range and detection values were not changed.
- Re-inspected overlapping lamps: continuous fades replaced the visible square perimeter steps.
- Closed doors excluded floor beyond the doorway from the light clip. Opening the door included it; closing it excluded it again. Solid walls remained opaque.
- Switching the lamp off removed its gameplay gradient and returned the floor to the dark base. Visually checked the off state.
- No console errors or failed requests in final diagnostics. Production build and diff check passed. Preview tab and temporary server closed after testing; campaign progress unchanged.

## 2026-12-28 — full-range cones in darkness

Shared T3 browser with temporary scenarios imported through the editor, real light controls, keyboard movement and paused frame stepping.

- At four-tile separation, bright and completely dark scenarios rendered identical cone polygons. Bright light produced chase by tick four; darkness was still investigating at tick four and confirmed by tick sixteen.
- Grid mode also investigated at tick four in darkness versus chasing in full brightness.
- After confirmation, switching off the lamp preserved pursuit. Moving behind a dividing wall changed chase to investigation; returning resumed chase on the first movement frame. Continued pursuit captured the player. The confirmed cone remained solid dark red in the unlit room.
- A closed door across the only opening prevented detection through sixteen ticks; the guard remained on patrol.
- Final inspected browser diagnostics showed no console errors or failed requests. No implementation fixes were needed. Campaign progress was unchanged. Temporary browser tab and development server closed afterward.

## 2026-12-31 — darkness detection control

Shared T3 browser, temporary unlit scenario imported through the editor, guard/player four tiles apart, normal sidebar controls and paused frame stepping.

- Default slider and numeric input both showed 25%.
- At 5%, four AI ticks advanced the wave 0.2 tiles. Changing live to 100% added one tile on the next tick without resetting progress, and subsequently confirmed the player.
- Numeric entry of 50% on blur updated both inputs. At four ticks the wave had travelled two tiles; at eight ticks the guard chased. Changing back to 5% after confirmation kept the chase active.
- Restart retained the selected value. Reset restored both inputs to 25%. Numeric 500 clamped to 100%, zero clamped to 5%, and clearing the number restored the current value on blur.
- Grid mode kept the control enabled and produced the same two-tile progress over four ticks at 50%.
- Turning gradual detection off bypassed even the 5% setting and immediately confirmed on the next tick.
- Visually inspected the control and help text. Final inspected diagnostics showed no console errors or failed requests. No fixes needed. Campaign progress unchanged; temporary tab and server closed afterward. Recording validation and round trips remain covered by the automated tests from implementation.

## 2026-12-31 — player silhouette and lighting indicator

Shared T3 browser with a temporary editor scenario, normal lamp interaction buttons, keyboard movement and paused frame stepping.

- At the lamp centre, marker was green (82,224,170), with the status and accessible marker label both reporting In light / 100% illumination.
- Switching the lamp off changed the body to near-black (12,19,24), its outline and centre to white, and the indicator to In darkness / 0%. Visually confirmed it remained readable against the unlit floor. Restoring the lamp restored the green marker and 100% status.
- Walking outward reached Dimly lit / 43%, with an intermediate green body (42,107,87). Moving beyond lamp coverage returned the silhouette and 0% indicator. The light-warning text remained visible in the indicator.
- Scrubbing the recorded run in the editor to frames 0, 11, 39 and 57 reproduced the bright, switched-off, dim and beyond-range marker states respectively, including their accessible labels. Visually checked the replay marker against the floor lighting.
- Final inspected diagnostics showed no console errors or failed requests. No implementation fixes were needed. Campaign progress unchanged; temporary tab and server closed afterward.

## 2026-12-31 — long-range light recognition toggle

Shared T3 browser, temporary editor scenarios, normal toggle controls and paused frame stepping. No simulation internals modified.

- Default was unchecked with no extended overlay. A fully lit player eight tiles ahead remained unseen with it off; enabling it live caused chase on the next AI tick.
- Disabling removed the overlay while retaining the last confirmed position. Restart retained the enabled setting. Hiding guard field of view also hid the extended cone.
- Visually inspected the faint dashed narrow extension reaching beyond the normal cone.
- With recognition enabled, distant players at 0% and 43% illumination remained undetected. A fully lit player outside the narrow angle also remained undetected beyond normal range. A closed door in a dividing wall blocked recognition of a fully lit player beyond it.
- Grid mode identified the fully lit distant player on the first tick. A lit player within the normal cone but outside the narrow angle entered investigation rather than instant chase, preserving gradual detection there.
- Final inspected diagnostics showed no console errors or failed requests. No fixes needed. Campaign progress unchanged; temporary tab and server closed afterward.

## 2026-12-31 — light switches

Shared T3 browser with a temporary scenario imported into Base layout. Placed a switch using the painting tool, selected it, and linked two lamps using the editor checkboxes. Two dashed connection lines appeared.

- Nearby interaction switched both lamps and the switch indicator off together, then restored all three on the next toggle.
- An exposed player interrupted guard maintenance with visual investigation and eventual pursuit, as expected. Repeated the test with a wall shielding the player after operating the switch.
- Guard A discovered disabled Lamp A, walked to (2,2) adjacent to the switch at (2,3), inspected for two ticks, then restored both distant lamps at tick seven. Log reported restoration using the light switch. No intrusion was confirmed during that run.
- Scrubbing the recording to frame 11 showed both lamps and switch off; frame 85 reproduced the restored state.
- Visually inspected the switch marker and grouped illumination. Updated the generic interaction hint to mention switches and unlinked lamps.
- Final inspected diagnostics showed no console errors or failed requests. Campaign progress unchanged. Temporary tab and server closed afterward. Production build passed after the hint update.

## 2026-12-31 — binary silhouette and exposed indicator

Shared T3 browser, temporary editor scenario, normal lamp controls, keyboard movement and paused frame stepping.

- At 100% and 71% illumination, the player stayed fully green with the Exposed label and green halo. Walking to 43% switched to the near-black body, white outline and In shadow label, with no halo. Returning to 71% restored the full green appearance.
- Switching the nearby lamp off produced In shadow / 0%; restoring it produced Exposed / 71% at the same position. Indicator, marker accessible label and appearance agreed throughout.
- Computed colour-transition duration was 0s, confirming no intermediate fade. Environment light gradients remained smooth.
- Replay scrubbing to frames 0, 13, 32 and 43 reproduced the 100%, 43%, 0% and 71% states respectively. Visually inspected the marker in gameplay and editor replay.
- No console errors or failed requests appeared in final inspected diagnostics. No fixes needed. Campaign progress unchanged; temporary browser tab and server closed afterward.

## 2026-12-31 — instant identification of exposed players

Shared T3 browser, temporary editor scenarios and paused frame stepping.

- A fully lit player inside the normal cone but outside the narrow angle immediately triggered chase on the first AI tick with long-range recognition disabled. No acquisition wave appeared.
- A fully lit player eight tiles ahead triggered chase with the extension enabled and remained unseen with it disabled. A closed door in a dividing wall blocked identification.
- Grid mode also identified the exposed player on the first tick. In shadow (0% and 14%), normal-cone contact instead produced investigation and a progressing wave.
- Found a floating-point boundary bug: a mathematical 20% falloff evaluated slightly below 0.2. Stabilized illumination values to twelve decimal places and added a regression test. Rechecked the actual browser scenario: 20% now displays Exposed and triggers immediate chase with no wave.
- Visually inspected the green player, alert marker and solid red confirmed cone. Final diagnostics showed no console errors or failed requests. All 257 tests and the production build passed after the fix.
- Campaign progress unchanged; temporary tab and server closed afterward.

## Suspicious patrol browser check — 2026-12-31

Used the T3 preview browser against the existing Vite server. A controlled corridor simulation ran in the browser using the real Game and Environment modules. Reopened a door twice through environment interactions so normal guard perception discovered both revisions; did not force the guard's mode or speed. Then staged the same repeated-door discovery in the live sandbox using a timeline position/route edit, resumed the actual React animation loop, and sampled rendered-game movement for 4.5 seconds.

- Calm travel: 1.136 tiles/s. Suspicious travel: 1.420 tiles/s (25% faster). Investigation: 2.273 tiles/s. Partial final steps at destinations were excluded from cruising-speed comparisons.
- The live UI showed the amber Suspicious marker, the suspicious patrol activity, and ordinary look-around pauses. Live animation used the same 1.420 tiles/s speed.
- Grid movement advanced every three ticks while suspicious and every four ticks after returning to calm patrol.
- Repeated discovery led through investigate → suspicious → patrol after quiet. Suspicious movement followed the authored route.
- No console errors in the inspected UI snapshot. No gameplay changes made during this check.

The reported missing speed increase was not reproduced. The increase is modest, does not shorten patrol-stop inspections, and is slower than active investigation. Those pauses can obscure the difference in overall patrol pace. This was a controlled browser check, not an unassisted full mission playthrough.

## Repeated-disturbance threshold — 2026-12-31

Controlled browser checks used the real Game/Environment modules and normal perception; modes and counters were not forced. Tested both free and grid movement. Staged a repeated west-office door opening in the live sandbox via a timeline guard placement and environment interactions, then inspected rendered UI state.

- Single discovered opening: ordinary investigation, eventually calm patrol; no Suspicious or Suspicious patrol.
- Two discovered openings: investigate → suspicious → suspicious-patrol → patrol after quiet in both movement modes.
- Reopening repeatedly outside view counted as only one discovery when finally observed. Re-observing the same revision did not increment it. Guard-opened doors produced no clue.
- Light discovery counts advanced from one to two after restoration and another observed outage.
- Live sandbox showed the Suspicious marker after the second discovery. Guard position remained fixed during its scan while facing changed, then the UI showed Suspicious patrol.
- No console errors in the inspected snapshot. No gameplay code changed during this check.

Scope: scripted browser scenarios and staged live UI verification, not an unassisted full mission. The threshold currently counts repeated discoveries of the same fixture, not two unrelated events anywhere on the map.

## New 1× baseline browser check — 2027-01-01

Verified live sidebar defaults and Reset speeds: simulation 1×, walking 3, sneaking 2.5, patrol 1.5 tiles/s, turning 1×; cone fill remains 2× and darkness detection 25%.

The live requestAnimationFrame loop advanced 3,120 game ms across 3,102 real ms (78 frames), within one 40 ms frame. Pausing held game time unchanged during a 700 ms check.

Controlled corridor checks in the browser used real Game instances and normal movement inputs. Over 1,000 game ms, walking travelled 3 tiles, sneaking 2.5 and patrol 1.5. A directly observed chase through GuardAgent travelled 3 tiles in one second. With the UI's 2× fill and 25% darkness setting, a stationary target five tiles away was identified after five decision ticks / 2.2 seconds. Radio hold configuration remains six ticks / 2.64 seconds, matching the prior 0.5× real-time duration. Decision ticks are 440 ms.

No console errors in the inspected UI snapshot. No code changes were required. Scope: live UI timing plus scripted browser movement/detection measurements; not a full mission playthrough or a new manual radio interaction test.
