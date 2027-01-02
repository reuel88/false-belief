import test from 'node:test';
import assert from 'node:assert/strict';
import {placeObject} from '../../src/editor/object-commands.ts';
import type {Scenario} from '../../src/scenarios/scenario.ts';
const draft=():Scenario=>({schemaVersion:2,name:'Garage',seed:1,rows:Array(8).fill('........'),boundaries:[],fixtures:[],guards:[],spawn:-1,exit:-1,objective:-1});
test('placement validates the chosen car rotation before committing',()=>{
 const s=draft();
 const next=placeObject(s,'car',27,90);
 assert.equal(next.fixtures[0].kind==='furniture'&&next.fixtures[0].rotation,90);
 assert.equal(s.fixtures.length,0);
 assert.throws(()=>placeObject(s,'car',24,90),/entire car/);
});
test('rotated placement refuses an occupied part of the footprint',()=>{
 const s=draft();s.spawn=26;
 assert.throws(()=>placeObject(s,'car',27,90),/overlap/);
});
