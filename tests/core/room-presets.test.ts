import test from 'node:test';
import assert from 'node:assert/strict';
import {captureRoom,placeRoomPreset,parseRoomPreset} from '../../src/editor/room-presets.ts';
import {drawRoom} from '../../src/editor/room-commands.ts';
import {editBoundary} from '../../src/editor/boundary-commands.ts';
import type {Scenario} from '../../src/scenarios/scenario.ts';
const blank=():Scenario=>({schemaVersion:2,name:'House',seed:1,rows:Array(16).fill(' '.repeat(24)),boundaries:[],fixtures:[],guards:[],spawn:-1,exit:-1,objective:-1});
function source(){let s=drawRoom(blank(),{left:1,top:1,right:8,bottom:7});s=editBoundary(s,'x',1,3,'door');s.fixtures.push({id:'light',name:'Light',kind:'light',cell:52,mounting:'ceiling',radius:3},{id:'switch',name:'Switch',kind:'switch',cell:49,lightIds:['light']},{id:'car',name:'Car',kind:'furniture',style:'car',cover:'low',cell:100});return s;}
test('furnished room presets rotate geometry, doors and cars through every quarter turn',()=>{
 const s=source(),preset=captureRoom(s,25,'Garage');
 for(let turns=0;turns<4;turns++){const n=placeRoomPreset(blank(),preset,2*24+10,turns);assert.equal(n.fixtures.length,4);assert.equal(n.fixtures.find(f=>f.id==='car')?.kind==='furniture'&&(n.fixtures.find(f=>f.id==='car') as any).rotation,turns*90);assert.equal(n.boundaries!.filter(e=>e.kind==='door').length,1);}
 assert.deepEqual(parseRoomPreset(JSON.parse(JSON.stringify(preset))),preset);
});
test('repeated room placement remaps internal links and refuses occupied destinations atomically',()=>{
 const p=captureRoom(source(),25,'Garage'),a=placeRoomPreset(blank(),p,0,0),b=placeRoomPreset(a,p,10,0);
 const switches=b.fixtures.filter(f=>f.kind==='switch');assert.notEqual(switches[0].id,switches[1].id);assert.notEqual(switches[0].lightIds[0],switches[1].lightIds[0]);
 assert.throws(()=>placeRoomPreset(b,p,0,0),/empty canvas/);assert.equal(b.fixtures.length,8);assert.throws(()=>placeRoomPreset(blank(),p,23,1),/entire room/);
});
test('room capture omits people, mission markers and external light links',()=>{
 const s=source();s.spawn=26;s.exit=26;s.objective=27;s.fixtures.push({id:'outside',kind:'light',name:'Outside',cell:200,radius:3});s.fixtures=s.fixtures.map(f=>f.kind==='switch'?{...f,lightIds:[...f.lightIds,'outside']}:f);const p=captureRoom(s,25,'Garage');assert.equal(p.source.spawn,-1);assert.equal(p.source.guards.length,0);assert.deepEqual(p.source.fixtures.find(f=>f.kind==='switch')?.kind==='switch'&&(p.source.fixtures.find(f=>f.kind==='switch') as any).lightIds,['light']);
});
