import test from 'node:test';
import assert from 'node:assert/strict';
import { editorObjects, moveEditorObject, editHistory, undoHistory, redoHistory } from '../../src/editor/editor-model.ts';
import type { DraftHistory, EditorObject } from '../../src/editor/editor-model.ts';
import type { Scenario } from '../../src/scenarios/scenario.ts';
import { parseScenario } from '../../src/scenarios/scenario.ts';
import { createScenarioGame } from '../../src/scenarios/create-scenario-game.ts';
const at=(x:number,y:number)=>y*9+x;
function scenario():Scenario {return {schemaVersion:1,name:'Editor test',seed:42,rows:['#########','#.......#','#.......#','#.......#','#.......#','#.......#','#########'],spawn:at(1,5),exit:at(1,5),objective:at(7,5),guards:[{id:'A',name:'Guard A',spawn:at(7,1),facing:{x:-1,y:0},patrol:[at(7,1),at(2,1)],patrolSettings:[{behavior:'face',facing:{x:0,y:1},waitTicks:5},null]}],fixtures:[{id:'door',name:'Door',kind:'door',cell:at(4,3)},{id:'lamp',name:'Light',kind:'light',cell:at(6,3),radius:3},{id:'case',name:'Case',kind:'case',cell:at(2,3),movedCell:at(3,3)}]};}
function find(s:Scenario,kind:EditorObject['kind'],id?:string){return editorObjects(s).find(o=>o.kind===kind&&(!id||('id' in o&&o.id===id)))!;}

test('every draggable object moves independently without changing the source draft',()=>{
  for(const object of editorObjects(scenario())) {
    const s=scenario(),before=structuredClone(s),next=moveEditorObject(s,object,at(4,4));
    assert.deepEqual(s,before);assert.notEqual(next,s);assert.doesNotThrow(()=>parseScenario(next));
    const moved=editorObjects(next).find(o=>o.kind===object.kind&&(!('id' in object)||('id' in o&&o.id===object.id))&&(!('index' in object)||('index' in o&&o.index===object.index)))!;
    assert.equal(moved.cell,at(4,4));
  }
});

test('patrol dragging preserves ordering and facing/wait settings; guard drag leaves route authored',()=>{
  const s=scenario(),stop=find(s,'patrol');
  const next=moveEditorObject(s,stop,at(5,2));
  assert.deepEqual(next.guards[0].patrol,[at(5,2),at(2,1)]);
  assert.deepEqual(next.guards[0].patrolSettings,s.guards[0].patrolSettings);
  const guardMoved=moveEditorObject(s,find(s,'guard'),at(5,2));
  assert.deepEqual(guardMoved.guards[0].patrol,s.guards[0].patrol);
});

test('walls, map exterior, collisions and duplicate route stops reject without mutations',()=>{
  const s=scenario(),before=structuredClone(s),guard=find(s,'guard');
  for(const cell of [-1,0,999,at(1,5),at(4,3)])assert.throws(()=>moveEditorObject(s,guard,cell));
  assert.throws(()=>moveEditorObject(s,find(s,'patrol'),at(2,1)));
  assert.deepEqual(s,before);
  assert.equal(moveEditorObject(s,guard,guard.cell),s);
});

test('player and exit may share a tile and routes may cross objects',()=>{
  const s=scenario();const exitMoved=moveEditorObject(s,find(s,'exit'),at(3,4));
  assert.doesNotThrow(()=>moveEditorObject(exitMoved,find(exitMoved,'player'),at(3,4)));
  assert.doesNotThrow(()=>moveEditorObject(s,find(s,'patrol'),s.objective));
});

test('case drag translates its interaction destination, with a valid fallback near walls',()=>{
  const s=scenario();
  const next=moveEditorObject(s,find(s,'fixture','case'),at(7,4));
  const f=next.fixtures.find(f=>f.id==='case')!;
  assert.equal(f.kind,'case');if(f.kind==='case')assert.equal(f.movedCell,at(6,4));
  assert.doesNotThrow(()=>parseScenario(next));
});

test('undo/redo restores moves, route settings and imports; new edits clear redo',()=>{
  const s=scenario();let h:DraftHistory={past:[],present:s,future:[]};
  const moved=moveEditorObject(s,find(s,'guard'),at(5,2));h=editHistory(h,moved);
  const changed=structuredClone(moved);changed.guards[0]={...changed.guards[0],patrolSettings:[{behavior:'face',facing:{x:1,y:0},waitTicks:10},null]};
  h=editHistory(h,changed);h=undoHistory(h);assert.deepEqual(h.present,moved);
  h=undoHistory(h);assert.deepEqual(h.present,s);h=redoHistory(h);h=redoHistory(h);assert.deepEqual(h.present,changed);
  h=undoHistory(h);h=editHistory(h,{...s,name:'Imported layout'});assert.equal(h.future.length,0);assert.deepEqual(undoHistory(h).present,moved);
});

test('test run uses edited positions and cannot overwrite the authored layout',()=>{
  const original=scenario(),draft=moveEditorObject(original,find(original,'guard'),at(5,2)),before=structuredClone(draft);
  const game=createScenarioGame(draft);
  try {assert.equal(game.snapshot().guards[0].guard,at(5,2));for(let tick=0;tick<20;tick++)game.step({});assert.deepEqual(draft,before);}
  finally {game.dispose();}
  const restarted=createScenarioGame(draft);try{assert.equal(restarted.snapshot().tick,0);assert.equal(restarted.snapshot().guards[0].guard,at(5,2));}finally{restarted.dispose();}
});
