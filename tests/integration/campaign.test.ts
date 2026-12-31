import { PERSONALITY_LEVEL } from '../../src/scenarios/sandbox-levels.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS } from '../../src/campaign/missions.ts';
import { RunTracker, challengeComplete, completeMission, emptyProgress, isUnlocked, parseProgress } from '../../src/campaign/progress.ts';
import type { RunSummary } from '../../src/campaign/progress.ts';
import { createScenarioGame } from '../../src/scenarios/create-scenario-game.ts';
import { parseRecording } from '../../src/replay/recording.ts';
import { replayAt } from '../../src/replay/replay-session.ts';
import type { Recording } from '../../src/replay/recording.ts';
import { parseScenario, levelFromScenario, scenarioFromLevel } from '../../src/scenarios/scenario.ts';
import type { GameInput } from '../../src/game/simulation/snapshot.ts';

const defaults:GameInput={deceptionEnabled:true,playerPrediction:true,soundThroughWalls:true,audibleSneaking:true,footstepRange:3,sneakRange:1,decoyRange:9,gradualDetection:true,radioEnabled:true};
function play(index:number,wait:number,sneak:boolean) {
  const mission=MISSIONS[index],game=createScenarioGame(mission.scenario),grid=game.level.grid;
  const tracker=new RunTracker(game.level.spawn),inputs:GameInput[]=[];
  let state=game.snapshot(),summary=tracker.observe(state);
  try {
    for(let tick=0;tick<220&&state.status==='playing';tick++) {
      let input:GameInput={...defaults,sneak};
      if(index===2&&tick===0)input={...input,interact:'entry-light'};
      if(index===1&&tick===wait+4)input={...input,decoy:grid.cell(5,7)};
      if(tick>=wait) {
        const next=grid.nextStep(state.player,state.hasObjective?game.level.exit:game.level.objective);
        const door=state.fixtures.find(f=>f.kind==='door'&&!f.changed&&(f.edgeId?grid.boundaries.find(e=>e.id===f.edgeId)===grid.edgeBetween(state.player,next):f.cell===next));
        if(door)input={...input,interact:door.id};
        else {const a=grid.point(state.player),b=grid.point(next);input={...input,move:{x:b.x-a.x,y:b.y-a.y}};}
      }
      inputs.push(input);state=game.step(input);summary=tracker.observe(state,input);
    }
    return {state,summary,inputs};
  }finally{game.dispose();}
}

test('campaign has four distinct valid missions with complete authored search areas',()=>{
  assert.equal(MISSIONS.length,4);assert.equal(new Set(MISSIONS.map(m=>m.id)).size,4);
  assert.equal(new Set(MISSIONS.map(m=>m.scenario.rows.join('\n'))).size,4);
  for(const mission of MISSIONS){
    const scenario=parseScenario(mission.scenario),level=levelFromScenario(scenario);
    assert.equal(level.searchAreas!.flatMap(a=>a.cells).length,level.grid.walkable.length);
    assert.ok(mission.briefing && mission.hint && mission.challengeLabel);
  }
});

const solutions=[{wait:14,sneak:true,ticks:46},{wait:48,sneak:true,ticks:120},{wait:50,sneak:false,ticks:97},{wait:2,sneak:false,ticks:63}];
for(let i=0;i<MISSIONS.length;i++)test(`${MISSIONS[i].title}: extract, earn its challenge, and replay the completed mission`,()=>{
  const {wait,sneak,ticks}=solutions[i],result=play(i,wait,sneak);
  assert.equal(result.state.status,'won');assert.equal(result.state.tick,ticks);assert.equal(result.state.hasObjective,true);
  assert.equal(challengeComplete(MISSIONS[i],result.summary),true);
  if(i===0)assert.equal(result.summary.sneakSteps,16);
  if(i===1){assert.equal(result.summary.decoysUsed,1);assert.equal(result.summary.distractionHeard,true);}
  if(i===2)assert.equal(result.summary.environmentDiscovered,true);
  if(i===3)assert.equal(result.summary.theftKnown,true);
  const recording:Recording={schemaVersion:2,engineVersion:'1.3',scenario:MISSIONS[i].scenario,inputs:result.inputs};
  assert.deepEqual(replayAt(parseRecording(JSON.parse(JSON.stringify(recording))),result.inputs.length),result.state);
});

test('quiet entry gives waiting and sneaking a concrete benefit over walking the same route',()=>{
  assert.equal(play(0,0,false).state.status,'caught');
  assert.equal(play(0,14,false).state.status,'caught');
  const quiet=play(0,14,true);assert.equal(quiet.state.status,'won');assert.equal(quiet.summary.confirmed,false);
});

const win=(ticks:number,extra:Partial<RunSummary>={}):RunSummary=>({ticks,outcome:'won',confirmed:false,theftKnown:false,decoysUsed:0,sneakSteps:0,distractionHeard:false,environmentDiscovered:false,...extra});
test('only successful unlocked missions advance progress; challenges are optional and best results persist',()=>{
  let progress=emptyProgress();
  assert.equal(isUnlocked(progress,0),true);assert.equal(isUnlocked(progress,1),false);
  assert.deepEqual(completeMission(progress,MISSIONS[1],win(10)),progress);
  assert.deepEqual(completeMission(progress,MISSIONS[0],win(10,{outcome:'caught'})),progress);
  assert.deepEqual(completeMission(progress,MISSIONS[0],win(10,{outcome:'playing'})),progress);
  progress=completeMission(progress,MISSIONS[0],win(80,{confirmed:true}));
  assert.equal(isUnlocked(progress,1),true);assert.equal(progress.completed[MISSIONS[0].id].challenge,false);
  progress=completeMission(progress,MISSIONS[0],win(90));
  assert.deepEqual(progress.completed[MISSIONS[0].id],{bestTicks:80,challenge:true});
  progress=completeMission(progress,MISSIONS[0],win(40,{confirmed:true}));
  assert.deepEqual(progress.completed[MISSIONS[0].id],{bestTicks:40,challenge:true});
  for(let i=1;i<MISSIONS.length;i++)progress=completeMission(progress,MISSIONS[i],win(100));
  assert.equal(Object.keys(progress.completed).length,4);
  assert.deepEqual(parseProgress(JSON.stringify(progress)),progress);
  assert.equal(isUnlocked(progress,4),false);
});

test('corrupt or outdated stored progress safely resets; invalid entries are ignored',()=>{
  for(const raw of [null,'','not json','null','[]','{"version":2,"completed":{}}'])assert.deepEqual(parseProgress(raw),emptyProgress());
  const progress=parseProgress(JSON.stringify({version:1,completed:{'quiet-entry':{bestTicks:46,challenge:true},'false-alarm':{bestTicks:-1,challenge:true},unknown:{bestTicks:1,challenge:true}}}));
  assert.deepEqual(progress.completed,{'quiet-entry':{bestTicks:46,challenge:true}});
});

test('optional challenges need legitimate evidence and a successful extraction',()=>{
  assert.equal(challengeComplete(MISSIONS[1],win(10,{decoysUsed:1})),false);
  assert.equal(challengeComplete(MISSIONS[1],win(10,{distractionHeard:true})),true);
  assert.equal(challengeComplete(MISSIONS[2],win(10,{environmentDiscovered:true,outcome:'caught'})),false);
  assert.equal(challengeComplete(MISSIONS[3],win(10,{confirmed:true})),false);
  assert.equal(challengeComplete(MISSIONS[3],win(10,{theftKnown:true})),true);
});

test('1.0 retains compatibility with 0.9 recordings without changing simulation results',()=>{
  const recording:Recording={schemaVersion:1,engineVersion:'0.9',scenario:scenarioFromLevel(PERSONALITY_LEVEL),inputs:Array.from({length:12},()=>defaults)};
  assert.deepEqual(replayAt(parseRecording(recording),12),replayAt(parseRecording({...recording,engineVersion:'1.0'}),12));
});
