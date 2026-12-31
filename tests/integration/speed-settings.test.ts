import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SPEEDS, resolveSpeeds, validateSpeeds } from '../../src/game/config/speed-settings.ts';
import { Grid } from '../../src/game/world/grid.ts';
import { Game } from '../../src/game/simulation/game.ts';
import { GuardAgent } from '../../src/game/ai/guard-agent.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import { distance } from '../../src/game/world/movement.ts';
import type { Level } from '../../src/game/world/level.ts';
import type { Observation } from '../../src/game/ai/perception.ts';
import { scenarioFromLevel } from '../../src/scenarios/scenario.ts';
import { parseRecording } from '../../src/replay/recording.ts';
import type { Recording } from '../../src/replay/recording.ts';
import { replayAt } from '../../src/replay/replay-session.ts';
import { extendRecording } from '../../src/replay/timeline.ts';
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const grid=new Grid(['####################','#..................#','#..................#','#..................#','#..................#','####################']);
const at=(x:number,y:number)=>grid.cell(x,y);
const definition={id:'A',name:'Guard A',spawn:at(17,3),facing:{x:1,y:0},patrol:[at(17,3)]};
const level:Level={grid,spawn:at(2,2),exit:at(1,1),objective:at(18,1),guardSpawn:definition.spawn,guardFacing:definition.facing,patrol:definition.patrol,guards:[definition],fixtures:[]};

test('live player speeds take effect on the next frame and reset to original values',()=>{
  const game=new Game(createGuardController(),level,42,true);
  try {
    let before=game.snapshot().playerPosition;
    let next=game.step({speeds:{playerSpeed:9},move:{x:1,y:0}});near(distance(before,next.playerPosition),.36);
    before=next.playerPosition;next=game.step({speeds:{sneakSpeed:2},sneak:true,move:{x:1,y:0}});near(distance(before,next.playerPosition),.08);
    before=next.playerPosition;next=game.step({speeds:DEFAULT_SPEEDS,move:{x:1,y:0}});near(distance(before,next.playerPosition),.12);
    assert.equal(next.tick,0);assert.equal(next.frame,3);
  } finally {game.dispose();}
});

test('chase tuning updates in mid-stride without changing the guard reasoning clock',()=>{
  const guard=new GuardAgent(createGuardController(),{...level,guardSpawn:at(2,2),guardFacing:{x:1,y:0},patrol:[at(2,2)]},42,'A','A');guard.setFreeMovement(true);
  const sight:Observation={seen:at(7,2),seenPosition:{x:7.5,y:2.5},heard:null,visible:new Set([at(7,2)]),evidence:[{id:'sight',tick:1,type:'sight',cell:at(7,2),sensor:'guard-vision'}]};
  try {
    guard.step(sight,1);const before=guard.snapshot().position;
    guard.setSpeeds(resolveSpeeds({playerSpeed:8,chaseMultiplier:1.25}));
    guard.advanceMotion(.02,new Set(),()=>undefined);near(distance(before,guard.snapshot().position),.16);
    guard.setSpeeds(DEFAULT_SPEEDS);const reset=guard.snapshot().position;
    guard.advanceMotion(.02,new Set(),()=>undefined);near(distance(reset,guard.snapshot().position),.06);
  } finally {guard.dispose();}
});

test('speed tuning is validated, recorded and deterministic when replayed or extended',()=>{
  const game=new Game(createGuardController(),level,42,true);
  const tape:Recording={schemaVersion:1,engineVersion:'1.3',initialFreeMovement:true,scenario:scenarioFromLevel(level,'Speed test',42),inputs:[]};
  try {
    for(let i=0;i<30;i++){
      const input={freeMovement:true,move:{x:1,y:0},speeds:{playerSpeed:i<15?4:8,patrolSpeed:.5,searchSpeed:3,chaseMultiplier:1.1,turnMultiplier:.5}};
      tape.inputs.push(input);game.step(input);
    }
    assert.deepEqual(replayAt(parseRecording(JSON.parse(JSON.stringify(tape))),30),game.snapshot());
    assert.deepEqual(extendRecording(tape).inputs.at(-1)?.speeds,tape.inputs.at(-1)?.speeds);
    for(const speeds of [{playerSpeed:NaN},{patrolSpeed:0},{chaseMultiplier:20},{unknown:1}])assert.throws(()=>validateSpeeds(speeds));
    assert.throws(()=>parseRecording({...tape,inputs:[{speeds:{playerSpeed:99}}]}));
    assert.equal(resolveSpeeds({playerSpeed:Infinity}).playerSpeed,DEFAULT_SPEEDS.playerSpeed);
  } finally {game.dispose();}
});

test('darkness speed persists across omitted inputs and recording round trips',()=>{
  const darkLevel={...level,spawn:at(6,2),guards:undefined,guardSpawn:at(2,2),guardFacing:{x:1,y:0},patrol:[at(2,2)],fixtures:[]};
  const game=new Game(createGuardController(),darkLevel,42,false);
  const inputs=[{darknessDetectionSpeed:5},{},{darknessDetectionSpeed:100}];
  try {
    game.step(inputs[0]);near(game.snapshot().guards[0].detection.radius,.1);
    game.step(inputs[1]);near(game.snapshot().guards[0].detection.radius,.2);
    game.step(inputs[2]);near(game.snapshot().guards[0].detection.radius,2.2);
    const recording:Recording={schemaVersion:1,engineVersion:'1.3',initialFreeMovement:false,scenario:scenarioFromLevel(darkLevel),inputs};
    const parsed=parseRecording(JSON.parse(JSON.stringify(recording)));
    assert.deepEqual(replayAt(parsed,inputs.length),game.snapshot());
    assert.equal(extendRecording(parsed).inputs.at(-1)?.darknessDetectionSpeed,100);
    for(const invalid of [0,101,NaN,Infinity,'25'])assert.throws(()=>parseRecording({...recording,inputs:[{darknessDetectionSpeed:invalid}]}));
  }finally{game.dispose();}
});

test('guard states use patrol speed or player walking despite legacy overrides',()=>{
  for(const mode of ['patrol','investigate','search','chase','panic'] as const) {
    const guard=new GuardAgent({mode,evaluate:()=>mode,dispose(){}},{...level,guardSpawn:at(2,2),guardFacing:{x:1,y:0},patrol:[at(17,2)]},42,'A','A');
    try {
      guard.setFreeMovement(true);
      guard.setSpeeds(resolveSpeeds({playerSpeed:7,sneakSpeed:2,patrolSpeed:5,searchSpeed:9,panicSpeed:10,chaseMultiplier:1.8}));
      guard.step({seen:mode==='chase'?at(17,2):null,heard:null,visible:new Set(),evidence:[]},1);
      const before=guard.snapshot().position;
      guard.advanceMotion(.02,new Set(),()=>undefined);
      near(distance(before,guard.snapshot().position),(mode==='patrol'?5:7)*.02);
    } finally {guard.dispose();}
  }
});

test('cone fill tuning applies live, persists and replays without changing instant recognition',()=>{
  const darkLevel={...level,spawn:at(8,2),guards:undefined,guardSpawn:at(2,2),guardFacing:{x:1,y:0},patrol:[at(2,2)],fixtures:[]};
  const game=new Game(createGuardController(),darkLevel,42,false);
  const inputs=[{detectionFillSpeed:.5},{},{detectionFillSpeed:2}];
  try {
    near(game.step(inputs[0]).guards[0].detection.radius,.25);
    near(game.step(inputs[1]).guards[0].detection.radius,.5);
    near(game.step(inputs[2]).guards[0].detection.radius,1.5);
    const tape:Recording={schemaVersion:1,engineVersion:'1.3',scenario:scenarioFromLevel(darkLevel),inputs};
    assert.deepEqual(replayAt(parseRecording(tape),3),game.snapshot());
    assert.equal(extendRecording(tape).inputs.at(-1)?.detectionFillSpeed,2);
    for(const value of [0,5,NaN,'1'])assert.throws(()=>parseRecording({...tape,inputs:[{detectionFillSpeed:value}]}));
    assert.equal(game.step({gradualDetection:false,detectionFillSpeed:.25}).intrusionConfirmed,true);
  } finally {game.dispose();}
});


test('legacy recording speed units migrate once and preserve per-frame travel',()=>{
  const legacy={schemaVersion:1,engineVersion:'1.2',initialFreeMovement:true,scenario:scenarioFromLevel(level),inputs:[{speeds:{playerSpeed:6,sneakSpeed:5,patrolSpeed:3,turnMultiplier:1},move:{x:1,y:0}}]};
  const migrated=parseRecording(legacy);
  assert.equal(migrated.engineVersion,'1.3');
  assert.deepEqual(migrated.inputs[0].speeds,{playerSpeed:3,sneakSpeed:2.5,patrolSpeed:1.5,turnMultiplier:1});
  assert.deepEqual(parseRecording(migrated),migrated);
  assert.equal(legacy.inputs[0].speeds.playerSpeed,6);
  const game=new Game(createGuardController(),level,42,true);
  try {
    const before=game.snapshot().playerPosition;
    const state=game.step(migrated.inputs[0]);
    near(distance(before,state.playerPosition),.12);
    assert.equal(state.elapsedMs,40);
    assert.deepEqual(replayAt(migrated,1),state);
  }finally{game.dispose();}
});
