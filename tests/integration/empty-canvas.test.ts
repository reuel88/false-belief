import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../../src/game/world/grid.ts';
import { fits } from '../../src/game/world/movement.ts';
import { paintLayout } from '../../src/editor/layout-commands.ts';
import { draftPreview } from '../../src/editor/draft-preview.ts';
import { parseScenario, levelFromScenario, scenarioFromLevel, type Scenario } from '../../src/scenarios/scenario.ts';

const empty = ():Scenario=>({schemaVersion:2,boundaries:[],name:'Empty canvas',seed:42,rows:Array(5).fill('     '),spawn:-1,exit:-1,objective:-1,guards:[{id:'A',name:'Guard A',spawn:-1,facing:{x:1,y:0},patrol:[-1]}],fixtures:[]});

test('an empty draft previews without exposing placeholder actors or changing its terrain',()=>{
  const draft=empty(),before=structuredClone(draft),preview=draftPreview(draft);
  assert.equal(preview.level.grid.walkable.length,0);
  assert.equal(preview.level.grid.walls.size,0);
  assert.equal(preview.state.guards.length,0);
  assert.equal(preview.state.player,-1);
  assert.deepEqual(draft,before);
  assert.throws(()=>parseScenario(draft),/Player must be on a floor tile/);
});

test('paint an irregular room, place actors, and preserve its empty space through export/import',()=>{
  let draft=empty();
  for(const cell of [6,7,8,11,16,17])draft=paintLayout(draft,'floor',cell,'A');
  draft=paintLayout(draft,'player',6,'A');
  draft=paintLayout(draft,'exit',7,'A');
  draft=paintLayout(draft,'data',17,'A');
  draft=paintLayout(draft,'guard',8,'A');
  assert.deepEqual(draft.guards[0].patrol,[8]);
  const restored=scenarioFromLevel(levelFromScenario(parseScenario(JSON.parse(JSON.stringify(draft)))));
  assert.deepEqual(restored.rows,draft.rows);
  assert.equal(draftPreview(draft).state.guards.length,1);
  assert.throws(()=>paintLayout(draft,'erase-floor',8,'A'),/Move the object or route/);
  draft=paintLayout(draft,'erase-floor',16,'A');
  assert.equal(draft.rows[3][1],' ');
  assert.throws(()=>parseScenario(draft),/connected/);
  assert.doesNotThrow(()=>draftPreview(draft));
});

test('void blocks grid and continuous movement without becoming a visible wall',()=>{
  const grid=new Grid(['     ',' ... ',' .   ',' ... ','     ']);
  assert.equal(grid.walls.size,0);
  assert.equal(grid.move(6,{x:-1,y:0}),6);
  assert.equal(fits(grid,{x:.9,y:1.5}),false);
  assert.equal(grid.lineClear(8,18),false);
  assert.equal(grid.distances(6)[18],4);
});
