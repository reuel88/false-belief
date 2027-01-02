import {fixtureCells} from '../game/world/fixture-footprint.ts';
import { useMemo } from 'react';
import type { FixtureState } from '../game/world/environment.ts';
import type { Grid,Cell } from '../game/world/grid.ts';
import { HEIGHTS,furnitureHeight } from '../game/world/elevation.ts';
import { visionShape } from './vision-shape.ts';
import { lightShadow } from './light-shadow.ts';
import { tile } from './board-geometry.ts';
export function FloorLight({grid,light,fixtures,blocked,crouched,id}:{grid:Grid;light:Extract<FixtureState,{kind:'light'}>;fixtures:readonly FixtureState[];blocked:ReadonlySet<Cell>;crouched:boolean;id:string}){
 const key=JSON.stringify([light,fixtures.map(f=>f.kind==='furniture'?[f.position,f.cover,f.style,f.rotation]:null),[...blocked],crouched]);
 const geometry=useMemo(()=>{
  const origin={x:light.cell%grid.width+.5,y:Math.floor(light.cell/grid.width)+.5},solid=new Set(blocked);
  for(const f of fixtures)if(f.kind==='furniture')for(const cell of fixtureCells(f,grid.width,f.position))solid.delete(cell);
  const source=light.mounting==='ceiling'?HEIGHTS.ceiling:HEIGHTS.lamp;
  const shadows=(height:number)=>fixtures.flatMap(f=>f.kind==='furniture'?fixtureCells(f,grid.width,f.position).map(cell=>lightShadow(origin,source,height,grid.point(cell),furnitureHeight(f),light.radius+grid.width+grid.height).map(p=>`${p.x*tile},${p.y*tile}`).join(' ')):[]).filter(Boolean);
  return {wall:visionShape(grid,origin,{x:1,y:0},light.radius+.5,solid,360),floor:shadows(0),body:shadows(crouched?HEIGHTS.crouching:HEIGHTS.standing)};
 },[grid,key]);
 const p={x:(light.cell%grid.width+.5)*tile,y:(Math.floor(light.cell/grid.width)+.5)*tile};
 const bounds={x:0,y:0,width:grid.width*tile,height:grid.height*tile};
 return <g aria-label={`${light.name} illuminated floor`}>
  <defs>
   <radialGradient id={id}><stop offset="0" stopColor="#ffe5aa" stopOpacity=".42"/><stop offset="1" stopColor="#ffe5aa" stopOpacity="0"/></radialGradient>
   <radialGradient id={`${id}-elevated`}><stop offset="0" stopColor="#ffe5aa" stopOpacity=".22"/><stop offset="1" stopColor="#ffe5aa" stopOpacity="0"/></radialGradient>
   <clipPath id={`${id}-walls`}><polygon points={geometry.wall}/></clipPath>
   <mask id={`${id}-floor`} maskUnits="userSpaceOnUse" {...bounds}><rect {...bounds} fill="white"/>{geometry.floor.map((points,i)=><polygon key={i} points={points} fill="black"/>)}</mask>
   <mask id={`${id}-body`} maskUnits="userSpaceOnUse" {...bounds}><rect {...bounds} fill="black"/>{geometry.floor.map((points,i)=><polygon key={i} points={points} fill="white"/>)}{geometry.body.map((points,i)=><polygon key={i} points={points} fill="black"/>)}</mask>
  </defs>
  <g clipPath={`url(#${id}-walls)`}>
   <circle cx={p.x} cy={p.y} r={(light.radius+.5)*tile} fill={`url(#${id})`} mask={`url(#${id}-floor)`}/>
   <circle aria-label="Light reaching player height above floor shadows" cx={p.x} cy={p.y} r={(light.radius+.5)*tile} fill={`url(#${id}-elevated)`} mask={`url(#${id}-body)`}/>
  </g>
 </g>;
}
