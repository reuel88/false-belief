import test from 'node:test';
import assert from 'node:assert/strict';
import type { Scenario } from '../../src/scenarios/scenario.ts';
import { moveBoundary, editBoundary, moveBoundaries, removeBoundaries } from '../../src/editor/boundary-commands.ts';
import { editHistory,undoHistory } from '../../src/editor/editor-model.ts';
import { levelFromScenario } from '../../src/scenarios/scenario.ts';
function scenario():Scenario {return {schemaVersion:2,name:'Boundary move',seed:42,rows:Array(7).fill('.......'),spawn:0,exit:0,objective:48,guards:[{id:'A',name:'Guard',spawn:6,facing:{x:1,y:0},patrol:[6]}],boundaries:[{id:'wall',axis:'y',x:1,y:2,kind:'wall'},{id:'door-edge',axis:'x',x:3,y:3,kind:'door'}],fixtures:[{id:'door',edgeId:'door-edge',kind:'door',name:'Office door',cell:24}]};}
test('moving walls preserves identity and undo restores the whole operation',()=>{
 const s=scenario(),next=moveBoundary(s,'wall',2,2);
 assert.equal(s.boundaries![0].x,1);assert.equal(next.boundaries![0].id,'wall');assert.equal(next.boundaries![0].x,2);
 assert.deepEqual(undoHistory(editHistory({past:[],present:s,future:[]},next)).present,s);
});
test('moving a door relocates its fixture while keeping its ID and metadata',()=>{
 const s=scenario(),next=moveBoundary(s,'door-edge',4,4);
 assert.equal(next.fixtures[0].id,'door');assert.equal(next.fixtures[0].name,'Office door');assert.equal(next.fixtures[0].cell,32);
 assert.doesNotThrow(()=>levelFromScenario(next));assert.equal(s.fixtures[0].cell,24);
});
test('invalid drops reject without overwriting boundaries or fixtures',()=>{
 const s=scenario(),before=structuredClone(s);
 assert.throws(()=>moveBoundary(s,'wall',-1,2));assert.throws(()=>moveBoundary(s,'wall',7,2));
 s.boundaries!.push({id:'other',axis:'y',x:2,y:2,kind:'wall'});
 assert.throws(()=>moveBoundary(s,'wall',2,2));s.boundaries!.pop();assert.deepEqual(s,before);
 assert.equal(moveBoundary(s,'wall',1,2),s);
});

test('drawing on a moved boundary original position allocates a fresh identity',()=>{
 const s=editBoundary(scenario(),'x',5,2,'wall');
 const moved=moveBoundary(s,'edge-x-5-2',6,2);
 const next=editBoundary(moved,'x',5,2,'wall');
 assert.equal(new Set(next.boundaries!.map(e=>e.id)).size,next.boundaries!.length);
 assert.doesNotThrow(()=>levelFromScenario(next));
});

test('deleting a boundary door removes its fixture and undo restores both',()=>{
 const s=scenario(),edge=s.boundaries!.find(e=>e.kind==='door')!;
 const next=editBoundary(s,edge.axis,edge.x,edge.y,edge.kind,true);
 assert.ok(!next.boundaries!.some(e=>e.id===edge.id));
 assert.ok(!next.fixtures.some(f=>f.kind==='door'&&f.edgeId===edge.id));
 assert.doesNotThrow(()=>levelFromScenario(next));
 assert.deepEqual(undoHistory(editHistory({past:[],present:s,future:[]},next)).present,s);
});

test('group movement preserves relative positions and moves door fixtures atomically',()=>{
 const s=scenario(),next=moveBoundaries(s,['wall','door-edge'],1,1);
 assert.deepEqual(next.boundaries!.map(e=>[e.x,e.y]),[[2,3],[4,4]]);
 assert.equal(next.fixtures[0].cell,32);assert.equal(s.fixtures[0].cell,24);
 assert.doesNotThrow(()=>levelFromScenario(next));
 assert.deepEqual(undoHistory(editHistory({past:[],present:s,future:[]},next)).present,s);
});
test('adjacent selected walls can move through each other original locations',()=>{
 const s=scenario();s.boundaries!.push({id:'next-wall',axis:'y',x:2,y:2,kind:'wall'});
 const next=moveBoundaries(s,['wall','next-wall'],1,0);
 assert.equal(next.boundaries!.find(e=>e.id==='wall')!.x,2);
 assert.equal(next.boundaries!.find(e=>e.id==='next-wall')!.x,3);
 const before=structuredClone(s);assert.throws(()=>moveBoundaries(s,['wall','door-edge'],10,0));assert.deepEqual(s,before);
});
test('group deletion removes associated doors and is one reversible edit',()=>{
 const s=scenario(),next=removeBoundaries(s,['wall','door-edge']);
 assert.equal(next.boundaries!.length,0);assert.equal(next.fixtures.length,0);
 assert.deepEqual(undoHistory(editHistory({past:[],present:s,future:[]},next)).present,s);
});
test('group move reserves unique fixture positions for multiple doors',()=>{
 const s=scenario();s.boundaries!.push({id:'second',kind:'door',axis:'x',x:4,y:3});s.fixtures.push({id:'second-fixture',name:'Second',kind:'door',edgeId:'second',cell:25});
 const next=moveBoundaries(s,['door-edge','second'],1,0);
 assert.equal(new Set(next.fixtures.map(f=>f.cell)).size,2);
 assert.doesNotThrow(()=>levelFromScenario(next));
});
