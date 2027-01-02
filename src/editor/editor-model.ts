import {validateCarPlacement} from './validate-car-placement.ts';
import { floor as isFloor, reserved } from './object-commands.ts';
import type { Scenario } from '../scenarios/scenario.ts';

export type EditorObject = { kind:'player'|'exit'|'data'; cell:number; label:string }
  | { kind:'civilian'; id:string; cell:number; label:string }
  | { kind:'guard'; id:string; cell:number; label:string }
  | { kind:'patrol'; id:string; index:number; cell:number; label:string }
  | { kind:'fixture'; id:string; cell:number; label:string };
export const objectKey=(o:EditorObject)=>`${o.kind}:${'id' in o?o.id:''}:${'index' in o?o.index:''}`;
export function editorObjects(s:Scenario):EditorObject[] {
  return [{kind:'player',cell:s.spawn,label:'Player spawn'},{kind:'exit',cell:s.exit,label:'Exit'},{kind:'data',cell:s.objective,label:'Data'},
    ...(s.civilians??[]).map(c=>({kind:'civilian' as const,id:c.id,cell:c.spawn,label:c.name})),
    ...s.guards.map(g=>({kind:'guard' as const,id:g.id,cell:g.spawn,label:g.name})),
    ...s.fixtures.map(f=>({kind:'fixture' as const,id:f.id,cell:f.cell,label:f.name})),
    ...s.guards.flatMap(g=>g.patrol.map((cell,index)=>({kind:'patrol' as const,id:g.id,index,cell,label:`${g.id} patrol stop ${index+1}`})))];
}
/** Move authored positions only. A rejected drop never changes the draft. */
export function moveEditorObject(s:Scenario,object:EditorObject,cell:number):Scenario {
  const width=s.rows[0].length;
  const floor=(c:number)=>isFloor(s,c);
  if(!floor(cell))throw new Error('Drop on a floor tile inside the map.');
  if(!editorObjects(s).some(o=>objectKey(o)===objectKey(object)&&o.cell===object.cell))throw new Error('Select the object again.');
  if(cell===object.cell)return s;
  const other=editorObjects(s).filter(o=>objectKey(o)!==objectKey(object));
  // Routes may cross objects and other guards' routes. Spawn and exit may share a tile.
  const conflict=other.some(o=>o.cell===cell && (object.kind==='patrol'
    ? o.kind==='patrol'&&o.id===object.id
    : o.kind!=='patrol' && !((object.kind==='player'&&o.kind==='exit')||(object.kind==='exit'&&o.kind==='player'))));
  if(conflict)throw new Error('That tile already contains another object or patrol stop.');
  if(object.kind==='fixture'&&reserved({...s,fixtures:s.fixtures.filter(f=>f.id!==object.id)}).has(cell))throw new Error('That tile is reserved. Move or remove the existing object first.');
  const next=structuredClone(s);
  if(object.kind==='player')next.spawn=cell;
  else if(object.kind==='exit')next.exit=cell;
  else if(object.kind==='data')next.objective=cell;
  else if(object.kind==='civilian')next.civilians=next.civilians?.map(c=>c.id===object.id?{...c,spawn:cell}:c);
  else if(object.kind==='guard')next.guards=next.guards.map(g=>g.id===object.id?{...g,spawn:cell}:g);
  else if(object.kind==='patrol')next.guards=next.guards.map(g=>g.id===object.id?{...g,patrol:g.patrol.map((c,i)=>i===object.index?cell:c)}:g);
  else if(object.kind==='fixture')next.fixtures=next.fixtures.map(f=>{
    if(f.id!==object.id)return f;
    if(f.kind==='door'&&f.edgeId)throw new Error('Move boundary doors with the edge controls in Base layout.');
    if(f.kind!=='case')return {...f,cell};
    const dx=f.movedCell%width-f.cell%width,dy=Math.floor(f.movedCell/width)-Math.floor(f.cell/width);
    const x=cell%width+dx,y=Math.floor(cell/width)+dy;
    const translated=y*width+x;
    const candidates=[translated,cell-1,cell+1,cell-width,cell+width];
    const movedCell=candidates.find(c=>floor(c)&&Math.abs(c%width-cell%width)+Math.abs(Math.floor(c/width)-Math.floor(cell/width))===1&&!other.some(o=>o.kind!=='patrol'&&o.cell===c));
    if(movedCell===undefined)throw new Error('A case needs a free adjacent tile to move onto.');
    return {...f,cell,movedCell};
  });
  validateCarPlacement(next);return next;
}
export type DraftHistory={past:Scenario[];present:Scenario;future:Scenario[]};
export function editHistory(h:DraftHistory,next:Scenario):DraftHistory {
  if(JSON.stringify(h.present)===JSON.stringify(next))return h;
  return {past:[...h.past,h.present].slice(-100),present:next,future:[]};
}
export function undoHistory(h:DraftHistory):DraftHistory {
  return h.past.length?{past:h.past.slice(0,-1),present:h.past.at(-1)!,future:[h.present,...h.future]}:h;
}
export function redoHistory(h:DraftHistory):DraftHistory {
  return h.future.length?{past:[...h.past,h.present],present:h.future[0],future:h.future.slice(1)}:h;
}
