import test from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../../src/game/world/grid.ts';
import { audibleTiles } from '../../src/game/world/sound.ts';

test('ripple clipping follows acoustic paths around walls, excluding disconnected and out-of-range tiles', () => {
  const grid = new Grid(['#######', '#.#...#', '#.#.#.#', '#...#.#', '#######']);
  const origin = grid.cell(1,1);
  const near = audibleTiles(grid, origin, 2);
  assert.ok(!near.includes(grid.cell(3,1))); // Geometrically close, six steps around wall.
  assert.ok(audibleTiles(grid, origin, 6).includes(grid.cell(3,1)));
  assert.ok(near.every(cell => grid.isWalkable(cell)));
  assert.deepEqual(audibleTiles(grid, origin, 0), [origin]);
  const split = new Grid(['.#.']);
  assert.deepEqual(audibleTiles(split, 0, 9), [0]);
});
