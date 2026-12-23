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
