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
