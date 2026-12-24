import test from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../../src/game/world/grid.ts';
import { audibleTiles } from '../../src/game/world/sound.ts';
import { perceive } from '../../src/game/ai/perception.ts';
import { hear, uniformBelief } from '../../src/game/ai/belief.ts';

const grid=new Grid(['#######','#.#...#','#.#...#','#.#...#','#######']);
const source=grid.cell(1,1),guard=grid.cell(3,1);
const listen=(throughWalls:boolean,range:number,kind:'footstep'|'decoy'='footstep') => perceive(grid,guard,{x:-1,y:0},source,[{source,kind,range}],()=>0,1,undefined,new Set(),new Set(),throughWalls);

test('through-wall sounds reach disconnected rooms while walls still block visual detection',()=>{
  assert.equal(listen(false,15).heard,null);
  const observation=listen(true,2);
  assert.equal(observation.heard?.source,source);
  assert.equal(observation.seen,null);
  assert.ok(observation.evidence.some(e=>e.type==='sound'&&e.throughWalls));
  assert.ok(audibleTiles(grid,source,2,true).includes(guard));
  assert.ok(!audibleTiles(grid,source,15,false).includes(guard));
});

test('circular hearing honors exact distance for footsteps and distractions',()=>{
  for(const kind of ['footstep','decoy'] as const){
    assert.equal(listen(true,1,kind).heard,null);
    assert.equal(listen(true,2,kind).heard?.kind,kind);
  }
  const diagonal=grid.cell(3,2);
  assert.ok(!audibleTiles(grid,source,2,true).includes(diagonal));
  assert.ok(audibleTiles(grid,source,3,true).includes(diagonal));
});

test('location inference uses circular distances across walls when that sound mode is enabled',()=>{
  const prior=uniformBelief(grid);
  const circular=hear(grid,prior,source,'footstep',1,true);
  const paths=hear(grid,prior,source,'footstep');
  assert.ok(circular[guard]>paths[guard]);
  assert.ok(Math.abs(circular.reduce((sum,p)=>sum+p,0)-1)<1e-9);
});
