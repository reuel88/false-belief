import assert from 'node:assert/strict';
import test from 'node:test';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import { Game } from '../instant-game.ts';
import { Grid } from '../../src/game/world/grid.ts';
import type { Assessment } from '../../src/game/ai/guard.ts';
import type { Level } from '../../src/game/world/level.ts';

const assessment = (overrides: Partial<Assessment> = {}): Assessment => ({ seesPlayer: false, heardNoise: false, reachedTarget: false, evidenceExpired: false, ...overrides });

test('actual XState actor moves from patrol to investigate, search, chase and persistent search', () => {
  const guard = createGuardController();
  try {
    assert.equal(guard.mode, 'patrol');
    assert.equal(guard.evaluate(assessment({ heardNoise: true })), 'investigate');
    assert.equal(guard.evaluate(assessment({ reachedTarget: true })), 'patrol');
    assert.equal(guard.evaluate(assessment({ seesPlayer: true })), 'chase');
    assert.equal(guard.evaluate(assessment()), 'search');
    assert.equal(guard.evaluate(assessment({ evidenceExpired: true })), 'search');
  } finally { guard.dispose(); }
});

test('visual contact outranks simultaneous noise and expired evidence', () => {
  const guard = createGuardController();
  try { assert.equal(guard.evaluate(assessment({ seesPlayer: true, heardNoise: true, evidenceExpired: true })), 'chase'); }
  finally { guard.dispose(); }
});

test('audible decoy influences the live game actor without revealing the hidden player', () => {
  const grid = new Grid(['#######', '#.....#', '#.....#', '#.....#', '#######']);
  const at = (x: number, y: number) => grid.cell(x, y);
  const level: Level = { grid, spawn: at(2, 3), exit: at(2, 3), objective: at(5, 3), guardSpawn: at(2, 1), guardFacing: { x: 1, y: 0 }, patrol: [at(5, 1)] };
  const game = new Game(createGuardController(), level);
  try {
    const result = game.step({ decoy: at(1, 2) });
    assert.equal(result.mode, 'investigate');
    assert.ok(result.belief[at(1, 2)] > result.belief[at(5, 1)]);
    assert.ok(result.belief[result.player] < 1);
  } finally { game.dispose(); }
});

test('default level can be completed with the actual XState actor', () => {
  const game = new Game(createGuardController());
  try {
    const { grid, objective, exit } = game.level;
    let state = game.snapshot();
    for (let i = 0; i < 16; i++) state = game.step();
    for (let i = 0; i < 200 && state.status === 'playing'; i++) {
      const next = grid.nextStep(state.player, state.hasObjective ? exit : objective);
      const a = grid.point(state.player), b = grid.point(next);
      state = game.step({ move: { x: b.x - a.x, y: b.y - a.y } });
    }
    assert.equal(state.status, 'won');
  } finally { game.dispose(); }
});

test('new evidence redirects search and investigation; visual contact overrides both', () => {
  const guard = createGuardController();
  try {
    guard.evaluate(assessment({ heardNoise: true }));
    assert.equal(guard.evaluate(assessment({ heardNoise: true })), 'investigate');
    assert.equal(guard.evaluate(assessment({ seesPlayer: true })), 'chase');
    guard.evaluate(assessment());
    assert.equal(guard.evaluate(assessment({ heardNoise: true })), 'investigate');
  } finally { guard.dispose(); }
});

test('capture freezes the mission and a fresh game restores the prior', () => {
  const grid = new Grid(['#####', '#...#', '#####']);
  const level: Level = { grid, spawn: 6, exit: 6, objective: 8, guardSpawn: 7, guardFacing: { x: -1, y: 0 }, patrol: [7] };
  const game = new Game(createGuardController(), level);
  const fresh = new Game(createGuardController(), level);
  try {
    const initial = game.snapshot();
    const caught = game.step({ move: { x: 1, y: 0 } });
    assert.equal(caught.status, 'caught');
    assert.deepEqual(game.step(), caught);
    assert.deepEqual(fresh.snapshot(), initial);
    initial.belief.fill(0);
    assert.equal(fresh.snapshot().belief.reduce((a,b) => a+b,0), 1);
  } finally { game.dispose(); fresh.dispose(); }
});

test('heard sound turns guard toward its perceived origin, with vision updating next tick', () => {
  const grid = new Grid(['#######','#.....#','#.....#','#.....#','#######']);
  const at = (x: number, y: number) => grid.cell(x,y);
  const level: Level = {grid,spawn:at(1,3),exit:at(1,3),objective:at(5,3),guardSpawn:at(3,1),guardFacing:{x:1,y:0},patrol:[at(5,1)]};
  const game = new Game(createGuardController(),level);
  try {
    const heard = game.step({decoy:at(2,1)});
    assert.equal(heard.reaction?.kind,'sound');
    assert.ok(Math.abs(heard.facing.x-Math.SQRT1_2)<1e-9);
    assert.ok(Math.abs(heard.facing.y-Math.SQRT1_2)<1e-9);
    assert.equal(heard.visible.has(at(2,1)),false);
    assert.equal(heard.lastConfirmed,null);
  } finally {game.dispose();}
});

test('visible player takes priority over turning to a simultaneous distraction', () => {
  const grid = new Grid(['#######','#.....#','#.....#','#.....#','#######']);
  const at = (x: number, y: number) => grid.cell(x,y);
  const level: Level = {grid,spawn:at(5,1),exit:at(5,1),objective:at(5,3),guardSpawn:at(3,1),guardFacing:{x:1,y:0},patrol:[at(5,1)]};
  const game = new Game(createGuardController(),level);
  try {
    const seen = game.step({decoy:at(2,1)});
    assert.equal(seen.mode,'chase');
    assert.deepEqual(seen.facing,{x:1,y:0});
    assert.equal(seen.target,seen.player);
  } finally {game.dispose();}
});

test('confirmed sighting never expires to patrol, including sound interruptions; restart clears confirmation', () => {
  const guard=createGuardController(), fresh=createGuardController();
  try {
    guard.evaluate(assessment({seesPlayer:true}));
    guard.evaluate(assessment());
    for(let tick=0;tick<300;tick++) {
      const mode=guard.evaluate(assessment({evidenceExpired:true,heardNoise:tick%20===0,reachedTarget:true}));
      assert.notEqual(mode,'patrol');
    }
    assert.equal(fresh.mode,'patrol');
    fresh.evaluate(assessment({heardNoise:true}));
    assert.equal(fresh.evaluate(assessment({evidenceExpired:true})),'patrol');
  } finally {guard.dispose();fresh.dispose();}
});


test('completed investigations search only after direct or reported confirmation',()=>{
  for(const confirmation of ['none','sight','report'] as const){
    const guard=createGuardController();
    try {
      if(confirmation==='sight')guard.evaluate(assessment({seesPlayer:true}));
      guard.evaluate(assessment({heardNoise:true,intrusionConfirmed:confirmation==='report'}));
      assert.equal(guard.evaluate(assessment({reachedTarget:true,intrusionConfirmed:confirmation==='report'})),confirmation==='none'?'patrol':'search');
    } finally {guard.dispose();}
  }
});
