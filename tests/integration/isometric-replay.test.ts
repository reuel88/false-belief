import test from 'node:test';
import assert from 'node:assert/strict';
import { movementForView } from '../../src/rendering/isometric-projection.ts';
import { DEFAULT_SCENARIO } from '../../src/scenarios/scenario.ts';
import { createScenarioGame } from '../../src/scenarios/create-scenario-game.ts';
import { parseRecording } from '../../src/replay/recording.ts';
import type { Recording } from '../../src/replay/recording.ts';
import { ReplaySession } from '../../src/replay/replay-session.ts';

function tape(): Recording { return {schemaVersion:1,engineVersion:'1.3',initialFreeMovement:true,scenario:DEFAULT_SCENARIO,inputs:[]}; }

test('isometric screen inputs survive export, import and backward replay seeking', () => {
  const recording=tape(),game=createScenarioGame(recording.scenario,true);
  try {
    const positions=[game.snapshot().playerPosition];
    for(let i=0;i<50;i++) {
      const input={freeMovement:true,move:movementForView(i<25?{x:1,y:-1}:{x:0,y:1},'isometric',true),radioEnabled:false};
      recording.inputs.push(input);positions.push(game.step(input).playerPosition);
    }
    const replay=new ReplaySession(parseRecording(JSON.parse(JSON.stringify(recording))));
    try {
      for(const frame of [25,50,10,0,50])assert.deepEqual(replay.seek(frame).playerPosition,positions[frame]);
      assert.equal(replay.seek(50).elapsedMs,game.snapshot().elapsedMs);
    }finally{replay.dispose();}
  }finally{game.dispose();}
});

test('fractional movement requires free mode and rejects non-finite or out-of-bounds components', () => {
  const r=tape();
  assert.doesNotThrow(()=>parseRecording({...r,inputs:[{move:{x:.5,y:-.8}}]}));
  for(const move of [{x:NaN,y:0},{x:Infinity,y:0},{x:1.01,y:0},{x:'0.5',y:0}])assert.throws(()=>parseRecording({...r,inputs:[{move}]}));
  assert.throws(()=>parseRecording({...r,inputs:[{freeMovement:false,move:{x:.5,y:0}}]}));
  assert.throws(()=>parseRecording({...r,engineVersion:'1.1',initialFreeMovement:undefined,inputs:[{move:{x:.5,y:0}}]}));
  assert.doesNotThrow(()=>parseRecording({...r,inputs:[{freeMovement:false,move:{x:0,y:1}}]}));
});
