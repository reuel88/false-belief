import assert from 'node:assert/strict';
import test from 'node:test';
import { Grid } from '../../src/game/world/grid.ts';
import { hear, noSight, predict, sight, uniformBelief, updateBelief } from '../../src/game/ai/belief.ts';
import { chooseTarget } from '../../src/game/ai/guard.ts';
import { LEVEL } from '../../src/scenarios/sandbox-levels.ts';
import { perceive, seededRandom } from '../../src/game/ai/perception.ts';

const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} != ${expected}`);
const sum = (belief: Float64Array) => belief.reduce((a, b) => a + b, 0);
const grid = new Grid(['#####', '#...#', '#.#.#', '#...#', '#####']);

test('uniform prior excludes walls and has mass 1', () => {
  const prior = uniformBelief(grid);
  close(sum(prior), 1);
  for (const cell of grid.walkable) close(prior[cell], 1 / 8);
  for (const cell of grid.walls) assert.equal(prior[cell], 0);
});

test('Bayesian correction matches a hand-calculated posterior', () => {
  const tiny = new Grid(['..']);
  const posterior = updateBelief(tiny, new Float64Array([0.4, 0.6]), cell => cell === 0 ? 0.8 : 0.2);
  close(posterior[0], 0.32 / 0.44);
  close(posterior[1], 0.12 / 0.44);
});

test('prediction propagates only through adjacent floor cells, never walls', () => {
  const origin = grid.cell(1, 1);
  const predicted = predict(grid, sight(grid, origin), 0.5, 0);
  close(predicted[origin], 0.5);
  close(predicted[grid.cell(2, 1)], 0.25);
  close(predicted[grid.cell(1, 2)], 0.25);
  close(predicted[grid.cell(3, 1)], 0);
  close(sum(predicted), 1);
  for (const wall of grid.walls) assert.equal(predicted[wall], 0);
});

test('negative evidence reduces belief in visible cells without ruling them out', () => {
  const prior = uniformBelief(grid);
  const inspected = grid.cell(1, 1);
  const posterior = noSight(grid, prior, new Set([inspected]));
  assert.ok(posterior[inspected] < prior[inspected]);
  assert.ok(posterior[inspected] > 0);
  assert.ok(posterior[grid.cell(3, 3)] > prior[grid.cell(3, 3)]);
  close(sum(posterior), 1);
});

test('sound focuses belief around the perceived source; decoy is less precise', () => {
  const source = grid.cell(1, 1), far = grid.cell(3, 3);
  const prior = uniformBelief(grid);
  const footsteps = hear(grid, prior, source, 'footstep');
  const decoy = hear(grid, prior, source, 'decoy');
  assert.ok(footsteps[source] > footsteps[far]);
  assert.ok(footsteps[source] > decoy[source]);
  close(sum(footsteps), 1); close(sum(decoy), 1);
});

test('impossible observations preserve a valid prior; invalid likelihoods fail loudly', () => {
  const prior = uniformBelief(grid);
  assert.deepEqual(updateBelief(grid, prior, () => 0), prior);
  assert.throws(() => updateBelief(grid, prior, () => 2));
});

test('repeated prediction and correction stay normalized and finite', () => {
  const { grid } = LEVEL;
  let belief = uniformBelief(grid);
  for (let i = 0; i < 500; i++) {
    belief = predict(grid, belief);
    if (i % 7 === 0) belief = hear(grid, belief, grid.walkable[i % grid.walkable.length], 'decoy');
    belief = noSight(grid, belief, new Set(grid.walkable.slice(i % 50, i % 50 + 20)));
    close(sum(belief), 1);
    assert.ok(belief.every(p => Number.isFinite(p) && p >= 0));
    for (const wall of grid.walls) assert.equal(belief[wall], 0);
  }
});

test('pathfinding goes through legal doorways and every level goal is reachable', () => {
  const { grid, spawn, objective, exit, guardSpawn, patrol } = LEVEL;
  const distance = grid.distances(spawn);
  for (const cell of [objective, exit, guardSpawn, ...patrol]) assert.ok(distance[cell] >= 0);
  let current = spawn;
  for (let step = 0; step < distance[objective]; step++) {
    const next = grid.nextStep(current, objective);
    assert.ok(grid.neighbours[current].includes(next));
    current = next;
  }
  assert.equal(current, objective);
});

test('walls and wall corners block sight; cone cannot see behind guard', () => {
  const origin = grid.cell(1, 1);
  assert.equal(grid.lineClear(origin, grid.cell(3, 3)), false);
  assert.equal(grid.lineClear(origin, grid.cell(2, 2)), false);
  assert.equal(grid.lineClear(origin, grid.cell(3, 1)), true);
  const visible = grid.visibleFrom(grid.cell(2, 1), { x: 1, y: 0 }, 6);
  assert.ok(visible.has(grid.cell(3, 1)));
  assert.ok(!visible.has(grid.cell(1, 1)));
});

test('guard observations do not reveal a hidden, silent player', () => {
  const guard = grid.cell(1, 1), facing = { x: 1, y: 0 }, random = seededRandom(5);
  const first = perceive(grid, guard, facing, grid.cell(1, 3), [], random);
  const second = perceive(grid, guard, facing, grid.cell(3, 3), [], random);
  assert.equal(first.seen, null); assert.equal(second.seen, null);
  assert.deepEqual(first, second);
});

test('hearing returns decoy origin rather than the player cell', () => {
  const guard = grid.cell(1, 1), source = grid.cell(1, 2), player = grid.cell(3, 3);
  const observation = perceive(grid, guard, { x: 1, y: 0 }, player, [{ source, kind: 'decoy' }], seededRandom(5));
  assert.equal(observation.seen, null);
  assert.equal(observation.heard?.source, source);
  assert.notEqual(observation.heard?.source, player);
});

test('utility favours probable, reachable cells and penalizes recent visits', () => {
  const from = grid.cell(1, 1), target = grid.cell(3, 3);
  assert.equal(chooseTarget(grid, sight(grid, target), from, new Map(), 1), target);
  const prior = uniformBelief(grid);
  const first = chooseTarget(grid, prior, from, new Map(), 10);
  assert.notEqual(chooseTarget(grid, prior, from, new Map([[first, 10]]), 11), first);
});
