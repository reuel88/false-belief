import assert from 'node:assert/strict';
import test from 'node:test';
import { Game } from '../instant-game.ts';
import { Grid } from '../../src/game/world/grid.ts';
import type { Assessment, GuardController, GuardMode } from '../../src/game/ai/guard.ts';
import { LEVEL } from '../../src/scenarios/sandbox-levels.ts';
import { RULES } from '../../src/game/config/game-config.ts';
import type { Level } from '../../src/game/world/level.ts';

// Controller double tests the core without downloading dependencies.
// The actual XState transition table is tested in tests/integration.
function controller(): GuardController {
  let mode: GuardMode = 'patrol';
  return {
    get mode() { return mode; },
    evaluate(a: Assessment) {
      if (a.seesPlayer) mode = 'chase';
      else if (a.heardNoise) mode = 'investigate';
      else if (mode === 'chase') mode = 'search';
      else if (a.evidenceExpired) mode = 'patrol';
      else if (mode === 'investigate' && a.reachedTarget) mode = 'search';
      return mode;
    },
    dispose() {},
  };
}

function fixture(): Level {
  const grid = new Grid(['########', '#....#.#', '#....#.#', '#....#.#', '########']);
  const at = (x: number, y: number) => grid.cell(x, y);
  return { grid, spawn: at(1, 1), exit: at(1, 1), objective: at(3, 1), guardSpawn: at(6, 2), guardFacing: { x: -1, y: 0 }, patrol: [at(6, 1), at(6, 3)] };
}

test('mission requires collecting data before returning to extraction; terminal state freezes', () => {
  const game = new Game(controller(), fixture());
  assert.equal(game.step().status, 'playing');
  game.step({ move: { x: 1, y: 0 } });
  assert.equal(game.step({ move: { x: 1, y: 0 } }).hasObjective, true);
  game.step({ move: { x: -1, y: 0 } });
  const won = game.step({ move: { x: -1, y: 0 } });
  assert.equal(won.status, 'won');
  assert.equal(game.step().tick, won.tick);
});

test('walls prevent movement, sneak advances every other tick', () => {
  const game = new Game(controller(), fixture());
  const start = game.snapshot().player;
  assert.equal(game.step({ move: { x: 0, y: -1 } }).player, start);
  const next = game.step({ move: { x: 1, y: 0 }, sneak: true }).player;
  assert.notEqual(next, start);
  assert.equal(game.step({ move: { x: 1, y: 0 }, sneak: true }).player, next);
});

test('invalid throws do not spend decoys; valid throws use one', () => {
  const game = new Game(controller(), fixture());
  const { grid } = game.level;
  const invalid = grid.cell(5, 1), valid = grid.cell(3, 1);
  assert.ok(game.canThrow(invalid));
  assert.equal(game.step({ decoy: invalid }).decoys, RULES.initialDecoys);
  assert.equal(game.canThrow(valid), null);
  assert.equal(game.step({ decoy: valid }).decoys, RULES.initialDecoys - 1);
});

test('seeded game simulation is deterministic with the same input sequence', () => {
  const a = new Game(controller(), LEVEL, 42), b = new Game(controller(), LEVEL, 42);
  for (let tick = 0; tick < 80; tick++) {
    const input = { move: { x: tick % 12 < 6 ? 1 : -1, y: 0 }, sneak: tick % 3 === 0 };
    assert.deepEqual(a.step(input), b.step(input));
  }
});

test('default level has a successful deterministic playthrough using the controller double', () => {
  const game = new Game(controller());
  const { grid, objective, exit } = LEVEL;
  let state = game.snapshot();
  for (let i = 0; i < 54; i++) state = game.step();
  for (let i = 0; i < 200 && state.status === 'playing'; i++) {
    const next = grid.nextStep(state.player, state.hasObjective ? exit : objective);
    const a = grid.point(state.player), b = grid.point(next);
    state = game.step({ move: { x: b.x - a.x, y: b.y - a.y } });
  }
  assert.equal(state.status, 'won');
  assert.equal(state.hasObjective, true);
});

test('step ripples occur only on successful moves, remain at the step, and expire by simulation tick', () => {
  const game = new Game(controller(), fixture());
  try {
    assert.equal(game.step().steps.length, 0);
    assert.equal(game.step({ move: { x: 0, y: -1 } }).steps.length, 0);
    const walk = game.step({ move: { x: 1, y: 0 } });
    assert.deepEqual(walk.steps, [{ cell: walk.player, tick: 3, silent: false, range: RULES.footstepRange, throughWalls: false }]);
    const sneak = game.step({ move: { x: 0, y: 1 }, sneak: true });
    assert.equal(sneak.steps.length, 2);
    assert.deepEqual(sneak.steps[0], walk.steps[0]);
    assert.equal(sneak.steps[1].silent, true);
    assert.deepEqual(game.snapshot().steps, sneak.steps); // Reads/pause cannot age events.
    assert.equal(game.step({ move: { x: 0, y: 1 }, sneak: true }).steps.length, 2);
    for (let i = 0; i < 5; i++) game.step();
    assert.deepEqual(game.snapshot().steps, []);
  } finally { game.dispose(); }
});
