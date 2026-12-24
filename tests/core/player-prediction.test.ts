import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerPrediction } from '../../src/game/ai/player-prediction.ts';
import { predict, sight, uniformBelief } from '../../src/game/ai/belief.ts';
import { Grid } from '../../src/game/world/grid.ts';
import type { Observation } from '../../src/game/ai/perception.ts';

const grid=new Grid(['#########','#.......#','#.......#','#.......#','#########']);
const at=(x:number,y=2)=>grid.cell(x,y);
const empty:Observation={seen:null,heard:null,visible:new Set(),evidence:[]};
const seen=(cell:number):Observation=>({...empty,seen:cell});
const model=()=>{const m=new PlayerPrediction(grid,at(7),at(1));m.configure(true);return m;};
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);

test('untrained and disabled models preserve the original movement filter',()=>{
  const m=model(),prior=sight(grid,at(4));
  assert.deepEqual(m.predict(prior,1),predict(grid,prior));
  m.observe(seen(at(3)),1,false);m.observe(seen(at(4)),2,false);
  assert.notDeepEqual(m.predict(prior,3),predict(grid,prior));
  m.configure(false);
  assert.deepEqual(m.predict(prior,3),predict(grid,prior));
  assert.equal(m.snapshot(3).observedTransitions,0);
});

test('consecutive observed motion learns intent and predicts more mass ahead than behind',()=>{
  const m=model();
  for(let tick=1;tick<=4;tick++){m.advance();m.observe(seen(at(tick+1)),tick,false);}
  const state=m.snapshot(4),next=m.predict(sight(grid,at(5)),5);
  assert.equal(state.observedTransitions,3);
  assert.ok(state.intentions.objective>state.intentions.roaming);
  assert.ok(state.intentions.objective>state.intentions.escape);
  assert.ok(state.moveProbability>.5);
  assert.deepEqual(state.heading,{x:1,y:0});
  assert.ok(next[at(6)]>next[at(4)]);
  close(next.reduce((a,b)=>a+b,0),1);
});

test('observed waiting learns a slower player and erases heading',()=>{
  const m=model();
  m.observe(seen(at(3)),1,false);m.observe(seen(at(4)),2,false);
  for(let tick=3;tick<=12;tick++){m.advance();m.observe(seen(at(4)),tick,false);}
  assert.ok(m.snapshot(12).moveProbability<.5);
  assert.equal(m.snapshot(12).heading,null);
  assert.ok(m.predict(sight(grid,at(4)),13)[at(4)]>.5);
});

test('reacquisition across a gap does not invent an observed path or heading',()=>{
  const m=model();m.observe(seen(at(2)),1,false);m.observe(empty,2,false);m.observe(seen(at(6)),3,false);
  assert.equal(m.snapshot(3).observedTransitions,0);assert.equal(m.snapshot(3).heading,null);
  m.observe(seen(at(2)),4,false); // Impossible one-tick jump also cannot train movement.
  assert.equal(m.snapshot(4).observedTransitions,0);
});

test('sounds and uncertain glimpses never teach exact movement habits',()=>{
  const m=model();
  for(let tick=1;tick<=8;tick++)m.observe({...empty,heard:{source:at(tick%6+1),kind:'decoy'},evidence:[{type:'glimpse',cells:[at(4),at(5)],id:`${tick}:glimpse`,tick,sensor:'guard-vision'}]},tick,false);
  assert.equal(m.snapshot(8).observedTransitions,0);assert.equal(m.snapshot(8).lastSeenTick,null);
  close(m.snapshot(8).intentions.objective,.25);
});

test('known theft raises escape once without locating the player or repeatedly counting it',()=>{
  const m=model(),before=m.snapshot(1);
  m.observe(empty,1,true);const after=m.snapshot(1);
  assert.ok(after.intentions.escape>before.intentions.escape);
  assert.equal(after.lastSeenTick,null);assert.equal(after.observedTransitions,0);
  m.observe(empty,2,true);assert.deepEqual(m.snapshot(2).intentions,after.intentions);
  const next=m.predict(sight(grid,at(4)),3);
  assert.ok(next[at(3)]>next[at(5)]);
});

test('recent heading expires and later evidence can overturn an intention',()=>{
  const m=model();
  for(let tick=1;tick<=5;tick++)m.observe(seen(at(tick+1)),tick,false);
  const original=m.snapshot(5).intentions.objective;
  assert.equal(m.snapshot(18).heading,null);
  assert.equal(m.snapshot(18).headingConfidence,0);
  for(let tick=6;tick<=10;tick++){m.advance();m.observe(seen(at(11-tick)),tick,false);}
  assert.ok(m.snapshot(10).intentions.objective<original);
  assert.ok(m.snapshot(10).intentions.escape>m.snapshot(10).intentions.objective);
});

test('prediction keeps mass finite, normalized, off walls, and within reachable components',()=>{
  const split=new Grid(['...#...']);const m=new PlayerPrediction(split,2,0);m.configure(true);
  m.observe({...empty,seen:0},1,false);m.observe({...empty,seen:1},2,false);
  let belief=sight(split,1);
  const once=m.predict(belief,3);
  // Only the existing uncertainty floor reaches disconnected floor; no movement teleports.
  close(once[4],.003/6);assert.equal(once[3],0);
  for(let tick=3;tick<200;tick++){
    m.advance();belief=m.predict(belief,tick);
    close(belief.reduce((a,b)=>a+b,0),1);assert.ok(belief.every(p=>Number.isFinite(p)&&p>=0));
    assert.equal(belief[3],0);
  }
  assert.ok(uniformBelief(split).length===belief.length);
});

test('toggle resets habits and snapshots cannot mutate learned state',()=>{
  const m=model();m.observe(seen(at(2)),1,false);m.observe(seen(at(3)),2,false);
  const snap=m.snapshot(2);(snap.intentions as {objective:number}).objective=999;
  assert.ok(m.snapshot(2).intentions.objective<1);
  m.configure(false);m.configure(true);
  assert.equal(m.snapshot(3).observedTransitions,0);assert.equal(m.snapshot(3).lastSeenTick,null);
  close(m.snapshot(3).moveProbability,.5);
});
