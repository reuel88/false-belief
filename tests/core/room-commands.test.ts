import test from 'node:test';
import assert from 'node:assert/strict';
import {buildingRooms,drawRoom,resizeRoom,moveRoom,deleteRoom,roomCells,roomEdgeKey} from '../../src/editor/room-commands.ts';
import {editBoundary} from '../../src/editor/boundary-commands.ts';
import {parseScenario,serializeScenario,type Scenario} from '../../src/scenarios/scenario.ts';
const blank=():Scenario=>({schemaVersion:2,name:'House',seed:42,rows:Array(12).fill(' '.repeat(16)),boundaries:[],fixtures:[],guards:[],spawn:-1,exit:-1,objective:-1});
const box=(left:number,top:number,right:number,bottom:number)=>({left,top,right,bottom});
const cells=(left:number,top:number,right:number,bottom:number)=>roomCells(box(left,top,right,bottom),16);
const unique=(s:Scenario)=>assert.equal(new Set(s.boundaries!.map(roomEdgeKey)).size,s.boundaries!.length);
test('drawing adjacent rooms creates floors, one shared wall, and distinct room selection',()=>{
 const original=blank(),a=drawRoom(original,box(1,1,5,5)),b=drawRoom(a,box(5,1,9,5));
 assert.equal(original.boundaries!.length,0);assert.equal(a.boundaries!.length,16);assert.equal(b.boundaries!.length,28);unique(b);
 assert.deepEqual(buildingRooms(b).map(r=>r.length),[16,16]);
 const door=editBoundary(b,'x',5,2,'door');assert.equal(buildingRooms(door).length,2);
 const joined=editBoundary(door,'x',5,2,'wall',true);assert.equal(buildingRooms(joined).length,1);
});
test('exterior resizing moves walls and removes old floor without touching neighbours',()=>{
 const s=drawRoom(blank(),box(2,2,6,6));const grown=resizeRoom(s,cells(2,2,6,6),cells(1,2,7,6));
 assert.equal(buildingRooms(grown)[0].length,24);unique(grown);
 const shrunk=resizeRoom(grown,cells(1,2,7,6),cells(3,2,6,6));assert.equal(shrunk.rows[2][1],' ');assert.equal(buildingRooms(shrunk)[0].length,12);
});
test('a shared wall can move in both directions without holes or duplicate walls',()=>{
 const s=drawRoom(drawRoom(blank(),box(1,1,5,5)),box(5,1,9,5));
 const grown=resizeRoom(s,cells(1,1,5,5),cells(1,1,6,5));assert.deepEqual(buildingRooms(grown).map(r=>r.length),[20,12]);unique(grown);
 const shrunk=resizeRoom(grown,cells(1,1,6,5),cells(1,1,4,5));assert.deepEqual(buildingRooms(shrunk).map(r=>r.length),[12,20]);assert.equal(shrunk.rows[2].slice(1,9),'........');unique(shrunk);
 assert.throws(()=>resizeRoom(s,cells(1,1,5,5),cells(1,1,9,5)),/neighbouring room/);
});
test('doors retain identities and settings when their wall moves',()=>{
 let s=drawRoom(drawRoom(blank(),box(1,1,5,5)),box(5,1,9,5));s=editBoundary(s,'x',5,2,'door');
 const id=s.fixtures[0].id,next=resizeRoom(s,cells(1,1,5,5),cells(1,1,6,5));
 assert.equal(next.fixtures[0].id,id);assert.equal(next.boundaries!.find(e=>e.kind==='door')!.x,6);assert.equal(next.fixtures[0].cell,s.fixtures[0].cell+1);unique(next);
 assert.throws(()=>resizeRoom(s,cells(1,1,5,5),cells(1,3,5,5)),/door/);
});
test('room shrink and wall construction protect furniture, actors and routine stops',()=>{
 let s=drawRoom(blank(),box(1,1,8,8));s={...s,spawn:17,fixtures:[{id:'car',kind:'furniture',name:'Car',cell:35,style:'car',cover:'low'}]};
 assert.throws(()=>resizeRoom(s,cells(1,1,8,8),cells(2,1,8,8)),/object or routine/);
 assert.throws(()=>drawRoom(s,box(1,1,4,8)),/cut through/);
 assert.throws(()=>deleteRoom(s,cells(1,1,8,8)),/objects and routine/);
});
test('moving a furnished room preserves links, local routes, and outside destinations',()=>{
 let s=drawRoom(blank(),box(1,1,5,5));s={...s,spawn:17,exit:17,objective:18,fixtures:[{id:'light',name:'Light',kind:'light',mounting:'ceiling',cell:34,radius:4},{id:'switch',name:'Switch',kind:'switch',cell:33,lightIds:['light']}],guards:[{id:'A',name:'Owner',spawn:19,facing:{x:1,y:0},patrol:[19,35],routine:[{cell:19,activity:'work',duration:10,facing:{x:1,y:0}},{cell:35,activity:'snack',duration:5,facing:{x:1,y:0}}],personSettings:{pursuit:true,reportPost:19,safeCell:35}}]};
 const next=moveRoom(s,cells(1,1,5,5),5,2),offset=37;assert.equal(next.spawn,17+offset);assert.equal(next.fixtures[1].cell,33+offset);assert.deepEqual(next.fixtures[1].kind==='switch'&&next.fixtures[1].lightIds,['light']);assert.deepEqual(next.guards[0].patrol,[19+offset,35+offset]);assert.equal(next.guards[0].routine![0].cell,19+offset);assert.equal(next.guards[0].personSettings!.safeCell,35+offset);assert.equal(next.rows[1][1],' ');unique(next);
 const roundTrip=parseScenario(serializeScenario(next));assert.deepEqual(roundTrip.rows,next.rows);assert.deepEqual(roundTrip.boundaries,next.boundaries);
});
test('moving an attached room leaves a wall behind and carries its shared door',()=>{
 let s=drawRoom(drawRoom(blank(),box(1,1,5,5)),box(5,1,9,5));s=editBoundary(s,'x',5,2,'door');
 const next=moveRoom(s,cells(5,1,9,5),0,6);assert.equal(next.boundaries!.find(e=>e.axis==='x'&&e.x===5&&e.y===2)?.kind,'wall');assert.equal(next.boundaries!.find(e=>e.kind==='door')!.y,8);unique(next);assert.equal(buildingRooms(next).length,2);
});
test('room edits preserve lighting policy and names and cannot overwrite other rooms',()=>{
 let s=drawRoom(blank(),box(1,1,5,5));s.searchAreas=[{name:'Study',lighting:'occupied',cells:cells(1,1,5,5)}];
 const next=resizeRoom(s,cells(1,1,5,5),cells(1,1,6,5));assert.equal(next.searchAreas![0].name,'Study');assert.equal(next.searchAreas![0].lighting,'occupied');assert.equal(next.searchAreas![0].cells.length,20);
 const joined=drawRoom(s,box(7,1,11,5));assert.throws(()=>moveRoom(joined,cells(1,1,5,5),6,0),/empty canvas/);
});
test('empty room deletion preserves its neighbour and undo can retain the original document',()=>{
 const s=drawRoom(drawRoom(blank(),box(1,1,5,5)),box(5,1,9,5)),next=deleteRoom(s,cells(1,1,5,5));
 assert.equal(buildingRooms(next).length,1);assert.equal(buildingRooms(s).length,2);assert.equal(next.boundaries!.filter(e=>e.axis==='x'&&e.x===5).length,4);unique(next);
});
test('interior wall stubs move with the room instead of being stranded',()=>{
 let s=drawRoom(blank(),box(1,1,6,6));s=editBoundary(s,'x',3,2,'wall');
 assert.equal(buildingRooms(s).length,1);const id=s.boundaries!.find(e=>e.axis==='x'&&e.x===3&&e.y===2)!.id;
 const next=moveRoom(s,cells(1,1,6,6),6,0);assert.equal(next.boundaries!.find(e=>e.id===id)!.x,9);unique(next);
 assert.throws(()=>resizeRoom(s,cells(1,1,6,6),cells(4,1,6,6)),/interior walls/);
});
test('adding doors preserves named room lighting policies',()=>{
 let s=drawRoom(drawRoom(blank(),box(1,1,5,5)),box(5,1,9,5));s.searchAreas=[{name:'Study',lighting:'occupied',cells:cells(1,1,5,5)},{name:'Hall',lighting:'always-on',cells:cells(5,1,9,5)}];
 const next=editBoundary(s,'x',5,2,'door');assert.deepEqual(next.searchAreas!.map(a=>[a.name,a.lighting]),[['Study','occupied'],['Hall','always-on']]);
});
test('resizing protects pursuit actors’ safe and reporting destinations',()=>{
 const s=drawRoom(blank(),box(1,1,6,6));s.guards=[{id:'A',name:'Owner',spawn:35,facing:{x:1,y:0},patrol:[35],personSettings:{pursuit:true,reportPost:17,safeCell:17}}];
 assert.throws(()=>resizeRoom(s,cells(1,1,6,6),cells(2,1,6,6)),/routine stop/);
});
test('a detached room can return to its shared wall or attach on another side',()=>{
 const original=drawRoom(drawRoom(blank(),box(1,1,5,5)),box(5,1,9,5));
 const away=moveRoom(original,cells(5,1,9,5),5,0);
 const back=moveRoom(away,cells(10,1,14,5),-5,0);
 assert.deepEqual(back.rows,original.rows);assert.equal(back.boundaries!.length,28);unique(back);
 const below=moveRoom(away,cells(10,1,14,5),-9,4);
 assert.deepEqual(buildingRooms(below).map(r=>r.length),[16,16]);assert.equal(below.boundaries!.length,28);unique(below);
});
test('reattaching preserves the moving door or an existing neighbour door',()=>{
 let s=drawRoom(drawRoom(blank(),box(1,1,5,5)),box(5,1,9,5));s=editBoundary(s,'x',5,2,'door');
 const door=s.fixtures[0],away=moveRoom(s,cells(5,1,9,5),5,0),back=moveRoom(away,cells(10,1,14,5),-5,0);
 assert.equal(back.fixtures[0].id,door.id);assert.equal(back.boundaries!.filter(e=>e.kind==='door').length,1);unique(back);
 let neighbour=drawRoom(drawRoom(blank(),box(1,1,5,5)),box(10,1,14,5));neighbour=editBoundary(neighbour,'x',5,2,'door');
 const existing=neighbour.fixtures[0],joined=moveRoom(neighbour,cells(10,1,14,5),-5,0);
 assert.deepEqual(joined.fixtures[0],existing);assert.ok(joined.boundaries!.some(e=>e.id===(existing.kind==='door'&&existing.edgeId)));unique(joined);
 const conflicting=editBoundary(neighbour,'x',10,2,'door');assert.throws(()=>moveRoom(conflicting,cells(10,1,14,5),-5,0),/Two doors/);
});
