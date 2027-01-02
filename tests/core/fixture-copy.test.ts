import test from 'node:test';
import assert from 'node:assert/strict';
import {placeFixtureTemplate,fixtureTool} from '../../src/editor/fixture-template.ts';
import {editHistory,undoHistory} from '../../src/editor/editor-model.ts';
import type {Scenario} from '../../src/scenarios/scenario.ts';
import type {Fixture} from '../../src/game/world/environment.ts';
const scene=():Scenario=>({schemaVersion:2,name:'Unfinished',seed:1,rows:Array(10).fill('..........'),boundaries:[],spawn:-1,exit:-1,objective:-1,fixtures:[],guards:[]});

test('copies customized lamps and cover while the draft has no mission markers',()=>{
 const lamp:Fixture={id:'lamp-1',name:'Warm reading lamp',kind:'light',mounting:'lamp',radius:7,cell:11};
 const draft={...scene(),fixtures:[lamp]},before=structuredClone(draft),next=placeFixtureTemplate(draft,lamp,33);
 assert.deepEqual(next.fixtures[1],{...lamp,id:'lamp-2',cell:33});assert.deepEqual(draft,before);assert.equal(fixtureTool(lamp),'lamp');
 const cabinet:Fixture={id:'cab',name:'Low cabinet',kind:'furniture',style:'cabinet',cover:'low',cell:15};
 assert.equal(placeFixtureTemplate(next,cabinet,55).fixtures.at(-1)!.kind,'furniture');
 assert.deepEqual(placeFixtureTemplate(next,cabinet,55).fixtures.at(-1),{...cabinet,id:'cabinet-1',cell:55});
});
test('copies use fresh identities, clear switch links, and choose a fresh case destination',()=>{
 const source:Fixture={id:'switch-1',name:'Switch',kind:'switch',lightIds:['lamp-1'],cell:11};
 const s={...scene(),fixtures:[source]},one=placeFixtureTemplate(s,source,22),two=placeFixtureTemplate(one,source,33);
 assert.deepEqual(two.fixtures.map(f=>f.id),['switch-1','switch-2','switch-3']);assert.deepEqual(two.fixtures.at(-1),{...source,id:'switch-3',cell:33,lightIds:[]});
 const box:Fixture={id:'case-1',name:'Box',kind:'case',cell:55,movedCell:56};const copied=placeFixtureTemplate(two,box,77).fixtures.at(-1)!;
 assert.equal(copied.kind,'case');if(copied.kind==='case'){assert.notEqual(copied.movedCell,box.movedCell);assert.equal(copied.movedCell,76);}
});
test('rotated copies validate their actual footprint, not the unrotated preset',()=>{
 const s=scene();s.rows[4]='....#.....';
 const car:Fixture={id:'car-original',name:'Sedan',kind:'furniture',style:'car',cover:'low',rotation:90,cell:11};
 const result=placeFixtureTemplate(s,car,54);assert.equal(result.fixtures.length,1);assert.equal(result.fixtures[0].kind,'furniture');
 assert.throws(()=>placeFixtureTemplate(s,{...car,rotation:0},54),/entire car/);
 const blocked={...s,fixtures:[{id:'chair',name:'Chair',kind:'furniture',style:'chair',cover:'none',cell:56} as Fixture]};
 assert.throws(()=>placeFixtureTemplate(blocked,car,54),/overlap/);assert.equal(blocked.fixtures.length,1);
 assert.throws(()=>placeFixtureTemplate(s,car,50),/entire car/);
});
test('rejected copies are atomic, boundary doors use their own tools, and each copy is undoable',()=>{
 const source:Fixture={id:'desk-1',name:'Desk',kind:'furniture',style:'desk',cover:'low',cell:11};const s={...scene(),fixtures:[source]};
 assert.throws(()=>placeFixtureTemplate(s,source,11),/reserved/);assert.equal(s.fixtures.length,1);
 assert.throws(()=>placeFixtureTemplate(s,{id:'d',name:'Door',kind:'door',edgeId:'edge',cell:15},33),/edge tool/);
 const next=placeFixtureTemplate(s,source,33);assert.deepEqual(undoHistory(editHistory({past:[],present:s,future:[]},next)).present,s);
});
