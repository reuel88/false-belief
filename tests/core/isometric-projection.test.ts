import test from 'node:test';
import assert from 'node:assert/strict';
import { isometricBounds, movementForView, projectDirection, projectIsometric, unprojectIsometric } from '../../src/rendering/isometric-projection.ts';

const near = (a: number, b: number) => assert.ok(Math.abs(a-b)<1e-8, `${a} != ${b}`);

test('projected cell centres map back to the exact distraction target on rectangular maps', () => {
  for (const [columns,rows] of [[24,16],[5,30],[40,5]]) {
    for(let y=0;y<rows;y++)for(let x=0;x<columns;x++) {
      const point={x:(x+.5)*32,y:(y+.5)*32};
      const screen=projectIsometric(point,rows),back=unprojectIsometric(screen,rows);
      assert.equal(Math.floor(back.x/32),x);assert.equal(Math.floor(back.y/32),y);
    }
  }
});

test('viewport contains every map corner with space for upright sprites', () => {
  for(const [columns,rows] of [[24,16],[5,30],[40,5]]) {
    const bounds=isometricBounds(columns,rows);
    for(const x of [0,columns*32])for(const y of [0,rows*32]) {
      const point=projectIsometric({x,y},rows);
      assert.ok(point.x>=0&&point.x<=bounds.width);
      assert.ok(point.y>=64&&point.y<bounds.height);
    }
  }
});

test('all eight free-movement inputs follow screen direction at unit world speed', () => {
  for(const x of [-1,0,1])for(const y of [-1,0,1]) {
    const world=movementForView({x,y},'isometric',true),screen=projectDirection(world);
    if(!x&&!y){assert.deepEqual(world,{x:0,y:0});continue;}
    near(Math.hypot(world.x,world.y),1);
    near(screen.x*y-screen.y*x,0);
    assert.ok(screen.x*x+screen.y*y>0);
  }
});

test('top-down and grid inputs retain their existing axis mapping', () => {
  for(const direction of [{x:0,y:-1},{x:1,y:0},{x:0,y:1},{x:-1,y:0}]) {
    assert.deepEqual(movementForView(direction,'top-down',true),direction);
    assert.deepEqual(movementForView(direction,'isometric',false),direction);
  }
});
