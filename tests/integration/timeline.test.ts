import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SCENARIO } from '../../src/scenarios/scenario.ts';
import { ReplaySession, replayAt } from '../../src/replay/replay-session.ts';
import { parseRecording } from '../../src/replay/recording.ts';
import { createScenarioGame } from '../../src/scenarios/create-scenario-game.ts';
import type { Recording } from '../../src/replay/recording.ts';
import { forkRecording, extendRecording, frameScenario, framePatch } from '../../src/replay/timeline.ts';
const tape=():Recording=>({schemaVersion:2,engineVersion:'1.0',scenario:structuredClone(DEFAULT_SCENARIO),inputs:Array.from({length:30},()=>({gradualDetection:true}))});

test('editing a frame preserves past history, the source tape, and guard memories',()=>{
  const original=tape(),before=structuredClone(original),old=replayAt(original,5);
  const edited=forkRecording(original,5,{guards:[{id:'A',facing:{x:0,y:1},cell:original.scenario.guards[0].spawn}]},'Turn guard');
  assert.deepEqual(replayAt(edited,4),replayAt(original,4));
  const state=replayAt(edited,5);assert.equal(state.tick,5);
  assert.deepEqual(state.guards[0].facing,{x:0,y:1});
  assert.deepEqual(state.guards[0].belief,old.guards[0].belief);
  assert.equal(state.guards[0].presence,old.guards[0].presence);
  assert.equal(state.guards[0].intrusionConfirmed,old.guards[0].intrusionConfirmed);
  assert.equal(state.radioPending,old.radioPending);assert.equal(state.decoys,old.decoys);
  assert.deepEqual(original,before);
});

test('seek backward and forward applies each marker once and round trips exported takes',()=>{
  const original=tape();
  const edited=forkRecording(original,5,{player:original.scenario.exit},'Move player');
  const restored=parseRecording(JSON.parse(JSON.stringify(edited))),replay=new ReplaySession(restored);
  try{
    const end=replay.seek(20);replay.seek(2);assert.deepEqual(replay.seek(20),end);
    const first=replay.seek(5);assert.deepEqual(replay.seek(5),first);
    assert.equal(first.log.filter(e=>e.text.includes('Timeline edit applied')).length,1);
  }finally{replay.dispose();}
});

test('editing earlier removes future edits but keeps future player commands for resimulation',()=>{
  const first=forkRecording(tape(),10,{guards:[{id:'A',facing:{x:0,y:1}}]},'Later');
  const earlier=forkRecording(first,3,{guards:[{id:'A',facing:{x:-1,y:0}}]},'Earlier');
  assert.deepEqual(earlier.edits?.map(e=>e.tick),[3]);assert.deepEqual(earlier.inputs,first.inputs);assert.equal(first.edits?.[0].tick,10);
  const sameTick=forkRecording(earlier,3,{exit:earlier.scenario.exit},'Second');
  assert.equal(sameTick.edits?.length,2);
});

test('frame projection and patch update only selected fields, including patrol facing and waits',()=>{
  const original=tape(),replay=new ReplaySession(original);
  try{
    const state=replay.seek(8),view=frameScenario(original.scenario,replay.level,state);
    assert.equal(view.guards[0].spawn,state.guards[0].guard);assert.equal(view.spawn,state.player);
    const changed=structuredClone(view);
    changed.guards[0]={...changed.guards[0],patrol:[view.guards[0].spawn],patrolSettings:[{behavior:'face',facing:{x:-1,y:0},waitTicks:9}]};
    const patch=framePatch(view,changed);assert.deepEqual(Object.keys(patch),['guards']);assert.equal(patch.guards?.[0].cell,undefined);
    const edited=forkRecording(original,8,patch,'Patrol');const branch=new ReplaySession(edited);
    try{const next=branch.seek(8);assert.deepEqual(next.guards[0].patrol,changed.guards[0].patrol);assert.deepEqual(branch.level.guards![0].patrolSettings,changed.guards[0].patrolSettings);}finally{branch.dispose();}
  }finally{replay.dispose();}
});

test('extending playback does not repeat movement, throws or interactions',()=>{
  const original=tape();original.inputs=[{move:{x:1,y:0},decoy:original.scenario.objective,interact:original.scenario.fixtures[0].id,sneak:true,footstepRange:3}];
  const next=extendRecording(original);assert.deepEqual(next.inputs[1],{sneak:true,footstepRange:3});assert.equal(original.inputs.length,1);
  assert.throws(()=>extendRecording({...original,inputs:Array.from({length:1000},()=>({}))}));
});

test('invalid timeline edits and malformed markers are rejected',()=>{
  const original=tape();
  for(const patch of [{player:-1},{guards:[{id:'missing',cell:original.scenario.spawn}]},{guards:[{id:'A',facing:{x:3,y:0}}]},{guards:[{id:'A',patrol:[]}]},{fixtures:[{id:'missing',position:original.scenario.spawn}]},{unexpected:1}])assert.throws(()=>parseRecording({...original,engineVersion:'1.1',edits:[{tick:2,label:'Bad',patch}]}));
  for(const tick of [-1,1.5,31])assert.throws(()=>forkRecording(original,tick,{},'Bad'));
  assert.throws(()=>parseRecording({...original,edits:[{tick:2,label:'Wrong version',patch:{}}]}));
});

test('editing preserves changed environmental state rather than resetting doors and lights',()=>{
  const original=tape(),fixture=original.scenario.fixtures.find(f=>f.kind==='light')!;
  const game=createScenarioGame(original.scenario);
  try{
    const control=original.scenario.fixtures.find(f=>f.kind==='switch'&&f.lightIds.includes(fixture.id))??fixture;
    game.applyTimelineEdit({player:control.cell});game.step({interact:control.id});
    const before=game.snapshot(),light=before.fixtures.find(f=>f.id===fixture.id)!;assert.equal(light.changed,true);
    game.applyTimelineEdit({guards:[{id:'A',facing:{x:0,y:1}}]});
    const after=game.snapshot();assert.equal(after.tick,before.tick);assert.deepEqual(after.fixtures,before.fixtures);
  }finally{game.dispose();}
});

test('extending a replay preserves live state and matches a full deterministic rebuild',()=>{
  const original={...tape(),inputs:tape().inputs.slice(0,4)},replay=new ReplaySession(original);
  try{
    replay.seek(4);const extended=extendRecording(original);assert.equal(replay.extend(extended),true);
    assert.deepEqual(replay.seek(5),replayAt(extended,5));
    const fork=forkRecording(extended,2,{player:extended.scenario.spawn},'Earlier');assert.equal(replay.extend(extendRecording(fork)),false);
  }finally{replay.dispose();}
});

test('tick-zero edits appear immediately and terminal frames can start a continuing take',()=>{
  const original=tape(),edited=forkRecording(original,0,{guards:[{id:'A',facing:{x:0,y:1}}]},'Initial rotation');
  assert.deepEqual(replayAt(edited,0).guards[0].facing,{x:0,y:1});
  const game=createScenarioGame(original.scenario);
  try{
    game.applyTimelineEdit({player:game.snapshot().guards[0].guard});game.step({});assert.equal(game.snapshot().status,'caught');
    const tick=game.snapshot().tick;game.applyTimelineEdit({player:original.scenario.spawn});assert.equal(game.snapshot().status,'playing');
    assert.equal(game.snapshot().tick,tick);assert.equal(game.step({}).tick,tick+1);
  }finally{game.dispose();}
});
