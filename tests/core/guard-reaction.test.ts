import test from 'node:test';
import assert from 'node:assert/strict';
import { guardReaction, REACTION_TICKS } from '../../src/game/ai/guard-reaction.ts';
import type { Evidence } from '../../src/game/ai/perception.ts';

const sound: Evidence = { id: 'sound', tick: 2, sensor: 'guard-hearing', type: 'sound', source: 1, category: 'clang' };
const sight: Evidence = { id: 'sight', tick: 2, sensor: 'guard-vision', type: 'sight', cell: 1 };
const theft: Evidence = { id: 'theft', tick: 2, sensor: 'guard-vision', type: 'theft', cell: 2 };

test('guard reacts to received sounds, prioritizes sight and theft, and expires in simulation time', () => {
  assert.equal(guardReaction(null, [], 1), null);
  const heard = guardReaction(null, [sound], 2);
  assert.deepEqual(heard, { kind: 'sound', tick: 2 });
  assert.deepEqual(guardReaction(heard, [], 2), heard);
  assert.equal(guardReaction(heard, [], 2 + REACTION_TICKS), null);
  assert.equal(guardReaction(heard, [sound, sight], 3)?.kind, 'sight');
  const discovered = guardReaction(heard, [sound, sight, theft], 4);
  assert.equal(discovered?.kind, 'theft');
  assert.deepEqual(guardReaction(discovered, [sight], 5), discovered);
  assert.equal(guardReaction(discovered, [sight], 4 + REACTION_TICKS)?.kind, 'sight');
});
