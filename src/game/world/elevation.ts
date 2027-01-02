import {fixtureCells} from './fixture-footprint.ts';
import type { Fixture, FixtureState } from './environment.ts';
import type { Grid, Vector } from './grid.ts';
export const HEIGHTS={floor:0,crouching:.7,standing:1.6,counter:1.1,cabinet:2.4,ceiling:3,lamp:1.2} as const;
export function furnitureHeight(f:Extract<Fixture,{kind:'furniture'}>):number{return f.style==='car'?1.3:f.cover==='tall'?HEIGHTS.cabinet:f.cover==='low'?HEIGHTS.counter:0;}
/** Intersect a sloping light ray with the solid furniture footprint and height. */
export function furnitureOccludes(grid:Grid,from:Vector,to:Vector,sourceHeight:number,targetHeight:number,fixtures:readonly FixtureState[]):boolean {
 return fixtures.some(f=>{
  if(f.kind!=='furniture'||!furnitureHeight(f))return false;
  return fixtureCells(f,grid.width,f.position).some(cell=>{
  const p=grid.point(cell);let enter=0,leave=1;
  for(const axis of ['x','y'] as const){
   const delta=to[axis]-from[axis];
   if(Math.abs(delta)<1e-9){if(from[axis]<p[axis]||from[axis]>p[axis]+1)return false;}
   else {const a=(p[axis]-from[axis])/delta,b=(p[axis]+1-from[axis])/delta;enter=Math.max(enter,Math.min(a,b));leave=Math.min(leave,Math.max(a,b));}
  }
  if(enter>leave||leave<0||enter>1)return false;
  const z=(t:number)=>sourceHeight+(targetHeight-sourceHeight)*t;
  return Math.min(z(enter),z(leave))<furnitureHeight(f)-1e-8;
 });
 });
}
