import test from 'node:test';
import assert from 'node:assert/strict';
import { levelFromScenario, parseScenario, scenarioFromLevel } from '../../src/scenarios/scenario.ts';
import { MAX_RECORDING_TICKS, parseRecording } from '../../src/replay/recording.ts';
import { ReplaySession, replayAt } from '../../src/replay/replay-session.ts';
import { createScenarioGame } from '../../src/scenarios/create-scenario-game.ts';
import { runExperiments } from '../../src/replay/experiments.ts';
import type { Recording } from '../../src/replay/recording.ts';
import type { GameInput } from '../../src/game/simulation/snapshot.ts';
import { PERSONALITY_LEVEL } from '../../src/scenarios/sandbox-levels.ts';

const DEFAULT_SCENARIO=scenarioFromLevel(PERSONALITY_LEVEL);
const tape=():Recording=>({schemaVersion:1,engineVersion:'0.9',scenario:structuredClone(DEFAULT_SCENARIO),inputs:[]});

test('default scenario round-trips authored rooms, fixtures, personalities, and deterministic initial state',()=>{
  const scenario=parseScenario(JSON.parse(JSON.stringify(scenarioFromLevel(PERSONALITY_LEVEL))));
  const level=levelFromScenario(scenario);
  assert.deepEqual(level.grid.walkable,PERSONALITY_LEVEL.grid.walkable);
  assert.deepEqual(level.fixtures,PERSONALITY_LEVEL.fixtures);
  assert.deepEqual(level.guards,PERSONALITY_LEVEL.guards);
  assert.deepEqual(level.searchAreas,PERSONALITY_LEVEL.searchAreas);
  const a=createScenarioGame(scenario),b=createScenarioGame(DEFAULT_SCENARIO);
  try{assert.deepEqual(a.snapshot(),b.snapshot());}finally{a.dispose();b.dispose();}
});

test('scenario import rejects invalid topology, actors, fixtures, seeds, and malformed rooms',()=>{
  const mutations:((s:Record<string,any>)=>void)[]=[
    s=>s.schemaVersion=2,s=>s.seed=-1,s=>s.rows=['.'],s=>s.rows[1]='?',
    s=>s.spawn=0,s=>s.guards=[],s=>s.guards[0].spawn=s.spawn,
    s=>s.guards[1].id=s.guards[0].id,s=>s.guards[0].facing={x:0,y:0},
    s=>s.guards[0].personality='unknown',s=>s.guards[0].patrol=[-1],
    s=>s.fixtures[0].radius=Infinity,s=>s.fixtures[1].id=s.fixtures[0].id,
    s=>s.searchAreas[0].cells=[],s=>s.searchAreas[0].name=s.searchAreas[1].name,
    s=>{s.rows[0]='.'+s.rows[0].slice(1);delete s.searchAreas;},
  ];
  for(const mutate of mutations){const s=structuredClone(DEFAULT_SCENARIO);mutate(s);assert.throws(()=>parseScenario(s));}
  assert.throws(()=>parseScenario(null));
});

test('custom-sized scenario works with one guard and automatically generated search coverage',()=>{
  const scenario=parseScenario({schemaVersion:1,name:'Small room',seed:12,rows:['#######','#.....#','#.....#','#.....#','#######'],spawn:8,exit:8,objective:26,guards:[{id:'C',name:'Guard C',spawn:12,facing:{x:1,y:0},patrol:[12,26],personality:'careless'}],fixtures:[{id:'door',name:'door',kind:'door',cell:17}]});
  const game=createScenarioGame(scenario);
  try{assert.equal(game.level.grid.width,7);assert.equal(game.snapshot().guards[0].id,'C');for(let i=0;i<20;i++)game.step();assert.ok(game.snapshot().belief.every(Number.isFinite));}finally{game.dispose();}
});

test('recorded inputs replay exactly through sight, radio, doors, theft and extraction; backward seeks reset all actors',()=>{
  const recording=tape(), game=createScenarioGame(recording.scenario),grid=game.level.grid;
  const snapshots=[game.snapshot()];
  try{
    let state=game.snapshot();
    for(let tick=0;tick<160&&state.status==='playing';tick++){
      let input:GameInput={deceptionEnabled:true,playerPrediction:true,soundThroughWalls:true,audibleSneaking:true,footstepRange:3,sneakRange:1,decoyRange:9,decoyDelay:0,gradualDetection:true,radioEnabled:true,sneak:false};
      if(tick>=2){
        const next=grid.nextStep(state.player,state.hasObjective?game.level.exit:game.level.objective);
        const door=state.fixtures.find(f=>f.kind==='door'&&f.cell===next&&!f.changed);
        if(door)input={...input,interact:door.id};
        else{const a=grid.point(state.player),b=grid.point(next);input={...input,move:{x:b.x-a.x,y:b.y-a.y}};}
      }
      recording.inputs.push(input);state=game.step(input);snapshots.push(state);
    }
    assert.equal(state.status,'won');assert.equal(state.tick,63);
    const imported=parseRecording(JSON.parse(JSON.stringify(recording)));
    const replay=new ReplaySession(imported);
    try{for(const tick of [0,32,40,63,10,50,63,0])assert.deepEqual(replay.seek(tick),snapshots[tick]);}finally{replay.dispose();}
    assert.deepEqual(replayAt(imported,63),state);
    assert.equal(game.snapshot().tick,63);
  }finally{game.dispose();}
});

test('recording import bounds work and rejects unknown or malformed tick controls',()=>{
  for(const input of [{move:{x:2,y:0}},{move:null},{sneak:'yes'},{sneakRange:16},{footstepRange:0},{decoyDelay:13},{interact:'missing'},{decoy:-1},{hiddenPlayer:1}]) {
    const r=tape();r.inputs=[input as GameInput];assert.throws(()=>parseRecording(r));
  }
  const r=tape();r.inputs=Array.from({length:MAX_RECORDING_TICKS+1},()=>({}));assert.throws(()=>parseRecording(r));
  assert.throws(()=>parseRecording({...tape(),engineVersion:'0.8'}));
  assert.throws(()=>replayAt(tape(),1));
});

test('matched experiments are deterministic, preserve recordings, and support cancellation',async()=>{
  const recording=tape();recording.inputs=Array.from({length:18},()=>({playerPrediction:true,radioEnabled:true}));
  const original=structuredClone(recording), progress:number[]=[];
  const a=await runExperiments(recording,[42,43],undefined,done=>progress.push(done));
  const b=await runExperiments(recording,[42,43]);
  assert.deepEqual(a,b);assert.deepEqual(recording,original);assert.equal(a.length,4);assert.deepEqual(progress,[1,2,3,4]);
  assert.deepEqual([...new Set(a.map(r=>r.variant))],['recorded','prediction-off']);
  assert.ok(a.every(r=>r.status==='playing'&&r.ticks===18&&r.firstConfirmation===null));
  const controller=new AbortController();controller.abort();await assert.rejects(runExperiments(recording,[42],controller.signal),/cancelled/);
  await assert.rejects(runExperiments(recording,[NaN]),/seeds/);
});

test('replay preserves delayed devices, environmental changes, and mid-run sound/detection settings',()=>{
  const recording=tape();recording.scenario.spawn=recording.scenario.fixtures.find(f=>f.id==='west-switch')!.cell;
  const game=createScenarioGame(recording.scenario);
  try{
    recording.inputs=[{interact:'west-switch',decoy:game.level.grid.cell(5,12),decoyDelay:3,deceptionEnabled:true},
      {move:{x:1,y:0},sneak:true,audibleSneaking:true,sneakRange:0,radioEnabled:false},
      {move:{x:1,y:0},sneak:false,footstepRange:8,soundThroughWalls:true,gradualDetection:false},
      ...Array.from({length:8},()=>({deceptionEnabled:true,radioEnabled:true}))];
    let final=game.snapshot();for(const input of recording.inputs)final=game.step(input);
    assert.equal(final.decoyDevices[0].spent,true);
    assert.equal(final.fixtures.find(f=>f.id==='west-light')?.changed,true);
    assert.deepEqual(replayAt(parseRecording(JSON.parse(JSON.stringify(recording))),recording.inputs.length),final);
  }finally{game.dispose();}
});
