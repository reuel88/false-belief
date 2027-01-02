> This is the legacy routine behaviour adapter. Author new characters through
> [the shared person system](../people/person-architecture.md). Its legacy array
> and controller names remain for replay and rendering compatibility.

# Civilians

`CivilianDefinition` supplies a job, spawn/facing, reporting point, safe location,
and ordered routine stops. Activities are clean, work, snack and wait. Durations
are simulation seconds. Old scenarios omit `civilians` and contain no civilians.
The sandbox supplies one janitor and one office worker; campaign maps are unchanged.

`CivilianSystem` is the perception boundary. It samples visible player locations,
sounds and visible guards. Walls, closed doors, furniture cover, and player posture
use the existing geometry. Civilian player detection uses the same `perceive` and `VisualDetection` pipeline
as guards: normal and narrow long-range cones, exposed instant recognition,
distance-based buildup in shadow, and instant reacquisition after confirmation.
The shared gradual detection, fill speed, darkness and long-range settings apply
to both. Cones show the same red buildup and low-cover waves, using job colors
until confirmation. A near guard is also noticed outside the cone if the line between them is clear.

`CivilianAgent` owns routine progress and reactions:

- Routine: travel at 1.2 tiles/second, face the authored direction, perform the
  activity, then loop. Janitors restore disabled lights whose controller is within
  reach of a cleaning stop. Place cleaning stops by switches to author this behavior.
- Checking: turn toward a sound/glimpse for a short inspection. Three distinct
  disturbances, at least eight AI ticks apart, cause a suspicious report. After a
  quiet period the disturbance count resets.
- Reacting: briefly back away after recognition, then seek help at 2.2 tiles/second.
- Seeking help: approach a visible guard or visit the authored reporting point.
  Unreachable routes and an unattended post fall back to the safe location.
- Reporting: stay within 1.6 tiles and clear line of sight for three AI ticks.
  Guards briefly hold position to listen; direct sight of the player interrupts
  that hold. Losing the recipient interrupts the conversation. Reports contain the observed
  location, time, confidence category and last witnessed movement direction.
- Sheltering: wait safely after confirmed intrusion. An uncertain witness resumes
  work after a short rest. A witness who could not report can speak to a guard
  who comes nearby. Civilians never capture the player.

Reports go to the recipient through the existing guard-memory pipeline. Confirmed
reports establish intrusion without pretending the guard currently sees the player.
With radios enabled the recipient relays the same evidence ID after the normal
radio delay. Deduplication prevents repeated corroboration. Old witness locations
are diffused rather than replaced with the hidden player's current position.

Movement reuses Grid pathfinding, continuous collision, turning and environment
door operations. Civilians close doors behind them when unoccupied; a door occupied
by another actor stays open. Actors do not body-block one another. No civilian
footsteps or work sounds are emitted yet. Activities use labels and job-colored
sprites rather than dedicated cleaning/eating animations.

The sidebar toggle applies with the next recorded step: disabled civilians are
hidden and frozen, then resume when enabled. All behavior uses simulation time;
pausing/aiming pauses civilians too. Timeline edits cancel transient routing while
retaining confirmed knowledge and pending reports. Spawn/routine/report/safe points,
facing, job and activity durations are editable; adding/removing civilians is a
Base layout operation. The ordinary scenario and recording exports include them.

Tests in `tests/integration/civilians.test.ts` cover routines, disturbances,
recognition, cover, door traversal, light restoration, local reports, disabled
radios, unreachable help, toggling, validation, and deterministic replay edits.
