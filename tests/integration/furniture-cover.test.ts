import test from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../../src/game/world/grid.ts';
import { Environment } from '../../src/game/world/environment.ts';
import { coverBlockers } from '../../src/game/world/cover.ts';
import { perceive } from '../../src/game/ai/perception.ts';
import { moveBody } from '../../src/game/world/movement.ts';
const grid=new Grid(Array.from({length:7},()=>'.'.repeat(9)));
for(const cover of ['none','low','tall'] as const)test(`${cover} furniture: posture-aware sight, collision and route detour`,()=>{
 const env=new Environment(grid,[{id:'cover',name:'cover',kind:'furniture',style:'counter',cover,cell:grid.cell(4,3)}]);
 const blocked=env.closedDoors(),fixtures=env.snapshot();
 for(const crouched of [false,true]){
  const observation=perceive(grid,grid.cell(3,3),{x:1,y:0},grid.cell(5,3),[],()=>.5,0,undefined,new Set(),coverBlockers(blocked,fixtures,crouched));
  assert.equal(observation.seen!==null,cover==='none'||cover==='low'&&!crouched);
 }
 const moved=moveBody(grid,{x:3.5,y:3.5},{x:1,y:0},blocked);assert.ok(moved.x<4);
 assert.notEqual(grid.nextStep(grid.cell(3,3),grid.cell(5,3),blocked),grid.cell(4,3));
 assert.equal(env.interactions(grid.cell(3,3)).length,0);
});
