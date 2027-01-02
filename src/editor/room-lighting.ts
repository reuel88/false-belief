import type {Scenario} from '../scenarios/scenario.ts';
import {buildingRooms,reconcileRoomAreas,roomEdgeKey,roomPerimeter} from './room-commands.ts';
import {placeObject,reserved} from './object-commands.ts';
import type {Boundary} from '../game/world/edge-geometry.ts';
export type RoomLightingOptions={cell:number;doorId:string;count:number;radius:number;policy:'manual'|'occupied'|'always-on'};
export function roomEntrances(s:Scenario,cells:readonly number[]):Boundary[]{const keys=new Set(roomPerimeter(cells,s.rows[0].length).map(roomEdgeKey));return (s.boundaries??[]).filter(e=>e.kind==='door'&&keys.has(roomEdgeKey(e)));}
/** Add a connected lighting group without replacing existing lights or switch links. */
export function setupRoomLighting(s:Scenario,options:RoomLightingOptions):{scenario:Scenario;lights:number[];switchCell:number;reusedSwitch:boolean}{
 const {cell,doorId,count,radius,policy}=options,w=s.rows[0].length;
 if(!Number.isInteger(count)||count<1||count>4||!Number.isInteger(radius)||radius<1||radius>15||!['manual','occupied','always-on'].includes(policy))throw new Error('Choose 1–4 lights and a radius of 1–15 metres.');
 const rooms=buildingRooms(s),cells=rooms.find(r=>r.includes(cell));if(!cells)throw new Error('Select a room.');
 const door=roomEntrances(s,cells).find(e=>e.id===doorId);if(!door)throw new Error('Add a door to this room first.');
 const set=new Set(cells),occupied=reserved(s),candidates:number[]=[];
 for(const edge of s.boundaries??[]){if(edge.kind!=='wall'||edge.axis!==door.axis||(edge.axis==='x'?edge.x!==door.x||!(edge.y===door.y-1||edge.y===door.y+(door.length??1)):edge.y!==door.y||!(edge.x===door.x-1||edge.x===door.x+(door.length??1))))continue;
  const points=edge.axis==='x'?[{x:edge.x-1,y:edge.y},{x:edge.x,y:edge.y}]:[{x:edge.x,y:edge.y-1},{x:edge.x,y:edge.y}];
  for(const p of points){const c=p.y*w+p.x;if(p.x>=0&&p.x<w&&p.y>=0&&p.y<s.rows.length&&set.has(c)&&(!occupied.has(c)||s.fixtures.some(f=>f.kind==='switch'&&f.cell===c)))candidates.push(c);}
 }
 const existing=s.fixtures.find(f=>f.kind==='switch'&&candidates.includes(f.cell));
 const switchCell=existing?.cell??candidates[0];if(switchCell===undefined)throw new Error('Leave a free tile beside a solid wall next to the selected door for its switch.');
 let next=s;if(!existing)next=placeObject(next,'switch',switchCell);
 const switchId=existing?.id??next.fixtures.at(-1)!.id,lights:number[]=[],ids:string[]=[];
 const centre={x:cells.reduce((n,c)=>n+c%w,0)/cells.length,y:cells.reduce((n,c)=>n+Math.floor(c/w),0)/cells.length};
 const distance=(a:number,b:number)=>Math.hypot(a%w-b%w,Math.floor(a/w)-Math.floor(b/w));
 const existingLights=s.fixtures.filter(f=>f.kind==='light'&&f.mounting!=='lamp'&&set.has(f.cell)).map(f=>f.cell);
 for(let i=0;i<count;i++){
  const occupied=reserved(next),available=cells.filter(c=>!occupied.has(c));if(!available.length)throw new Error('There is not enough free floor for this lighting setup.');
  const sources=[...existingLights,...lights];
  available.sort((a,b)=>sources.length?Math.min(...sources.map(c=>distance(b,c)))-Math.min(...sources.map(c=>distance(a,c))):Math.hypot(a%w-centre.x,Math.floor(a/w)-centre.y)-Math.hypot(b%w-centre.x,Math.floor(b/w)-centre.y));
  const target=available[0];next=placeObject(next,'light',target);const id=next.fixtures.at(-1)!.id;ids.push(id);lights.push(target);
  next={...next,fixtures:next.fixtures.map(f=>f.id===id&&f.kind==='light'?{...f,radius}:f)};
 }
 next={...next,fixtures:next.fixtures.map(f=>f.id===switchId&&f.kind==='switch'?{...f,lightIds:[...f.lightIds,...ids]}:f)};
 const base=s.searchAreas?s:{...s,searchAreas:rooms.map((cells,i)=>({name:`Room ${i+1}`,cells}))};
 next=reconcileRoomAreas(base,next);next.searchAreas=next.searchAreas!.map(a=>a.cells.includes(cell)?{...a,lighting:policy}:a);
 if(next.searchAreas.length>32)throw new Error('Room lighting policies support up to 32 rooms.');
 return {scenario:next,lights,switchCell,reusedSwitch:!!existing};
}
