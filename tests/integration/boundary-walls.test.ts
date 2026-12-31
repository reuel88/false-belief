import test from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../../src/game/world/grid.ts';
import { Environment, fixturePoint, lightCoverage } from '../../src/game/world/environment.ts';
import { moveBody, fits, lineClearPoints } from '../../src/game/world/movement.ts';
import { createEdgeTestLevel } from '../../src/scenarios/edge-test-level.ts';
import { scenarioFromLevel } from '../../src/scenarios/scenario.ts';
import { Game } from '../../src/game/simulation/game.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import type { Level } from '../../src/game/world/level.ts';
import type { Boundary } from '../../src/game/world/edge-geometry.ts';

function world(){const level=createEdgeTestLevel();return {level,grid:level.grid,env:new Environment(level.grid,level.fixtures)};}

test('boundary rooms keep every floor tile, with route connectivity only through the door edge',()=>{
  const {grid}=world();assert.equal(grid.walkable.length,12*8);assert.equal(grid.walls.size,0);
  assert.ok(!grid.neighbours[grid.cell(5,2)].includes(grid.cell(6,2)));
  assert.ok(grid.neighbours[grid.cell(5,3)].includes(grid.cell(6,3)));
  let cell=grid.cell(3,2),goal=grid.cell(9,2),crossed=false;
  for(let i=0;i<30&&cell!==goal;i++){
    const next=grid.nextStep(cell,goal);assert.notEqual(next,cell);
    const edge=grid.edgeBetween(cell,next);if(edge){assert.equal(edge.id,'shared-door');crossed=true;}cell=next;
  }
  assert.equal(cell,goal);assert.ok(crossed);
});

test('player bodies cannot cross a wall or closed door, and can use both sides of an open doorway',()=>{
  const {grid,env}=world(),at=(x:number,y:number)=>grid.cell(x,y);
  for(const y of [2.5,3.5]){
    const stopped=moveBody(grid,{x:5.5,y},{x:2,y:0},env.closedDoors());assert.ok(stopped.x<6);
  }
  assert.equal(grid.move(at(5,3),{x:1,y:0},env.closedDoors()),at(5,3));
  assert.ok(env.interact('door',at(5,3)));
  const right=moveBody(grid,{x:5.5,y:3.5},{x:1,y:0},env.closedDoors());assert.ok(Math.abs(right.x-6.5)<1e-8);
  assert.ok(Math.abs(moveBody(grid,right,{x:-1,y:0},env.closedDoors()).x-5.5)<1e-8);
  assert.equal(grid.move(at(5,3),{x:1,y:0},env.closedDoors()),at(6,3));
  assert.ok(!fits(grid,{x:6,y:3.1},env.closedDoors()),'body cannot clip the doorway corner');
  assert.ok(!fits(grid,{x:.1,y:2},env.closedDoors()),'perimeter keeps bodies inside');
});

test('sight, throw rays and light coverage use the same boundary blockers',()=>{
  const {grid,env}=world(),from=grid.cell(5,3),to=grid.cell(6,3);
  assert.equal(grid.lineClear(from,to,env.closedDoors()),false);
  assert.equal(lineClearPoints(grid,{x:5.5,y:3.5},{x:6.5,y:3.5},env.closedDoors()),false);
  const lamp={id:'test',name:'Test',kind:'light' as const,cell:from,radius:4};
  assert.ok(!lightCoverage(grid,lamp,env.closedDoors()).includes(to));
  env.interact('door',from);
  assert.ok(grid.lineClear(from,to,env.closedDoors()));assert.ok(lightCoverage(grid,lamp,env.closedDoors()).includes(to));
  assert.equal(grid.lineClear(grid.cell(5,2),grid.cell(6,2),env.closedDoors()),false);
});

test('door interactions target the edge from either side and cannot close onto a body',()=>{
  const {grid,env}=world(),door=env.snapshot().find(f=>f.id==='door')!;
  assert.deepEqual(fixturePoint(grid,door),{x:6,y:3.5});
  for(const x of [4.6,7.4])assert.ok(env.interactions(grid.cell(Math.floor(x),3),{x,y:3.5}).some(i=>i.id==='door'));
  assert.ok(!env.interactions(grid.cell(7,3),{x:7.51,y:3.5}).some(i=>i.id==='door'));
  const cell=grid.cell(6,3);env.interact('door',cell);
  assert.match(env.interact('door',cell,new Set(),{x:6.5,y:3.5},[{x:6.1,y:3.5}])!,/occupied/);
  assert.ok(env.snapshot().find(f=>f.id==='door')!.changed);
  assert.match(env.interact('door',cell,new Set(),{x:6.5,y:3.5},[{x:6.5,y:3.5}])!,/closed/);
});

test('guard opens, crosses and closes the edge door in continuous and grid modes',()=>{
  for(const free of [true,false]){
    const edges:Boundary[]=Array.from({length:14},(_,y)=>({id:y===3?'door':`wall-${y}`,axis:'x',x:6,y,kind:y===3?'door':'wall'}));
    const grid=new Grid(Array.from({length:14},()=>'.'.repeat(12)),edges),at=(x:number,y:number)=>grid.cell(x,y);
    const level:Level={grid,spawn:at(1,12),exit:at(1,12),objective:at(10,12),guardSpawn:at(9,2),guardFacing:{x:-1,y:0},patrol:[at(9,2),at(3,2)],fixtures:[{id:'door',name:'edge door',kind:'door',cell:at(5,3),edgeId:'door'}]};
    const game=new Game(createGuardController(),level,42,free);
    try{
      let opened=false,crossed=false,closedBehind=false;
      for(let i=0;i<(free?1400:180);i++){
        const s=game.step({freeMovement:free,radioEnabled:false,footstepRange:1});
        const open=s.fixtures[0].changed;
        if(open)opened=true;
        if(s.guards[0].position.x<6)crossed=true;
        if(opened&&crossed&&!open){closedBehind=true;break;}
      }
      assert.ok(opened,`opened in free=${free}`);assert.ok(crossed,`crossed in free=${free}`);assert.ok(closedBehind,`closed behind in free=${free}`);
    }finally{game.dispose();}
  }
});

test('boundary metadata validates and cannot be silently exported as a tile-only level',()=>{
  assert.throws(()=>new Grid(['..','..'],[{id:'a',axis:'x',x:3,y:0,kind:'wall'}]));
  assert.throws(()=>new Grid(['..','..'],[{id:'a',axis:'x',x:1,y:0,kind:'wall'},{id:'b',axis:'x',x:1,y:0,kind:'door'}]));
  const level=createEdgeTestLevel();assert.throws(()=>new Environment(level.grid,[]));assert.throws(()=>scenarioFromLevel(level),/experimental/);
  const a=new Environment(level.grid,level.fixtures),b=new Environment(level.grid,level.fixtures);
  a.interact('door',level.grid.cell(5,3));assert.equal(b.snapshot().find(f=>f.id==='door')?.changed,false);
  assert.ok(b.closedDoors().has(level.grid.edgeToken('shared-door')));
});
