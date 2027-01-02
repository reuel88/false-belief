import {test} from 'node:test';
import assert from 'node:assert/strict';
import {moveObjectGroup,deleteObjectGroup} from '../../src/editor/object-group.ts';
import type {Scenario} from '../../src/scenarios/scenario.ts';
const draft=():Scenario=>({schemaVersion:2,boundaries:[],name:'Group',seed:1,rows:Array(6).fill('......'),spawn:0,exit:0,objective:5,guards:[{id:'A',name:'A',spawn:30,patrol:[30],facing:{x:1,y:0}}],fixtures:[{id:'a',kind:'light',name:'a',cell:7,radius:2},{id:'b',kind:'light',name:'b',cell:8,radius:2}]});
test('group translation can enter another selected object’s old cell',()=>{
 const s=draft(),next=moveObjectGroup(s,['fixture:a:','fixture:b:'],1,0);
 assert.deepEqual(next.fixtures.map(f=>f.cell),[8,9]);assert.deepEqual(s.fixtures.map(f=>f.cell),[7,8]);
});
test('collision and out-of-bounds moves reject the whole group',()=>{
 const s=draft();s.objective=9;
 assert.throws(()=>moveObjectGroup(s,['fixture:a:','fixture:b:'],1,0),/overlap/);
 assert.throws(()=>moveObjectGroup(s,['fixture:a:','fixture:b:'],-2,0),/floor tiles/);
 assert.deepEqual(s.fixtures.map(f=>f.cell),[7,8]);
});
test('group deletion removes selected objects and unplaces required markers',()=>{
 const next=deleteObjectGroup(draft(),['fixture:a:','fixture:b:','player::']);
 assert.equal(next.fixtures.length,0);assert.equal(next.spawn,-1);assert.equal(next.guards.length,1);
});
