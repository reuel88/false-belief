import test from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../../src/game/world/grid.ts';
import { Environment,lightCoverage } from '../../src/game/world/environment.ts';
import { HEIGHTS } from '../../src/game/world/elevation.ts';
const grid=new Grid(Array.from({length:7},()=>'.'.repeat(9)));
const cell=(x:number)=>grid.cell(x,3);
test('ceiling lights shine over counters while lamps and tall cabinets cast longer shadows',()=>{
 for(const cover of ['low','tall'] as const){
  const env=new Environment(grid,[{id:'f',name:'f',kind:'furniture',style:'counter',cover,cell:cell(3)}]);
  const light={id:'l',name:'l',kind:'light' as const,cell:cell(1),radius:8};
  const coverage=(mounting:'ceiling'|'lamp')=>lightCoverage(grid,{...light,mounting},env.closedDoors(),env.snapshot());
  assert.equal(coverage('ceiling').includes(cell(6)),cover==='low');
  assert.equal(coverage('lamp').includes(cell(6)),false);
 }
});
test('standing exposure can be lit above a shadowed floor; lamp operates directly',()=>{
 const env=new Environment(grid,[{id:'l',name:'lamp',kind:'light',mounting:'lamp',cell:cell(1),radius:8},{id:'f',name:'counter',kind:'furniture',style:'counter',cover:'low',cell:cell(3)}]);
 assert.equal(env.illumination()[cell(5)],0);
 assert.ok(env.illumination(HEIGHTS.standing)[cell(5)]>0);
 assert.equal(env.illumination(HEIGHTS.crouching)[cell(5)],0);
 assert.ok(env.interactions(cell(1)).some(i=>i.id==='l'));
 env.interact('l',cell(1));assert.equal(env.illumination(HEIGHTS.standing)[cell(5)],0);
});
