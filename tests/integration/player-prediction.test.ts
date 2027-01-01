import test from 'node:test';
import assert from 'node:assert/strict';
import { GuardAgent } from '../../src/game/ai/guard-agent.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import { Game } from '../../src/game/simulation/game.ts';
import { Grid } from '../../src/game/world/grid.ts';
import { PERSONALITY_LEVEL } from '../../src/scenarios/sandbox-levels.ts';
import type { Observation } from '../../src/game/ai/perception.ts';

const grid=new Grid(['#########','#.......#','#.......#','#.......#','#########']);
const at=(x:number,y=2)=>grid.cell(x,y);
const level={grid,spawn:at(1,3),exit:at(1),objective:at(7),guardSpawn:at(1,1),guardFacing:{x:1,y:0},patrol:[at(1,1)]};
const empty:Observation={seen:null,heard:null,visible:new Set(),evidence:[]};
const seen=(cell:number,tick:number):Observation=>({...empty,seen:cell,evidence:[{type:'sight',cell,tick,id:`${tick}:vision`,sensor:'guard-vision'}]});
const agent=()=>new GuardAgent(createGuardController(),level,42,'A','A');

test('learned movement changes lost-sight beliefs while direct sight stays exact',()=>{
  const learned=agent(),baseline=agent();
  try {
    for(let tick=1;tick<=3;tick++){
      const observation=seen(at(tick+2),tick);
      learned.step(observation,tick,undefined,false,undefined,true);
      baseline.step(observation,tick);
      assert.deepEqual(learned.snapshot().belief,baseline.snapshot().belief);
      assert.equal(learned.snapshot().mode,'chase');
    }
    learned.step(empty,4,undefined,false,undefined,true);baseline.step(empty,4);
    const a=learned.snapshot(),b=baseline.snapshot();
    assert.ok(a.belief[at(6)]>b.belief[at(6)]);
    assert.equal(a.prediction.observedTransitions,2);
    assert.equal(a.intrusionConfirmed,true);assert.notEqual(a.mode,'patrol');
    assert.notEqual(a.lastConfirmed,null);
    for(let tick=5;tick<=17;tick++){
      learned.step(empty,tick,undefined,false,undefined,true);baseline.step(empty,tick);
    }
    assert.equal(learned.snapshot().investigationTrail?.origin,a.lastConfirmed);
    assert.equal(baseline.snapshot().investigationTrail?.origin,b.lastConfirmed);
  } finally {learned.dispose();baseline.dispose();}
});

test('learning is per guard and sound reports do not create movement samples',()=>{
  const a=agent(),b=agent();
  try {
    a.step(seen(at(3),1),1,undefined,false,undefined,true);
    a.step(seen(at(4),2),2,undefined,false,undefined,true);
    b.step(empty,3,{reports:[{id:'report',sourceId:'B',observedAt:1,deliverAt:3,reliability:.9,kind:'sight',cells:[at(3)]}],claims:[]},false,undefined,true);
    assert.equal(a.snapshot().prediction.observedTransitions,1);
    assert.equal(b.snapshot().prediction.observedTransitions,0);
    assert.equal(b.snapshot().prediction.lastSeenTick,null);
    assert.equal(b.snapshot().intrusionConfirmed,true);
  } finally {a.dispose();b.dispose();}
});

test('only known theft changes escape predictions, including accepted trusted reports',()=>{
  const a=agent(),b=agent();
  try {
    a.step({...empty,evidence:[{type:'theft',cell:level.objective,tick:1,id:'objective:missing',sensor:'guard-vision'}]},1,undefined,false,undefined,true);
    b.step(empty,1,undefined,false,undefined,true);
    assert.ok(a.snapshot().prediction.intentions.escape>b.snapshot().prediction.intentions.escape);
    assert.equal(b.snapshot().prediction.theftKnown,false);
    b.step(empty,4,{reports:[{id:'objective:missing',sourceId:'B',observedAt:1,deliverAt:4,reliability:.9,kind:'theft',cells:[level.objective]}],claims:[]},false,undefined,true);
    assert.equal(b.snapshot().prediction.theftKnown,true);
    assert.equal(b.snapshot().prediction.observedTransitions,0);
  } finally {a.dispose();b.dispose();}
});

test('identical observations yield identical predictions despite different hidden player positions',()=>{
  const hidden=new Grid(['#########','#...#...#','#...#...#','#########']);
  const mission={grid:hidden,spawn:hidden.cell(5,1),exit:hidden.cell(7,2),objective:hidden.cell(7,1),guardSpawn:hidden.cell(1,1),guardFacing:{x:1,y:0},patrol:[hidden.cell(2,1)]};
  const a=new Game(createGuardController(),mission),b=new Game(createGuardController(),{...mission,spawn:hidden.cell(6,2)});
  try {
    for(let tick=0;tick<40;tick++){
      const first=a.step({playerPrediction:true}),second=b.step({playerPrediction:true});
      assert.deepEqual(first.guards,second.guards);
    }
  } finally {a.dispose();b.dispose();}
});

test('prediction-enabled default guards remain deterministic and independent of update order',()=>{
  const a=new Game([createGuardController(),createGuardController()],PERSONALITY_LEVEL);
  const b=new Game([createGuardController(),createGuardController()],{...PERSONALITY_LEVEL,guards:[...PERSONALITY_LEVEL.guards!].reverse()});
  try {
    for(let tick=0;tick<100;tick++){
      const input={playerPrediction:true,soundThroughWalls:true,decoy:tick===0?PERSONALITY_LEVEL.grid.cell(3,13):undefined};
      const state=a.step(input),other=b.step(input);
      assert.deepEqual(state.fixtures,other.fixtures);
      for(const guard of state.guards)assert.deepEqual(guard,other.guards.find(g=>g.id===guard.id));
    }
  } finally {a.dispose();b.dispose();}
});


test('unseen collection does not tell guards to predict escape',()=>{
  const hidden=new Grid(['#########','#...#...#','#...#...#','#########']);
  const mission={grid:hidden,spawn:hidden.cell(7,1),exit:hidden.cell(5,2),objective:hidden.cell(7,1),guardSpawn:hidden.cell(1,1),guardFacing:{x:1,y:0},patrol:[hidden.cell(2,1)]};
  const a=new Game(createGuardController(),mission),b=new Game(createGuardController(),{...mission,spawn:hidden.cell(6,2)});
  try {
    const first=a.step({playerPrediction:true}),second=b.step({playerPrediction:true});
    assert.equal(first.hasObjective,true);assert.equal(second.hasObjective,false);
    assert.deepEqual(first.guards,second.guards);
    assert.equal(first.prediction.theftKnown,false);
  } finally {a.dispose();b.dispose();}
});

test('disabling prediction forgets samples, preserves confirmation, and uses the old transition next tick',()=>{
  const guard=agent();
  try {
    guard.step(seen(at(3),1),1,undefined,false,undefined,true);
    guard.step(seen(at(4),2),2,undefined,false,undefined,true);
    guard.step(empty,3,undefined,false,undefined,false);
    const state=guard.snapshot();
    assert.equal(state.prediction.enabled,false);assert.equal(state.prediction.observedTransitions,0);
    assert.equal(state.intrusionConfirmed,true);assert.equal(state.lastConfirmed,at(4));
    assert.ok(Math.abs(state.belief[at(3)]-state.belief[at(5)])<1e-9);
    guard.step(empty,4,undefined,false,undefined,true);
    assert.equal(guard.snapshot().prediction.observedTransitions,0);
  } finally {guard.dispose();}
});

test('complete mission with predictions, through-wall hearing, gradual detection, and radio enabled',()=>{
  const game=new Game([createGuardController(),createGuardController()],PERSONALITY_LEVEL);
  const grid=PERSONALITY_LEVEL.grid;
  try {
    let state=game.snapshot();
    for(let tick=0;tick<180&&state.status==='playing';tick++){
      let input:Parameters<Game['step']>[0]={playerPrediction:true,soundThroughWalls:true,audibleSneaking:true};
      if(tick>=2){
        const next=grid.nextStep(state.player,state.hasObjective?PERSONALITY_LEVEL.exit:PERSONALITY_LEVEL.objective);
        const door=state.fixtures.find(f=>f.kind==='door'&&f.cell===next&&!f.changed);
        if(door)input={...input,interact:door.id};
        else {const from=grid.point(state.player),to=grid.point(next);input={...input,move:{x:to.x-from.x,y:to.y-from.y}};}
      }
      state=game.step(input);
      for(const guard of state.guards){
        assert.equal(guard.prediction.enabled,true);
        assert.ok(Math.abs(Object.values(guard.prediction.intentions).reduce((a,b)=>a+b,0)-1)<1e-9);
        assert.ok(Math.abs(guard.belief.reduce((a,b)=>a+b,0)-1)<1e-9);
      }
    }
    assert.equal(state.status,'won');assert.equal(state.hasObjective,true);
  } finally {game.dispose();}
});
