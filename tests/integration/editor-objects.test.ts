import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SCENARIO } from '../../src/scenarios/scenario.ts';
import { placeObject, removeObjects } from '../../src/editor/object-commands.ts';
import { objectTools } from '../../src/editor/object-catalog.ts';
const draft=():import('../../src/scenarios/scenario.ts').Scenario=>({...structuredClone(DEFAULT_SCENARIO),fixtures:[]});
test('every catalog preset can be placed without mutating its source',()=>{
  for(const tool of objectTools){
    const s=draft(),before=structuredClone(s);
    const next=placeObject(s,tool,2*23+5);
    assert.equal(next.fixtures.length,1);assert.deepEqual(s,before);
  }
});
test('placement refuses collisions and keeps IDs unique after a move',()=>{
  const s=placeObject(draft(),'lamp',2*23+5);
  assert.throws(()=>placeObject(s,'desk',2*23+5));
  const moved={...s,fixtures:s.fixtures.map(f=>({...f,cell:2*23+6}))};
  const next=placeObject(moved,'lamp',2*23+5);
  assert.equal(new Set(next.fixtures.map(f=>f.id)).size,2);
});
test('removing light cleans switch links; removing door cleans boundary',()=>{
  const s=structuredClone(DEFAULT_SCENARIO);
  const light=s.fixtures.find(f=>f.kind==='light')!;
  const door=s.fixtures.find(f=>f.kind==='door'&&f.edgeId)!;
  const next=removeObjects(s,[light.id,door.id]);
  assert.ok(next.fixtures.every(f=>f.kind!=='switch'||!f.lightIds.includes(light.id)));
  assert.ok(door.kind==='door'&&!next.boundaries?.some(e=>e.id===door.edgeId));
  assert.equal(s.fixtures.length-next.fixtures.length,2);
});

import { placeFixtureTemplate } from '../../src/editor/fixture-template.ts';
import { editBoundary } from '../../src/editor/boundary-commands.ts';
test('templates preserve properties but clear cross-object links and identity',()=>{
  const next=placeFixtureTemplate(draft(),{id:'original',kind:'switch',name:'Office switch',cell:0,lightIds:['external']},51);
  const f=next.fixtures[0];assert.notEqual(f.id,'original');assert.equal(f.name,'Office switch');
  assert.ok(f.kind==='switch');assert.deepEqual(f.lightIds,[]);
  assert.throws(()=>placeFixtureTemplate(draft(),{id:'door',kind:'door',edgeId:'edge',name:'door',cell:1},51));
});
test('boundary commands allow unfinished rooms but reject invalid coordinates',()=>{
  const s=draft();assert.throws(()=>editBoundary(s,'x',-1,1,'wall'));
  let next=s;
  for(let y=0;y<s.rows.length;y++)next=editBoundary(next,'x',5,y,'wall');
  assert.ok(next.boundaries?.some(e=>e.x===5));assert.notDeepEqual(next,s);
});
