import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseScenario} from '../../src/scenarios/scenario.ts';
import {scaleReference} from '../../src/scenarios/scale-reference.ts';
import {OBJECT_DIMENSIONS,WORLD_SCALE} from '../../src/game/config/world-scale.ts';
import {HEIGHTS,furnitureHeight} from '../../src/game/world/elevation.ts';
import {fixtureCells} from '../../src/game/world/fixture-footprint.ts';
test('scale reference is a valid playable layout with matching car and furniture dimensions',()=>{
 const s=parseScenario(scaleReference());
 assert.equal(WORLD_SCALE.metresPerTile,1);
 assert.ok(WORLD_SCALE.doorHeight>WORLD_SCALE.standingHeight);
 for(const f of s.fixtures)if(f.kind==='furniture'){
  if(f.cover!=='none')assert.equal(furnitureHeight(f),OBJECT_DIMENSIONS[f.style].height);
  if(f.style==='car')assert.equal(fixtureCells(f,s.rows[0].length).length,OBJECT_DIMENSIONS.car.width*OBJECT_DIMENSIONS.car.length);
 }
});

test('crouched body height is distinct from the existing cover sample',()=>{
 assert.equal(WORLD_SCALE.crouchingHeight,1.2);
 assert.ok(WORLD_SCALE.crouchingHeight<WORLD_SCALE.standingHeight);
 assert.equal(HEIGHTS.crouching,.7);
});
