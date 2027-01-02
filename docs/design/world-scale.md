# World scale

One tile represents one metre. `src/game/config/world-scale.ts` owns physical
sizes and the 32 pixels/metre conversion. Isometric ground projection compresses
the ground vertically; upright height uses the same pixels/metre conversion.
Do not scale an entire isometric sprite to change height: change its world height.

Adults are 1.75 m tall; doors are 1 m wide and 2.1 m tall. Walls are 2.6 m high,
but drawn as a 1 m cutaway for visibility. Pixel heads and outlines remain stylised.
The compact car stays 2 × 4 × 1.3 m to preserve existing garage footprints.
Existing desks/counters remain square 1 m modules. Chairs are 0.5 m wide with
0.45 m seats. Car and furniture light occlusion uses shared heights; gameplay's
standing/crouching sample heights also use the scale configuration. The crouched
body is 1.2 m tall with bent legs, while the established cover/light detection
sample remains 0.7 m; the sample is not the character's total visual height.

Collision is still grid-based for furniture. A chair reserves one whole metre tile;
its smaller artwork is not a promise of sub-tile navigation clearance. Cover-none
furniture deliberately permits vision. Custom cover settings override the default
height category. Full wall height is metadata; wall LOS remains solid as before.

In the editor, toggle **Metre grid / dimensions** for a metre grid and object sizes.
Under **Edge walls and doors**, **Load scale reference room** loads an undoable
comparison template containing a person, guard, door, wall, chair, table, counter,
cabinet, and car. Export your draft before replacing it if you want a separate copy.

When adding a new prop, define its metres first, decide its occupied navigation
cells, then derive rendering dimensions and light/cover height. Check it next to
an adult and a door in the reference room before adjusting artistic details.
