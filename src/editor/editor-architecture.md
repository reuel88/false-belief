# Level authoring architecture

## Model

Scenario is the authored document; runtime snapshots are observations, not replacement documents. The canvas projects objects and sends edit intents. Commands return a new document or throw before publishing changes. React owns selection and presentation. History owns document commits.

Object identities are stable IDs, independent of their tile. Catalog entries are presets of supported simulation types, not executable plugins. Save files never contain functions.

## Modules

- object-catalog.ts: typed fixture defaults and generated palette.
- object-commands.ts: shared floor/reservation rules, immutable placement and dependent-reference removal.
- layout-commands.ts: terrain, markers and route edits; at least one patrol stop survives.
- boundary-commands.ts: local boundary edits, independent of React and whole-level playability.
- editor-model.ts: selection identity, moves and bounded undo/redo history. Fixture moves use the same reservations as placement.
- fixture-template.ts: copying a fixture with fresh identity, valid case destination and no external links.
- prefab-library.ts: versioned group files, validation, persistence and translated placement. Internal switch/light links are remapped to fresh IDs; external links are cleared. Group placement publishes atomically.
- fixture-inspector.tsx: names, cover, lighting and switch properties.
- person-editor.tsx: shared person identity, appearance, routines, response presets, reporting, and room-lighting inspector.
- editor.tsx: composition, palette, object selection and guard route inspector.
- editor-canvas.tsx / edge-canvas-tools.tsx: projection, input and edge strokes. A stroke commits on pointer-up; cancellation discards it.
- timeline-editor.tsx: takes, scrubbing and edit orchestration.
- ../game/world/validate-entities.ts: authoritative guard, civilian and fixture validation shared by scenarios and replay lifecycle edits.

## Authoring workflow

Place repeatedly with a palette tool. Placement refuses occupied/reserved cells instead of silently replacing content. Select a fixture to edit properties, remove or duplicate it. Expand Object selection and preset files to select a group, duplicate/remove it, or save it as a reusable preset. Copies retain relative positions. Boundary doors are drawn with edge tools rather than copied as tile fixtures.

Presets persist in localStorage and can be exported/imported as version-1 JSON files. Imported IDs, types and links are validated before use. Up to 100 presets are supported. A preset carries a validated source document and selected IDs, providing source dimensions and validation context. Only selected fixtures are instantiated, not the source actors or terrain.

Temporary disconnected rooms are allowed during boundary construction. Test and scenario export retain full playability checks. Edge strokes are one undo transaction. Each placement, group operation and property edit is one history entry.

## Replay lifecycle

Engine version 1.4 adds explicit `entities` timeline edits containing the resulting fixture, guard and civilian definitions. Versions 0.9–1.3 remain readable. An entity edit upgrades its fork to 1.4; older versions reject the new event rather than silently dropping it.

Surviving guard/civilian instances retain belief and intrusion confirmation. Transient paths/work are reassessed after world edits. New guards get independent controllers and deterministic seeds; new civilians start their routine. Removed guards dispose controllers and discard queued radio messages/claims. Fixture state survives matching IDs/types; new fixtures start unchanged. Definitions are validated before applying edits. Backward seeks reconstruct the initial simulation and replay lifecycle events.

Replay UI supports fixture placement/removal/properties and adding/removing guards/civilians. Terrain and boundary topology stay in Base layout because changing navigation geometry needs a separate migration of runtime paths and beliefs. Copy frame to base layout is the explicit workflow for that operation; it keeps positions, starts fresh AI and leaves the source take untouched.

## Adding a new mechanic

For another preset of existing behaviour, add a catalog entry. For a new mechanic such as a laser grid:

1. Add a discriminated Fixture definition and entity validation with backward-compatible defaults or an explicit format migration.
2. Define deterministic simulation behaviour: beam direction/extent, blocking rules, controllers, triggers and actor responses.
3. Share beam geometry between simulation and renderer/editor preview.
4. Add catalog defaults, placement constraints and a typed inspector.
5. Add save roundtrip, lifecycle removal and backward replay tests, including linked-controller cleanup.

Laser gameplay is not supplied by a catalog label. Keep type-specific behaviour in the game layer and presentation in rendering. Do not invent a generic scripting/plugin engine before concrete gameplay mechanics need it.

## Verification and scope

Tests cover immutable placement, collision rejection, IDs after movement, dependent link cleanup, group remapping, prefab persistence/import, unfinished boundary authoring, lifecycle export/import and deterministic backward seeking. Existing simulation/editor/replay tests remain the regression boundary.

Multi-selection currently uses the object checklist, not a drag marquee. Prefabs cover fixtures; actor routines use their dedicated inspector. These are explicit interaction choices, not missing persistence or lifecycle support. Browser usability must be checked separately from headless command/replay tests.

## Guided workspace

TimelineEditor owns the Layout / Objects / Actors / Test mode. Build modes always operate on the base draft; Test operates on the selected take and pauses on mode changes. Recorded runs open in Test. Undo/redo follows the current document rather than a hidden take.

ObjectPalette provides searchable categories and click/drag placement using catalog defaults. EditorCanvas transforms pointer/drop coordinates through the rendered surface matrix, so top-down and isometric views share placement rules. Context controls follow the selected fixture and offer duplicate/delete and expandable properties. Zoom and fit change only the camera.

ReplayTracks displays player, guard and civilian rows with authored edit markers and the current playhead. These are edit tracks, not invented motion clips; movement is inspected by scrubbing the simulation. The timeline is mounted only in Test mode. Presets, import/export and group tools remain available under expandable panels.

### Empty canvas and room footprints

Scenario rows distinguish floor (`.`), solid wall (`#`), and empty space (` `).
`Grid.voids` is impassable but is not rendered as a wall or floor. Round-tripping a
level preserves empty cells. Canvas dimensions bound the drawing area; they no
longer determine the room footprint. Existing scenarios remain compatible.

New drafts leave required markers at `-1` until placed. `draft-preview.ts` keeps
preview-only actor placeholders separate from authored data, so an empty or
unfinished layout can render without satisfying playable-level validation.
Testing/export still require valid actor placements and connected floor. Terrain
strokes commit atomically on pointer release and use the ordinary undo history;
erasing occupied floor is rejected rather than deleting its objects implicitly.

Floor Rectangle is the default tool for a new canvas. Drawing adds floor to the
terrain. `floor-shapes.ts` derives connected components from shared tile edges,
so touching rectangles and brush-painted tiles form one selectable shape; diagonal
contact alone does not merge them. Selection is available in both Floor Rectangle
and Select / Move modes. The outline has no internal seams. Each straight outline
segment has a resize handle, including the inset edges of L-shaped rooms; rectangular
shapes also expose corner handles. Moving translates the footprint without filling
its notches. Actors, objects and boundary walls stay in place, and edits cannot
remove occupied floor.

Shape identity is derived from rows rather than saved separately, so export/import,
undo and tile touch-ups all use the same geometry. Legacy `floorAreas` and
`floorBaseRows` documents still import; the first terrain edit bakes them into rows.
`floor-rectangle-tools.tsx` owns pointer capture, grid snapping and transient previews.
Only pointer release updates history. Escape and pointer cancellation discard the
preview. A reshape that disconnects floor remains editable, with normal playable-
level validation explaining the issue.

### Resizing the canvas

Layout's Resize Canvas tool edits the current base draft rather than creating a new
one. `resize-canvas.ts` accepts bounds in the old map's coordinates and atomically
remaps all cell indices, boundary coordinates, civilian routines, case destinations
and search-area locations. IDs and links are preserved. Unplaced markers remain
`-1`. Shrinking may remove only empty margins, including protection for boundaries
that exist independently of floor. Current size limits remain 5–32 by 5–24 tiles.

`canvas-resize-tools.tsx` provides eight handles, a live size preview, invalid-state
colouring and Escape cancellation. GameBoard adds editor-only margin while this
tool is active so border handles are reachable in either projection. The draft is
updated once on release through normal history. Recorded takes keep their original
scenario and dimensions; resizing is not offered while editing a replay frame.

### Room-based building

The primary Layout tools are Select / Move, Draw Room, Wall, Door and Remove.
More tools retains floor-only painting, the canvas bounds and mission markers.
New empty drafts select Draw Room. Build-time vision/routes are opt-in; Test
continues to show the simulation overlays.

`room-commands.ts` derives rooms from floor connectivity with every edge wall
and door acting as a separator. Door open/closed state does not change room
membership. Room geometry uses the existing rows and boundaries, so old levels,
undo history and scenario/replay serialization need no new format. Search-area
names and lighting policies are reconciled by overlap when topology changes;
split rooms receive unique names and merged rooms inherit the largest overlap.

Room creation writes floor and perimeter walls in one command. Shared edges are
deduplicated. Rectangular room handles resize the perimeter, transfer floor to
or from neighbours when moving a shared wall, and move attached doors while
preserving their identity. Furniture, actor destinations and door anchors are
checked before publishing changes. Resizing cannot silently consume an entire
neighbouring room; use a dividing-wall removal to join rooms. Irregular rooms
can be moved but are reshaped with the wall/floor tools rather than rectangle
handles.

Dragging a room moves its contents, switches/light links, actor spawns and the
routine points within that room; destinations elsewhere remain fixed. Shared
walls are retained at the origin for neighbouring rooms. Moving requires empty
destination space, and deletion requires removing room contents first. This
avoids implicit deletion or collision resolution. Each completed gesture is a
single history entry; Escape and pointer cancellation discard previews.

`room-canvas-tools.tsx` supplies selection, metre dimensions, handles and invalid
placement feedback in either projection. Dimensions are shown in an HTML
status overlay so furniture cannot occlude them. Canvas input and object editing
remain separate from room commands. Door painting targets existing wall edges;
removing a door with the Remove tool restores the wall, whereas removing a wall
opens the connection. Low-level boundary selection/deletion remains available.

Room rotation, furnished-room presets and automatic switch placement are not
part of this pass. Existing object presets and lighting-link controls remain.

### Furnishing feedback and wall visibility

`object-placement-preview.tsx` shows the selected object's occupied tiles before
placement and reports the same validation failures as `placeObject`. Car rotation
is chosen before placing and is passed to both preview and commit, so its full
footprint is checked. The existing inspector still edits placed cars. Selected
fixture properties are expanded in the contextual panel.

The editor camera offers full-height, cutaway and floor-outline walls in the
isometric view. This setting is presentation-only and is not serialized into the
level or replay. The shared renderer defaults to its original cutaway behaviour
for gameplay. Edge walls and solid wall tiles use the chosen presentation;
floor outlines retain the position of doors for editing.

### Furnished room presets

Layout's Room presets library captures a selected room's floor, boundary walls,
doors and fixtures. People and mission markers are deliberately excluded. A
preset retains only internal switch links; cases must keep both positions inside
the room. Presets persist separately in `false-belief-room-presets-v1` (up to 50).

`room-presets.ts` validates stored fixtures and remaps both object and boundary
IDs when placing a copy. Quarter-turn rotation transforms cell centres, boundary
endpoints and car footprints. Empty destination floor is required. Shared solid
walls can be reused; door conflicts are rejected. Placement does not require a
finished, connected mission; ordinary play/export validation still does. The
`allowDisconnected` entity-validation option is restricted to authoring calls
and defaults off.

`room-preset-preview.tsx` displays floor, wall and furnishing outlines before an
atomic placement. The library supports naming, saving, deleting and repeatedly
placing presets. This rotates new preset copies, not existing rooms in place.

### Room lighting setup

Layout's Set up room lighting panel creates 1–4 ceiling lights and links them to
an entrance switch in one history transaction. The selected door must border the
room, with a free interior tile beside an adjacent solid wall. A switch already
at that location is reused without replacing its existing links. New lights use
free floor cells, spread away from existing ceiling lights and each other.
Placement respects the ordinary object and route reservations.

`room-lighting.ts` computes the complete proposed document before it is applied;
capacity or doorway conflicts do not publish partial edits. The panel shows
planned coordinates and exposes radius and occupancy policy. It preserves room
names and other rooms' policies. Existing lights are not moved or relinked.

### Rotating existing rooms

Layout's Rotate an existing room panel supports clockwise, counterclockwise and
half-turn rotations around the bounding-box top-left corner. It computes the
whole result before enabling Apply, including canvas limits and neighbouring
floor/wall conflicts. Width and depth swap on quarter turns. One history entry
contains the complete edit.

`rotate-room.ts` reuses preset geometry transforms while retaining original
fixture identities and restoring external switch links. Player/exit/objective
positions, people, local routine points, explicit facing directions and local
safe/report destinations rotate with the room. Destinations outside its floor
remain fixed. Neighbouring rooms stay in place and keep their shared walls;
conflicting door arrangements are rejected. This is an edit of the base layout,
not a replay-time topology edit.

### Shared room selection and names

Editor owns the selected room cell. Canvas selection, room presets, lighting and
rotation all read and update this selection. The canvas resolves the cell against
current boundary-aware room geometry; completing a room move updates the selected
cell to its destination. Choosing an object clears room selection and choosing a
room closes stale object context. Mode changes and new blank drafts clear it.

RoomDetails displays the selected room's dimensions and a rename action.
`room-details-commands.ts` creates/reconciles complete search-area metadata when
needed, preserves lighting policies, and checks trimmed, case-insensitive unique
names. Renaming is one history entry and uses the existing saved room metadata;
there is no parallel naming store or save-format change.

### Play readiness guidance

`play-readiness.ts` derives basic authoring checks from the draft: floor, mission
markers and connected floor areas. It walks Grid neighbours once, respecting solid
edge walls while treating doors as traversable. Disconnected highlights are relative
to the player start, or the largest component before a start exists. Furniture
clearance and all other play/export rules remain authoritative in `parseScenario`.
The checklist shows that validation error alongside the basic checks; completing
the checklist alone never enables play or export.

`play-readiness-panel.tsx` activates existing layout tools rather than mutating the
scenario. Highlighting is a view-only toggle; `readiness-overlay.tsx` projects its
cells above scenery in either view and ignores pointer events. Diagnostics are
derived again after edits/undo/redo and are hidden during replay editing.

### Draft recovery and unfinished backups

`DraftRecoveryBar` lives in Workbench, outside the replay editor. It always saves
`history.present`, never a scrubbed replay frame. `use-draft-recovery.ts` coalesces
committed edits into a browser-local save after 500 ms and flushes the latest draft
on pagehide/visibilitychange. An existing recovery (or unreadable storage) pauses
writes until the user restores it or explicitly chooses the current draft. Restore
and file-open use the regular edit-history path, making replacement undoable.

`draft-backup.ts` defines a separate versioned, size-bounded editor file. Unlike
playable scenario exports it preserves missing mission markers, empty/disconnected
floor, and editable name/seed errors. Loading checks editor-safe shape and preview
construction without changing authored data. Normal scenario validation still gates
Play/Export. Save failures are surfaced with a download fallback. Backups preserve
the base scenario including room metadata, furnishings and people, but not undo
history, camera state, presets or recorded takes. Browser storage is local to this
browser/profile; downloadable JSON is the portable backup.

### Named draft library

`draft-library.ts` stores up to 20 independent named draft backups under a separate
versioned browser-storage key. Each mutation rereads storage before writing, keeping
other saved entries intact. Duplicate names are rejected case-insensitively; updates
require an existing selected ID. Failed writes do not change the displayed library.
Metadata reads avoid constructing simulation previews for every saved level; opening
one uses the same draft-backup parser and validation as file recovery. Unreadable
library data is never replaced automatically. The serialized library is bounded to
four million characters; browser quota errors also surface to the user.

`DraftLibraryPanel` provides new copy, open, update, rename, download selected save
and two-step delete actions. Save labels are independent of the scenario name.
Opening uses DraftRecoveryBar's restore path, returning to Layout and preserving
undo. The library changes only on explicit actions; autosave remains the current
working draft. Library deletion does not remove or edit the open layout and is not
part of layout undo. Saved copies and autosave are local to the browser/profile.

### Repeated single-object copying

The contextual Duplicate action and single-item Duplicate selected action capture a
fixture template directly, so unfinished drafts do not need to pass playable-level
validation before furnishing. Copy mode uses the same ObjectPlacementPreview as the
palette, but both its validation and commit call `placeFixtureTemplate`. Each click
is a separate undoable placement. V, Escape or Finish copying exits without placing.
Replay-time duplication is disabled; base-layout editing owns object creation.

Fixture copies retain authored properties with fresh IDs. Switch links are cleared
and cases receive a new adjacent moved position. Boundary doors continue to use the
Door tool. Car template placement validates the copied rotation from the beginning,
then checks the final footprint; copying no longer tests the unrotated default first.
R rotates a car placement clockwise; Shift+R rotates counterclockwise. Shortcuts
ignore text fields and modifiers used by undo/redo. Group prefab capture and saved
object presets retain their existing workflow and validation requirements.

### Furnishing library discovery

`palette-search.ts` supplies word-based synonym search, category/favorite filtering,
and size/cover descriptions derived from the catalog and world dimensions. Wall doors
stay in Layout. Object artwork dimensions are distinguished from tile placement.
Favorites are browser-local tool IDs, independent of drafts; unknown retired IDs are
ignored. Storage failures leave favorites usable for the session and show a warning.
Favorite buttons are siblings of placement buttons so starring never places an object.
Search/category changes do not change the active placement tool. Empty results provide
an explicit Show all objects action. Existing click and drag placement remain intact.

### Draft group duplication previews

`captureDraftGroup` captures selected fixture IDs from the current authored draft
without requiring a playable level. Saved/imported prefab validation is unchanged.
Duplicate selected uses this path for multiple fixtures; single fixtures retain their
customized-copy workflow. Boundary doors remain excluded.

`PrefabPlacementPreview` displays all member footprints, including rotated cars,
and identifies the first fixture as the placement anchor. Preview and commit both
use `placePrefab`, preserving relative positions and remapping internal switch links.
Any invalid member rejects the complete placement. Each accepted click is one history
entry. V or Escape exits. The same preview is used when placing a saved object preset.
