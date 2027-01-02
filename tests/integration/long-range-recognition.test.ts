import test from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../../src/game/world/grid.ts';
import { perceive, seededRandom } from '../../src/game/ai/perception.ts';
import { VisualDetection } from '../../src/game/ai/visual-detection.ts';
import { Game } from '../../src/game/simulation/game.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import { scenarioFromLevel } from '../../src/scenarios/scenario.ts';
import { parseRecording } from '../../src/replay/recording.ts';
import { replayAt } from '../../src/replay/replay-session.ts';
const grid=new Grid(Array.from({length:9},(_,y)=>y===0||y===8?'################':'#..............#'));
const at=(x:number,y:number)=>grid.cell(x,y);
const observe=(player:number,enabled=true,brightness=1,blocked=new Set<number>())=>perceive(grid,at(2,4),{x:1,y:0},player,[],seededRandom(42),1,undefined,new Set(),blocked,false,undefined,{enabled,brightness});

test('narrow extension requires brightness, facing, range and unobstructed sight',()=>{
  assert.equal(observe(at(10,4)).instantRecognition,true);
  assert.equal(observe(at(10,4),false).seen,null);
  assert.equal(observe(at(10,4),true,.19).seen,null);
  assert.equal(observe(at(10,4),true,.2).instantRecognition,true);
  assert.equal(observe(at(10,7)).seen,null);
  assert.equal(observe(at(13,4)).seen,null);
  assert.equal(observe(at(1,4)).seen,null);
  assert.equal(observe(at(10,4),true,1,new Set([at(6,4)])).seen,null);
  const near=observe(at(4,5));
  assert.equal(near.seen,at(4,5));assert.equal(near.instantRecognition,true);
  assert.equal(new VisualDetection().update(grid,at(2,4),observe(at(10,4)),1,true).seen,at(10,4));
  assert.equal(new VisualDetection().update(grid,at(2,4),near,1,true).seen,at(4,5));
});

test('recognition toggle applies live, preserves confirmation and replays',()=>{
  const level={grid,spawn:at(10,4),exit:at(14,7),objective:at(14,1),guardSpawn:at(2,4),guardFacing:{x:1,y:0},patrol:[at(5,4)],fixtures:[{id:'lamp',name:'Lamp',kind:'light' as const,cell:at(10,4),radius:2}]};
  const game=new Game(createGuardController(),level,42);
  const inputs=[{longRangeRecognition:false},{longRangeRecognition:true},{longRangeRecognition:false}];
  try {
    assert.equal(game.step(inputs[0]).intrusionConfirmed,false);
    assert.equal(game.step(inputs[1]).intrusionConfirmed,true);
    const end=game.step(inputs[2]);assert.equal(end.intrusionConfirmed,true);assert.equal(end.longRangeRecognition,false);
    const recording=parseRecording({schemaVersion:1,engineVersion:'1.3',scenario:scenarioFromLevel(level),inputs});
    assert.deepEqual(replayAt(recording,3),end);
    assert.throws(()=>parseRecording({...recording,inputs:[{longRangeRecognition:1}]}));
  }finally{game.dispose();}
});


test('exposed players instantly identify in the normal cone without enabling the extension',()=>{
  for(const positions of [undefined,{guard:{x:2.5,y:4.5},player:{x:4.5,y:5.5}}]) {
    const exposed=perceive(grid,at(2,4),{x:1,y:0},at(4,5),[],seededRandom(42),1,undefined,new Set(),new Set(),false,positions,{enabled:false,brightness:.2});
    assert.equal(exposed.instantRecognition,true);
    assert.equal(new VisualDetection().update(grid,at(2,4),exposed,1,true).seen,at(4,5));
    const shadow=perceive(grid,at(2,4),{x:1,y:0},at(4,5),[],seededRandom(42),1,undefined,new Set(),new Set(),false,positions,{enabled:true,brightness:.199});
    assert.equal(shadow.instantRecognition,undefined);
    assert.equal(new VisualDetection().update(grid,at(2,4),shadow,1,true,false,.199).seen,null);
  }
});

test('free-moving exposed player is identified between AI ticks in the narrow cone',()=>{
 const level={grid,spawn:at(10,4),exit:at(14,7),objective:at(14,1),guardSpawn:at(2,4),guardFacing:{x:1,y:0},patrol:[at(2,4)],fixtures:[{id:'lamp',name:'Lamp',kind:'light' as const,cell:at(10,4),radius:2}]};
 const game=new Game(createGuardController(),level,42,true);
 try{
  assert.equal(game.snapshot().intrusionConfirmed,false);
  const state=game.step({freeMovement:true,longRangeRecognition:true});
  assert.equal(state.tick,0);assert.equal(state.intrusionConfirmed,true);assert.equal(state.mode,'chase');
  const recording=parseRecording({schemaVersion:1,engineVersion:'1.3',initialFreeMovement:true,scenario:scenarioFromLevel(level),inputs:[{freeMovement:true,longRangeRecognition:true}]});
  assert.deepEqual(replayAt(recording,1),state);
 }finally{game.dispose();}
 const off=new Game(createGuardController(),level,42,true);
 try{assert.equal(off.step({freeMovement:true,longRangeRecognition:false}).intrusionConfirmed,false);}finally{off.dispose();}
});
