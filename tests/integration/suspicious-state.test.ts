import test from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../../src/game/world/grid.ts';
import { Environment } from '../../src/game/world/environment.ts';
import { GuardAgent } from '../../src/game/ai/guard-agent.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import { AI } from '../../src/game/config/ai-config.ts';
import type { Observation } from '../../src/game/ai/perception.ts';
import type { Assessment } from '../../src/game/ai/guard.ts';

const grid = new Grid(['#########','#.......#','#.......#','#.......#','#########']);
const at = (x: number, y: number) => grid.cell(x,y);
const door = {id:'door',name:'office door',kind:'door' as const,cell:at(4,2)};
const level = {grid,spawn:at(7,3),exit:at(7,3),objective:at(7,1),guardSpawn:at(2,2),guardFacing:{x:1,y:0},patrol:[at(2,2),at(2,1)]};
const empty: Observation = {seen:null,heard:null,visible:new Set(),evidence:[]};
const assessment = (overrides: Partial<Assessment>): Assessment => ({seesPlayer:false,heardNoise:false,reachedTarget:false,evidenceExpired:false,...overrides});

test('only discovered player reopenings accumulate, independently for each guard', () => {
  const world = new Environment(grid,[door]), view = new Set([door.cell]);
  world.interact('door',at(3,2));
  assert.equal(world.discover('A',view,1)[0].occurrences,1);
  assert.equal(world.discover('A',view,2).length,0);
  world.interact('door',at(3,2)); world.interact('door',at(3,2));
  assert.equal(world.discover('A',new Set(),3).length,0);
  world.interact('door',at(3,2)); world.interact('door',at(3,2));
  assert.equal(world.discover('A',view,4)[0].occurrences,2);
  assert.equal(world.discover('B',view,4)[0].occurrences,1);
  world.interact('door',at(3,2)); world.guardAction('door',at(3,2),'A','open-door');
  assert.equal(world.discover('A',view,5).length,0);
  world.interact('door',at(3,2)); world.interact('door',at(3,2));
  assert.equal(world.discover('A',view,5+AI.disturbanceMemoryTicks)[0].occurrences,1);
});

test('suspicious guards finish investigating, inspect and then return directly to patrol', () => {
  const guard = createGuardController();
  try {
    assert.equal(guard.evaluate(assessment({heardNoise:true,suspicious:true})),'investigate');
    assert.equal(guard.evaluate(assessment({reachedTarget:true,suspicious:true})),'suspicious');
    assert.equal(guard.evaluate(assessment({evidenceExpired:true,suspicious:true})),'suspicious');
    assert.equal(guard.evaluate(assessment({inspectionComplete:true,suspicious:true})),'patrol');
    assert.equal(guard.evaluate(assessment({evidenceExpired:true,suspicious:true})),'patrol');
    assert.equal(guard.evaluate(assessment({evidenceExpired:true})),'patrol');
    guard.evaluate(assessment({heardNoise:true}));
    guard.evaluate(assessment({reachedTarget:true,suspicious:true}));
    assert.equal(guard.evaluate(assessment({suspicious:true,seesPlayer:true})),'chase');
    assert.equal(guard.evaluate(assessment({suspicious:true,evidenceExpired:true})),'search');
    assert.equal(guard.evaluate(assessment({suspicious:true,evidenceExpired:true})),'search');
  } finally { guard.dispose(); }
});

test('repeated discovered doors cause a suspicious inspection then ordinary patrol without confirming intrusion', () => {
  const guard = new GuardAgent(createGuardController(),level,42,'A','A');
  const world = new Environment(grid,[door]);
  const discover = (tick: number) => {
    world.interact('door',at(3,2));
    const evidence = world.discover('A',new Set([door.cell]),tick).map(clue=>({...clue,type:'environment' as const,sensor:'guard-vision' as const,tick}));
    guard.step({...empty,evidence},tick);
  };
  try {
    discover(1);
    for(let tick=2;tick<35;tick++) {
      guard.step(empty,tick);
      assert.notEqual(guard.snapshot().mode,'suspicious');

    }
    world.interact('door',at(3,2)); discover(35);
    const positions = new Set<number>(); let paused = false, suspicious = false;
    for(let tick=36;tick<35+AI.suspiciousQuietTicks;tick++) {
      guard.step(empty,tick); const state=guard.snapshot();
      assert.equal(state.intrusionConfirmed,false);

      if(state.mode==='suspicious') { suspicious=true; paused ||= state.looking; }
      if(state.mode==='patrol') { positions.add(state.guard); assert.ok(level.patrol.includes(state.target)); }
    }
    assert.ok(suspicious); assert.ok(positions.size>1); assert.ok(paused);
    for(let tick=35+AI.suspiciousQuietTicks;tick<500;tick++) guard.step(empty,tick);
    assert.equal(guard.snapshot().mode,'patrol');
  } finally { guard.dispose(); }
});
