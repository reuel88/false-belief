import {setDoorOpening,restoreDoorWall} from './door-commands.ts';
import {edgeContains} from '../game/world/edge-geometry.ts';
import {reconcileRoomAreas} from './room-commands.ts';
import type { Scenario } from '../scenarios/scenario.ts';
import type { Boundary } from '../game/world/edge-geometry.ts';

export function editBoundary(draft:Scenario,axis:'x'|'y',x:number,y:number,kind:'wall'|'door',remove=false):Scenario {
      const width=draft.rows[0].length,height=draft.rows.length;
      if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>(axis==='x'?width:width-1)||y>(axis==='y'?height:height-1))throw new Error('Edge is outside the map.');
      const next=structuredClone(draft),existing=next.boundaries?.find(e=>edgeContains(e,axis,x,y));
      if(existing?.door){const restored=restoreDoorWall(draft,existing.id);return remove||kind==='wall'?reconcileRoomAreas(draft,restored):draft;}
      next.schemaVersion=2;next.boundaries=(next.boundaries??[]).filter(e=>e!==existing);
      next.fixtures=next.fixtures.filter(f=>!(f.kind==='door'&&f.edgeId===existing?.id&&f.edgeId));
      if(!remove){
        const base=existing?.id??`edge-${axis}-${x}-${y}`;
        let id=base,suffix=1;
        while(next.boundaries.some(e=>e.id===id)||next.fixtures.some(f=>f.id===`door-${id}`))id=`${base}-${suffix++}`;
        const edge:Boundary={id,axis,x,y,kind};next.boundaries.push(edge);
        if(kind==='door'){
          const width=next.rows[0].length;
          const candidates=axis==='x'?[[x-1,y],[x,y]]:[[x,y-1],[x,y]];
          const tile=candidates.find(([a,b])=>next.rows[b]?.[a]==='.'&&!next.fixtures.some(f=>f.cell===b*width+a));
          if(!tile)throw new Error('A door needs an adjacent unoccupied floor tile.');
          next.fixtures.push({id:`door-${id}`,name:'door',kind:'door',edgeId:id,cell:tile[1]*width+tile[0]});
        }
      }
      next.searchAreas=undefined;
      return reconcileRoomAreas(draft,next);
}

/** Move one boundary atomically, preserving door identity and authored metadata. */
export function moveBoundary(draft:Scenario,id:string,x:number,y:number):Scenario {
  const edge=draft.boundaries?.find(e=>e.id===id);
  if(edge?.door)return moveBoundaries(draft,[id],x-edge.x,y-edge.y);
  if(!edge)throw new Error('Select the wall or door again.');
  const width=draft.rows[0].length,height=draft.rows.length;
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>(edge.axis==='x'?width:width-1)||y>(edge.axis==='y'?height:height-1))throw new Error('Keep the wall or door inside the map.');
  if(x===edge.x&&y===edge.y)return draft;
  if(draft.boundaries?.some(e=>e.id!==id&&e.axis===edge.axis&&e.x===x&&e.y===y))throw new Error('That edge already contains a wall or door.');
  const next=structuredClone(draft);
  next.boundaries=next.boundaries?.map(e=>e.id===id?{...e,x,y}:e);
  if(edge.kind==='door'){
    const door=next.fixtures.find(f=>f.kind==='door'&&f.edgeId===id);
    if(!door)throw new Error('Door fixture is missing.');
    const translated={x:door.cell%width+x-edge.x,y:Math.floor(door.cell/width)+y-edge.y};
    const candidates=[translated,...(edge.axis==='x'?[{x:x-1,y},{x,y}]:[{x,y:y-1},{x,y}])];
    const target=candidates.find(p=>p.x>=0&&p.x<width&&p.y>=0&&p.y<height&&next.rows[p.y][p.x]==='.'&&!next.fixtures.some(f=>f.id!==door.id&&f.cell===p.y*width+p.x));
    if(!target)throw new Error('A door needs an adjacent unoccupied floor tile.');
    next.fixtures=next.fixtures.map(f=>f.id===door.id?{...f,cell:target.y*width+target.x}:f);
  }
  delete next.searchAreas;
  return reconcileRoomAreas(draft,next);
}

export function removeBoundaries(draft:Scenario,ids:readonly string[]):Scenario {
  let base=draft;for(const id of ids)if(base.boundaries?.find(e=>e.id===id)?.door)base=restoreDoorWall(base,id);
  const restored=new Set(ids.filter(id=>draft.boundaries?.find(e=>e.id===id)?.door));
  draft=base;const selected=new Set(ids.filter(id=>!restored.has(id)));
  return reconcileRoomAreas(draft,{...draft,boundaries:draft.boundaries?.filter(e=>!selected.has(e.id)),fixtures:draft.fixtures.filter(f=>!(f.kind==='door'&&f.edgeId&&selected.has(f.edgeId))),searchAreas:undefined});
}
/** Translate the selection as one transaction; selected edges may occupy each other's old locations. */
export function moveBoundaries(draft:Scenario,ids:readonly string[],dx:number,dy:number):Scenario {
  if(!Number.isInteger(dx)||!Number.isInteger(dy))throw new Error('Move by whole tiles.');
  const selected=new Set(ids),edges=draft.boundaries?.filter(e=>selected.has(e.id))??[];
  if(edges.length!==selected.size)throw new Error('Select the walls and doors again.');
  if(!edges.length||dx===0&&dy===0)return draft;
  const spanDoors=edges.filter(e=>e.kind==='door'&&(e.door||(e.length??1)>1));
  if(spanDoors.length){
    let next=draft;for(const e of spanDoors)next=restoreDoorWall(next,e.id);
    const rest=ids.filter(id=>!spanDoors.some(e=>e.id===id));if(rest.length)next=moveBoundaries(next,rest,dx,dy);
    for(const e of spanDoors)next=setDoorOpening(next,{...e,x:e.x+dx,y:e.y+dy},draft.fixtures.find(f=>f.kind==='door'&&f.edgeId===e.id));
    return reconcileRoomAreas(draft,next);
  }
  const width=draft.rows[0].length,height=draft.rows.length;
  const moved=edges.map(e=>({...e,x:e.x+dx,y:e.y+dy}));
  for(const e of moved){
    if(e.x<0||e.y<0||e.x>(e.axis==='x'?width:width-1)||e.y>(e.axis==='y'?height:height-1))throw new Error('Keep every selected wall and door inside the map.');
    if(draft.boundaries?.some(o=>!selected.has(o.id)&&o.axis===e.axis&&o.x===e.x&&o.y===e.y))throw new Error('That edge already contains a wall or door.');
  }
  const doors=draft.fixtures.filter(f=>f.kind==='door'&&f.edgeId&&selected.has(f.edgeId));
  if(doors.length!==edges.filter(e=>e.kind==='door').length)throw new Error('Door fixture is missing.');
  const doorIds=new Set(doors.map(f=>f.id)),occupied=new Set(draft.fixtures.filter(f=>!doorIds.has(f.id)).map(f=>f.cell));
  const candidates=doors.map(f=>{
    const e=moved.find(e=>f.kind==='door'&&e.id===f.edgeId)!;
    const points=[{x:f.cell%width+dx,y:Math.floor(f.cell/width)+dy},...(e.axis==='x'?[{x:e.x-1,y:e.y},{x:e.x,y:e.y}]:[{x:e.x,y:e.y-1},{x:e.x,y:e.y}])];
    return [...new Set(points.filter(p=>p.x>=0&&p.x<width&&p.y>=0&&p.y<height&&draft.rows[p.y][p.x]==='.').map(p=>p.y*width+p.x))].filter(c=>!occupied.has(c));
  });
  const owners=new Map<number,number>();
  const assign=(door:number,visited:Set<number>):boolean=>{for(const cell of candidates[door]){if(visited.has(cell))continue;visited.add(cell);const previous=owners.get(cell);if(previous===undefined||assign(previous,visited)){owners.set(cell,door);return true;}}return false;};
  for(let i=0;i<doors.length;i++)if(!assign(i,new Set()))throw new Error('Each door needs an adjacent unoccupied floor tile.');
  const destinations=new Map([...owners].map(([cell,i])=>[doors[i].id,cell]));
  return reconcileRoomAreas(draft,{...draft,boundaries:draft.boundaries?.map(e=>moved.find(m=>m.id===e.id)??e),fixtures:draft.fixtures.map(f=>destinations.has(f.id)?{...f,cell:destinations.get(f.id)!}:f),searchAreas:undefined});
}
