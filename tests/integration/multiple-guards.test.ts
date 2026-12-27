import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../instant-game.ts';
import { Grid } from '../../src/game/world/grid.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import { MULTI_GUARD_LEVEL } from '../../src/scenarios/sandbox-levels.ts';
import { RULES } from '../../src/game/config/game-config.ts';
import type { Level } from '../../src/game/world/level.ts';

function fixture(): Level {
  const grid=new Grid(['############','#.....#....#','#.....#....#','#.....#....#','############']);
  const at=(x:number,y:number)=>grid.cell(x,y);
  return {grid,fixtures:[{id:"light",name:"Test light",kind:"light",cell:at(4,1),radius:4}],spawn:at(3,1),exit:at(3,1),objective:at(4,1),guardSpawn:at(1,1),guardFacing:{x:1,y:0},patrol:[at(5,1)],guards:[
    {id:'A',name:'A',spawn:at(1,1),facing:{x:1,y:0},patrol:[at(5,1)]},
    {id:'B',name:'B',spawn:at(8,3),facing:{x:1,y:0},patrol:[at(10,3)]},
  ]};
}
const make=(level:Level=fixture())=>new Game([createGuardController(),createGuardController()],level);

test('guards maintain independent sightings, theft knowledge, beliefs and evidence logs',()=>{
  const game=make();
  try {
    const state=game.step({move:{x:1,y:0}});
    const [a,b]=state.guards;
    assert.equal(state.hasObjective,true);
    assert.equal(a.theftKnown,true); assert.equal(a.intrusionConfirmed,true);
    assert.equal(b.theftKnown,false); assert.equal(b.intrusionConfirmed,false);
    assert.equal(a.mode,'chase'); assert.equal(b.mode,'patrol');
    assert.equal(a.lastConfirmed,state.player); assert.equal(b.lastConfirmed,null);
    assert.notDeepEqual(a.belief,b.belief);
    assert.ok(a.log.every(entry=>entry.guardId==='A'));
    assert.ok(b.log.every(entry=>entry.guardId==='B'));
    for(const guard of state.guards) assert.ok(Math.abs(guard.belief.reduce((s,p)=>s+p,0)-1)<1e-10);
    a.belief.fill(0);
    assert.ok(game.snapshot().guards[0].belief.some(p=>p>0));
  } finally {game.dispose();}
});

test('secondary guard can capture player before movement; terminal state freezes every guard',()=>{
  const level=fixture();
  const game=make({...level,spawn:level.grid.cell(7,3)});
  try {
    const caught=game.step({move:{x:1,y:0}});
    assert.equal(caught.status,'caught');
    assert.deepEqual(game.step(),caught);
  } finally {game.dispose();}
});

test('shared input is applied once and sounds are heard only by guards in acoustic range',()=>{
  const level=fixture();
  const game=make({...level,spawn:level.grid.cell(1,3)});
  try {
    const state=game.step({decoy:level.grid.cell(2,3)});
    assert.equal(state.decoys,RULES.initialDecoys-1);
    assert.equal(state.tick,1);
    assert.equal(state.guards[0].reaction?.kind,'sound');
    assert.equal(state.guards[1].reaction,null);
  } finally {game.dispose();}
});

test('multi-guard simulation replays deterministically and restart clears all actors',()=>{
  const a=make(MULTI_GUARD_LEVEL),b=make(MULTI_GUARD_LEVEL),fresh=make(MULTI_GUARD_LEVEL);
  try {
    for(let tick=0;tick<80;tick++) {
      const input={move:{x:tick%12<6?1:-1,y:0},sneak:true,audibleSneaking:true};
      assert.deepEqual(a.step(input),b.step(input));
    }
    const initial=fresh.snapshot();
    assert.equal(initial.tick,0);
    assert.ok(initial.guards.every(guard=>!guard.intrusionConfirmed && !guard.theftKnown && guard.mode==='patrol'));
  } finally {a.dispose();b.dispose();fresh.dispose();}
});

test('every actor is disposed and duplicate controller instances are rejected',()=>{
  let disposed=0;
  const controller=()=>({mode:'patrol' as const,evaluate:()=> 'patrol' as const,dispose:()=>{disposed++;}});
  const game=new Game([controller(),controller()],fixture());
  game.dispose(); assert.equal(disposed,2);
  const shared=controller();
  assert.throws(()=>new Game([shared,shared],fixture()),/own controller/);
});

test('the two-guard mission has a complete deterministic extraction route',()=>{
  const game=make(MULTI_GUARD_LEVEL);
  try {
    let state=game.snapshot();
    for(let tick=0;tick<44;tick++)state=game.step();
    const {grid,objective,exit}=MULTI_GUARD_LEVEL;
    for(let tick=0;tick<200&&state.status==='playing';tick++) {
      const a=grid.point(state.player),b=grid.point(grid.nextStep(state.player,state.hasObjective?exit:objective));
      state=game.step({move:{x:b.x-a.x,y:b.y-a.y}});
    }
    assert.equal(state.status,'won'); assert.equal(state.tick,102);
  } finally {game.dispose();}
});

test('reordering guards does not change their perception or random streams',()=>{
  const level=fixture();
  const a=make({...level,spawn:level.grid.cell(1,3)});
  const b=make({...level,spawn:level.grid.cell(1,3),guards:[...level.guards!].reverse()});
  try {
    for(let tick=0;tick<12;tick++) {
      const input=tick===0?{decoy:level.grid.cell(2,3)}:{};
      const first=a.step(input),second=b.step(input);
      for(const guard of first.guards) assert.deepEqual(guard,second.guards.find(g=>g.id===guard.id));
    }
  } finally {a.dispose();b.dispose();}
});

test('stale timer callbacks cannot advance a disposed game or send events to stopped actors',()=>{
  let evaluations=0,disposals=0;
  const controller=()=>({mode:'patrol' as const,evaluate:()=>{evaluations++;return 'patrol' as const;},dispose:()=>{disposals++;}});
  const game=new Game([controller(),controller()],fixture());
  const initial=game.snapshot();
  game.dispose(); game.dispose();
  assert.deepEqual(game.step({move:{x:1,y:0},decoy:fixture().grid.cell(2,1)}),initial);
  assert.equal(evaluations,0); assert.equal(disposals,2);
});
