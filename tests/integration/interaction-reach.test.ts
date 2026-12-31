import test from 'node:test';
import assert from 'node:assert/strict';
import { Environment } from '../../src/game/world/environment.ts';
import { Grid } from '../../src/game/world/grid.ts';
import { interactionTarget } from '../../src/gameplay/controls/interaction-target.ts';
import { Game } from '../../src/game/simulation/game.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import type { Level } from '../../src/game/world/level.ts';

const grid=new Grid(['########','#......#','#......#','#......#','#......#','#......#','########']);
const at=(x:number,y:number)=>grid.cell(x,y);

test('reach uses precise distance, including diagonals, and rejects just beyond 1.5 tiles',()=>{
  const world=new Environment(grid,[{id:'lamp',kind:'light',name:'Lamp',cell:at(4,3),radius:2}]);
  const player=at(3,2);
  assert.equal(world.interactions(player,{x:3.01,y:2.51}).length,0);
  assert.equal(world.interactions(player,{x:3.99,y:2.99})[0]?.id,'lamp');
  assert.equal(world.interactions(at(3,3),{x:3,y:3.5})[0]?.id,'lamp');
  assert.equal(world.interactions(at(2,3),{x:2.999,y:3.5}).length,0);
  assert.equal(world.interact('lamp',player,new Set([player]),{x:3.01,y:2.51}),null);
  assert.ok(world.interact('lamp',player,new Set([player]),{x:3.99,y:2.99}));
});

test('walls and corner walls block interaction despite short straight-line distance',()=>{
  const walled=new Grid(['#######','#.....#','#..#..#','#.....#','#######']);
  const world=new Environment(walled,[{id:'switch',kind:'switch',name:'Switch',cell:walled.cell(3,3),lightIds:[]}]);
  assert.equal(world.interactions(walled.cell(2,2)).length,0);
  assert.equal(world.interactions(walled.cell(2,3))[0]?.id,'switch');
});

test('the target door can be opened but another closed door blocks reaching a fixture',()=>{
  const world=new Environment(grid,[
    {id:'door',kind:'door',name:'Door',cell:at(3,2)},
    {id:'lamp',kind:'light',name:'Lamp',cell:at(3,3),radius:2},
  ]);
  const player=at(2,2),position={x:2.7,y:2.5};
  assert.deepEqual(world.interactions(player,position).map(i=>i.id),['door']);
  assert.equal(world.interact('lamp',player,new Set([player]),position),null);
  assert.ok(world.interact('door',player,new Set([player]),position));
  assert.ok(world.interactions(player,position).some(i=>i.id==='lamp'));
  assert.match(world.interactions(player,position).find(i=>i.id==='door')!.label,/Close/);
});

test('nearest candidates are sorted, linked lights stay excluded and occupied doors remain protected',()=>{
  const world=new Environment(grid,[
    {id:'lamp',kind:'light',name:'Lamp',cell:at(3,3),radius:2},
    {id:'switch',kind:'switch',name:'Switch',cell:at(4,3),lightIds:['lamp']},
    {id:'door',kind:'door',name:'Door',cell:at(3,2)},
  ]);
  assert.deepEqual(world.interactions(at(3,3),{x:3.9,y:3.5}).map(i=>i.id),['switch','door']);
  assert.ok(world.interact('door',at(3,3)));
  assert.match(world.interact('door',at(3,3),new Set([at(3,2)]))!,/occupied/);
});

test('target hysteresis prevents tiny distance changes from switching the E target',()=>{
  const choice=(id:string,distance:number)=>({id,label:`Open ${id}`,distance});
  assert.equal(interactionTarget([choice('a',1),choice('b',.95)],'a')?.id,'a');
  assert.equal(interactionTarget([choice('a',1.2),choice('b',.95)],'a')?.id,'b');
  assert.equal(interactionTarget([choice('b',1)],'a')?.id,'b');
  assert.equal(interactionTarget([choice('b',1),choice('a',1)],null)?.id,'a');
  assert.equal(interactionTarget([], 'a'),undefined);
});

test('live free-movement snapshots and actions use the same precise reach checks',()=>{
  const level:Level={grid,spawn:at(3,2),exit:at(1,1),objective:at(6,5),guardSpawn:at(6,1),guardFacing:{x:1,y:0},patrol:[at(6,1)],fixtures:[{id:'lamp',kind:'light',name:'Lamp',cell:at(4,3),radius:2}]};
  const game=new Game(createGuardController(),level,42,true);
  try{
    assert.equal(game.snapshot().interactions[0]?.id,'lamp');
    game.step({freeMovement:true,move:{x:-1,y:-1},radioEnabled:false});
    assert.equal(game.snapshot().interactions.length,0);
    // Return to the starting position and queue the explicitly selected fixture.
    game.step({freeMovement:true,move:{x:1,y:1},radioEnabled:false});
    const target=game.snapshot().interactions[0];assert.equal(target?.id,'lamp');
    game.step({freeMovement:true,interact:target.id,radioEnabled:false});
    for(let i=0;i<12;i++)game.step({freeMovement:true,radioEnabled:false});
    assert.equal(game.snapshot().fixtures.find(f=>f.id==='lamp')?.changed,true);
    assert.match(game.snapshot().interactions[0].label,/Switch on/);
  }finally{game.dispose();}
});
