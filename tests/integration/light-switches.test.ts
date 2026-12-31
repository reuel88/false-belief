import test from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../../src/game/world/grid.ts';
import { Environment } from '../../src/game/world/environment.ts';
import type { Fixture } from '../../src/game/world/environment.ts';
import { parseScenario,scenarioFromLevel } from '../../src/scenarios/scenario.ts';
import { Game } from '../../src/game/simulation/game.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import { parseRecording } from '../../src/replay/recording.ts';
import { replayAt } from '../../src/replay/replay-session.ts';
const grid=new Grid(['############','#..........#','#..........#','#..........#','############']);
const at=(x:number,y:number)=>grid.cell(x,y);
const fixtures:Fixture[]=[{id:'a',name:'Lamp A',kind:'light',cell:at(7,1),radius:3},{id:'b',name:'Lamp B',kind:'light',cell:at(9,1),radius:3},{id:'switch',name:'Entrance switch',kind:'switch',cell:at(2,2),lightIds:['a','b']}];
const level={grid,fixtures,spawn:at(2,3),exit:at(1,3),objective:at(10,3),guardSpawn:at(1,1),guardFacing:{x:-1,y:0},patrol:[at(1,1)]};
test('switch toggles multiple lamps; linked lamps require the switch; restore and bulb targets differ',()=>{
 const world=new Environment(grid,fixtures);
 assert.equal(world.interact('a',at(7,1)),null);
 assert.equal(world.interact('switch',at(10,3)),null);
 assert.ok(world.interact('switch',at(2,3)));
 assert.ok(world.snapshot().every(f=>f.changed));assert.equal(world.illumination()[at(7,1)],0);
 assert.equal(world.lightTarget('a'),at(2,2));assert.equal(world.lightTarget('a',true),at(7,1));
 assert.equal(world.guardAction('a',at(7,1),'A','restore-light'),null);
 assert.ok(world.guardAction('a',at(2,3),'A','restore-light'));
 assert.ok(world.snapshot().every(f=>!f.changed));
 world.interact('switch',at(2,3));assert.ok(world.guardAction('a',at(7,1),'A','replace-bulb'));
 assert.equal(world.snapshot().find(f=>f.id==='b')?.changed,true);
 assert.equal(world.snapshot().find(f=>f.id==='switch')?.changed,false);
 const legacy=new Environment(grid,[fixtures[0]]);assert.ok(legacy.interact('a',at(7,1)));
});
test('switch links validate and switch interactions round-trip through replay',()=>{
 const scenario=scenarioFromLevel(level);
 assert.doesNotThrow(()=>parseScenario(scenario));
 assert.throws(()=>parseScenario({...scenario,fixtures:[...fixtures.slice(0,2),{...fixtures[2],lightIds:['missing']}]}));
 const game=new Game(createGuardController(),level,42);
 const inputs=[{interact:'switch'},{}];
 try {for(const input of inputs)game.step(input);
 const recording=parseRecording({schemaVersion:1,engineVersion:'1.3',scenario,inputs});
 assert.deepEqual(replayAt(recording,2),game.snapshot());
 }finally{game.dispose();}
});

test('guard maintenance routes to the linked switch instead of the distant lamp',async()=>{
 const {GuardAgent}=await import('../../src/game/ai/guard-agent.ts');
 const world=new Environment(grid,fixtures);world.interact('switch',at(2,3));
 const agent=new GuardAgent(createGuardController(),level,42,'A','A');
 const restored:number[]=[];
 try {
  for(let tick=1;tick<=30&&!restored.length;tick++) {
   const evidence=tick===1?[{id:'outage',tick,sensor:'guard-vision' as const,type:'environment' as const,kind:'disabled-light' as const,fixtureId:'a',name:'Lamp A',cell:at(7,1)}]:[];
   agent.step({seen:null,heard:null,visible:new Set(),evidence},tick,undefined,false,{
    doorAt:()=>undefined,openDoor:()=>{},lightTarget:(id,replace)=>world.lightTarget(id,replace),
    restoreLight:(id,from)=>{if(world.guardAction(id,from,'A','restore-light'))restored.push(from);},
   });
  }
  assert.equal(restored.length,1);assert.ok([at(2,2),...grid.neighbours[at(2,2)]].includes(restored[0]));
  assert.ok(world.snapshot().every(f=>!f.changed));
 }finally{agent.dispose();}
});
