import {edgeEnds,edgeUnits} from '../game/world/edge-geometry.ts';
import type {Scenario} from '../scenarios/scenario.ts';
import {buildingRooms,roomBounds,roomEdgeKey,roomPerimeter,reconcileRoomAreas} from './room-commands.ts';
import {fixtureCells,fixtureOffsets} from '../game/world/fixture-footprint.ts';
import {Grid} from '../game/world/grid.ts';
import {validateEntities} from '../game/world/validate-entities.ts';
export type RoomPreset={version:1;name:string;source:Scenario};
export const ROOM_PRESETS_KEY='false-belief-room-presets-v1';
export function captureRoom(s:Scenario,cell:number,name:string):RoomPreset{
 const cells=buildingRooms(s).find(r=>r.includes(cell));if(!cells)throw new Error('Select a room to save.');
 const set=new Set(cells),w=s.rows[0].length,keys=new Set(roomPerimeter(cells,w).map(roomEdgeKey));
 const boundaries=(s.boundaries??[]).filter(e=>keys.has(roomEdgeKey(e))||(e.axis==='x'?set.has(e.y*w+e.x-1)&&set.has(e.y*w+e.x):set.has((e.y-1)*w+e.x)&&set.has(e.y*w+e.x)));
 const fixtures=s.fixtures.filter(f=>set.has(f.cell)||(f.kind==='door'&&boundaries.some(e=>e.id===f.edgeId))).map(f=>{
  if(f.kind==='door'&&f.edgeId&&!set.has(f.cell)){const e=boundaries.find(e=>e.id===f.edgeId)!;const cell=(e.axis==='x'?[e.y*w+e.x-1,e.y*w+e.x]:[(e.y-1)*w+e.x,e.y*w+e.x]).find(c=>set.has(c))!;return {...f,cell};}return structuredClone(f);
 });
 for(const f of fixtures)if(fixtureCells(f,w).some(c=>!set.has(c))||(f.kind==='case'&&!set.has(f.movedCell)))throw new Error('Keep the entire object and its moved position inside the room.');
 const ids=new Set(fixtures.map(f=>f.id));
 const source:Scenario={...s,rows:s.rows.map((r,y)=>[...r].map((_,x)=>set.has(y*w+x)?'.':' ').join('')),boundaries,fixtures:fixtures.map(f=>f.kind==='switch'?{...f,lightIds:f.lightIds.filter(id=>ids.has(id))}:f),guards:[],civilians:[],spawn:-1,exit:-1,objective:-1,searchAreas:undefined};
 delete source.floorAreas;delete source.floorBaseRows;delete source.searchAreas;
 return parseRoomPreset({version:1,name,source});
}
export function parseRoomPreset(value:unknown):RoomPreset{
 const p=value as RoomPreset;if(!p||p.version!==1||typeof p.name!=='string'||!p.name.trim()||p.name.length>100)throw new Error('Invalid room preset.');
 const s=p.source;if(!s||!Array.isArray(s.rows)||s.rows.length<1||s.rows.length>24||typeof s.rows[0]!=='string'||s.rows[0].length<1||s.rows[0].length>32||!s.rows.every(r=>typeof r==='string'&&r.length===s.rows[0].length&&/^[. ]+$/.test(r))||!Array.isArray(s.boundaries)||s.boundaries.length>2048||!Array.isArray(s.fixtures)||s.guards?.length||s.civilians?.length)throw new Error('Invalid room geometry.');
 const grid=new Grid(s.rows,s.boundaries);if(!grid.walkable.length)throw new Error('A preset needs floor.');validateEntities({...s,guards:[],civilians:[],spawn:-1,exit:-1,objective:-1},grid,{allowDisconnected:true});
 return structuredClone(p);
}
export function placeRoomPreset(s:Scenario,p:RoomPreset,cell:number,turns:number):Scenario{
 const src=p.source,sw=src.rows[0].length,w=s.rows[0].length,cells=src.rows.flatMap((r,y)=>[...r].flatMap((v,x)=>v==='.'?[y*sw+x]:[])),b=roomBounds(cells,sw),ox=cell%w,oy=Math.floor(cell/w);
 if(!Number.isInteger(cell)||cell<0||cell>=w*s.rows.length||!Number.isInteger(turns)||turns<0||turns>3)throw new Error('Choose a location inside the canvas.');
 const point=(x:number,y:number)=>{x-=b.left;y-=b.top;let width=b.right-b.left,height=b.bottom-b.top;for(let i=0;i<turns;i++){[x,y]=[height-y,x];[width,height]=[height,width];}return {x:x+ox,y:y+oy};};
 const map=(c:number)=>{const p=point(c%sw+.5,Math.floor(c/sw)+.5);return Math.floor(p.y)*w+Math.floor(p.x);};
 const dest=cells.map(c=>{const p=point(c%sw+.5,Math.floor(c/sw)+.5);if(p.x<0||p.x>=w||p.y<0||p.y>=s.rows.length)throw new Error('Keep the entire room inside the canvas.');return map(c);});
 if(dest.some(c=>s.rows[Math.floor(c/w)][c%w]!==' '))throw new Error('Place the room on empty canvas.');
 const used=new Set([...(s.boundaries??[]).map(e=>e.id),...s.fixtures.map(f=>f.id)]),fresh=(base:string)=>{let id=base,n=2;while(used.has(id))id=`${base}-${n++}`;used.add(id);return id;};
 const edgeIds=new Map<string,string>(),objectIds=new Map(src.fixtures.map(f=>[f.id,fresh(f.id)]));
 const boundaries=src.boundaries!.map(e=>{const a=point(e.x,e.y),z=point(edgeEnds(e)[1].x,edgeEnds(e)[1].y),axis=a.x===z.x?'x' as const:'y' as const;const next={...e,axis,x:Math.min(a.x,z.x),y:Math.min(a.y,z.y),id:fresh(e.id),...(e.door?{door:{...e.door,direction:(a.x>z.x||a.y>z.y?(e.door.direction==='end'?'start':'end'):(e.door.direction??'start')) as 'start'|'end'}}:{})};edgeIds.set(e.id,next.id);return next;});
 const existing=new Map((s.boundaries??[]).flatMap(e=>edgeUnits(e).map(u=>[roomEdgeKey(u),e] as const)));
 for(const e of boundaries.flatMap(edgeUnits)){const old=existing.get(roomEdgeKey(e));if(old&&!(old.kind==='wall'&&e.kind==='wall'))throw new Error('A wall or door conflicts with this room.');if(old){for(const [id,freshId] of edgeIds)if(freshId===e.id)edgeIds.set(id,old.id);}}
 const fixtures=src.fixtures.map(f=>{let next={...f,id:objectIds.get(f.id)!,cell:map(f.cell)};
  if(f.kind==='furniture'&&f.style==='car'){
   const rotation=((f.rotation??0)+turns*90)%360 as 0|90|180|270,target=new Set(fixtureCells(f,sw).map(map));let anchor:number|undefined;
   for(const c of target)if(fixtureOffsets({...f,rotation}).every(o=>target.has(c+o.x+o.y*w))){anchor=c;break;}
   if(anchor===undefined)throw new Error('Cannot rotate this car footprint.');next={...f,id:next.id,rotation,cell:anchor};
  }
  if(f.kind==='door'&&f.edgeId)next={...f,id:next.id,cell:next.cell,edgeId:edgeIds.get(f.edgeId)!};
  if(f.kind==='switch')next={...f,id:next.id,cell:next.cell,lightIds:f.lightIds.flatMap(id=>objectIds.has(id)?[objectIds.get(id)!]:[])};
  if(f.kind==='case')next={...f,id:next.id,cell:next.cell,movedCell:map(f.movedCell)};return next;
 });
 const rows=s.rows.map(r=>[...r]);for(const c of dest)rows[Math.floor(c/w)][c%w]='.';
 const next:Scenario={...s,schemaVersion:2,rows:rows.map(r=>r.join('')),boundaries:[...s.boundaries??[],...boundaries.filter(e=>!existing.has(roomEdgeKey(e)))],fixtures:[...s.fixtures,...fixtures]};delete next.floorAreas;delete next.floorBaseRows;
 validateEntities({...next,guards:[],civilians:[],spawn:-1,exit:-1,objective:-1},new Grid(next.rows,next.boundaries),{allowDisconnected:true});return reconcileRoomAreas(s,next);
}
