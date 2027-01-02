import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resizeCanvas} from '../../src/editor/resize-canvas.ts';
import {DEFAULT_SCENARIO,parseScenario,type Scenario} from '../../src/scenarios/scenario.ts';
import {reserved} from '../../src/editor/object-commands.ts';
import {editHistory,undoHistory,redoHistory} from '../../src/editor/editor-model.ts';

test('expanding all sides preserves every sandbox entity and linked boundary',()=>{
 const s=structuredClone(DEFAULT_SCENARIO),before=structuredClone(s),w=s.rows[0].length,h=s.rows.length;
 const next=resizeCanvas(s,{left:-2,top:-1,right:w+1,bottom:h+1}),nw=w+3;
 const map=(c:number)=>(Math.floor(c/w)+1)*nw+c%w+2;
 assert.deepEqual([...reserved(next)],[...reserved(s)].map(map));
 assert.deepEqual(next.boundaries,s.boundaries?.map(e=>({...e,x:e.x+2,y:e.y+1})));
 assert.deepEqual(next.fixtures.map(f=>f.kind==='switch'?f.lightIds:null),s.fixtures.map(f=>f.kind==='switch'?f.lightIds:null));
 for(let y=0;y<h;y++)assert.equal(next.rows[y+1].slice(2,2+w),s.rows[y]);
 assert.deepEqual(s,before);assert.doesNotThrow(()=>parseScenario(next));
 const restored=resizeCanvas(next,{left:2,top:1,right:2+w,bottom:1+h});
 assert.deepEqual(restored,s);
});
test('empty draft markers remain unplaced and floor shapes survive resize',()=>{
 const s:Scenario={schemaVersion:2,boundaries:[],name:'Draft',seed:42,rows:['      ',' ..   ',' ..   ','      ','      ','      '],spawn:-1,exit:-1,objective:-1,guards:[{id:'A',name:'Guard A',spawn:-1,patrol:[-1],facing:{x:1,y:0}}],fixtures:[]};
 const next=resizeCanvas(s,{left:-1,top:-1,right:6,bottom:6});
 assert.equal(next.spawn,-1);assert.deepEqual(next.guards[0].patrol,[-1]);
 assert.equal(next.rows[2],'  ..   ');
 assert.throws(()=>resizeCanvas(s,{left:2,top:0,right:7,bottom:6}),/cut through/);
});
test('resize protects boundary-only content and enforces canvas limits',()=>{
 const s:Scenario={...structuredClone(DEFAULT_SCENARIO),rows:Array(8).fill('        '),spawn:-1,exit:-1,objective:-1,guards:[{id:'A',name:'A',spawn:-1,patrol:[-1],facing:{x:1,y:0}}],fixtures:[],civilians:[],searchAreas:undefined,boundaries:[{id:'wall',axis:'x',x:7,y:3,kind:'wall'}]};
 assert.throws(()=>resizeCanvas(s,{left:0,top:0,right:6,bottom:8}),/edge wall or door/);
 assert.doesNotThrow(()=>resizeCanvas(s,{left:0,top:0,right:7,bottom:8}));
 assert.throws(()=>resizeCanvas(s,{left:0,top:0,right:33,bottom:8}),/5–32/);
 assert.throws(()=>resizeCanvas(s,{left:0,top:0,right:8,bottom:4}),/5–24/);
 assert.equal(resizeCanvas(s,{left:0,top:0,right:8,bottom:8}),s);
});
test('search areas and their entrances/viewpoints follow the resized grid',()=>{
 const s=structuredClone(DEFAULT_SCENARIO);s.searchAreas=[{name:'test',cells:[s.spawn,s.exit],entrances:[s.spawn],viewpoints:[s.exit]}];
 const w=s.rows[0].length,next=resizeCanvas(s,{left:-1,top:-2,right:w,bottom:s.rows.length});
 const map=(c:number)=>(Math.floor(c/w)+2)*(w+1)+c%w+1;
 assert.deepEqual(next.searchAreas,[{name:'test',cells:[map(s.spawn),map(s.exit)],entrances:[map(s.spawn)],viewpoints:[map(s.exit)]}]);
});

test('canvas resizing is one undoable edit and does not mutate the source used by recordings',()=>{
 const original=structuredClone(DEFAULT_SCENARIO),recording={scenario:original};
 const next=resizeCanvas(original,{left:-1,top:0,right:original.rows[0].length,bottom:original.rows.length});
 const history=editHistory({past:[],present:original,future:[]},next);
 assert.deepEqual(undoHistory(history).present,original);
 assert.deepEqual(redoHistory(undoHistory(history)).present,next);
 assert.deepEqual(recording.scenario,DEFAULT_SCENARIO);
});
