import {validateCarPlacement} from './validate-car-placement.ts';
import type {Scenario} from '../scenarios/scenario.ts';
import {editorObjects,objectKey} from './editor-model.ts';
import {deleteEditorObject} from './delete-editor-object.ts';
import {floor,reserved} from './object-commands.ts';
export function moveObjectGroup(s:Scenario,keys:readonly string[],dx:number,dy:number):Scenario {
 const selected=new Set(keys),objects=editorObjects(s).filter(o=>selected.has(objectKey(o))),w=s.rows[0].length;
 if(!objects.length||!Number.isInteger(dx)||!Number.isInteger(dy))throw new Error('Select objects to move.');
 const shift=(c:number)=>{const x=c%w+dx,y=Math.floor(c/w)+dy,n=y*w+x;if(x<0||x>=w||y<0||y>=s.rows.length||!floor(s,n))throw new Error('Keep the entire selection on floor tiles.');return n;};
 const next=structuredClone(s);
 for(const o of objects){const c=shift(o.cell);
  if(o.kind==='player')next.spawn=c;else if(o.kind==='exit')next.exit=c;else if(o.kind==='data')next.objective=c;
  else if(o.kind==='guard')next.guards=next.guards.map(g=>g.id===o.id?{...g,spawn:c}:g);
  else if(o.kind==='civilian')next.civilians=next.civilians?.map(g=>g.id===o.id?{...g,spawn:c}:g);
  else if(o.kind==='patrol')next.guards=next.guards.map(g=>g.id===o.id?{...g,patrol:g.patrol.map((p,i)=>i===o.index?c:p)}:g);
  else if(o.kind==='fixture')next.fixtures=next.fixtures.map(f=>{if(f.id!==o.id)return f;if(f.kind==='door'&&f.edgeId)throw new Error('Move edge doors with the wall/door selection tools.');return {...f,cell:c,...(f.kind==='case'?{movedCell:shift(f.movedCell)}:{})};});
 }
 for(const f of next.fixtures.filter(f=>selected.has(`fixture:${f.id}:`))){const occupied=reserved({...next,fixtures:next.fixtures.filter(other=>other.id!==f.id)});if(occupied.has(f.cell)||(f.kind==='case'&&occupied.has(f.movedCell)))throw new Error('The selection would overlap a reserved object or route.');}
 const all=editorObjects(next);
 for(const a of all.filter(o=>selected.has(objectKey(o))))for(const b of all){
  if(objectKey(a)===objectKey(b)||a.cell!==b.cell)continue;
  if(a.kind==='patrol'||b.kind==='patrol'){if(a.kind==='patrol'&&b.kind==='patrol'&&a.id===b.id)throw new Error('Patrol stops cannot overlap.');continue;}
  if((a.kind==='player'&&b.kind==='exit')||(a.kind==='exit'&&b.kind==='player'))continue;
  throw new Error('The selection would overlap another object.');
 }
 validateCarPlacement(next);return next;
}
export function deleteObjectGroup(s:Scenario,keys:readonly string[]):Scenario {
 let next=s;const objects=editorObjects(s).filter(o=>keys.includes(objectKey(o))).sort((a,b)=>(b.kind==='patrol'?b.index:-1)-(a.kind==='patrol'?a.index:-1));
 for(const o of objects){const current=editorObjects(next).find(n=>objectKey(n)===objectKey(o));if(current)next=deleteEditorObject(next,current);}
 return next;
}
