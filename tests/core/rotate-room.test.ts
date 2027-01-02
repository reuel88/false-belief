import test from 'node:test';
import assert from 'node:assert/strict';
import {rotateRoom} from '../../src/editor/rotate-room.ts';
import {drawRoom,buildingRooms} from '../../src/editor/room-commands.ts';
import {editBoundary} from '../../src/editor/boundary-commands.ts';
import type {Scenario} from '../../src/scenarios/scenario.ts';
function scene(){const s:Scenario={schemaVersion:2,name:'House',seed:1,rows:Array(16).fill(' '.repeat(24)),boundaries:[],fixtures:[],guards:[],spawn:-1,exit:-1,objective:-1};return editBoundary(drawRoom(s,{left:1,top:1,right:8,bottom:7}),'x',1,3,'door');}
test('room rotation preserves fixture identity and links while rotating car footprints',()=>{
 const s=scene();s.fixtures.push({id:'lamp',kind:'light',mounting:'ceiling',name:'Ceiling',cell:52,radius:3},{id:'switch',kind:'switch',name:'Switch',cell:49,lightIds:['lamp']},{id:'car',kind:'furniture',name:'Car',style:'car',cover:'low',cell:100});
 const n=rotateRoom(s,25,1);assert.equal(n.fixtures.length,s.fixtures.length);assert.deepEqual(n.fixtures.map(f=>f.id).sort(),s.fixtures.map(f=>f.id).sort());const car=n.fixtures.find(f=>f.id==='car');assert.equal(car?.kind==='furniture'&&car.rotation,90);const sw=n.fixtures.find(f=>f.id==='switch');assert.deepEqual(sw?.kind==='switch'&&sw.lightIds,['lamp']);assert.equal(buildingRooms(n)[0].length,42);assert.equal(s.fixtures.find(f=>f.id==='car')?.cell,100);
});
test('rotates actor positions, facings and local routine stops while keeping outside destinations',()=>{
 let s=scene();s=drawRoom(s,{left:12,top:1,right:16,bottom:5});s.spawn=50;s.exit=50;s.objective=51;
 s.guards=[{id:'A',name:'Owner',spawn:52,facing:{x:1,y:0},patrol:[52,37],patrolSettings:[{behavior:'face',facing:{x:1,y:0}},null],personSettings:{pursuit:true,reportPost:52,safeCell:37}}];
 s.civilians=[{id:'B',name:'Resident',role:'office-worker',spawn:76,facing:{x:0,y:1},routine:[{cell:76,activity:'work',duration:5,facing:{x:0,y:1}},{cell:37,activity:'snack',duration:4,facing:{x:1,y:0}}],safeCell:37,reportPost:76}];
 const n=rotateRoom(s,25,1);assert.equal(n.spawn,53);assert.deepEqual(n.guards[0].facing,{x:0,y:1});assert.equal(n.guards[0].patrol[1],37);assert.equal(n.guards[0].personSettings!.safeCell,37);assert.deepEqual(n.civilians![0].facing,{x:-1,y:0});assert.equal(n.civilians![0].routine[1].cell,37);
});
test('four clockwise rotations restore spatial data and conflicts leave the original untouched',()=>{
 const s=scene();let n=s;for(let i=0;i<4;i++)n=rotateRoom(n,25,1);assert.deepEqual(n.rows,s.rows);assert.deepEqual(n.fixtures,s.fixtures);assert.deepEqual(n.boundaries!.map(e=>[e.axis,e.x,e.y,e.kind]).sort(),s.boundaries!.map(e=>[e.axis,e.x,e.y,e.kind]).sort());
 const blocked=drawRoom(s,{left:1,top:7,right:8,bottom:9});assert.throws(()=>rotateRoom(blocked,25,1),/empty canvas/);assert.deepEqual(blocked.rows[7].slice(1,8),'.......');
});
