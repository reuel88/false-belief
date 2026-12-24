import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../../src/game/simulation/game.ts';
import { GuardAgent } from '../../src/game/ai/guard-agent.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import { Grid } from '../../src/game/world/grid.ts';
import { PERSONALITY_LEVEL } from '../../src/scenarios/sandbox-levels.ts';
import type { Observation } from '../../src/game/ai/perception.ts';

const grid=new Grid(['#############','#...#.......#','#...#.......#','#...........#','#############']);
const at=(x:number,y=3)=>grid.cell(x,y);
const level={grid,spawn:at(1),exit:at(1),objective:at(11,1),guardSpawn:at(8,2),guardFacing:{x:1,y:0},patrol:[at(8,2)]};
const empty:Observation={seen:null,heard:null,visible:new Set(),evidence:[]};
const make=()=>new GuardAgent(createGuardController(),level,42,'A','A');
const sound=(tick:number):Observation=>({...empty,heard:{source:at(3),kind:'decoy',eventId:`sound:${tick}`},evidence:[{type:'sound',id:`heard:${tick}`,eventId:`sound:${tick}`,tick,source:at(3),category:'clang',sensor:'guard-hearing'}]});

test('timed distraction consumes inventory at placement but produces evidence and a wave only when it fires',()=>{
  const game=new Game(createGuardController(),level);
  try {
    let state=game.step({decoy:at(3),decoyDelay:3,deceptionEnabled:true,soundThroughWalls:true});
    assert.equal(state.decoys,2);assert.equal(state.lastNoise,null);assert.equal(state.decoyRipples.length,0);
    assert.deepEqual(state.decoyDevices,[{id:'decoy-1',cell:at(3),triggerAt:4,spent:false}]);
    assert.equal(state.deception.leads.length,0);assert.equal(state.deception.discoveredDecoys,0);
    assert.deepEqual(game.snapshot().decoyDevices,state.decoyDevices); // Reading / pausing cannot advance timers.
    game.step({deceptionEnabled:true});game.step({deceptionEnabled:true});
    state=game.step({deceptionEnabled:true,soundThroughWalls:true,decoyRange:9});
    assert.equal(state.decoyDevices[0].spent,true);assert.equal(state.lastNoise?.cell,at(3));
    assert.equal(state.decoyRipples[0].range,9);assert.equal(state.deception.leads.length,1);
    assert.equal(state.deception.discoveredDecoys,0);assert.match(state.lastObservation,/Heard clang/);
    assert.notEqual(state.lastNoise?.cell,state.player);
    const events=state.log.filter(e=>e.text.includes('Distraction sounded')).length;
    state=game.step({deceptionEnabled:true});assert.equal(state.log.filter(e=>e.text.includes('Distraction sounded')).length,events);
  } finally {game.dispose();}
});

test('simultaneous timers render independent waves and invalid throws do not place devices',()=>{
  const game=new Game(createGuardController(),level);
  try {
    game.step({decoy:at(2),decoyDelay:2});
    game.step({decoy:at(3),decoyDelay:1});
    const state=game.step();assert.equal(state.decoyRipples.length,2);
    assert.equal(new Set(state.decoyRipples.map(r=>r.id)).size,2);
    assert.equal(state.decoyDevices.filter(d=>d.spent).length,2);
    const rejected=game.step({decoy:grid.cell(0,0),decoyDelay:5});
    assert.equal(rejected.decoys,1);assert.equal(rejected.decoyDevices.length,2);
  } finally {game.dispose();}
});

test('a guard that found a device is less distracted by a later clang than an uninformed guard',()=>{
  const informed=make(),uninformed=make();
  try {
    informed.step({...empty,evidence:[{type:'environment',kind:'spent-decoy',id:'environment:old-device',soundId:'sound:old-device',name:'spent device',cell:at(9,2),tick:1,sensor:'guard-vision'}]},1,undefined,false,undefined,false,true);
    uninformed.step(empty,1,undefined,false,undefined,false,true);
    assert.deepEqual(informed.snapshot().belief,uninformed.snapshot().belief);
    informed.step(sound(2),2,undefined,false,undefined,false,true);uninformed.step(sound(2),2,undefined,false,undefined,false,true);
    assert.ok(informed.snapshot().belief[at(3)]<uninformed.snapshot().belief[at(3)]);
    assert.equal(informed.snapshot().deception.clangCredibility,.3);
    assert.equal(uninformed.snapshot().deception.discoveredDecoys,0);
    assert.equal(informed.snapshot().intrusionConfirmed,false);
  } finally {informed.dispose();uninformed.dispose();}
});

test('nearby environmental evidence makes a sound more persuasive without confirming an intruder',()=>{
  const combined=make(),noiseOnly=make();
  try {
    const heard=sound(1);
    combined.step({...heard,evidence:[...heard.evidence,{type:'environment',kind:'moved-object',id:'environment:case:1',name:'case',cell:at(2),tick:1,sensor:'guard-vision'}]},1,undefined,false,undefined,false,true);
    noiseOnly.step(heard,1,undefined,false,undefined,false,true);
    assert.equal(combined.snapshot().deception.leads[0].status,'supported');
    assert.ok(combined.snapshot().presence>noiseOnly.snapshot().presence);
    assert.ok(combined.snapshot().belief[at(3)]>noiseOnly.snapshot().belief[at(3)]);
    assert.equal(combined.snapshot().intrusionConfirmed,false);
  } finally {combined.dispose();noiseOnly.dispose();}
});

test('direct sight wins over a conflicting distraction and never clears permanent alertness',()=>{
  const guard=make();
  try {
    guard.step({...empty,seen:at(10,2),heard:sound(1).heard,evidence:[{type:'sight',cell:at(10,2),id:'1:vision',tick:1,sensor:'guard-vision'}]},1,undefined,false,undefined,false,true);
    let state=guard.snapshot();assert.equal(state.mode,'chase');assert.equal(state.target,at(10,2));
    assert.equal(state.belief[at(10,2)],1);assert.equal(state.deception.leads[0].status,'diversion');
    guard.step(empty,2,undefined,false,undefined,false,false);state=guard.snapshot();
    assert.equal(state.intrusionConfirmed,true);assert.equal(state.deception.enabled,false);assert.equal(state.deception.leads.length,0);
  } finally {guard.dispose();}
});

test('a spent-device radio report does not inject location mass or a sighting',()=>{
  const guard=make(),control=make();
  try {
    guard.step(empty,4,{reports:[{id:'environment:device',sourceId:'B',kind:'suspicion',observedAt:1,deliverAt:4,reliability:.9,historical:true,nonSpatial:true,cells:[at(3)]}],claims:[]},false,undefined,false,true);
    control.step(empty,4,undefined,false,undefined,false,true);
    const state=guard.snapshot();assert.deepEqual(state.belief,control.snapshot().belief);
    assert.equal(state.lastConfirmed,null);assert.equal(state.deception.discoveredDecoys,0);
    assert.ok(Math.abs(state.belief.reduce((a,b)=>a+b,0)-1)<1e-9);
  } finally {guard.dispose();control.dispose();}
});

test('device discoveries do not depend on guard iteration order',()=>{
  const a=new Game([createGuardController(),createGuardController()],PERSONALITY_LEVEL);
  const b=new Game([createGuardController(),createGuardController()],{...PERSONALITY_LEVEL,guards:[...PERSONALITY_LEVEL.guards!].reverse()});
  try {
    for(let tick=0;tick<70;tick++){
      const input={deceptionEnabled:true,playerPrediction:true,soundThroughWalls:true,decoy:tick===0?PERSONALITY_LEVEL.grid.cell(3,13):undefined,decoyDelay:6};
      const first=a.step(input),second=b.step(input);
      assert.deepEqual(first.decoyDevices,second.decoyDevices);assert.deepEqual(first.fixtures,second.fixtures);
      for(const guard of first.guards)assert.deepEqual(guard,second.guards.find(g=>g.id===guard.id));
    }
  } finally {a.dispose();b.dispose();}
});


test('full extraction remains possible after a delayed decoy creates an observed false lead',()=>{
  const game=new Game([createGuardController(),createGuardController()],PERSONALITY_LEVEL);
  const grid=PERSONALITY_LEVEL.grid;let heard=false;
  try {
    let state=game.snapshot();
    for(let tick=0;tick<180&&state.status==='playing';tick++){
      let input:Parameters<Game['step']>[0]={deceptionEnabled:true,playerPrediction:true,soundThroughWalls:true,audibleSneaking:true};
      if(tick===49)input={...input,decoy:grid.cell(8,10),decoyDelay:3};
      if(tick>=46){
        const next=grid.nextStep(state.player,state.hasObjective?PERSONALITY_LEVEL.exit:PERSONALITY_LEVEL.objective);
        const door=state.fixtures.find(f=>f.kind==='door'&&f.cell===next&&!f.changed);
        if(door)input={...input,interact:door.id};
        else {const from=grid.point(state.player),to=grid.point(next);input={...input,move:{x:to.x-from.x,y:to.y-from.y}};}
      }
      state=game.step(input);heard ||= state.guards.some(g=>g.deception.leads.length>0);
      for(const guard of state.guards)assert.ok(Math.abs(guard.belief.reduce((a,b)=>a+b,0)-1)<1e-9);
    }
    assert.equal(state.status,'won');assert.equal(state.decoys,2);assert.equal(heard,true);
    assert.equal(state.decoyDevices[0].triggerAt,53);assert.equal(state.decoyDevices[0].spent,true);
  } finally {game.dispose();}
});
