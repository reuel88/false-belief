import type { Grid, Cell } from '../game/world/grid.ts';
import type { CivilianSnapshot } from '../game/civilians/civilian-types.ts';
import { CIVILIAN_VISION } from '../game/civilians/civilian-vision.ts';
import { visionShape } from './vision-shape.ts';

export function CivilianVision({grid,civilians,blocked}:{grid:Grid;civilians:readonly CivilianSnapshot[];blocked:ReadonlySet<Cell>}) {
 return <g pointerEvents="none" aria-label="Civilian vision cones">
  {civilians.map(c=>{
   const colour=c.role==='janitor'?'#79bce7':'#d7a1e8';
   return <polygon key={c.id} aria-label={`${c.name} vision cone`} points={visionShape(grid,c.position,c.facing,CIVILIAN_VISION.range,blocked,CIVILIAN_VISION.angle)} fill={colour} fillOpacity={c.confirmed?.26:.14} stroke={colour} strokeOpacity=".65" strokeWidth=".8">
    <title>{c.name}: 5-tile sight range. Walls, closed doors and cover block vision. Crouching hides you behind low cover.</title>
   </polygon>;
  })}
 </g>;
}
