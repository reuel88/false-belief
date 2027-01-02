import test from 'node:test';
import assert from 'node:assert/strict';
import {Grid} from '../../src/game/world/grid.ts';
import {Environment} from '../../src/game/world/environment.ts';
import {lineClearPoints,moveBody,seesPoint} from '../../src/game/world/movement.ts';
import {distanceToEdge,edgeEnds} from '../../src/game/world/edge-geometry.ts';
import type {Boundary} from '../../src/game/world/edge-geometry.ts';
import {setDoorOpening,resizeDoorOpening} from '../../src/editor/door-commands.ts';
import {drawRoom,buildingRooms,moveRoom,resizeRoom} from '../../src/editor/room-commands.ts';
import {removeObjects} from '../../src/editor/object-commands.ts';
import {editHistory,undoHistory,redoHistory} from '../../src/editor/editor-model.ts';
import {moveBoundaries,removeBoundaries} from '../../src/editor/boundary-commands.ts';
import {captureRoom,placeRoomPreset} from '../../src/editor/room-presets.ts';
import {rotateRoom} from '../../src/editor/rotate-room.ts';
import {resizeCanvas} from '../../src/editor/resize-canvas.ts';
import {parseScenario,serializeScenario,type Scenario} from '../../src/scenarios/scenario.ts';
import {Game} from '../../src/game/simulation/game.ts';
import {createGuardController} from '../../src/game/ai/guard-machine.ts';

function scene():Scenario{return drawRoom({schemaVersion:2,name:'Garage',seed:1,rows:Array(16).fill(' '.repeat(24)),boundaries:[],fixtures:[],guards:[],spawn:-1,exit:-1,objective:-1},{left:1,top:1,right:9,bottom:8});}
function garage(s=scene(),preset:'garage'|'sliding-glass'='garage'){
 const wall=s.boundaries!.find(e=>e.axis==='y'&&e.x===3&&e.y===1)!;
 return setDoorOpening(s,{...wall,kind:'door',length:3,door:{preset,direction:'start'}});
}
function world(preset:'garage'|'sliding-glass'){
 const edge:Boundary={id:'opening',axis:'x',x:5,y:2,length:4,kind:'door',door:{preset,durationSeconds:0}};
 const grid=new Grid(Array(10).fill('.'.repeat(10)),[edge]);
 const env=new Environment(grid,[{kind:'door',id:'door',name:'Door',edgeId:edge.id,cell:24},{kind:'light',id:'light',name:'Light',cell:34,radius:8,mounting:'ceiling'}]);
 return {grid,env,edge};
}
test('one wide door blocks all segments, opens once and guards can operate it at the far end',()=>{
 const {grid,env,edge}=world('garage');
 assert.deepEqual(edgeEnds(edge),[{x:5,y:2},{x:5,y:6}]);assert.equal(distanceToEdge({x:4.5,y:5.5},edge),.5);
 for(let y=2;y<6;y++){
  assert.equal(grid.edgeBetween(y*10+4,y*10+5)?.id,'opening');
  assert.ok(moveBody(grid,{x:4.5,y:y+.5},{x:1,y:0},env.closedDoors()).x<5);
  assert.equal(env.doorAt(y*10+5,y*10+4)?.id,'door');
 }
 assert.ok(env.interactions(54,{x:4.5,y:5.5}).some(i=>i.id==='door'));
 assert.match(env.guardAction('door',54,'A','open-door')!,/opened/);
 for(let y=2;y<6;y++)assert.ok(moveBody(grid,{x:4.5,y:y+.5},{x:1,y:0},env.closedDoors()).x>5);
 assert.equal(env.guardAction('door',24,'A','close-door',new Set(),[{x:5,y:5.8}]),null);
 assert.match(env.guardAction('door',24,'A','close-door',new Set(),[{x:6,y:5.8}])!,/closed/);
});
test('closed glass transmits vision and illumination, but stops bodies and physical rays',()=>{
 for(const preset of ['garage','sliding-glass'] as const){
  const {grid,env}=world(preset),a={x:4.5,y:3.5},b={x:5.5,y:3.5},glass=preset==='sliding-glass';
  assert.equal(seesPoint(grid,a,{x:1,y:0},b,10,env.closedDoors()),glass);
  assert.equal(grid.lineClear(34,35,env.closedDoors()),glass);
  assert.equal(env.illumination()[35]>0,glass);
  assert.equal(lineClearPoints(grid,a,b,env.closedDoors(),'physical'),false);
  assert.equal(grid.lineClear(34,35,env.closedDoors(),'physical'),false);
  assert.ok(moveBody(grid,a,{x:1,y:0},env.closedDoors()).x<5);
 }
});
test('wide opening placement, resize, move and delete restore walls and preserve fixture identity',()=>{
 const s=garage(),e=s.boundaries!.find(e=>e.kind==='door')!,id=s.fixtures[0].id;
 const resized=resizeDoorOpening(s,e.id,2,7);assert.equal(resized.boundaries!.find(b=>b.id===e.id)!.length,5);assert.equal(resized.fixtures[0].id,id);
 const moved=moveBoundaries(resized,[e.id],1,0);assert.equal(moved.boundaries!.find(b=>b.id===e.id)!.x,3);
 assert.ok(moved.boundaries!.some(b=>b.kind==='wall'&&b.axis==='y'&&b.x===2&&b.y===1));
 const restored=removeBoundaries(moved,[e.id]);assert.equal(restored.fixtures.length,0);assert.equal(restored.boundaries!.filter(b=>b.axis==='y'&&b.y===1).length,8);
 assert.equal(buildingRooms(s).length,1);
 assert.throws(()=>resizeDoorOpening(s,e.id,3,10),/straight wall|corner/);
 assert.equal(s.boundaries!.find(b=>b.id===e.id)!.length,3);
});
test('wide doors preserve dimensions and direction through room rotation, presets and canvas resize',()=>{
 const s=garage(scene(),'sliding-glass'),cell=25;
 const p=captureRoom(s,cell,'Garage');let rotated=s;
 for(let i=0;i<4;i++){rotated=rotateRoom(rotated,cell,1);const e=rotated.boundaries!.find(e=>e.kind==='door')!;assert.equal(e.length,3);new Environment(new Grid(rotated.rows,rotated.boundaries),rotated.fixtures);}
 const original=s.boundaries!.find(e=>e.kind==='door')!,final=rotated.boundaries!.find(e=>e.kind==='door')!;
 assert.deepEqual([final.x,final.y,final.axis,final.door],[original.x,original.y,original.axis,original.door]);
 const blank:Scenario={...scene(),rows:Array(16).fill(' '.repeat(24)),boundaries:[],fixtures:[]};
 for(let turn=0;turn<4;turn++){const n=placeRoomPreset(blank,p,26,turn);assert.equal(n.boundaries!.find(e=>e.kind==='door')!.length,3);assert.equal(buildingRooms(n).length,1);}
 const expanded=resizeCanvas(s,{left:-1,top:-1,right:24,bottom:16});assert.equal(expanded.boundaries!.find(e=>e.kind==='door')!.x,4);
});
test('room moves and wall resizing retain the whole opening without overlapping wall segments',()=>{
 const s=garage(),cells=buildingRooms(s)[0];
 const moved=moveRoom(s,cells,3,3);new Environment(new Grid(moved.rows,moved.boundaries),moved.fixtures);
 const after=cells.concat(Array.from({length:8},(_,i)=>8*24+1+i));
 const resized=resizeRoom(s,cells,after);new Environment(new Grid(resized.rows,resized.boundaries),resized.fixtures);
 assert.equal(resized.boundaries!.find(e=>e.kind==='door')!.length,3);
});
test('new door definitions round trip and invalid spans or unknown presets are rejected',()=>{
 const s=garage();s.spawn=50;s.exit=50;s.objective=51;
 const loaded=parseScenario(JSON.parse(JSON.stringify(serializeScenario(s))));assert.deepEqual(loaded.boundaries,s.boundaries);
 const {edge}=world('garage');
 for(const length of [0,-1,1.5,Number.MAX_SAFE_INTEGER])assert.throws(()=>new Grid(Array(10).fill('.'.repeat(10)),[{...edge,length}]));
 assert.throws(()=>new Grid(Array(10).fill('.'.repeat(10)),[edge,{id:'conflict',axis:'x',x:5,y:4,kind:'wall'}]));
 assert.throws(()=>new Grid(Array(10).fill('.'.repeat(10)),[{...edge,door:{preset:'unknown' as any}}]));
});
test('guards open and cross a wide garage using ordinary door actions',()=>{
 const edge:Boundary={id:'opening',axis:'x',x:6,y:2,length:4,kind:'door',door:{preset:'garage'}};
 const boundaries:Boundary[]=[edge,...Array.from({length:14},(_,y)=>y).filter(y=>y<2||y>=6).map(y=>({id:`wall-${y}`,axis:'x' as const,x:6,y,kind:'wall' as const}))];
 const grid=new Grid(Array(14).fill('.'.repeat(12)),boundaries),fixtures=[{id:'door',name:'Garage',kind:'door' as const,edgeId:edge.id,cell:29}];
 const game=new Game(createGuardController(),{grid,spawn:145,exit:145,objective:154,guardSpawn:57,guardFacing:{x:-1,y:0},patrol:[57,51],fixtures},1,true);
 try{let opened=false,crossed=false;for(let i=0;i<600;i++){const s=game.step({freeMovement:true,radioEnabled:false});opened ||=s.fixtures[0].changed;crossed ||=s.guards[0].position.x<5.5;if(opened&&crossed)break;}assert.ok(opened);assert.ok(crossed);}finally{game.dispose();}
});

test('multi-door edits stay atomic and undo/redo restores the entire opening',()=>{
 let s=garage();const wall=s.boundaries!.find(e=>e.axis==='y'&&e.x===3&&e.y===8)!;
 s=setDoorOpening(s,{...wall,kind:'door',length:3,door:{preset:'sliding-glass'}});
 const ids=s.boundaries!.filter(e=>e.kind==='door').map(e=>e.id),n=moveBoundaries(s,ids,1,0);
 assert.equal(n.fixtures.length,2);assert.equal(new Set(n.fixtures.map(f=>f.cell)).size,2);
 const history=editHistory({past:[],present:s,future:[]},n);assert.deepEqual(undoHistory(history).present,s);assert.deepEqual(redoHistory(undoHistory(history)).present,n);
 const removed=removeObjects(n,n.fixtures.map(f=>f.id));assert.equal(removed.fixtures.length,0);assert.equal(removed.boundaries!.filter(e=>e.kind==='door').length,0);assert.equal(buildingRooms(removed).length,1);
});
test('door placement rejects T junctions and overlapping doors without mutating the draft',()=>{
 const s=scene();s.boundaries!.push({id:'partition',kind:'wall',axis:'x',x:4,y:1});
 const before=structuredClone(s);assert.throws(()=>garage(s),/corner/);assert.deepEqual(s,before);
 const n=garage();const e=n.boundaries!.find(e=>e.kind==='door')!;
 assert.throws(()=>setDoorOpening(n,{...e,id:'second',x:4}),/overlapping/);
});
test('doors at the canvas outer edge can be operated from inside',()=>{
 const grid=new Grid(Array(8).fill('.'.repeat(8)),[{id:'edge',kind:'door',axis:'x',x:8,y:2,length:3,door:{preset:'garage'}}]);
 const env=new Environment(grid,[{id:'door',name:'Garage',kind:'door',edgeId:'edge',cell:23}]);
 assert.ok(env.interactions(39,{x:7.5,y:4.5}).some(i=>i.id==='door'));
});
test('game throw validation blocks closed glass in both movement modes',()=>{
 const {grid,edge}=world('sliding-glass');
 for(const free of [true,false]){
 const game=new Game(createGuardController(),{grid,spawn:34,exit:34,objective:99,guardSpawn:90,guardFacing:{x:0,y:1},patrol:[90],fixtures:[{id:'door',name:'Glass',kind:'door',edgeId:edge.id,cell:24}]},1,free);
 try{assert.match(game.canThrow(35)!,/closed door/);}finally{game.dispose();}
 }
});
