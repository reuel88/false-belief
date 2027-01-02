import test from 'node:test';
import assert from 'node:assert/strict';
import {renameRoom} from '../../src/editor/room-details-commands.ts';
import {drawRoom} from '../../src/editor/room-commands.ts';
import type {Scenario} from '../../src/scenarios/scenario.ts';
function scene(){const s:Scenario={schemaVersion:2,name:'House',seed:1,rows:Array(10).fill(' '.repeat(12)),boundaries:[],fixtures:[],guards:[],spawn:-1,exit:-1,objective:-1};return drawRoom(drawRoom(s,{left:1,top:1,right:5,bottom:5}),{left:5,top:1,right:9,bottom:5});}
test('naming a selected room creates complete metadata without modifying geometry',()=>{
 const s=scene(),n=renameRoom(s,13,'  Study  ');assert.equal(n.searchAreas![0].name,'Study');assert.equal(n.searchAreas!.length,2);assert.deepEqual(n.rows,s.rows);assert.deepEqual(n.boundaries,s.boundaries);assert.equal(s.searchAreas,undefined);
});
test('renaming preserves lighting policy and refuses duplicate or invalid names',()=>{
 let s=renameRoom(scene(),13,'Study');s.searchAreas=s.searchAreas!.map((a,i)=>({...a,lighting:i===0?'occupied':'always-on'}));const n=renameRoom(s,13,'Office');assert.equal(n.searchAreas![0].lighting,'occupied');assert.equal(n.searchAreas![1].lighting,'always-on');assert.throws(()=>renameRoom(n,17,'office'),/already uses/);assert.throws(()=>renameRoom(n,13,' '),/1–100/);assert.throws(()=>renameRoom(n,0,'Hall'),/Select a room/);
});
