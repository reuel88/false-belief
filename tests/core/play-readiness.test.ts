import test from 'node:test';
import assert from 'node:assert/strict';
import { playReadiness } from '../../src/editor/play-readiness.ts';
import { DEFAULT_SCENARIO, parseScenario, type Scenario } from '../../src/scenarios/scenario.ts';

function empty(): Scenario {
  return { schemaVersion: 2, name: 'New house', seed: 1, rows: Array(5).fill('     '), boundaries: [], fixtures: [], guards: [], spawn: -1, exit: -1, objective: -1 };
}

test('empty drafts list missing essentials without mutating the draft', () => {
  const draft = empty(), before = structuredClone(draft), result = playReadiness(draft);
  assert.equal(result.checks.filter(c => c.complete).length, 0);
  assert.deepEqual(result.disconnectedCells, []);
  assert.deepEqual(draft, before);
});

test('markers require floor and the objective must be separate from the player', () => {
  const draft = { ...empty(), rows: ['.....', '.....', '.....', '.....', '.....'], spawn: 0, exit: 24, objective: 0 };
  const checks = playReadiness(draft).checks;
  assert.equal(checks.find(c => c.id === 'player')!.complete, true);
  assert.equal(checks.find(c => c.id === 'exit')!.complete, true);
  assert.equal(checks.find(c => c.id === 'data')!.complete, false);
  draft.objective = 12;
  assert.ok(playReadiness(draft).checks.every(c => c.complete));
  assert.doesNotThrow(() => parseScenario(draft));
});

test('walls split floor areas and doors connect them, including closed doors', () => {
  const draft: Scenario = { ...empty(), rows: ['.....', '.....', '.....', '.....', '.....'], spawn: 0, exit: 24, objective: 1,
    boundaries: Array.from({ length: 5 }, (_, y) => ({ id: `wall-${y}`, axis: 'x', x: 2, y, kind: 'wall' })) };
  const result = playReadiness(draft);
  assert.equal(result.disconnectedCells.length, 15);
  assert.ok(!result.disconnectedCells.includes(draft.spawn));
  assert.throws(() => parseScenario(draft), /connected/);
  draft.boundaries![2] = { ...draft.boundaries![2], kind: 'door' };
  draft.fixtures.push({ id: 'door', name: 'Door', kind: 'door', edgeId: 'wall-2', cell: 11 });
  assert.deepEqual(playReadiness(draft).disconnectedCells, []);
  assert.doesNotThrow(() => parseScenario(draft));
});

test('unplaced starts use the largest area and highlights update after connecting floor', () => {
  const draft = { ...empty(), rows: ['.. ..', '.. ..', '   ..', '     ', '     '] };
  assert.deepEqual(playReadiness(draft).disconnectedCells.sort((a,b) => a-b), [0, 1, 5, 6]);
  draft.spawn = 0;
  assert.equal(playReadiness(draft).disconnectedCells.length, 6);
  draft.rows[1] = '.....';
  assert.deepEqual(playReadiness(draft).disconnectedCells, []);
});

test('the original sandbox satisfies all basic readiness checks', () => {
  assert.ok(playReadiness(DEFAULT_SCENARIO).checks.every(c => c.complete));
  assert.deepEqual(playReadiness(DEFAULT_SCENARIO).disconnectedCells, []);
});
