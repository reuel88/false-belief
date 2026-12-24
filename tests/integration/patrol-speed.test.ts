import test from 'node:test';
import assert from 'node:assert/strict';
import { GuardAgent } from '../../src/game/ai/guard-agent.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import { Grid } from '../../src/game/world/grid.ts';
import type { Observation } from '../../src/game/ai/perception.ts';

const grid=new Grid(['#############','#...........#','#...........#','#...........#','#############']);
const at=(x:number,y=2)=>grid.cell(x,y);
const level={grid,spawn:at(1,3),exit:at(1,3),objective:at(11,1),guardSpawn:at(1),guardFacing:{x:1,y:0},patrol:[at(11)]};
const empty:Observation={seen:null,heard:null,visible:new Set(),evidence:[]};
const make=()=>new GuardAgent(createGuardController(),level,42,'A','A');

test('calm patrol walks one tile every four ticks',()=>{
  const guard=make();
  try {
    for(let tick=1;tick<=12;tick++){
      guard.step(empty,tick);
      const state=guard.snapshot();
      assert.equal(state.guard,at(1+Math.floor(tick/4)));
      assert.equal(state.mode,'patrol');assert.match(state.activity,/Calm patrol/);
    }
  } finally {guard.dispose();}
});

test('a fresh sound switches calm patrol to normal investigation movement immediately',()=>{
  const guard=make();
  try {
    guard.step(empty,1);
    guard.step({...empty,heard:{source:at(10),kind:'footstep'},evidence:[{type:'sound',source:at(10),category:'footstep',id:'2:sound',tick:2,sensor:'guard-hearing'}]},2);
    assert.equal(guard.snapshot().mode,'investigate');assert.equal(guard.snapshot().guard,at(2));
    guard.step(empty,3);assert.equal(guard.snapshot().guard,at(2));
    guard.step(empty,4);assert.equal(guard.snapshot().guard,at(3));
  } finally {guard.dispose();}
});

test('a suspicious guard speeds up even before its personality chooses to investigate',()=>{
  const guard=new GuardAgent(createGuardController(),level,42,'A','A',{},undefined,'methodical');
  try {
    for(let tick=1;tick<=2;tick++)guard.step({...empty,heard:{source:at(10),kind:'decoy'},evidence:[{type:'sound',source:at(10),category:'clang',tick,id:`${tick}:clang`,sensor:'guard-hearing'}]},tick);
    const state=guard.snapshot();assert.equal(state.mode,'patrol');assert.ok(state.presence>=.25);
    assert.equal(state.guard,at(2));
  } finally {guard.dispose();}
});

test('chase remains fast and confirmed search never uses calm patrol cadence',()=>{
  const guard=make();
  try {
    for(let tick=1;tick<=3;tick++)guard.step({...empty,seen:at(10),evidence:[{type:'sight',cell:at(10),tick,id:`${tick}:sight`,sensor:'guard-vision'}]},tick);
    assert.equal(guard.snapshot().guard,at(3)); // Chase moves at ticks 2 and 3.
    let normalSpeedMove=false;
    for(let tick=4;tick<=30;tick++){
      const before=guard.snapshot().guard;guard.step(empty,tick);const state=guard.snapshot();
      assert.equal(state.intrusionConfirmed,true);assert.notEqual(state.mode,'patrol');
      if(before!==state.guard && tick%4!==0)normalSpeedMove=true;
    }
    assert.equal(normalSpeedMove,true);
  } finally {guard.dispose();}
});

test('theft panic retains movement on successive ticks',()=>{
  const guard=new GuardAgent(createGuardController(),{...level,searchAreas:[{name:'far room',cells:[at(9),at(10)],viewpoints:[at(9)]}]},42,'A','A');
  try {
    guard.step({...empty,evidence:[{type:'theft',cell:level.objective,tick:1,id:'objective:missing',sensor:'guard-vision'}]},1);
    assert.equal(guard.snapshot().mode,'panic');
    const before=guard.snapshot().guard;guard.step(empty,2);
    assert.notEqual(guard.snapshot().guard,before);
  } finally {guard.dispose();}
});
