import {edgeUnits} from '../game/world/edge-geometry.ts';
import type {Scenario} from '../scenarios/scenario.ts';
import {buildingRooms,roomBounds,roomPerimeter,roomEdgeKey,reconcileRoomAreas} from './room-commands.ts';
import {captureRoom,placeRoomPreset} from './room-presets.ts';
import {fixtureCells} from '../game/world/fixture-footprint.ts';
import {validateCarPlacement} from './validate-car-placement.ts';
import type {Vector} from '../game/world/grid.ts';
/** Rotate around the room's bounding-box top-left; reject conflicts before publishing. */
export function rotateRoom(s:Scenario,cell:number,turns:1|2|3):Scenario {
 if(![1,2,3].includes(turns))throw new Error('Rotate by a quarter, half or three-quarter turn.');
 const rooms=buildingRooms(s),cells=rooms.find(r=>r.includes(cell));if(!cells)throw new Error('Select a room to rotate.');
 const w=s.rows[0].length,set=new Set(cells),bounds=roomBounds(cells,w),preset=captureRoom(s,cell,'Rotation');
 const transform=(c:number)=>{if(!set.has(c))return c;let x=c%w-bounds.left,y=Math.floor(c/w)-bounds.top,width=bounds.right-bounds.left,height=bounds.bottom-bounds.top;for(let i=0;i<turns;i++){[x,y]=[height-1-y,x];[width,height]=[height,width];}return (bounds.top+y)*w+bounds.left+x;};
 const direction=(v:Vector)=>{let {x,y}=v;for(let i=0;i<turns;i++)[x,y]=[-y,x];return {x:x||0,y:y||0};};
 const edges=new Set(preset.source.boundaries!.map(e=>e.id)),ids=new Set(preset.source.fixtures.map(f=>f.id));
 const otherKeys=new Set(rooms.filter(r=>!r.some(c=>set.has(c))).flatMap(r=>roomPerimeter(r,w)).map(roomEdgeKey));
 const base:Scenario={...s,rows:s.rows.map((r,y)=>[...r].map((v,x)=>set.has(y*w+x)?' ':v).join('')),fixtures:s.fixtures.filter(f=>!ids.has(f.id)),boundaries:s.boundaries?.flatMap(e=>!edges.has(e.id)?[e]:otherKeys.has(roomEdgeKey(e))?edgeUnits(e).map((u,i)=>({...u,id:i?`${e.id}-${i}`:e.id,door:undefined,kind:'wall' as const})):[]),searchAreas:undefined};
 // Existing presets copy geometry; removing the originals first retains fixture IDs.
 let next=placeRoomPreset(base,preset,bounds.top*w+bounds.left,turns);
 const destination=new Set(cells.map(transform));
 const guards=s.guards.map(g=>({...g,spawn:transform(g.spawn),facing:set.has(g.spawn)?direction(g.facing):g.facing,patrol:g.patrol.map(transform),patrolSettings:g.patrolSettings?.map((p,i)=>p?.facing&&set.has(g.patrol[i])?{...p,facing:direction(p.facing)}:p),routine:g.routine?.map(r=>({...r,cell:transform(r.cell),facing:set.has(r.cell)?direction(r.facing):r.facing})),personSettings:g.personSettings?{...g.personSettings,reportPost:transform(g.personSettings.reportPost),safeCell:transform(g.personSettings.safeCell)}:undefined}));
 const civilians=s.civilians?.map(c=>({...c,spawn:transform(c.spawn),facing:set.has(c.spawn)?direction(c.facing):c.facing,safeCell:transform(c.safeCell),reportPost:transform(c.reportPost),routine:c.routine.map(r=>({...r,cell:transform(r.cell),facing:set.has(r.cell)?direction(r.facing):r.facing}))}));
 next={...next,spawn:transform(s.spawn),exit:transform(s.exit),objective:transform(s.objective),guards,civilians,fixtures:next.fixtures.map(f=>{const old=s.fixtures.find(o=>o.id===f.id);return f.kind==='switch'&&old?.kind==='switch'?{...f,lightIds:old.lightIds}:f;})};
 // External objects and routes can be in the unoccupied notch of an irregular room.
 for(const f of s.fixtures.filter(f=>!ids.has(f.id)))if(fixtureCells(f,w).some(c=>destination.has(c)))throw new Error('The rotated room overlaps another object.');
 validateCarPlacement(next);
 const metadata={...s,searchAreas:s.searchAreas?.map(a=>({...a,cells:a.cells.map(transform),entrances:a.entrances?.map(transform),viewpoints:a.viewpoints?.map(transform)}))};
 return reconcileRoomAreas(metadata,next);
}
