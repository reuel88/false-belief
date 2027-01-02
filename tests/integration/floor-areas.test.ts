import {test} from 'node:test';
import assert from 'node:assert/strict';
import {changeFloorArea} from '../../src/editor/floor-areas.ts';
import {paintLayout} from '../../src/editor/layout-commands.ts';
import {parseScenario,type Scenario} from '../../src/scenarios/scenario.ts';
const empty=():Scenario=>({schemaVersion:2,boundaries:[],name:'Rectangles',seed:42,rows:Array(8).fill('        '),spawn:-1,exit:-1,objective:-1,guards:[{id:'A',name:'Guard A',spawn:-1,facing:{x:1,y:0},patrol:[-1]}],fixtures:[]});
const rect={id:'floor-1',x:1,y:1,width:4,height:4};
test('create, shrink, and move rectangles without leaving old floor behind',()=>{
 const original=empty();const drawn=changeFloorArea(original,rect);
 assert.equal(drawn.rows.join('').split('.').length-1,16);
 const shrunk=changeFloorArea(drawn,{...rect,width:2});
 assert.equal(shrunk.rows.join('').split('.').length-1,8);
 const moved=changeFloorArea(shrunk,{...rect,x:5,width:2});
 assert.equal(moved.rows[1][1],' ');assert.equal(moved.rows[1][5],'.');
 assert.equal(original.rows[1][1],' ');
});
test('overlapping areas and existing terrain survive shrinking',()=>{
 const base=empty();base.rows[1]=' #.     ';
 const a=changeFloorArea(base,rect);
 const b=changeFloorArea(a,{id:'floor-2',x:3,y:1,width:3,height:2});
 const shrink=changeFloorArea(b,{...rect,x:1,y:3,width:2,height:2});
 assert.equal(shrink.rows[1][1],'#');assert.equal(shrink.rows[1][2],'.');assert.equal(shrink.rows[1][3],'.');
});
test('occupied floor and invalid bounds reject a resize atomically',()=>{
 const draft=changeFloorArea(empty(),rect);draft.spawn=9;
 assert.throws(()=>changeFloorArea(draft,{...rect,x:2}),/Move the object/);
 assert.throws(()=>changeFloorArea(draft,{...rect,width:8}),/inside the canvas/);
 assert.equal(draft.rows[1][1],'.');
});
test('rectangles survive JSON import, validate their footprint, and flatten on tile touch-up',()=>{
 let draft=changeFloorArea(empty(),rect);
 draft={...draft,spawn:9,exit:10,objective:11,guards:[{...draft.guards[0],spawn:17,patrol:[17]}]};
 const restored=parseScenario(JSON.parse(JSON.stringify(draft)));
 assert.deepEqual(restored.floorAreas,[rect]);
 assert.throws(()=>parseScenario({...draft,floorAreas:[{...rect,width:2}]}),/must match/);
 const touched=paintLayout(restored,'erase-floor',36,'A');
 assert.equal(touched.floorAreas,undefined);assert.equal(touched.floorBaseRows,undefined);assert.equal(touched.rows[4][4],' ');
 assert.doesNotThrow(()=>parseScenario(touched));
});
