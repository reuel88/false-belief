import test from 'node:test';
import assert from 'node:assert/strict';
import { GuardAgent } from '../../src/game/ai/guard-agent.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import { Grid } from '../../src/game/world/grid.ts';
import { AI } from '../../src/game/config/ai-config.ts';
import type { Observation } from '../../src/game/ai/perception.ts';
import type { Level } from '../../src/game/world/level.ts';

const grid=new Grid(['#######','#.....#','#.....#','#######']);
const level:Level={grid,spawn:12,exit:12,objective:11,guardSpawn:8,guardFacing:{x:1,y:0},patrol:[8,12]};
const empty:Observation={visible:new Set(),seen:null,heard:null,evidence:[]};
const agent=(id='A')=>new GuardAgent(createGuardController(),level,42,id,id);

test('patrol stays put, looks both ways, and then advances to the next waypoint',()=>{
  const a=agent();
  try {
    const turns=new Set<string>();
    const duration=AI.patrolPauseTicks+2+8; // Eight ticks turning, plus the observation dwell.
    for(let tick=1;tick<=duration;tick++) {
      a.step(empty,tick);
      const s=a.snapshot();
      assert.equal(s.guard,8);assert.equal(s.looking,true);assert.equal(s.target,8);
      turns.add(JSON.stringify(s.facing));
    }
    assert.ok(turns.size>=5);
    a.step(empty,duration+1);
    assert.equal(a.snapshot().looking,false);assert.equal(a.snapshot().target,12);
    for(let tick=duration+2;tick<=20;tick++)a.step(empty,tick);
    assert.equal(a.snapshot().guard,9);
  } finally {a.dispose();}
});

test('guard IDs stagger pause durations without changing sensing rules',()=>{
  const a=agent('A'),b=agent('B');
  try {
    for(let tick=1;tick<=15;tick++){a.step(empty,tick);b.step(empty,tick);}
    assert.equal(a.snapshot().looking,true);assert.equal(b.snapshot().looking,false);
  } finally {a.dispose();b.dispose();}
});

test('sight interrupts a patrol pause immediately; losing sight starts a short inspection',()=>{
  const a=agent();
  try {
    a.step(empty,1);
    a.step({visible:new Set([12]),seen:12,heard:null,evidence:[{id:'sight',tick:2,sensor:'guard-vision',type:'sight',cell:12}]},2);
    assert.equal(a.snapshot().mode,'chase');assert.equal(a.snapshot().looking,false);
    assert.equal(a.snapshot().guard,9);
    a.step(empty,3);
    assert.equal(a.snapshot().mode,'search');assert.equal(a.snapshot().looking,true);
    assert.equal(a.snapshot().guard,9);
  } finally {a.dispose();}
});

test('audible evidence interrupts the inspection and triggers investigation',()=>{
  const a=agent();
  try {
    a.step(empty,1);
    a.step({visible:new Set(),seen:null,heard:{source:15,kind:'decoy'},evidence:[{id:'sound',tick:2,sensor:'guard-hearing',type:'sound',source:15,category:'clang'}]},2);
    assert.equal(a.snapshot().looking,false);assert.equal(a.snapshot().mode,'investigate');
  } finally {a.dispose();}
});

test('a single disturbance is inspected without escalating into suspicious patrol',()=>{
  const a=agent();
  try {
    a.step({visible:new Set(),seen:null,heard:{source:12,kind:'decoy'},evidence:[{id:'sound',tick:1,sensor:'guard-hearing',type:'sound',source:12,category:'clang'}]},1);
    let inspected=0,inspectionCell:number|undefined;
    for(let tick=2;tick<250;tick++) {
      a.step(empty,tick);
      const state=a.snapshot();
      if(state.activity==='Inspecting the suspected sound location') {
        inspectionCell??=state.guard;
        assert.equal(state.guard,inspectionCell);
        assert.equal(state.mode,'investigate');
        inspected++;
      }
      if(state.activity!=='Inspecting the suspected sound location')inspectionCell=undefined;
      if(state.mode==='patrol')break;
    }
    assert.ok(inspected>=AI.investigationPauseTicks+2+8);
    assert.equal(a.snapshot().mode,'patrol');
  } finally {a.dispose();}
});
