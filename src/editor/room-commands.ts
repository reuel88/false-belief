import {Grid} from '../game/world/grid.ts';
import {edgeUnits,distanceToEdge} from '../game/world/edge-geometry.ts';
import type {Scenario} from '../scenarios/scenario.ts';
import type {Boundary} from '../game/world/edge-geometry.ts';
import {floorEdges} from './floor-shapes.ts';
import {reserved} from './object-commands.ts';
import {fixtureCells} from '../game/world/fixture-footprint.ts';
import {validateCarPlacement} from './validate-car-placement.ts';

export type RoomBounds={left:number;top:number;right:number;bottom:number};
type Edge=Pick<Boundary,'axis'|'x'|'y'|'length'>;
const units=(e:Edge)=>edgeUnits({...e,id:'',kind:'wall'});
export const roomEdgeKey=(e:Edge)=>`${e.axis}:${e.x}:${e.y}`;
export function roomBounds(cells:readonly number[],width:number):RoomBounds {
 return {left:Math.min(...cells.map(c=>c%width)),right:Math.max(...cells.map(c=>c%width))+1,top:Math.min(...cells.map(c=>Math.floor(c/width))),bottom:Math.max(...cells.map(c=>Math.floor(c/width)))+1};
}
export function roomCells(b:RoomBounds,width:number):number[]{
 const cells:number[]=[];for(let y=b.top;y<b.bottom;y++)for(let x=b.left;x<b.right;x++)cells.push(y*width+x);return cells;
}
export function roomPerimeter(cells:readonly number[],width:number):Edge[]{
 return floorEdges(cells,width).flatMap(e=>Array.from({length:e.end-e.start},(_,i)=>e.side==='n'||e.side==='s'?{axis:'y' as const,x:e.start+i,y:e.line}:{axis:'x' as const,x:e.line,y:e.start+i}));
}
/** Doors separate rooms even while open. No second, potentially stale floor geometry is saved. */
export function buildingRooms(s:Scenario):number[][] {
 const w=s.rows[0].length,blocked=new Set((s.boundaries??[]).flatMap(edgeUnits).map(roomEdgeKey)),remaining=new Set<number>();
 s.rows.forEach((r,y)=>[...r].forEach((v,x)=>{if(v==='.')remaining.add(y*w+x);}));
 const rooms:number[][]=[];
 while(remaining.size){const cells=[remaining.values().next().value!];remaining.delete(cells[0]);
  for(let i=0;i<cells.length;i++){const c=cells[i],x=c%w,y=Math.floor(c/w);
   for(const [n,e] of [[x?c-1:-1,{axis:'x',x,y}],[x<w-1?c+1:-1,{axis:'x',x:x+1,y}],[c-w,{axis:'y',x,y}],[c+w,{axis:'y',x,y:y+1}]] as [number,Edge][]){if(!blocked.has(roomEdgeKey(e))&&remaining.delete(n))cells.push(n);}
  }rooms.push(cells.sort((a,b)=>a-b));
 }return rooms;
}
function checkBounds(s:Scenario,b:RoomBounds){
 if(!Object.values(b).every(Number.isInteger)||b.left<0||b.top<0||b.right>s.rows[0].length||b.bottom>s.rows.length||b.right<=b.left||b.bottom<=b.top)throw new Error('Keep a room at least 1 × 1 metre inside the canvas.');
}
function writeRows(s:Scenario,remove:readonly number[],add:readonly number[]){
 const rows=s.rows.map(r=>[...r]),w=rows[0].length;
 for(const c of remove)rows[Math.floor(c/w)][c%w]=' ';
 for(const c of add){if(rows[Math.floor(c/w)][c%w]==='#')throw new Error('Remove the solid wall tiles before building here.');rows[Math.floor(c/w)][c%w]='.';}
 return rows.map(r=>r.join(''));
}
function finish(s:Scenario,next:Scenario):Scenario {
 const w=next.rows[0].length;new Grid(next.rows,next.boundaries);
 for(const c of new Set([...reserved(next),...next.guards.flatMap(g=>[...(g.routine??[]).map(r=>r.cell),...(g.personSettings?[g.personSettings.safeCell,g.personSettings.reportPost]:[])])]))if(c>=0&&next.rows[Math.floor(c/w)]?.[c%w]!=='.')throw new Error('Move the object or routine stop before shrinking this room.');
 // New walls must not pass through a multi-tile object.
 for(const f of next.fixtures){const cells=new Set(fixtureCells(f,w));if(cells.size<2)continue;
  for(const e of (next.boundaries??[]).flatMap(edgeUnits)){const a=e.axis==='x'?e.y*w+e.x-1:(e.y-1)*w+e.x,b=e.axis==='x'?e.y*w+e.x:e.y*w+e.x;if(cells.has(a)&&cells.has(b))throw new Error('A wall would cut through furniture. Move it first.');}
 }
 for(const f of next.fixtures){if(f.kind!=='door'||!f.edgeId)continue;const edge=next.boundaries?.find(e=>e.id===f.edgeId&&e.kind==='door');if(!edge)throw new Error('A door would be removed. Remove or move it first.');const x=f.cell%w,y=Math.floor(f.cell/w);if(Math.abs(distanceToEdge({x:x+.5,y:y+.5},edge)-.5)>1e-9)throw new Error('Keep doors attached to their walls.');}
 for(const edge of next.boundaries??[]){const adjacent=(e:Edge)=>e.axis==='x'?[{x:e.x-1,y:e.y},{x:e.x,y:e.y}]:[{x:e.x,y:e.y-1},{x:e.x,y:e.y}];const original=s.boundaries?.find(e=>e.id===edge.id);if(original&&adjacent(original).some(p=>s.rows[p.y]?.[p.x]==='.')&&!adjacent(edge).some(p=>next.rows[p.y]?.[p.x]==='.'))throw new Error('Move interior walls before removing their floor.');}
 validateCarPlacement(next);
 delete next.floorAreas;delete next.floorBaseRows;return reconcileRoomAreas(s,next);
}
export function reconcileRoomAreas(s:Scenario,next:Scenario):Scenario {
 // Retain existing room names/policies by overlap, including through splits and merges.
 if(s.searchAreas){const used=new Set<string>();next.searchAreas=buildingRooms(next).map((cells,i)=>{
  const set=new Set(cells),old=[...s.searchAreas!].sort((a,b)=>b.cells.filter(c=>set.has(c)).length-a.cells.filter(c=>set.has(c)).length)[0];
  const match=old?.cells.some(c=>set.has(c)),base=match?old.name:`Room ${i+1}`;let name=base,n=2;while(used.has(name))name=`${base} ${n++}`;used.add(name);
  return {name,cells,...(match?{lighting:old.lighting,entrances:old.entrances?.filter(c=>set.has(c)),viewpoints:old.viewpoints?.filter(c=>set.has(c))}:{})};
 });if(!next.searchAreas.length)delete next.searchAreas;}
 return next;
}
/** Replace only affected perimeter edges; untouched doors and IDs survive. */
function walls(s:Scenario,remove:Edge[],wanted:Edge[],relocated:Boundary[]=[],mergeShared=false):Boundary[]{
 const desired=new Map(wanted.flatMap(units).map(e=>[roomEdgeKey(e),e])),removed=new Set(remove.flatMap(units).map(roomEdgeKey)),moved=new Set(relocated.map(e=>e.id));
 const result=(s.boundaries??[]).filter(e=>!moved.has(e.id)&&(!edgeUnits(e).some(u=>removed.has(roomEdgeKey(u)))||edgeUnits(e).every(u=>desired.has(roomEdgeKey(u)))));
 for(const e of relocated){
  const keys=new Set(edgeUnits(e).map(roomEdgeKey));
  if(![...keys].every(k=>desired.has(k)))throw new Error('A door would be lost. Move the door before resizing.');
  const overlaps=result.filter(o=>edgeUnits(o).some(u=>keys.has(roomEdgeKey(u))));
  if(mergeShared&&e.kind==='wall'&&overlaps.length)continue;
  if(overlaps.some(o=>o.kind==='door'&&o.id!==e.id))throw new Error('Two doors would overlap.');
  for(const old of overlaps){result.splice(result.indexOf(old),1);for(const u of edgeUnits(old))if(!keys.has(roomEdgeKey(u)))result.push({...u,id:`${old.id}-${u.x}-${u.y}`});}
  result.push(e);
 }
 const keys=new Set(result.flatMap(edgeUnits).map(roomEdgeKey)),ids=new Set((s.boundaries??[]).map(e=>e.id));
 for(const [key,e] of desired){if(keys.has(key))continue;let id=`room-${key.replaceAll(':','-')}`,n=2;while(ids.has(id))id=`room-${key.replaceAll(':','-')}-${n++}`;ids.add(id);keys.add(key);result.push({...e,id,kind:'wall'});}

 return result;
}
export function drawRoom(s:Scenario,b:RoomBounds):Scenario {
 checkBounds(s,b);const w=s.rows[0].length,cells=roomCells(b,w),perimeter=roomPerimeter(cells,w);
 return finish(s,{...s,schemaVersion:2,rows:writeRows(s,[],cells),boundaries:walls(s,[],perimeter)});
}
export function resizeRoom(s:Scenario,before:readonly number[],after:readonly number[]):Scenario {
 const w=s.rows[0].length,b=roomBounds(before,w),a=roomBounds(after,w);checkBounds(s,a);
 if(before.length!==(b.right-b.left)*(b.bottom-b.top)||after.length!==(a.right-a.left)*(a.bottom-a.top))throw new Error('Resize rectangular rooms with the handles; use wall tools to reshape other rooms.');
 if(before.length===after.length&&before.every(c=>after.includes(c)))return s;
 const oldSet=new Set(before),newSet=new Set(after),others=buildingRooms(s).filter(r=>!r.some(c=>oldSet.has(c)));
 const changed: number[][]=[],original: number[][]=[];
 const removed=before.filter(c=>!newSet.has(c)),claimed=new Set<number>();
 for(const room of others){const set=new Set(room),next=room.filter(c=>!newSet.has(c));
  // A shared wall transfers floor to its neighbour instead of making a hole.
  for(const c of removed){const x=c%w,y=Math.floor(c/w);if((x<a.left&&b.left>0&&set.has(y*w+b.left-1))||(x>=a.right&&b.right<w&&set.has(y*w+b.right))||(y<a.top&&b.top>0&&set.has((b.top-1)*w+x))||(y>=a.bottom&&b.bottom<s.rows.length&&set.has(b.bottom*w+x))){if(claimed.has(c))throw new Error('Resize one shared wall at a time.');next.push(c);claimed.add(c);}}
  if(next.length!==room.length||next.some(c=>!set.has(c))){if(!next.length)throw new Error('This would remove the neighbouring room. Remove its dividing wall to join rooms instead.');original.push(room);changed.push(next);}
 }
 const oldEdges=roomPerimeter(before,w),oldKeys=new Set(oldEdges.map(roomEdgeKey));
 const moved=(s.boundaries??[]).filter(e=>e.kind==='door'&&oldKeys.has(roomEdgeKey(e))).map(e=>({...e,x:e.axis==='x'?(e.x===b.left?a.left:a.right):e.x,y:e.axis==='y'?(e.y===b.top?a.top:a.bottom):e.y}));
 const next:Scenario={...s,schemaVersion:2,rows:writeRows(s,removed.filter(c=>!claimed.has(c)),after),boundaries:walls(s,[...oldEdges,...original.flatMap(r=>roomPerimeter(r,w))],[...roomPerimeter(after,w),...changed.flatMap(r=>roomPerimeter(r,w))],moved)};
 // Keep door fixture identities and settings, anchored beside their new wall.
 next.fixtures=next.fixtures.map(f=>{if(f.kind!=='door'||!f.edgeId)return f;const e=moved.find(e=>e.id===f.edgeId);if(!e)return f;const old=s.boundaries!.find(o=>o.id===e.id)!;const c=f.cell+(e.x-old.x)+(e.y-old.y)*w;const candidates=[c,...(e.axis==='x'?[e.y*w+e.x-1,e.y*w+e.x]:[(e.y-1)*w+e.x,e.y*w+e.x])];const cell=candidates.find(c=>c>=0&&next.rows[Math.floor(c/w)]?.[c%w]==='.'&&!next.fixtures.some(o=>o.id!==f.id&&fixtureCells(o,w).includes(c)));if(cell===undefined)throw new Error('Move furniture away from the resized door.');return {...f,cell};});
 return finish(s,next);
}
export function moveRoom(s:Scenario,cells:readonly number[],dx:number,dy:number):Scenario {
 if(dx===0&&dy===0)return s;if(!Number.isInteger(dx)||!Number.isInteger(dy))throw new Error('Move by whole metres.');
 const w=s.rows[0].length,set=new Set(cells),b=roomBounds(cells,w);checkBounds(s,{left:b.left+dx,right:b.right+dx,top:b.top+dy,bottom:b.bottom+dy});
 const shift=(c:number)=>set.has(c)?c+dx+dy*w:c,after=cells.map(shift);
 if(after.some(c=>!set.has(c)&&s.rows[Math.floor(c/w)][c%w]!==' '))throw new Error('Move the room onto empty canvas. Resize a shared wall to adjust adjacent rooms.');
 const perimeter=roomPerimeter(cells,w),keys=new Set(perimeter.map(roomEdgeKey));
 const edges=(s.boundaries??[]).filter(e=>keys.has(roomEdgeKey(e))||(e.axis==='x'?set.has(e.y*w+e.x-1)&&set.has(e.y*w+e.x):set.has((e.y-1)*w+e.x)&&set.has(e.y*w+e.x)));
 const movingKeys=new Set(edges.map(roomEdgeKey));
 const others=buildingRooms(s).filter(r=>!r.some(c=>set.has(c))),neighbourEdges=others.flatMap(r=>roomPerimeter(r,w)).filter(e=>keys.has(roomEdgeKey(e)));
 const moved=edges.map(e=>({...e,x:e.x+dx,y:e.y+dy}));
 const destination=new Set(moved.map(roomEdgeKey)),perimeterDestination=new Set(roomPerimeter(after,w).map(roomEdgeKey));
 for(const edge of s.boundaries??[]){const key=roomEdgeKey(edge);if(movingKeys.has(key)||!destination.has(key))continue;
  if(!perimeterDestination.has(key))throw new Error('The destination contains existing interior walls.');
  if(edge.kind==='door'&&moved.some(e=>roomEdgeKey(e)===key&&e.kind==='door'))throw new Error('Two doors would overlap. Move one door first.');
 }
 const next:Scenario={...s,schemaVersion:2,rows:writeRows(s,cells,after),boundaries:walls(s,[...perimeter,...edges],[...roomPerimeter(after,w),...moved,...neighbourEdges],moved,true),spawn:shift(s.spawn),exit:shift(s.exit),objective:shift(s.objective),
  guards:s.guards.map(g=>({...g,spawn:shift(g.spawn),patrol:g.patrol.map(shift),routine:g.routine?.map(r=>({...r,cell:shift(r.cell)})),personSettings:g.personSettings?{...g.personSettings,reportPost:shift(g.personSettings.reportPost),safeCell:shift(g.personSettings.safeCell)}:undefined})),
  civilians:s.civilians?.map(c=>({...c,spawn:shift(c.spawn),safeCell:shift(c.safeCell),reportPost:shift(c.reportPost),routine:c.routine.map(r=>({...r,cell:shift(r.cell)}))})),
  fixtures:s.fixtures.map(f=>{if(f.kind==='door'&&f.edgeId&&edges.some(e=>e.id===f.edgeId)){const edge=edges.find(e=>e.id===f.edgeId)!;const anchor=set.has(f.cell)?f.cell:(edge.axis==='x'?(set.has(edge.y*w+edge.x)?edge.y*w+edge.x:edge.y*w+edge.x-1):(set.has(edge.y*w+edge.x)?edge.y*w+edge.x:(edge.y-1)*w+edge.x));return {...f,cell:anchor+dx+dy*w};}return {...f,cell:shift(f.cell),...(f.kind==='case'?{movedCell:shift(f.movedCell)}:{})};})};
 // Moving part of a multi-tile object must never shear it away from its footprint.
 for(const f of s.fixtures){const footprint=fixtureCells(f,w);if(footprint.some(c=>set.has(c))&&!footprint.every(c=>set.has(c)))throw new Error('An object crosses the room boundary. Move it first.');}
 const metadata={...s,searchAreas:s.searchAreas?.map(a=>({...a,cells:a.cells.map(shift),entrances:a.entrances?.map(shift),viewpoints:a.viewpoints?.map(shift)}))};
 return finish(metadata,next);
}
export function deleteRoom(s:Scenario,cells:readonly number[]):Scenario {
 const w=s.rows[0].length,set=new Set(cells),perimeter=roomPerimeter(cells,w),keys=new Set(perimeter.map(roomEdgeKey));
 if([...reserved(s),...s.guards.flatMap(g=>[...(g.routine??[]).map(r=>r.cell),...(g.personSettings?[g.personSettings.safeCell,g.personSettings.reportPost]:[])])].some(c=>set.has(c)))throw new Error('Move or delete the room’s objects and routine stops first.');
 const wanted=buildingRooms(s).filter(r=>!r.some(c=>set.has(c))).flatMap(r=>roomPerimeter(r,w)).filter(e=>keys.has(roomEdgeKey(e)));
 return finish(s,{...s,rows:writeRows(s,cells,[]),boundaries:walls(s,perimeter,wanted)});
}
