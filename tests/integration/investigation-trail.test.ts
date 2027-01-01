import test from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../../src/game/world/grid.ts';
import { investigationTrail } from '../../src/game/ai/investigation-trail.ts';
import { GuardAgent } from '../../src/game/ai/guard-agent.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import type { Observation } from '../../src/game/ai/perception.ts';
const grid=new Grid(['#########','#.......#','#.......#','#.......#','#########']);
const at=(x:number,y:number)=>grid.cell(x,y);
const empty:Observation={seen:null,heard:null,visible:new Set(),evidence:[]};
test('predicted footprints leave their anchor and avoid furniture and walls',()=>{
 const trail=investigationTrail(grid,at(3,2),new Float64Array(grid.size),{x:1,y:0},new Set([at(4,2)]));
 assert.equal(trail.origin,at(3,2));assert.equal(trail.cells.length,4);
 assert.equal(new Set(trail.cells).size,4);assert.ok(!trail.cells.includes(at(4,2)));
 for(let i=1;i<trail.cells.length;i++)assert.ok(grid.neighbours[trail.cells[i-1]].includes(trail.cells[i]));
});
test('a glimpse anchors a trail, the guard follows it, then returns to patrol without confirming an intruder',()=>{
 const controller=createGuardController();
 const guard=new GuardAgent(controller,{grid,spawn:at(7,3),exit:at(7,3),objective:at(7,1),guardSpawn:at(2,2),guardFacing:{x:1,y:0},patrol:[at(2,2)]},42,'A','A');
 guard.step({...empty,evidence:[{id:'glimpse',tick:1,sensor:'guard-vision',type:'glimpse',cells:[at(3,2)]}]},1);
 const trail=guard.snapshot().investigationTrail!;assert.equal(trail.origin,at(3,2));
 let followed=false,returned=false;
 for(let tick=2;tick<500;tick++){
  guard.step(empty,tick);const s=guard.snapshot();
  if(s.investigationTrail){assert.equal(s.investigationTrail.origin,trail.origin);if(s.guard===trail.cells.at(-1))followed=true;}
  assert.notEqual(s.mode,'search');
  if(s.mode==='patrol'){returned=true;assert.equal(s.investigationTrail,undefined);break;}
 }
 assert.ok(followed);assert.ok(returned);controller.dispose();
});
test('confirmed loss of sight anchors the ghost; renewed sight removes it',()=>{
 const controller=createGuardController();
 const guard=new GuardAgent(controller,{grid,spawn:at(7,3),exit:at(7,3),objective:at(7,1),guardSpawn:at(2,2),guardFacing:{x:1,y:0},patrol:[at(2,2)]},42,'A','A');
 guard.step({...empty,seen:at(5,2)},1);
 guard.step(empty,2);
 assert.equal(guard.snapshot().mode,'search');
 assert.equal(guard.snapshot().investigationTrail?.origin,at(5,2));
 guard.step({...empty,seen:at(6,2)},3);
 assert.equal(guard.snapshot().mode,'chase');assert.equal(guard.snapshot().investigationTrail,undefined);
 controller.dispose();
});
test('routes prefer a doorway over aimless forward movement',()=>{
 const door=at(3,3);
 const trail=investigationTrail(grid,at(2,2),new Float64Array(grid.size),{x:1,y:0},new Set(),{fixtures:[{id:'door',kind:'door',name:'Door',cell:door}]});
 assert.equal(trail.cells.at(-1),door);
 assert.equal(new Set(trail.cells).size,trail.cells.length);
});
test('routes target the far side of cover and avoid recently checked goals',()=>{
 const furniture={id:'cabinet',kind:'furniture' as const,name:'Cabinet',cell:at(4,2),cover:'tall' as const,style:'cabinet' as const};
 const trail=investigationTrail(grid,at(3,2),new Float64Array(grid.size),{x:1,y:0},new Set([furniture.cell]),{fixtures:[furniture],observer:at(2,2)});
 assert.equal(trail.cells.at(-1),at(5,2));assert.ok(!trail.cells.includes(furniture.cell));
 const alternate=investigationTrail(grid,at(3,2),new Float64Array(grid.size),{x:1,y:0},new Set([furniture.cell]),{fixtures:[furniture,{id:'door',kind:'door',name:'Door',cell:at(3,3)}],observer:at(2,2),visited:new Map([[at(3,3),10]]),tick:11});
 assert.equal(alternate.cells.at(-1),at(5,2));
});
test('guards inspect the anchor and endpoint, not intermediate footsteps',()=>{
 const controller=createGuardController();
 const guard=new GuardAgent(controller,{grid,spawn:at(7,3),exit:at(7,3),objective:at(7,1),guardSpawn:at(2,2),guardFacing:{x:1,y:0},patrol:[at(2,2)]},42,'A','A');
 guard.step({...empty,evidence:[{id:'glimpse',tick:1,sensor:'guard-vision',type:'glimpse',cells:[at(3,2)]}]},1);
 const trail=guard.snapshot().investigationTrail!;const stops=new Set<number>();
 for(let tick=2;tick<300;tick++){guard.step(empty,tick);const s=guard.snapshot();if(s.looking)stops.add(s.guard);if(s.mode==='patrol')break;}
 assert.deepEqual([...stops].sort((a,b)=>a-b),[trail.origin,trail.cells.at(-1)!].sort((a,b)=>a-b));
 controller.dispose();
});
test('edge-door trail ends across the threshold, not on its approach side',()=>{
 const room=new Grid(['#######','#.....#','#.....#','#######'],[{id:'door',kind:'door',axis:'x',x:4,y:2}]);
 const origin=room.cell(2,2);
 const trail=investigationTrail(room,origin,new Float64Array(room.size),{x:1,y:0},new Set(),{fixtures:[{id:'door',kind:'door',name:'Door',cell:room.cell(3,2),edgeId:'door'}]});
 assert.equal(trail.cells.at(-1),room.cell(4,2));
 assert.ok(trail.cells.includes(room.cell(3,2)));
});
test('observed open doors are preferred and cleared destinations are avoided',()=>{
 const fixtures=[{id:'near',kind:'door' as const,name:'Near',cell:at(3,2)},{id:'open',kind:'door' as const,name:'Open',cell:at(5,2)}];
 const open=investigationTrail(grid,at(2,2),new Float64Array(grid.size),{x:1,y:0},new Set(),{fixtures,openDoors:new Set(['open'])});
 // Legacy tile doors also need the open-door preference.
 const cleared=investigationTrail(grid,at(2,2),new Float64Array(grid.size),{x:1,y:0},new Set(),{fixtures,cleared:new Set([at(3,2)])});
 assert.ok(cleared.cells.includes(at(5,2)));
 assert.ok(open.cells.includes(at(5,2)));
});
test('delivered search claims assign a second guard to watch an exit',()=>{
 const controller=createGuardController();
 const level={grid,spawn:at(7,3),exit:at(7,3),objective:at(7,1),guardSpawn:at(2,2),guardFacing:{x:1,y:0},patrol:[at(2,2)],fixtures:[{id:'door',kind:'door' as const,name:'Door',cell:at(5,2)}]};
 const guard=new GuardAgent(controller,level,42,'B','B');
 guard.step({...empty,evidence:[{id:'glimpse',tick:1,sensor:'guard-vision',type:'glimpse',cells:[at(3,2)]}]},1,{reports:[],claims:[{sourceId:'A',area:null,origin:at(3,2),destination:at(3,3),sentAt:0,deliverAt:1,expiresAt:100}]});
 assert.equal(guard.snapshot().investigationTrail?.role,'watch-exit');
 assert.equal(guard.snapshot().investigationTrail?.cells.at(-1),at(5,2));
 controller.dispose();
});
