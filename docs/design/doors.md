# Doors and wall openings

## What we learned

A garage door is a wall opening, not furniture. Its width belongs to one door,
even when it spans several metres. Sliding glass doors need the same geometry,
but closed glass blocks bodies without blocking sight or light. These differences
make a collection of independent one-tile doors the wrong authoring model.

The existing engine gives each boundary door one fixture identity and one open
flag. People already operate doors through a shared interface. Keep those useful
properties. Extend boundary geometry instead of adding garage-specific AI.
Existing files omit the new fields and continue to mean a one-metre hinged door.

## Implementation scope

- One boundary ID and one fixture ID per opening; integer width in metres.
- Standard hinged, overhead garage and sliding-glass presets.
- Explicit mechanism and material properties resolved from the preset; movement
  and optical queries must remain separate (glass must not permit throwing or
  capturing through a closed door).
- Editor placement on straight walls, numeric width, and endpoint resize handles.
  Moving, resizing and removing an opening restores its previous wall segments.
  Overlaps, corners, out-of-bounds spans and furniture intersections are rejected.
- Rendering, collision, sight, light and occupancy use the same opening geometry.
- Timed panel motion uses shared opening/closing states; an occupied opening cannot close.
- Preserve door definitions through import/export, replay, room presets and room
  transformations. One edit is one undo transaction.

## Extension boundaries

Keep opening geometry, panel motion, material and operation distinct. A preset
combines these into a friendly editor choice. Avoid a subclass for every possible
door: actor logic asks to open/close a door, not to operate a garage mechanism.

Access permission (locked, key, remote control) is separate from physical state.
Motion uses closed/opening/open/closing/obstructed states. Passage currently
requires a fully open panel; partial clearance is a future extension. Do not allow partial passage
simply because an animation has started. Sliding direction belongs to the door;
it must rotate with the room. Future panel clearance must reject swept-volume
collisions instead of only checking the doorway.

## Possible next steps

1. Browser-test timed motion and interruption across all three door mechanisms.
2. Add mechanism-specific operating sounds through the existing sound system.
3. Add locks, powered controls and automatic activation as operation policies.
4. Add double-leaf, pocket, folding and revolving panels only when levels need them.
5. Extend sound attenuation independently of visibility: glass is transparent,
   but does not imply sound passes without attenuation. Current sound rules remain.
6. Consider fractional widths after tile-based pathfinding can represent their
   clearance consistently; integer metres are deliberate for this first version.

Do not add speculative state machines for unsupported mechanisms now. Record
limitations here and expand the shared model alongside concrete level needs.

## Implemented foundation

`Boundary.length` describes the entire opening (omission means one metre).
`Boundary.door` selects the preset and its start/end direction. A door still has
one fixture linked by `edgeId`, so open state, discovery, occupancy, actor actions
and replay state stay unified. Grid indexing expands the span into unit slots
pointing to that same boundary, rather than inventing independent doors.

- `src/game/world/door-definition.ts`: preset catalog and import validation.
- `src/game/world/edge-geometry.ts`: shared span endpoints, distance and unit slots.
- `src/editor/door-commands.ts`: atomic placement, resize and wall restoration.
- `src/editor/door-controls.tsx` and `door-resize-handles.tsx`: authoring controls.
- `src/rendering/boundary-piece.tsx`: hinged, overhead and sliding presentation.
- `tests/integration/door-openings.test.ts`: span collision, sight/light, actor
  operation, occupancy, transforms, serialization, history and invalid geometry.

In Layout, choose **Door**, choose its type and width, then click a straight wall.
Use **Select / move** to select the door and expose its settings and two endpoint
handles. Shift-click still supports grouped movement/deletion. The old coordinate
edge commands retain their legacy behavior for unconverted doors; using the new
settings or resizing a legacy door adopts the wall-opening controls.

The runtime's ray queries were previously shared by sight and physical actions.
They now distinguish optical rays from physical rays: glass cannot enable a
throw or capture through a closed panel. Interactions use the closest point on
an opening, so the far end of a wide garage is usable. Reach checks nudge the
endpoint inside the floor to allow doors at the outer edge of the canvas.

The first version uses whole-metre widths and fixed preset heights. Panels animate, but there is no
swept-volume collision against furniture beside an opening yet. A sliding door's open panels stack beside
its opening. Material-specific sound attenuation, independent panel counts,
locks and motor controls are deliberately future work. Save files use additive
boundary fields; old files remain readable, but these new door files should be
opened with this build or newer.

## Timed operation

Select a door and set **Open / close time · s** (0–10 seconds). Defaults are
0.6 seconds for hinged doors, 1.2 for sliding glass and 2 for garages. Zero keeps
instant operation. The duration describes a full journey; reversing halfway
takes half the duration and preserves the panel position.

`src/game/world/door-motion.ts` owns the motion transitions. Environment actions
request a target and the simulation advances it, so pause, speed changes and
replay affect doors consistently. Rendering consumes progress in both views.
Actors wait until the opening is fully clear; repeated open requests do not
restart its progress. Closed glass remains optically transparent.

Closing is refused while a body occupies the opening. If an occupant appears
during closing (including a timeline edit), the door immediately reopens safely.
This safety response is deliberately immediate; player-requested reversals animate.
The current model blocks the entire opening during motion rather than attempting
partial passage under or beside a moving panel.

`changed` on a door fixture means its requested open target. Use `doorState` or
`closedDoors` for physical clearance, and `doorMotion` for presentation. Lighting
caches invalidate when clearance changes, not on every animation frame.

Door definitions store optional `durationSeconds`. Legacy doors without an
explicit definition remain instant until converted in the editor. New recordings
use engine version 1.5; earlier recordings retain instant doors when loaded.
`tests/integration/door-motion.test.ts` covers timing, reversals, obstruction,
actor traversal, lighting cache reuse and deterministic replay scrubbing.

## Door operation noise

Player opening, closing and reversing a door emits one hearing event and a gold
sound ripple at its fixture cell. Default ranges are 3 metres for hinged doors,
2 for sliding glass and 8 for garages. **Sound range · m** in the door controls
sets 0–15 metres; zero is silent. Failed interactions emit nothing. Routine NPC
operations remain non-suspicious and do not emit these events.

Door sounds use their own noise kind, so guards do not mistake them for spent
decoy devices. Existing hearing, wall propagation and civilian reactions apply.
This is simulation noise and visual feedback; speaker audio is not added yet.
For wide openings the source is the fixture anchor, not a distributed motor or
panel source. A future acoustic pass can refine this without changing geometry.

Recordings now use engine 1.6. Older recordings explicitly silence door noise to
preserve their outcomes. Legacy door definitions remain silent until converted.

## Automatic closing

**Auto-close delay · s** is an optional operation policy shared by all presets.
Zero means manual; 1–30 seconds starts counting only after the panel is fully
open. Occupancy resets the countdown, so people have the full delay after clearing
the doorway. The same occupied-door safety applies if someone interrupts closing.
Instant-operation doors also support this policy.

The timer advances on simulation time, so pause and speed controls apply. Editing
fixture definitions resets its countdown; replay rebuilds it from recorded inputs.
Automatic operation is attributed to `automatic`, not the player, and does not
emit the player-operation hearing event. NPCs can still deliberately close a door
earlier; auto-close is a fallback, not a minimum-open guarantee.

This additive field defaults to manual for existing files. Locks, credentials and
remote controls remain future work; the automatic timer does not introduce a
new door type or special-case actor behaviour.

## Access policies

**Access** selects **Everyone** (default) or **Residents only** for any door preset.
This first access policy treats all NPC people as residents; individual credentials,
keys, picking locks and remote releases are future extensions.

`canOperateDoor` keeps permission separate from physical clearance. A restricted
closed door displays **Locked door** to the player and rejects opening without
changing revision or emitting an operation sound. Residents use their existing
opening actions. Once someone opens it, anyone can pass through; the player may
close it behind themselves but cannot reopen it or reverse its closing motion.
Automatic closing still applies, making waiting for a resident a possible tactic.

The additive `access` field is validated and travels with the door definition in
levels, room transformations, presets and recordings. Missing access means public.
This stage does not change pathfinding or add a locked-for-everyone state: NPCs
retain access, so their routes do not deadlock on a new impassable door policy.
Level validation checks physical connectivity, not whether a resident will open
an essential entrance at a useful time. Authors must playtest restricted routes.
