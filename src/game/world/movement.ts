import {WORLD_SCALE} from '../config/world-scale.ts';
import { distanceToEdge } from './edge-geometry.ts';
import type { Cell, Grid, Vector } from './grid.ts';
import { AI } from '../config/ai-config.ts';
import { RULES } from '../config/game-config.ts';

export const MOVEMENT = { frameMs:40, radius:WORLD_SCALE.bodyRadius, playerWalkSpeed:3, chaseSpeedMultiplier:1.01, walkSpeed:1000/RULES.tickMs, captureDistance:18/32 } as const;
export const cellCenter=(grid:Grid,cell:Cell):Vector=>{const p=grid.point(cell);return {x:p.x+.5,y:p.y+.5};};
export const positionCell=(grid:Grid,p:Vector):Cell=>grid.cell(Math.floor(p.x),Math.floor(p.y));
export const distance=(a:Vector,b:Vector)=>Math.hypot(a.x-b.x,a.y-b.y);
export function occupiedCells(grid:Grid,p:Vector,radius:number=MOVEMENT.radius):Cell[] {
  const cells:Cell[]=[];
  for(let y=Math.floor(p.y-radius);y<=Math.floor(p.y+radius);y++)for(let x=Math.floor(p.x-radius);x<=Math.floor(p.x+radius);x++){
    const dx=p.x-Math.max(x,Math.min(x+1,p.x)),dy=p.y-Math.max(y,Math.min(y+1,p.y));
    if(dx*dx+dy*dy<radius*radius-1e-10)cells.push(grid.cell(x,y));
  }
  return cells;
}
export function fits(grid:Grid,p:Vector,blocked:ReadonlySet<Cell>=new Set()):boolean {
  return Number.isFinite(p.x)&&Number.isFinite(p.y)&&!grid.boundaries.some(edge=>grid.edgeBlocked(edge,blocked)&&distanceToEdge(p,edge)<MOVEMENT.radius-1e-9)&&occupiedCells(grid,p).every(c=>grid.isWalkable(c)&&!blocked.has(c));
}
/** Small fixed collision steps prevent tunnelling; resolving axes separately slides along walls. */
export function moveBody(grid:Grid,from:Vector,delta:Vector,blocked:ReadonlySet<Cell>):Vector {
  let p={...from};const steps=Math.max(1,Math.ceil(Math.hypot(delta.x,delta.y)/.1));
  for(let i=0;i<steps;i++){
    const x={x:p.x+delta.x/steps,y:p.y};if(fits(grid,x,blocked))p=x;
    const y={x:p.x,y:p.y+delta.y/steps};if(fits(grid,y,blocked))p=y;
  }
  return p;
}
/** Continuous segment versus solid tile bounds. Tangent wall corners block visibility. */
export function lineClearPoints(grid:Grid,a:Vector,b:Vector,blocked:ReadonlySet<Cell>=new Set(),purpose:'physical'|'optical'='optical'):boolean {
  if(!grid.edgeLineClear(a,b,blocked,purpose))return false;
  if(!grid.isWalkable(positionCell(grid,a))||!grid.isWalkable(positionCell(grid,b)))return false;
  for(let y=Math.floor(Math.min(a.y,b.y));y<=Math.floor(Math.max(a.y,b.y));y++)for(let x=Math.floor(Math.min(a.x,b.x));x<=Math.floor(Math.max(a.x,b.x));x++){
    const c=grid.cell(x,y);if(grid.isWalkable(c)&&!blocked.has(c))continue;
    let lo=0,hi=1;
    for(const [start,d,min,max] of [[a.x,b.x-a.x,x,x+1],[a.y,b.y-a.y,y,y+1]]){
      if(Math.abs(d)<1e-12){if(start<min||start>max){lo=2;break;}}
      else {const t1=(min-start)/d,t2=(max-start)/d;lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));}
    }
    if(lo<=hi)return false;
  }
  return true;
}
export function seesPoint(grid:Grid,from:Vector,facing:Vector,to:Vector,range:number,blocked:ReadonlySet<Cell>,angle:number=AI.visionAngle):boolean {
  const dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy);
  return length<=range && (length<1e-9||dx*facing.x+dy*facing.y>=length*Math.cos(angle*Math.PI/360)-1e-9) && lineClearPoints(grid,from,to,blocked);
}
export function visibleFromPoint(grid:Grid,from:Vector,facing:Vector,range:number,blocked:ReadonlySet<Cell>,_dark:ReadonlySet<Cell>=new Set()):Set<Cell> {
  return new Set(grid.walkable.filter(c=>{const to=cellCenter(grid,c);return seesPoint(grid,from,facing,to,range,blocked);}));
}
