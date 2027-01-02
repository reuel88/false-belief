import {fixtureCells} from '../world/fixture-footprint.ts';
import type { Cell, Grid, Vector } from '../world/grid.ts';
import type { Fixture } from '../world/environment.ts';
import type { SearchArea } from './room-search.ts';

export type InvestigationTrail = { origin: Cell; cells: Cell[]; role?: 'search' | 'watch-exit'; goal?: 'door' | 'cover' | 'route'; lookAt?: Cell };
type Context = { fixtures?: readonly Fixture[]; areas?: readonly SearchArea[]; observer?: Cell; visited?: ReadonlyMap<Cell,number>; tick?: number; cleared?: ReadonlySet<Cell>; openDoors?: ReadonlySet<string>; watchExit?: boolean; reserved?: ReadonlySet<Cell> };

/** Project evidence onto a floor cell the guard can actually approach. */
export function reachableInvestigationCell(grid:Grid,target:Cell,observer:Cell,blocked:ReadonlySet<Cell>):Cell {
  const distances=grid.distances(observer,blocked);
  if(grid.isWalkable(target)&&!blocked.has(target)&&distances[target]>=0)return target;
  const desired=grid.point(target);
  const candidates=grid.walkable.filter(c=>!blocked.has(c)&&distances[c]>=0);
  candidates.sort((a,b)=>{
    const p=grid.point(a),q=grid.point(b);
    return Math.abs(p.x-desired.x)+Math.abs(p.y-desired.y)-Math.abs(q.x-desired.x)-Math.abs(q.y-desired.y)||distances[a]-distances[b]||a-b;
  });
  return candidates[0]??observer;
}

/** Choose a meaningful destination first, then a simple route to it. Never reads the hidden player. */
export function investigationTrail(grid: Grid, origin: Cell, belief: ArrayLike<number>, facing: Vector, blocked: ReadonlySet<Cell> = new Set(), context: Context = {}): InvestigationTrail {
  blocked=new Set([...blocked,...(context.fixtures??[]).filter(f=>f.kind==='furniture').flatMap(f=>fixtureCells(f,grid.width))]);
  origin=reachableInvestigationCell(grid,origin,context.observer??origin,blocked);
  const parents = new Map<Cell,Cell>(), distances = new Map<Cell,number>([[origin,0]]), queue=[origin];
  for(let i=0;i<queue.length;i++){
    const cell=queue[i],d=distances.get(cell)!;
    if(d>=6)continue;
    for(const next of grid.neighbours[cell]){
      const edge=grid.edgeBetween(cell,next);
      if(distances.has(next)||blocked.has(next)||(edge&&grid.edgeBlocked(edge,blocked)))continue;
      parents.set(next,cell);distances.set(next,d+1);queue.push(next);
    }
  }
  const goals=new Map<Cell,number>();
  const doorExits=new Map<Cell,Cell>();
  const coverTargets=new Map<Cell,Cell>();
  const entrances=new Set<Cell>();
  const add=(cell:Cell,priority:number)=>{if(cell!==origin&&distances.has(cell)&&!context.cleared?.has(cell)&&!context.reserved?.has(cell))goals.set(cell,Math.max(priority,goals.get(cell)??0));};
  for(const area of context.areas??[])for(const cell of area.entrances??[]){add(cell,4);entrances.add(cell);}
  for(const fixture of context.fixtures??[]){
    if(fixture.kind==='door'){
      const edge=fixture.edgeId?grid.boundaries.find(e=>e.id===fixture.edgeId):undefined;
      if(edge){const a=grid.cell(edge.x,edge.y),b=grid.cell(edge.x-(edge.axis==='x'?1:0),edge.y-(edge.axis==='y'?1:0));add(a,context.openDoors?.has(fixture.id)?7:5);add(b,context.openDoors?.has(fixture.id)?7:5);doorExits.set(a,b);doorExits.set(b,a);}
      else {add(fixture.cell,context.openDoors?.has(fixture.id)?7:5);entrances.add(fixture.cell);}
    }
    if(!context.watchExit&&fixture.kind==='furniture'&&(fixture.cover!=='none'||fixture.style==='car')&&!context.cleared?.has(fixture.cell)){
      const p=grid.point(fixture.cell),observer=grid.point(context.observer??origin);
      for(const cell of new Set(fixtureCells(fixture,grid.width).flatMap(c=>grid.neighbours[c]??[]))){
        const q=grid.point(cell);
        // The far side of cover relative to the guard is a plausible hiding place.
        if((q.x-p.x)*(p.x-observer.x)+(q.y-p.y)*(p.y-observer.y)>0){add(cell,4.5);coverTargets.set(cell,fixture.cell);}
      }
    }
  }
  const p=grid.point(origin);
  // Without nearby landmarks, pick a distant point in one direction, not a wandering walk.
  if(!goals.size)for(const cell of queue)if(distances.get(cell)===3)add(cell,0);
  const score=(cell:Cell)=>{
    const q=grid.point(cell),length=Math.hypot(q.x-p.x,q.y-p.y)||1;
    const recent=context.visited?.get(cell),age=recent===undefined?Infinity:(context.tick??0)-recent;
    return goals.get(cell)! + Math.min(2,(belief[cell]??0)*grid.size) + .6*((q.x-p.x)*facing.x+(q.y-p.y)*facing.y)/length - .15*distances.get(cell)! - (age<80?4*(1-age/80):0);
  };
  const destination=[...goals.keys()].sort((a,b)=>score(b)-score(a)||a-b)[0];
  if(destination===undefined)return {origin,cells:[origin]};
  const cells=[destination];
  while(cells[0]!==origin)cells.unshift(parents.get(cells[0])!);
  const exit=doorExits.get(destination);
  const append=(next:Cell)=>{const last=cells.at(-1)!;if(!cells.includes(next)&&grid.neighbours[last].includes(next)&&!blocked.has(next)&&!(grid.edgeBetween(last,next)&&grid.edgeBlocked(grid.edgeBetween(last,next)!,blocked)))cells.push(next);};
  if(exit!==undefined&&!context.watchExit)append(exit);
  else if(!context.watchExit&&entrances.has(destination)&&cells.length>1){
    const previous=grid.point(cells[cells.length-2]),last=grid.point(destination);
    append(grid.cell(last.x+(last.x-previous.x),last.y+(last.y-previous.y)));
  }
  return {origin,cells,role:context.watchExit?'watch-exit':'search',goal:exit!==undefined||entrances.has(destination)?'door':coverTargets.has(destination)?'cover':'route',lookAt:context.watchExit?exit:coverTargets.get(destination)};
}
