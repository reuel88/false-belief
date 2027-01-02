import test from 'node:test';
import assert from 'node:assert/strict';
import {captureDraftGroup,placePrefab} from '../../src/editor/prefab-library.ts';
import type {Scenario} from '../../src/scenarios/scenario.ts';
const scene=():Scenario=>({schemaVersion:2,name:'Unfinished',seed:1,rows:Array(10).fill('..........'),boundaries:[],spawn:-1,exit:-1,objective:-1,guards:[],fixtures:[{id:'l',name:'Light',kind:'light',mounting:'ceiling',radius:7,cell:11},{id:'s',name:'Switch',kind:'switch',lightIds:['l','external'],cell:12},{id:'external',name:'Other light',kind:'light',radius:3,cell:18}]});
test('unfinished group copies preserve layout and remap only internal links',()=>{
 const s=scene(),p=captureDraftGroup(s,['l','s']),next=placePrefab(s,p,51);
 assert.equal(next.fixtures.length,5);assert.equal(next.fixtures[3].cell,51);assert.equal(next.fixtures[4].cell,52);
 const copied=next.fixtures[4];assert.equal(copied.kind,'switch');if(copied.kind==='switch')assert.deepEqual(copied.lightIds,[next.fixtures[3].id]);
 assert.deepEqual(s,scene());assert.notEqual(next.fixtures[3].id,'l');
});
test('a late collision rejects the entire group without partial mutations',()=>{
 const s=scene(),before=structuredClone(s),p=captureDraftGroup(s,['l','s']);
 assert.throws(()=>placePrefab(s,p,17),/reserved/);assert.deepEqual(s,before);
 assert.throws(()=>placePrefab(s,p,99),/outside/);assert.deepEqual(s,before);
});
test('capture refuses missing, duplicate, empty selections and wall doors',()=>{
 const s=scene();for(const ids of [[],['missing'],['l','l']])assert.throws(()=>captureDraftGroup(s,ids));
 s.fixtures.push({id:'d',name:'Door',kind:'door',edgeId:'edge',cell:15});assert.throws(()=>captureDraftGroup(s,['d']),/edge tools/);
});
