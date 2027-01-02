import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Grid} from '../../src/game/world/grid.ts';
import {fixtureCells} from '../../src/game/world/fixture-footprint.ts';
import {investigationTrail} from '../../src/game/ai/investigation-trail.ts';

test('every car tile projects the silhouette and route onto reachable floor in all orientations',()=>{
 const grid=new Grid(Array(12).fill('............')),observer=61;
 for(const rotation of [0,90,180,270] as const){
  const car={id:'car',name:'Car',kind:'furniture' as const,style:'car' as const,cover:'low' as const,cell:65,rotation};
  const blocked=new Set(fixtureCells(car,12)),distances=grid.distances(observer,blocked);
  for(const origin of blocked){
   const trail=investigationTrail(grid,origin,new Float64Array(grid.size),{x:1,y:0},blocked,{observer,fixtures:[car]});
   assert.ok(!blocked.has(trail.origin));
   assert.equal(trail.cells[0],trail.origin);
   for(const c of trail.cells){assert.ok(!blocked.has(c));assert.ok(distances[c]>=0);}
  }
 }
});
test('evidence across an unreachable wall projects to the guard side',()=>{
 const grid=new Grid(['...#...','...#...','...#...']);
 const trail=investigationTrail(grid,12,new Float64Array(grid.size),{x:1,y:0},new Set(),{observer:7});
 assert.ok(grid.point(trail.origin).x<3);
 assert.ok(trail.cells.every(c=>grid.distances(7)[c]>=0));
});
