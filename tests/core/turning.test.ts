import test from 'node:test';
import assert from 'node:assert/strict';
import { facingMatches, turnToward } from '../../src/game/ai/turning.ts';
import { LookAround } from '../../src/game/ai/look-around.ts';
import { RoomSearch } from '../../src/game/ai/room-search.ts';
import { Grid } from '../../src/game/world/grid.ts';
import { uniformBelief } from '../../src/game/ai/belief.ts';

test('an about-face sweeps down-left, left, up-left, then up', () => {
  let facing = { x: 0, y: 1 };
  const up = { x: 0, y: -1 };
  for (const expected of [{x:-1,y:1},{x:-1,y:0},{x:-1,y:-1},up]) {
    facing = turnToward(facing, up, 45);
    assert.ok(facingMatches(facing, expected));
    assert.ok(Math.abs(Math.hypot(facing.x, facing.y) - 1) < 1e-9);
  }
});

test('turning crosses the angle boundary by the shortest route and stops at arbitrary bearings', () => {
  const vector = (degrees: number) => ({x:Math.cos(degrees*Math.PI/180),y:Math.sin(degrees*Math.PI/180)});
  assert.ok(facingMatches(turnToward(vector(170),vector(-170),45),vector(-170)));
  assert.ok(facingMatches(turnToward(vector(-170),vector(170),45),vector(170)));
  assert.ok(facingMatches(turnToward(vector(0),vector(117),90),vector(90)));
  assert.ok(facingMatches(turnToward(vector(90),vector(117),90),vector(117)));
});

test('look-around holds each direction only after the turn has arrived', () => {
  const look = new LookAround();
  const east = {x:1,y:0}, north = {x:0,y:-1};
  look.start('Inspecting',east,6);
  for(let i=0;i<10;i++) assert.ok(facingMatches(look.step(east).facing!,north));
  assert.ok(facingMatches(look.step(north).facing!,north));
  assert.ok(facingMatches(look.step(north).facing!,north));
  assert.ok(facingMatches(look.step(north).facing!,{x:0,y:1}));
});

test('room inspection waits for actual facing before counting its dwell', () => {
  const grid = new Grid(['...']);
  const search = new RoomSearch(grid,0,[{name:'Room',cells:[0,1,2],viewpoints:[0,2]}]);
  const belief = uniformBelief(grid), east = {x:1,y:0};
  search.plan(belief,0,false,east,2);
  for(let i=0;i<10;i++) assert.ok(facingMatches(search.plan(belief,0,false,east,2).facing!,{x:0,y:-1}));
  for(let i=0;i<2;i++) search.plan(belief,0,false,{x:0,y:-1},2);
  assert.ok(facingMatches(search.plan(belief,0,false,east,2).facing!,east));
});
