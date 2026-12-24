import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldRetarget } from '../../src/game/ai/guard.ts';
import { Grid } from '../../src/game/world/grid.ts';
import { sight, predict, hear } from '../../src/game/ai/belief.ts';
import { perceive, seededRandom } from '../../src/game/ai/perception.ts';

test('pending sound triggers reassessment after cooldown even in ongoing investigation', () => {
  assert.equal(shouldRetarget('investigate','investigate',false,1,true,6),false);
  assert.equal(shouldRetarget('investigate','investigate',false,2,true,6),true);
  assert.equal(shouldRetarget('investigate','investigate',false,2,false,6),false);
  assert.equal(shouldRetarget('panic','panic',false,2,true,6),true);
});

test('after a sighting, hearing still shifts predicted belief when the player is hidden', () => {
  const grid=new Grid(['#######','#.....#','#.....#','#.....#','#######']);
  const guard=grid.cell(3,1), oldPlayer=grid.cell(4,1), source=grid.cell(4,2);
  const visible=perceive(grid,guard,{x:1,y:0},oldPlayer,[],seededRandom(1));
  assert.equal(visible.seen,oldPlayer);
  const prior=predict(grid,sight(grid,visible.seen!));
  const lost=perceive(grid,guard,{x:1,y:0},grid.cell(1,3),[{source,kind:'decoy'}],seededRandom(1));
  assert.equal(lost.seen,null);
  assert.ok(lost.evidence.some(e=>e.type==='sound'));
  const posterior=hear(grid,prior,lost.heard!.source,lost.heard!.kind);
  assert.ok(posterior[source]>prior[source]);
  assert.ok(posterior[source] / posterior[oldPlayer] > prior[source] / prior[oldPlayer]);
  assert.ok(Math.abs(posterior.reduce((a,b)=>a+b,0)-1)<1e-10);
});
