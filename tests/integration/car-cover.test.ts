import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Grid} from '../../src/game/world/grid.ts';
import {Environment,type Fixture} from '../../src/game/world/environment.ts';
import {fixtureCells,assertCarFootprints} from '../../src/game/world/fixture-footprint.ts';
import {coverBlockers} from '../../src/game/world/cover.ts';
import {lineClearPoints} from '../../src/game/world/movement.ts';
import {furnitureOccludes} from '../../src/game/world/elevation.ts';
const grid=new Grid(Array(12).fill('............'));
const car:Fixture={id:'car',name:'Car',kind:'furniture',style:'car',cover:'low',cell:65};
test('all eight car tiles block travel and crouched vision, while standing sees over it',()=>{
 for(const rotation of [0,90,180,270] as const){
  const f:Fixture={...car,rotation};
  const env:Environment=new Environment(grid,[f]);
  const blocked:ReadonlySet<number>=env.closedDoors();
  assert.equal(blocked.size,8);
  assert.deepEqual(new Set(fixtureCells(f,12)),blocked);
  assert.equal(coverBlockers(blocked,env.snapshot(),false,12).size,0);
  assert.equal(coverBlockers(blocked,env.snapshot(),true,12).size,8);
  const from={x:1.5,y:5.5},to={x:9.5,y:5.5};
  assert.equal(lineClearPoints(grid,from,to,coverBlockers(blocked,env.snapshot(),true,12)),false);
  assert.equal(lineClearPoints(grid,from,to,coverBlockers(blocked,env.snapshot(),false,12)),true);
  const path=grid.distances(61,blocked);assert.ok(path[69]>8,'route must go around car');
 }
});
test('car footprint rejects walls, edges, other objects and actors away from anchor',()=>{
 assert.doesNotThrow(()=>assertCarFootprints(grid,[car],new Set()));
 assert.throws(()=>assertCarFootprints(grid,[{...car,cell:0}],new Set()),/floor/);
 assert.throws(()=>assertCarFootprints(grid,[car],new Set([78])),/overlap/);
 assert.throws(()=>assertCarFootprints(grid,[car,{id:'lamp',name:'Lamp',kind:'light',radius:3,cell:78}],new Set()),/overlap/);
 const wall=new Grid(Array(12).fill('............'),[{id:'wall',axis:'x',x:6,y:5,kind:'wall'}]);
 assert.throws(()=>assertCarFootprints(wall,[car],new Set()),/wall/);
});
test('light obstruction uses the entire car footprint and source height',()=>{
 const env=new Environment(grid,[car]),fixtures=env.snapshot();
 assert.equal(furnitureOccludes(grid,{x:3,y:6.5},{x:8,y:6.5},1.2,.7,fixtures),true);
 assert.equal(furnitureOccludes(grid,{x:3,y:6.5},{x:8,y:6.5},3,1.6,fixtures),false);
});
