import {ReplaySession} from '../../src/replay/replay-session.ts';
import {parseRecording} from '../../src/replay/recording.ts';
import {scenarioFromLevel} from '../../src/scenarios/scenario.ts';
import {CivilianAgent} from '../../src/game/civilians/civilian-agent.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceDoorMotion,requestDoorMotion,doorIsPassable} from '../../src/game/world/door-motion.ts';
import {doorDuration,validDoorDefinition} from '../../src/game/world/door-definition.ts';
import {Grid} from '../../src/game/world/grid.ts';
import {Environment,type Fixture} from '../../src/game/world/environment.ts';
import {moveBody} from '../../src/game/world/movement.ts';
import type {Boundary} from '../../src/game/world/edge-geometry.ts';
import {Game} from '../../src/game/simulation/game.ts';
import {createGuardController} from '../../src/game/ai/guard-machine.ts';
import {RULES} from '../../src/game/config/game-config.ts';

function world(durationSeconds=1){
 const edge:Boundary={id:'opening',axis:'x',x:6,y:2,length:4,kind:'door',door:{preset:'garage',durationSeconds}};
 const boundaries:Boundary[]=[edge,...Array.from({length:14},(_,y)=>y).filter(y=>y<2||y>=6).map(y=>({id:`wall-${y}`,axis:'x' as const,x:6,y,kind:'wall' as const}))];
 const grid=new Grid(Array(14).fill('.'.repeat(12)),boundaries);
 const fixtures:Fixture[]=[{id:'door',name:'Garage',kind:'door',edgeId:edge.id,cell:29},{id:'light',name:'Light',kind:'light',cell:41,radius:6,mounting:'ceiling'}];
 return {grid,fixtures,env:new Environment(grid,fixtures)};
}
const door=(env:Environment)=>env.snapshot().find(f=>f.id==='door')!;

test('door presets expose simulation durations with instant legacy compatibility',()=>{
 assert.equal(doorDuration(),0);assert.equal(doorDuration({preset:'hinged'}),.6);assert.equal(doorDuration({preset:'garage'}),2);assert.equal(doorDuration({preset:'sliding-glass'}),1.2);assert.equal(doorDuration({preset:'garage',durationSeconds:0}),0);
 for(const n of [-1,11,NaN,Infinity,'2'])assert.equal(validDoorDefinition({preset:'garage',durationSeconds:n}),false);
});
test('pure motion reverses without jumping and ignores invalid elapsed time',()=>{
 const a=requestDoorMotion({phase:'closed',progress:0},true),b=advanceDoorMotion(a,.4,1,false);
 assert.deepEqual(b,{phase:'opening',progress:.4});assert.equal(doorIsPassable(b,true),false);
 const c=requestDoorMotion(b,false);assert.deepEqual(advanceDoorMotion(c,.2,1,false),{phase:'closing',progress:.2});
 assert.equal(advanceDoorMotion(b,NaN,1,false),b);assert.deepEqual(advanceDoorMotion(b,10,1,false),{phase:'open',progress:1});
});
test('opening blocks the whole span until fully open and avoids recalculating unchanged lighting',()=>{
 const {env,grid}=world();const before=env.illumination();
 assert.match(env.interact('door',29)!,/opening/);assert.equal(door(env).changed,true);assert.equal(env.doorState(30,29)!.open,false);
 env.advanceDoors(.5,new Set(),[]);assert.equal(door(env).doorMotion!.progress,.5);assert.equal(env.illumination(),before);
 assert.ok(moveBody(grid,{x:5.5,y:5.5},{x:1,y:0},env.closedDoors()).x<6);
 env.advanceDoors(.5,new Set(),[]);assert.equal(env.doorState(30,29)!.open,true);assert.notEqual(env.illumination(),before);
 assert.ok(moveBody(grid,{x:5.5,y:5.5},{x:1,y:0},env.closedDoors()).x>6);
});
test('multiple actors requesting the same opening cannot restart its progress',()=>{
 const {env}=world();env.guardAction('door',29,'A','open-door');env.advanceDoors(.4,new Set(),[]);
 const revision=door(env).revision;assert.equal(env.guardAction('door',29,'B','open-door'),null);assert.equal(door(env).revision,revision);assert.equal(door(env).doorMotion!.progress,.4);
 env.advanceDoors(.6,new Set(),[]);assert.equal(door(env).doorMotion!.phase,'open');
});
test('occupied doors refuse closing and late obstruction safely reopens the whole span',()=>{
 const {env}=world();env.interact('door',29);env.advanceDoors(1,new Set(),[]);
 assert.match(env.interact('door',29,new Set(),{x:5.5,y:2.5},[{x:6,y:5.5}])!,/occupied/);
 assert.equal(door(env).doorMotion!.phase,'open');
 env.interact('door',29,new Set(),{x:5.5,y:2.5},[]);env.advanceDoors(.4,new Set(),[]);assert.equal(door(env).doorMotion!.phase,'closing');
 assert.equal(env.doorState(30,29)!.open,false);
 const messages=env.advanceDoors(.1,new Set(),[{x:6,y:5.5}]);assert.match(messages[0],/reopened safely/);assert.equal(door(env).doorMotion!.phase,'obstructed');assert.equal(env.doorState(30,29)!.open,true);assert.equal(door(env).changed,true);
 env.advanceDoors(.1,new Set(),[]);assert.equal(door(env).doorMotion!.phase,'open');
});
test('player can reverse an opening or closing door without progress resetting',()=>{
 const {env}=world();env.interact('door',29);env.advanceDoors(.6,new Set(),[]);
 env.interact('door',29,new Set(),{x:5.5,y:2.5},[]);assert.equal(door(env).doorMotion!.progress,.6);env.advanceDoors(.2,new Set(),[]);assert.equal(door(env).doorMotion!.progress,.4);
 env.interact('door',29);env.advanceDoors(.6,new Set(),[]);assert.equal(door(env).doorMotion!.phase,'open');
});
test('zero-duration doors retain instant operation and motion snapshots are independent',()=>{
 const {env}=world(0);assert.match(env.interact('door',29)!,/opened/);assert.equal(env.doorState(30,29)!.open,true);assert.equal(door(env).doorMotion,undefined);
 const timed=world().env;timed.interact('door',29);timed.advanceDoors(.2,new Set(),[]);const snapshot=timed.snapshot();(snapshot[0].doorMotion as {progress:number}).progress=.9;assert.equal(door(timed).doorMotion!.progress,.2);
 timed.reconcile(world().fixtures);assert.equal(door(timed).doorMotion!.progress,.2);
});
test('game advances doors on simulation time in both movement modes',()=>{
 for(const free of [false,true]){
 const {grid,fixtures}=world(2),game=new Game([],{grid,spawn:29,exit:29,objective:100,guards:[],guardSpawn:0,guardFacing:{x:1,y:0},patrol:[],fixtures},1,free);
 try{
  let s=game.step({interact:'door',freeMovement:free});for(let i=0;i<30&&!s.fixtures[0].doorMotion?.phase.includes('opening');i++)s=game.step();
  assert.equal(s.fixtures[0].doorMotion!.phase,'opening');const start=s.elapsedMs;
  while(s.elapsedMs-start<2000)s=game.step();assert.equal(s.fixtures[0].doorMotion!.phase,'open');
  assert.ok(s.elapsedMs-start<2000+(free?40:RULES.tickMs));
 }finally{game.dispose();}
 }
});
test('guards wait for a timed garage, cross it and close it behind them',()=>{
 const {grid,fixtures}=world(1.2),game=new Game(createGuardController(),{grid,spawn:145,exit:145,objective:154,guardSpawn:57,guardFacing:{x:-1,y:0},patrol:[57,51],fixtures},1,true);
 try{let opening=false,crossed=false,closed=false;for(let i=0;i<1600;i++){
  const s=game.step({freeMovement:true,radioEnabled:false,footstepRange:0});const motion=s.fixtures[0].doorMotion!;
  opening ||=motion.phase==='opening';crossed ||=s.guards[0].position.x<5.5;
  if(crossed&&motion.phase==='closed'){closed=true;break;}
 }assert.ok(opening);assert.ok(crossed);assert.ok(closed);}finally{game.dispose();}
});

test('civilian routines wait for opening and cross without repeatedly restarting it',()=>{
 const {grid,fixtures,env}=world(2),c=new CivilianAgent(grid,{id:'resident',name:'Resident',role:'office-worker',spawn:57,facing:{x:-1,y:0},reportPost:57,safeCell:57,routine:[{cell:51,activity:'wait',duration:10,facing:{x:1,y:0}}]});
 let crossed=false,closed=false,opening=false;
 for(let i=0;i<1000;i++){
  const state=c.snapshot();env.advanceDoors(.04,new Set([state.cell]),[state.position]);
  if(i%11===0)c.step({seen:null,exposed:false,heard:null,guards:[]},Math.floor(i/11)+1,env);
  const effect=c.advance(.04,env);if(effect)env.guardAction(effect.id,effect.from,'resident',effect.kind,new Set([state.cell]),[state.position]);
  opening ||=door(env).doorMotion!.phase==='opening';crossed ||=c.snapshot().position.x<5.5;
  if(crossed&&door(env).doorMotion!.phase==='closed'){closed=true;break;}
 }
 assert.ok(fixtures.length);assert.ok(opening);assert.ok(crossed);assert.ok(closed);
});
test('replay restores mid-motion progress exactly and older takes keep instant doors',()=>{
 const {grid,fixtures}=world(2),scenario=scenarioFromLevel({grid,spawn:29,exit:29,objective:100,guards:[],guardSpawn:0,guardFacing:{x:1,y:0},patrol:[],fixtures},'Motion test',1);
 const inputs=Array.from({length:100},(_,i)=>i===0?{interact:'door'}:{});
 const recording=parseRecording({schemaVersion:2,engineVersion:'1.5',initialFreeMovement:true,scenario,inputs});
 const session=new ReplaySession(recording);
 try{const midway=session.seek(30);assert.equal(midway.fixtures[0].doorMotion!.phase,'opening');const end=session.seek(90);assert.equal(end.fixtures[0].doorMotion!.phase,'open');assert.deepEqual(session.seek(30),midway);assert.deepEqual(session.seek(90),end);}finally{session.dispose();}
 const old=parseRecording({...recording,engineVersion:'1.4'}),legacy=new ReplaySession(old);
 try{assert.equal(legacy.seek(30).fixtures[0].doorMotion,undefined);assert.equal(legacy.seek(30).fixtures[0].changed,true);}finally{legacy.dispose();}
});

test('player door operations emit one audible ripple and silent doors do not',()=>{
 for(const range of [0,8]){
  const {grid,fixtures}=world(2);
  const edges=grid.boundaries.map(e=>e.kind==='door'?{...e,door:{...e.door!,soundRange:range}}:e);
  const game=new Game([],{grid:new Grid(Array(14).fill('.'.repeat(12)),edges),spawn:29,exit:29,objective:100,guards:[],guardSpawn:0,guardFacing:{x:1,y:0},patrol:[],fixtures},1,false);
  try{
   const opened=game.step({interact:'door'});
   assert.equal(opened.steps.filter(s=>s.range===range).length,range?1:0);
   assert.equal(opened.fixtures[0].doorMotion?.phase,'opening');
   const waiting=game.step();assert.equal(waiting.steps.length,opened.steps.length);
  }finally{game.dispose();}
 }
});

test('auto-close waits for full opening and resets its delay while occupied',()=>{
 const {grid,fixtures}=world(1);
 const edges=grid.boundaries.map(e=>e.kind==='door'?{...e,door:{...e.door!,autoCloseSeconds:2}}:e);
 const env=new Environment(new Grid(Array(14).fill('.'.repeat(12)),edges),fixtures);
 env.guardAction('door',29,'A','open-door');
 env.advanceDoors(1,new Set());assert.equal(door(env).doorMotion?.phase,'open');
 env.advanceDoors(1,new Set());assert.equal(door(env).changed,true);
 env.advanceDoors(3,new Set([29]),[{x:6,y:3.5}]);assert.equal(door(env).changed,true);
 env.advanceDoors(1,new Set());assert.equal(door(env).changed,true);
 env.advanceDoors(1,new Set());assert.equal(door(env).doorMotion?.phase,'closing');
 env.advanceDoors(1,new Set());assert.equal(door(env).doorMotion?.phase,'closed');
});

test('instant doors support auto-close and absent policy stays manual',()=>{
 for(const autoCloseSeconds of [0,2]){
  const {grid,fixtures}=world(0);
  const edges=grid.boundaries.map(e=>e.kind==='door'?{...e,door:{...e.door!,autoCloseSeconds}}:e);
  const env=new Environment(new Grid(Array(14).fill('.'.repeat(12)),edges),fixtures);
  env.guardAction('door',29,'A','open-door');env.advanceDoors(2,new Set());
  assert.equal(door(env).changed,autoCloseSeconds===0);
 }
});

test('resident-only doors reject player opening but permit resident operation and passage',()=>{
 const {grid,fixtures}=world(1);
 const edges=grid.boundaries.map(e=>e.kind==='door'?{...e,door:{...e.door!,access:'residents' as const}}:e);
 const env=new Environment(new Grid(Array(14).fill('.'.repeat(12)),edges),fixtures);
 assert.equal(env.interactions(29).find(i=>i.id==='door')?.label,'Locked door');
 assert.match(env.interact('door',29)!,/Locked door/);
 assert.equal(door(env).revision,0);assert.equal(door(env).changed,false);
 assert.ok(env.guardAction('door',29,'resident','open-door'));
 env.advanceDoors(1,new Set());assert.equal(env.doorState(29,undefined,'door')?.open,true);
 assert.equal(env.interactions(29).find(i=>i.id==='door')?.label,'Close door');
 assert.ok(env.interact('door',29,new Set(),{x:5.5,y:2.5},[]));
 assert.equal(door(env).doorMotion?.phase,'closing');
 assert.match(env.interact('door',29)!,/Locked door/);
 env.advanceDoors(1,new Set());assert.equal(env.doorState(29,undefined,'door')?.open,false);
});

test('door access is validated and survives scenario serialization',()=>{
 assert.equal(validDoorDefinition({preset:'hinged',access:'residents'}),true);
 assert.equal(validDoorDefinition({preset:'hinged',access:'public'}),true);
 assert.equal(validDoorDefinition({preset:'hinged',access:'unknown'}),false);
 const {grid,fixtures}=world(0);
 const edges=grid.boundaries.map(e=>e.kind==='door'?{...e,door:{...e.door!,access:'residents' as const}}:e);
 const scenario=scenarioFromLevel({grid:new Grid(Array(14).fill('.'.repeat(12)),edges),spawn:29,exit:29,objective:100,guards:[],guardSpawn:0,guardFacing:{x:1,y:0},patrol:[],fixtures});
 assert.equal(JSON.parse(JSON.stringify(scenario)).boundaries[0].door.access,'residents');
 const game=new Game([],{grid:new Grid(scenario.rows,edges),spawn:29,exit:29,objective:100,guards:[],guardSpawn:0,guardFacing:{x:1,y:0},patrol:[],fixtures},1,false);
 try{const state=game.step({interact:'door'});assert.equal(state.steps.length,0);assert.equal(state.fixtures[0].changed,false);}finally{game.dispose();}
});
