import test from 'node:test';
import assert from 'node:assert/strict';
import { GuardAgent } from '../../src/game/ai/guard-agent.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import { Grid } from '../../src/game/world/grid.ts';
import { facingMatches } from '../../src/game/ai/turning.ts';
import { perceive, seededRandom } from '../../src/game/ai/perception.ts';
import type { Observation } from '../../src/game/ai/perception.ts';

test('movement changes intended facing while sensors sweep through the actual intermediate bearings', () => {
  const grid = new Grid(Array.from({length:7},()=> '.............'));
  const at = (x:number,y:number) => grid.cell(x,y);
  const level = {grid,spawn:at(0,0),exit:at(0,0),objective:at(12,0),guardSpawn:at(6,5),guardFacing:{x:0,y:1},patrol:[at(6,1)]};
  const guard = new GuardAgent(createGuardController(),level,42,'A','A');
  const empty: Observation = {seen:null,heard:null,visible:new Set(),evidence:[]};
  try {
    for(let tick=1;tick<=3;tick++) guard.step(empty,tick);
    const bearings = [{x:-1,y:1},{x:-1,y:0},{x:-1,y:-1},{x:0,y:-1}];
    for(let i=0;i<bearings.length;i++) {
      guard.step(empty,i+4);
      const sensor = guard.sensorState(), snapshot = guard.snapshot();
      assert.equal(sensor.guard,at(6,4));
      assert.ok(facingMatches(sensor.facing,bearings[i]));
      assert.deepEqual(snapshot.facing,sensor.facing);
      const observation = perceive(grid,sensor.guard,sensor.facing,at(6,2),[],seededRandom(1));
      assert.equal(observation.seen,i<2 ? null : at(6,2));
      assert.equal(snapshot.visible.has(at(6,2)),i>=2);
    }
  } finally {guard.dispose();}
});
