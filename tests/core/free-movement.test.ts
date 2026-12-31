import test from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../../src/game/world/grid.ts';
import { MOVEMENT, cellCenter, distance, fits, moveBody, lineClearPoints, occupiedCells, seesPoint } from '../../src/game/world/movement.ts';
import { perceive } from '../../src/game/ai/perception.ts';
import { VisualDetection } from '../../src/game/ai/visual-detection.ts';

const grid=new Grid(['########','#......#','#..#...#','#......#','#......#','########']);
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-7,`${a} differs from ${b}`);

test('body collision slides along walls, respects radius and cannot tunnel',()=>{
  const start={x:2.5,y:2.5};
  const stopped=moveBody(grid,start,{x:5,y:0},new Set());
  assert.ok(stopped.x<=3-MOVEMENT.radius);assert.ok(stopped.x>2.6);assert.ok(fits(grid,stopped));
  const slid=moveBody(grid,{x:1.3,y:2.5},{x:-2,y:1},new Set());
  assert.ok(slid.x>=1+MOVEMENT.radius);near(slid.y,3.5);
  const door=grid.cell(2,3),blocked=new Set([door]);
  const closed=moveBody(grid,{x:2.5,y:2.5},{x:0,y:2},blocked);
  assert.ok(closed.y<=3-MOVEMENT.radius);assert.ok(fits(grid,closed,blocked));
  assert.ok(occupiedCells(grid,{x:2.5,y:2.85}).includes(door));
});

test('circular bodies cannot cut between diagonally touching solid tiles',()=>{
  const corner=new Grid(['#####','#.#.#','##..#','#...#','#####']);
  const result=moveBody(corner,{x:1.5,y:1.5},{x:2,y:2},new Set());
  assert.ok(result.x<2&&result.y<2);assert.ok(fits(corner,result));
  assert.equal(lineClearPoints(corner,{x:1.5,y:1.5},{x:2.5,y:2.5}),false);
});

test('continuous perception distinguishes positions inside the same tile',()=>{
  const from={x:1.5,y:1.5},facing={x:1,y:0},player=grid.cell(2,2);
  const visible={x:2.9,y:2.1},hidden={x:2.1,y:2.9};
  assert.equal(seesPoint(grid,from,facing,visible,6,new Set()),true);
  assert.equal(seesPoint(grid,from,facing,hidden,6,new Set()),false);
  const see=(p:typeof from)=>perceive(grid,grid.cell(1,1),facing,player,[],()=>.1,1,undefined,new Set(),new Set(),false,{guard:from,player:p});
  const raw=see(visible);assert.equal(raw.seen,player);assert.deepEqual(raw.seenPosition,visible);near(raw.seenDistance!,distance(from,visible));
  assert.equal(see(hidden).seen,null);assert.equal(see(hidden).seenPosition,undefined);
  const glimpse=new VisualDetection().update(grid,grid.cell(1,1),raw,1,true,false,0);
  assert.equal(glimpse.seen,null);assert.equal(glimpse.seenPosition,undefined);
});

test('continuous hearing measures exact positions when sound passes through walls',()=>{
  const guard=grid.cell(1,1),source=grid.cell(3,1),from=cellCenter(grid,guard);
  const hear=(x:number)=>perceive(grid,guard,{x:-1,y:0},grid.cell(6,4),[{source,position:{x,y:1.5},kind:'footstep',range:2}],()=>.1,1,undefined,new Set(),new Set(),true,{guard:from,player:{x:6.5,y:4.5}}).heard;
  assert.ok(hear(3.4));assert.equal(hear(3.6),null);
});
