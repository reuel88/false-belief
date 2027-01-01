import test from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../../src/game/world/grid.ts';
import { GuardAgent } from '../../src/game/ai/guard-agent.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import type { Observation } from '../../src/game/ai/perception.ts';
const grid=new Grid(['#########','#.......#','#.......#','#.......#','#########']);
const at=(x:number,y:number)=>grid.cell(x,y);
const level={grid,spawn:at(7,3),exit:at(7,3),objective:at(7,1),guardSpawn:at(2,2),guardFacing:{x:1,y:0},patrol:[at(2,2)]};
const empty:Observation={seen:null,heard:null,visible:new Set(),evidence:[]};
const lead=(cell:number,tick:number):Observation=>({...empty,evidence:[{id:`glimpse-${tick}`,type:'glimpse',tick,sensor:'guard-vision',cells:[cell]}]});
test('fresh evidence replaces an investigation and direct sight cancels it',()=>{
 const guard=new GuardAgent(createGuardController(),level,42,'A','A');
 try {guard.step(lead(at(3,2),1),1);guard.step(lead(at(5,2),2),2);
 assert.equal(guard.snapshot().investigationTrail?.origin,at(5,2));
 guard.step({...empty,seen:at(6,2)},3);assert.equal(guard.snapshot().mode,'chase');assert.equal(guard.snapshot().investigationTrail,undefined);
 }finally{guard.dispose();}
});
test('editing a guard position cancels its stale investigation without forgetting confirmation',()=>{
 const guard=new GuardAgent(createGuardController(),level,42,'A','A');
 try {guard.step({...empty,seen:at(5,2),evidence:[{id:'sight',type:'sight',cell:at(5,2),tick:1,sensor:'guard-vision'}]},1);guard.step(empty,2);assert.ok(guard.snapshot().investigationTrail);
 guard.editTimeline({id:'A',cell:at(1,3)},level.objective,level.exit);
 assert.equal(guard.snapshot().investigationTrail,undefined);assert.equal(guard.snapshot().intrusionConfirmed,true);
 assert.equal(guard.snapshot().guard,at(1,3));
 }finally{guard.dispose();}
});
test('disabling trail behaviour cancels it and later clues cannot recreate it',()=>{
 const guard=new GuardAgent(createGuardController(),level,42,'A','A');
 try {guard.step(lead(at(3,2),1),1);assert.ok(guard.snapshot().investigationTrail);
 guard.configureBehaviours({investigationTrails:false});assert.equal(guard.snapshot().investigationTrail,undefined);
 guard.step(lead(at(5,2),2),2);assert.equal(guard.snapshot().investigationTrail,undefined);
 guard.configureBehaviours({investigationTrails:true});guard.step(lead(at(4,2),3),3);assert.equal(guard.snapshot().investigationTrail?.origin,at(4,2));
 }finally{guard.dispose();}
});
test('disabling coordination ignores claims while keeping independent investigation',()=>{
 const guard=new GuardAgent(createGuardController(),level,42,'B','B');
 try {guard.configureBehaviours({coordination:false});guard.step(lead(at(3,2),1),1,{reports:[],claims:[{sourceId:'A',area:null,origin:at(3,2),destination:at(5,2),sentAt:0,deliverAt:1,expiresAt:100}]});
 assert.equal(guard.snapshot().investigationTrail?.role,'search');assert.deepEqual(guard.snapshot().radioClaims,[]);
 }finally{guard.dispose();}
});
test('relocated fixtures invalidate spatial work and refresh maintenance context',()=>{
 const guard=new GuardAgent(createGuardController(),level,42,'A','A');
 try {guard.step(lead(at(3,2),1),1);assert.ok(guard.snapshot().investigationTrail);
 guard.editTimeline({id:'A'},level.objective,level.exit,[{id:'door',kind:'door',name:'Moved door',cell:at(6,2)}]);
 assert.equal(guard.snapshot().investigationTrail,undefined);
 guard.step(lead(at(4,2),2),2);assert.ok(guard.snapshot().investigationTrail?.cells.includes(at(6,2)));
 }finally{guard.dispose();}
});
test('disabling maintenance cancels a queued repair without blocking pursuit',()=>{
 const guard=new GuardAgent(createGuardController(),level,42,'A','A');let restored=0;
 const environment={doorAt:()=>undefined,openDoor:()=>{},restoreLight:()=>{restored++;}};
 try {
  guard.step({...empty,evidence:[{id:'outage',type:'environment',tick:1,sensor:'guard-vision',cell:at(2,2),kind:'disabled-light',name:'Lamp',fixtureId:'lamp'}]},1,undefined,false,environment);
  guard.configureBehaviours({maintenance:false});
  for(let tick=2;tick<20;tick++)guard.step(empty,tick,undefined,false,environment);
  assert.equal(restored,0);
  guard.step({...empty,seen:at(5,2),evidence:[{id:'sight',type:'sight',cell:at(5,2),tick:20,sensor:'guard-vision'}]},20,undefined,false,environment);
  assert.equal(guard.snapshot().mode,'chase');assert.equal(guard.snapshot().target,at(5,2));
 }finally{guard.dispose();}
});
test('removing coordination cancels an existing exit-watch assignment',()=>{
 const guard=new GuardAgent(createGuardController(),level,42,'B','B');
 try {
  guard.step(lead(at(3,2),1),1,{reports:[],claims:[{sourceId:'A',area:null,origin:at(3,2),destination:at(5,2),sentAt:0,deliverAt:1,expiresAt:100}]});
  assert.equal(guard.snapshot().investigationTrail?.role,'watch-exit');
  guard.configureBehaviours({coordination:false});
  assert.equal(guard.snapshot().investigationTrail,undefined);assert.equal(guard.snapshot().looking,false);
 }finally{guard.dispose();}
});
