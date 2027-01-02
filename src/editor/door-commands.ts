import type {Scenario} from '../scenarios/scenario.ts';
import type {Boundary} from '../game/world/edge-geometry.ts';
import {edgeEnds,edgeUnits,edgeContains,distanceToEdge} from '../game/world/edge-geometry.ts';
import {Grid} from '../game/world/grid.ts';
import {Environment,type Fixture} from '../game/world/environment.ts';
import {fixtureCells} from '../game/world/fixture-footprint.ts';
import {cellCenter} from '../game/world/movement.ts';
import {reconcileRoomAreas} from './room-commands.ts';

/** A door owns one opening. Removing it restores ordinary wall segments. */
export function restoreDoorWall(s:Scenario,id:string):Scenario {
 const edge=s.boundaries?.find(e=>e.id===id);if(!edge||edge.kind!=='door')return s;
 const used=new Set(s.boundaries?.map(e=>e.id));
 const walls=edgeUnits(edge).map(e=>{const base=`wall-${e.axis}-${e.x}-${e.y}`;let id=base,n=2;while(used.has(id))id=`${base}-${n++}`;used.add(id);return {id,axis:e.axis,x:e.x,y:e.y,kind:'wall' as const};});
 return {...s,boundaries:[...s.boundaries!.filter(e=>e.id!==id),...walls],fixtures:s.fixtures.filter(f=>!(f.kind==='door'&&f.edgeId===id))};
}

/** Resize, move, or insert a complete door atomically into a straight wall. */
export function setDoorOpening(s:Scenario,edge:Boundary,definition?:Fixture):Scenario {
 if(edge.kind!=='door')throw new Error('Choose a door opening.');
 const original=definition??s.fixtures.find(f=>f.kind==='door'&&f.edgeId===edge.id);
 const base=restoreDoorWall(s,edge.id),grid=new Grid(base.rows);
 // Validate geometry before using coordinates or allocating dependent state.
 new Grid(base.rows,[edge]);const units=edgeUnits(edge);
 const [start,end]=edgeEnds(edge),along=edge.axis==='x'?'y':'x';
 if(base.boundaries?.some(w=>w.axis!==edge.axis&&edgeEnds(w).some(p=>p[edge.axis]===edge[edge.axis]&&p[along]>start[along]&&p[along]<end[along])))throw new Error('A door cannot cross a room corner or dividing wall.');
 for(const unit of units){
  const wall=base.boundaries?.find(e=>edgeContains(e,unit.axis,unit.x,unit.y));
  if(!wall||wall.kind!=='wall')throw new Error('Fit the entire door on a straight wall without overlapping another door.');
  const a=unit.axis==='x'?grid.cell(unit.x-1,unit.y):grid.cell(unit.x,unit.y-1),b=grid.cell(unit.x,unit.y);
  if(!grid.isWalkable(a)&&!grid.isWalkable(b))throw new Error('Every part of the door needs adjacent floor.');
  if(base.fixtures.some(f=>f.kind==='furniture'&&fixtureCells(f,grid.width).includes(a)&&fixtureCells(f,grid.width).includes(b)))throw new Error('Move furniture out of the doorway first.');
 }
 const covered=(e:Boundary)=>units.some(u=>edgeContains(e,u.axis,u.x,u.y));
 const retained=base.boundaries!.filter(e=>!covered(e));
 // Split a long solid wall if a future importer supplies one.
 for(const e of base.boundaries!.filter(covered))for(const u of edgeUnits(e))if(!units.some(t=>t.axis===u.axis&&t.x===u.x&&t.y===u.y))retained.push({...u,id:`${e.id}-${u.x}-${u.y}`});
 const occupied=new Set(base.fixtures.flatMap(f=>fixtureCells(f,grid.width)));
 const candidates=grid.walkable.filter(c=>!occupied.has(c)&&Math.abs(distanceToEdge(cellCenter(grid,c),edge)-.5)<1e-9);
 const cell=original&&candidates.includes(original.cell)?original.cell:candidates[0];
 if(cell===undefined)throw new Error('The door needs a free floor tile alongside its opening.');
 const fixture:Fixture={id:original?.id??`door-${edge.id}`,name:original?.name??'door',kind:'door',edgeId:edge.id,cell};
 const next:Scenario={...base,schemaVersion:2,boundaries:[...retained,edge],fixtures:[...base.fixtures,fixture]};
 new Environment(new Grid(next.rows,next.boundaries),next.fixtures);
 return reconcileRoomAreas(s,next);
}
export function resizeDoorOpening(s:Scenario,id:string,start:number,end:number):Scenario {
 const e=s.boundaries?.find(e=>e.id===id);if(!e||e.kind!=='door')throw new Error('Select a door.');
 if(!Number.isInteger(start)||!Number.isInteger(end)||end<=start)throw new Error('Keep the opening at least one metre wide.');
 return setDoorOpening(s,{...e,door:e.door??{preset:'hinged'},x:e.axis==='y'?start:e.x,y:e.axis==='x'?start:e.y,length:end-start});
}
