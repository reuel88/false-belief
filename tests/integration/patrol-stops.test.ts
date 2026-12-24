import test from 'node:test';
import assert from 'node:assert/strict';
import { GuardAgent } from '../../src/game/ai/guard-agent.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import { Grid } from '../../src/game/world/grid.ts';
import { LookAround } from '../../src/game/ai/look-around.ts';
import type { Observation } from '../../src/game/ai/perception.ts';
import { DEFAULT_SCENARIO, parseScenario, scenarioFromLevel, levelFromScenario } from '../../src/scenarios/scenario.ts';
import { createScenarioGame } from '../../src/scenarios/create-scenario-game.ts';
import { replayAt } from '../../src/replay/replay-session.ts';
import { parseRecording } from '../../src/replay/recording.ts';
import type { Recording } from '../../src/replay/recording.ts';

const grid=new Grid(['########','#......#','#......#','#......#','########']);
const at=(x:number,y=2)=>grid.cell(x,y);
const level={grid,spawn:at(1,3),exit:at(1,3),objective:at(6,3),guardSpawn:at(6),guardFacing:{x:1,y:0},patrol:[at(6),at(2)],patrolSettings:[{behavior:'face' as const,facing:{x:-1,y:0},waitTicks:3},null]};
const empty:Observation={seen:null,heard:null,visible:new Set(),evidence:[]};

test('fixed patrol wait counts observation ticks after turning, without scanning sideways',()=>{
  const look=new LookAround();look.start('Watch west',{x:-1,y:0},3,true);
  for(let i=0;i<10;i++)assert.deepEqual(look.step({x:1,y:0}).facing,{x:-1,y:0});
  for(let i=0;i<3;i++)assert.equal(look.step({x:-1,y:0}).hold,true);
  assert.equal(look.step({x:-1,y:0}).hold,false);
});

test('guard at an east wall smoothly turns west, waits, then continues to next stop',()=>{
  const guard=new GuardAgent(createGuardController(),level,42,'A','A');
  try {
    for(let tick=1;tick<=7;tick++){
      guard.step(empty,tick);const s=guard.snapshot();assert.equal(s.guard,at(6));
      if(tick===1)assert.ok(s.facing.x>0 && s.facing.x<1,'turn must be gradual');
      if(tick>=4)assert.ok(s.facing.x<-.999);
      assert.match(s.activity,/Watching chosen/);
    }
    guard.step(empty,8);assert.equal(guard.snapshot().guard,at(5));assert.equal(guard.snapshot().target,at(2));
  }finally{guard.dispose();}
});

test('sound and direct sight interrupt a configured patrol wait',()=>{
  for(const observation of [
    {...empty,heard:{source:at(2),kind:'footstep' as const},evidence:[{type:'sound' as const,source:at(2),category:'footstep' as const,id:'2:sound',tick:2,sensor:'guard-hearing' as const}]},
    {...empty,seen:at(2),evidence:[{type:'sight' as const,cell:at(2),tick:2,id:'2:sight',sensor:'guard-vision' as const}]},
  ]) {
    const guard=new GuardAgent(createGuardController(),level,42,'A','A');
    try {guard.step(empty,1);guard.step(observation,2);assert.notEqual(guard.snapshot().mode,'patrol');assert.doesNotMatch(guard.snapshot().activity,/Watching chosen/);}
    finally{guard.dispose();}
  }
});

test('patrol settings survive scenario JSON, level conversion and deterministic replay',()=>{
  const scenario=scenarioFromLevel(level,'Corner test');
  const restored=parseScenario(JSON.parse(JSON.stringify(scenario)));
  assert.deepEqual(levelFromScenario(restored).patrolSettings,level.patrolSettings);
  const tape:Recording={schemaVersion:1,engineVersion:'1.0',scenario:restored,inputs:Array.from({length:10},()=>({}))};
  const parsed=parseRecording(JSON.parse(JSON.stringify(tape)));
  const game=createScenarioGame(restored);
  try {let state=game.snapshot();for(const input of tape.inputs)state=game.step(input);assert.deepEqual(replayAt(parsed,10),state);}
  finally{game.dispose();}
});

test('legacy routes remain valid and malformed patrol settings are rejected',()=>{
  assert.doesNotThrow(()=>parseScenario(DEFAULT_SCENARIO));
  const s=scenarioFromLevel(level,'Corner test');
  for(const settings of [[],[{behavior:'face'},null],[{behavior:'face',facing:{x:3,y:0}},null],[{behavior:'look-around',waitTicks:0},null],[{behavior:'look-around',waitTicks:Infinity},null],[{behavior:'unknown'},null]]) {
    assert.throws(()=>parseScenario({...s,guards:[{...s.guards[0],patrolSettings:settings}]}));
  }
});
