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
- Existing open/closed operation stays atomic; an occupied opening cannot close.
- Preserve door definitions through import/export, replay, room presets and room
  transformations. One edit is one undo transaction.

## Extension boundaries

Keep opening geometry, panel motion, material and operation distinct. A preset
combines these into a friendly editor choice. Avoid a subclass for every possible
door: actor logic asks to open/close a door, not to operate a garage mechanism.

Access permission (locked, key, remote control) is separate from physical state.
When timed motion is introduced, use closed/opening/open/closing/obstructed states
and derive collision clearance from panel geometry. Do not allow partial passage
simply because an animation has started. Sliding direction belongs to the door;
it must rotate with the room. Future panel clearance must reject swept-volume
collisions instead of only checking the doorway.

## Possible next steps

1. Browser-test single/double garages, wide glass doors and narrow shared walls.
2. Add timed movement, sounds and obstruction/reversal, using the same geometry.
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

The first version uses whole-metre widths and fixed preset heights. Opening is
instantaneous, as before; raised/slid panels are visual representations, with no
animated swept-volume collision yet. A sliding door's open panels stack beside
its opening. Material-specific sound attenuation, independent panel counts,
locks and motor controls are deliberately future work. Save files use additive
boundary fields; old files remain readable, but these new door files should be
opened with this build or newer.
