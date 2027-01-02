import {useId} from 'react';
import type {Grid} from '../game/world/grid.ts';
import {audibleTiles,soundDistances} from '../game/world/sound.ts';
import type {YellRipple} from '../game/people/communication/communication-network.ts';
import {tile,centerFor} from './board-geometry.ts';
/** Simulation-time animation stays in sync with pause, slow motion, and replay. */
export function YellWaves({grid,waves}:{grid:Grid;waves:readonly YellRipple[]}){
 const prefix=useId(),center=centerFor(grid);
 return <g pointerEvents="none" aria-label="Yell sound waves">{waves.map((wave,index)=>{
  const origin=center(wave.cell),progress=Math.min(1,wave.age/4),opacity=wave.age<4?.85:Math.max(0,5-wave.age)*.85;
  const clip=`${prefix}-yell-${index}`,distances=soundDistances(grid,wave.cell,wave.throughWalls);
  return <g key={wave.id} role="img" aria-label={`${wave.sourceId} yelled: ${wave.range} tile sound range`} opacity={opacity}>
   {!wave.throughWalls&&<defs><clipPath id={clip}>{audibleTiles(grid,wave.cell,wave.range,false).map(cell=>{const p=grid.point(cell);return <rect key={cell} x={p.x*tile} y={p.y*tile} width={tile} height={tile}/>;})}</clipPath></defs>}
   <circle cx={origin.x} cy={origin.y} r={progress*wave.range*tile} fill="none" stroke="#ffad72" strokeWidth="3" clipPath={wave.throughWalls?undefined:`url(#${clip})`}/>
   <circle cx={origin.x} cy={origin.y} r="6" fill="#ffad72"/>
   {wave.listeners.filter(p=>distances[p.cell]>=0&&distances[p.cell]<=progress*wave.range).map(p=>{const at=center(p.cell);return <g key={p.id} aria-label={`${p.id} heard the yell`}><circle cx={at.x} cy={at.y} r="12" fill="#ffad72" fillOpacity=".18" stroke="#ffe0b0" strokeWidth="2"/><text x={at.x} y={at.y+4} textAnchor="middle" fill="#fff0d2" fontSize="12" fontWeight="bold">!</text></g>;})}
  </g>;
 })}</g>;
}
