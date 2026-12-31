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
    let next=game.step({speeds:{playerSpeed:9},move:{x:1,y:0}});near(distance(before,next.playerPosition),.18);
    before=next.playerPosition;next=game.step({speeds:{sneakSpeed:2},sneak:true,move:{x:1,y:0}});near(distance(before,next.playerPosition),.04);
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
    guard.advanceMotion(.02,new Set(),()=>undefined);near(distance(before,guard.snapshot().position),.2);
    guard.setSpeeds(DEFAULT_SPEEDS);const reset=guard.snapshot().position;
    guard.advanceMotion(.02,new Set(),()=>undefined);near(distance(reset,guard.snapshot().position),.1212);
  } finally {guard.dispose();}
});

test('speed tuning is validated, recorded and deterministic when replayed or extended',()=>{
  const game=new Game(createGuardController(),level,42,true);
  const tape:Recording={schemaVersion:1,engineVersion:'1.2',initialFreeMovement:true,scenario:scenarioFromLevel(level,'Speed test',42),inputs:[]};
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
    game.step(inputs[0]);near(game.snapshot().guards[0].detection.radius,.05);
    game.step(inputs[1]);near(game.snapshot().guards[0].detection.radius,.1);
    game.step(inputs[2]);near(game.snapshot().guards[0].detection.radius,1.1);
    const recording:Recording={schemaVersion:1,engineVersion:'1.2',initialFreeMovement:false,scenario:scenarioFromLevel(darkLevel),inputs};
    const parsed=parseRecording(JSON.parse(JSON.stringify(recording)));
    assert.deepEqual(replayAt(parsed,inputs.length),game.snapshot());
    assert.equal(extendRecording(parsed).inputs.at(-1)?.darknessDetectionSpeed,100);
    for(const invalid of [0,101,NaN,Infinity,'25'])assert.throws(()=>parseRecording({...recording,inputs:[{darknessDetectionSpeed:invalid}]}));
  }finally{game.dispose();}
});
