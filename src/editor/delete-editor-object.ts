import type {Scenario} from '../scenarios/scenario.ts';
import {editorObjects,objectKey,type EditorObject} from './editor-model.ts';
import {removeObjects} from './object-commands.ts';
export function deleteEditorObject(s:Scenario,o:EditorObject):Scenario {
 if(!editorObjects(s).some(item=>objectKey(item)===objectKey(o)&&item.cell===o.cell))throw new Error('Select the object again.');
 if(o.kind==='fixture')return removeObjects(s,[o.id]);
 if(o.kind==='player')return {...s,spawn:-1};
 if(o.kind==='exit')return {...s,exit:-1};
 if(o.kind==='data')return {...s,objective:-1};
 if(o.kind==='civilian')return {...s,civilians:s.civilians?.filter(c=>c.id!==o.id)};
 if(o.kind==='guard')return {...s,guards:s.guards.length===1?s.guards.map(g=>({...g,spawn:-1,patrol:[-1],patrolSettings:undefined})):s.guards.filter(g=>g.id!==o.id)};
 if(o.kind!=='patrol')return s;
 return {...s,guards:s.guards.map(g=>g.id!==o.id?g:{...g,patrol:g.patrol.length===1?[-1]:g.patrol.filter((_,i)=>i!==o.index),patrolSettings:g.patrol.length===1?undefined:g.patrolSettings?.filter((_,i)=>i!==o.index)})};
}
