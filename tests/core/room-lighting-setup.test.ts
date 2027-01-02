import test from 'node:test';
import assert from 'node:assert/strict';
import {drawRoom} from '../../src/editor/room-commands.ts';
import {editBoundary} from '../../src/editor/boundary-commands.ts';
import {setupRoomLighting} from '../../src/editor/room-lighting.ts';
import type {Scenario} from '../../src/scenarios/scenario.ts';
function scene(){const s:Scenario={schemaVersion:2,name:'House',seed:1,rows:Array(10).fill(' '.repeat(12)),boundaries:[],fixtures:[],guards:[],spawn:-1,exit:-1,objective:-1};return editBoundary(drawRoom(s,{left:1,top:1,right:8,bottom:8}),'x',1,4,'door');}
const options=(s:Scenario)=>({cell:13,doorId:s.boundaries!.find(e=>e.kind==='door')!.id,count:2,radius:4,policy:'occupied' as const});
test('lighting setup creates linked ceiling lights and a switch beside the entrance atomically',()=>{
 const s=scene(),r=setupRoomLighting(s,options(s));assert.equal(s.fixtures.length,1);assert.equal(r.scenario.fixtures.length,4);assert.equal(r.lights.length,2);assert.ok([37,61].includes(r.switchCell));
 const sw=r.scenario.fixtures.find(f=>f.kind==='switch');assert.equal(sw?.kind==='switch'&&sw.lightIds.length,2);assert.equal(r.scenario.searchAreas![0].lighting,'occupied');assert.ok(r.scenario.fixtures.filter(f=>f.kind==='light').every(f=>f.kind==='light'&&f.radius===4&&f.mounting==='ceiling'));
});
test('additional setup reuses the entrance switch and preserves its links',()=>{
 const s=scene(),a=setupRoomLighting(s,options(s)),b=setupRoomLighting(a.scenario,{...options(s),count:1});assert.equal(b.reusedSwitch,true);assert.equal(b.scenario.fixtures.filter(f=>f.kind==='switch').length,1);const sw=b.scenario.fixtures.find(f=>f.kind==='switch');assert.equal(sw?.kind==='switch'&&sw.lightIds.length,3);assert.ok(!a.lights.includes(b.lights[0]));
});
test('blocked entrance fails without publishing partial lighting',()=>{
 const s=scene();s.fixtures.push({id:'a',kind:'furniture',name:'Cabinet',style:'cabinet',cover:'tall',cell:37},{id:'b',kind:'furniture',name:'Cabinet',style:'cabinet',cover:'tall',cell:61});assert.throws(()=>setupRoomLighting(s,options(s)),/free tile/);assert.equal(s.fixtures.length,3);
});
test('rooms need an entrance and valid counts; original lighting policy remains immutable',()=>{
 const s=scene();assert.throws(()=>setupRoomLighting(s,{...options(s),doorId:'missing'}),/door/);assert.throws(()=>setupRoomLighting(s,{...options(s),count:5}),/1–4/);assert.throws(()=>setupRoomLighting(s,{...options(s),radius:0}),/radius/);
 s.searchAreas=[{name:'Study',lighting:'always-on',cells:Array.from({length:7},(_,y)=>Array.from({length:7},(_,x)=>(y+1)*12+x+1)).flat()}];const r=setupRoomLighting(s,options(s));assert.equal(r.scenario.searchAreas![0].name,'Study');assert.equal(s.searchAreas[0].lighting,'always-on');
});
