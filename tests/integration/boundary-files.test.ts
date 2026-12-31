import { PERSONALITY_LEVEL } from '../../src/scenarios/sandbox-levels.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEdgeTestLevel } from '../../src/scenarios/edge-test-level.ts';
import { scenarioFromLevel,parseScenario,levelFromScenario } from '../../src/scenarios/scenario.ts';
import { parseRecording } from '../../src/replay/recording.ts';
import type { Recording } from '../../src/replay/recording.ts';
import { ReplaySession } from '../../src/replay/replay-session.ts';
import { createScenarioGame } from '../../src/scenarios/create-scenario-game.ts';

test('version 2 scenario round trip preserves all boundaries and door identity',()=>{
 const s=scenarioFromLevel(createEdgeTestLevel());const decoded=parseScenario(JSON.parse(JSON.stringify(s)));
 assert.equal(decoded.schemaVersion,2);assert.deepEqual(levelFromScenario(decoded).grid.boundaries,createEdgeTestLevel().grid.boundaries);
 assert.equal(parseScenario(scenarioFromLevel(PERSONALITY_LEVEL)).schemaVersion,1);
 assert.throws(()=>parseScenario({...s,schemaVersion:1}));
 assert.throws(()=>parseScenario({...s,fixtures:s.fixtures.filter(f=>f.kind!=='door')}));
});
test('boundary recordings export, import and rewind deterministic door changes',()=>{
 const scenario=scenarioFromLevel(createEdgeTestLevel());scenario.spawn=scenario.rows[0].length*3+5;
 const game=createScenarioGame(scenario,true);const tape:Recording={schemaVersion:2,engineVersion:'1.3',initialFreeMovement:true,scenario,inputs:[]};
 try{
 for(let i=0;i<24;i++){const input=i===0?{interact:'door',freeMovement:true}:{freeMovement:true};tape.inputs.push(input);game.step(input);}
 const replay=new ReplaySession(parseRecording(JSON.parse(JSON.stringify(tape))));
 try{assert.deepEqual(replay.seek(24).fixtures,game.snapshot().fixtures);assert.equal(replay.seek(0).fixtures.find(f=>f.id==='door')!.changed,false);assert.deepEqual(replay.seek(24).fixtures,game.snapshot().fixtures);}finally{replay.dispose();}
 assert.throws(()=>parseRecording({...tape,schemaVersion:1}));
 }finally{game.dispose();}
});
