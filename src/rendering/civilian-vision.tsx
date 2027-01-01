import { useId } from 'react';
import type { Grid, Cell } from '../game/world/grid.ts';
import type { CivilianSnapshot } from '../game/civilians/civilian-types.ts';
import { CIVILIAN_VISION } from '../game/civilians/civilian-vision.ts';
import { RULES } from '../game/config/game-config.ts';
import { visionShape } from './vision-shape.ts';
import { tile } from './board-geometry.ts';
export function CivilianVision({grid,civilians,blocked,crouchingBlocked,longRange}:{grid:Grid;civilians:readonly CivilianSnapshot[];blocked:ReadonlySet<Cell>;crouchingBlocked:ReadonlySet<Cell>;longRange:boolean}) {
 const id=useId().replace(/:/g,'');
 return <g pointerEvents="none" aria-label="Civilian vision cones">
  {civilians.map(c=>{
   const colour=c.role==='janitor'?'#79bce7':'#d7a1e8';
   const shape=visionShape(grid,c.position,c.facing,CIVILIAN_VISION.range,blocked,CIVILIAN_VISION.angle);
   const crouched=visionShape(grid,c.position,c.facing,CIVILIAN_VISION.range,crouchingBlocked,CIVILIAN_VISION.angle);
   return <g key={c.id}>
    <defs><clipPath id={`${id}-${c.id}-cone`}><polygon points={shape}/></clipPath><mask id={`${id}-${c.id}-cover`} maskUnits="userSpaceOnUse" x="0" y="0" width={grid.width*tile} height={grid.height*tile}><polygon points={shape} fill="white"/><polygon points={crouched} fill="black"/></mask></defs>
    {longRange&&<polygon points={visionShape(grid,c.position,c.facing,RULES.recognitionRange,blocked,RULES.recognitionAngle)} fill={colour} fillOpacity=".05" stroke={colour} strokeOpacity=".4" strokeDasharray="3 4" strokeWidth=".8"/>}
    <g mask={`url(#${id}-${c.id}-cover)`}><title>Low cover: crouch to hide from this civilian</title>{Array.from({length:24},(_,i)=><circle key={i} cx={c.position.x*tile} cy={c.position.y*tile} r={(i+1)*12} fill="none" stroke="#f7cf87" strokeWidth="2" opacity=".7"/>)}</g>
    <polygon aria-label={`${c.name} vision cone`} points={shape} fill={c.confirmed?'#b51927':colour} fillOpacity={c.confirmed?.5:.14} stroke={colour} strokeOpacity=".65" strokeWidth=".8"><title>{c.name}: same detection rules as guards. Gold waves mark cover where crouching hides you.</title></polygon>
    {!c.confirmed&&!!c.detection?.radius&&<circle aria-label={`${c.name} detection buildup`} cx={c.position.x*tile} cy={c.position.y*tile} r={c.detection.radius*tile} clipPath={`url(#${id}-${c.id}-cone)`} fill="#b51927" fillOpacity=".4" stroke="#ff5262" strokeWidth="1.5"/>}
   </g>;
  })}
 </g>;
}
