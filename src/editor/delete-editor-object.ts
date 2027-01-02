import {peopleFromLevel,compilePeople} from '../game/people/person-definition.ts';
import type {Scenario} from '../scenarios/scenario.ts';
import {editorObjects,objectKey,type EditorObject} from './editor-model.ts';
import {removeObjects} from './object-commands.ts';
export function deleteEditorObject(s:Scenario,o:EditorObject):Scenario {
 if(!editorObjects(s).some(item=>objectKey(item)===objectKey(o)&&item.cell===o.cell))throw new Error('Select the object again.');
 if(o.kind==='fixture')return removeObjects(s,[o.id]);
 if(o.kind==='player')return {...s,spawn:-1};
 if(o.kind==='exit')return {...s,exit:-1};
 if(o.kind==='data')return {...s,objective:-1};
 if(o.kind==='civilian'||o.kind==='guard'){
  const people=peopleFromLevel(s).filter(p=>p.id!==o.id).map(p=>(p.behaviours.reportTo===o.id||p.behaviours.yell?.recipientId===o.id)?{...p,behaviours:{...p.behaviours,reportTo:undefined,yell:p.behaviours.yell?{...p.behaviours.yell,recipientId:undefined}:undefined}}:p);
  return {...s,...compilePeople(people)};
 }
 if(o.kind!=='patrol')return s;
 return {...s,guards:s.guards.map(g=>g.id!==o.id?g:{...g,patrol:g.patrol.length===1?[-1]:g.patrol.filter((_,i)=>i!==o.index),patrolSettings:g.patrol.length===1?undefined:g.patrolSettings?.filter((_,i)=>i!==o.index)})};
}
