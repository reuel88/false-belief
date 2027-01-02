import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deleteFloorShape,floorCanvasTile,floorShapes,floorEdges,moveFloorShape,resizeFloorEdge,replaceFloorShape} from '../../src/editor/floor-shapes.ts';
import type {Scenario} from '../../src/scenarios/scenario.ts';
const rows=['        ',' ...    ',' ...    ',' .      ',' .      ','        '];
const scenario=():Scenario=>({schemaVersion:2,boundaries:[],name:'Shapes',seed:42,rows:[...rows],spawn:-1,exit:-1,objective:-1,guards:[{id:'A',name:'Guard',spawn:-1,facing:{x:1,y:0},patrol:[-1]}],fixtures:[]});
test('touching and overlapping floor is one shape with no internal edges',()=>{
 const shapes=floorShapes(rows);
 assert.equal(shapes.length,1);assert.equal(shapes[0].length,8);
 const edges=floorEdges(shapes[0],8);
 assert.equal(edges.length,6);
 assert.ok(edges.some(e=>e.side==='e'&&e.line===2&&e.start===3&&e.end===5));
 assert.equal(floorShapes(['. ',' .']).length,2);
});
test('moving a merged L keeps the notch and clears its previous footprint',()=>{
 const s=scenario(),before=floorShapes(s.rows)[0];
 const moved=replaceFloorShape(s,before,moveFloorShape(before,8,2,0));
 assert.equal(moved.rows[4],'   .    ');assert.equal(moved.rows[2],'   ...  ');
 assert.equal(floorShapes(moved.rows)[0].length,8);assert.deepEqual(s.rows,rows);
});
test('dragging the lower L edge reshapes only that boundary segment',()=>{
 const s=scenario(),before=floorShapes(s.rows)[0];
 const edge=floorEdges(before,8).find(e=>e.side==='e'&&e.line===2)!;
 const expanded=replaceFloorShape(s,before,resizeFloorEdge(before,8,edge,1));
 assert.equal(expanded.rows[3],' ..     ');assert.equal(expanded.rows[1],s.rows[1]);
 assert.equal(floorEdges(floorShapes(expanded.rows)[0],8).length,6);
});
test('extending into another shape merges it and shared edges disappear',()=>{
 const s=scenario();s.rows[3]=' .  .   ';s.rows[4]=' .  .   ';
 const before=floorShapes(s.rows)[0],edge=floorEdges(before,8).find(e=>e.side==='e'&&e.line===2)!;
 const merged=replaceFloorShape(s,before,resizeFloorEdge(before,8,edge,3));
 assert.equal(floorShapes(merged.rows).length,1);
});
test('shape edits protect objects and reject erasing an entire shape',()=>{
 const s=scenario(),before=floorShapes(s.rows)[0];s.spawn=33;
 assert.throws(()=>replaceFloorShape(s,before,before.filter(c=>c!==33)),/object or route/);
 assert.throws(()=>replaceFloorShape(s,before,[]),/nonempty/);
 assert.deepEqual(s.rows,rows);
});
test('shape edits bake old rectangle metadata and remain selectable after serialization',()=>{
 const s=scenario();s.floorBaseRows=Array(6).fill('        ');s.floorAreas=[{id:'old',x:1,y:1,width:3,height:2},{id:'leg',x:1,y:3,width:1,height:2}];
 const before=floorShapes(s.rows)[0],next=replaceFloorShape(s,before,moveFloorShape(before,8,1,0));
 assert.equal(next.floorAreas,undefined);assert.equal(next.floorBaseRows,undefined);
 assert.equal(floorShapes(JSON.parse(JSON.stringify(next)).rows).length,1);
});

test('inverse SVG rounding keeps exact edge drags snapped to the intended tile',()=>{
 assert.equal(floorCanvasTile(192-1e-12),6);
 assert.equal(floorCanvasTile(160-1e-12),5);
 assert.equal(floorCanvasTile(192-1e-12)-floorCanvasTile(160-1e-12),1);
 assert.equal(floorCanvasTile(191.9),5);
});

test('deleting a selected merged shape leaves other floor and boundaries intact',()=>{
 const s=scenario();s.rows[0]='       .';s.boundaries=[{id:'wall',axis:'x',x:0,y:0,kind:'wall'}];
 const selected=floorShapes(s.rows).find(c=>c.includes(9))!;
 const next=deleteFloorShape(s,selected);
 assert.deepEqual(floorShapes(next.rows),[[7]]);
 assert.deepEqual(next.boundaries,s.boundaries);
 assert.equal(floorShapes(s.rows).length,2);
});
test('deletion may leave an empty canvas but cannot delete occupied floor',()=>{
 const s=scenario(),selected=floorShapes(s.rows)[0];
 assert.equal(floorShapes(deleteFloorShape(s,selected).rows).length,0);
 s.spawn=9;
 assert.throws(()=>deleteFloorShape(s,selected),/object or route/);
 assert.deepEqual(s.rows,rows);
});
