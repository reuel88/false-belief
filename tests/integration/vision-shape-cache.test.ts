import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Grid} from '../../src/game/world/grid.ts';
import {visionShape} from '../../src/rendering/vision-shape.ts';
const rows=['########','#......#','#......#','#......#','########'];
const edges=[{id:'door',axis:'x' as const,x:4,y:2,kind:'door' as const}];
test('cached cones match cold geometry after every relevant input changes',()=>{
 const grid=new Grid(rows,edges),blocked=new Set<number>();
 for(const origin of [{x:2.5,y:2.5},{x:3.2,y:1.5}])for(const facing of [{x:1,y:0},{x:0,y:1}])for(const range of [3,7])for(const angle of [30,90,360]){
  for(const cells of [[],[grid.edgeToken('door')],[19],[20,19]]){
   blocked.clear();cells.forEach(c=>blocked.add(c));
   const cold=visionShape(new Grid(rows,edges),origin,facing,range,blocked,angle);
   assert.equal(visionShape(grid,origin,facing,range,blocked,angle),cold);
   assert.equal(visionShape(grid,origin,facing,range,new Set([...blocked].reverse()),angle),cold);
  }
 }
});
test('cache eviction and replacement grids cannot reuse stale geometry',()=>{
 const grid=new Grid(rows,edges),origin={x:2.5,y:2.5},facing={x:1,y:0},blocked=new Set<number>();
 const first=visionShape(grid,origin,facing,5,blocked);
 for(let i=0;i<300;i++)visionShape(grid,{x:2.5+i/1000,y:2.5},facing,5,blocked);
 assert.equal(visionShape(grid,origin,facing,5,blocked),first);
 const changed=new Grid(rows.map((r,i)=>i===2?'#..#...#':r),edges);
 assert.notEqual(visionShape(changed,origin,facing,5,blocked),first);
});
