import test from 'node:test';
import assert from 'node:assert/strict';
import { Environment, visibleInLight, lightCoverage } from '../../src/game/world/environment.ts';
import type { Fixture } from '../../src/game/world/environment.ts';
import { Grid } from '../../src/game/world/grid.ts';
import { perceive, seededRandom } from '../../src/game/ai/perception.ts';
import type { Evidence, Observation } from '../../src/game/ai/perception.ts';
import { GuardAgent } from '../../src/game/ai/guard-agent.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import { Game } from '../../src/game/simulation/game.ts';
import type { Level } from '../../src/game/world/level.ts';
import { RadioNetwork } from '../../src/game/ai/radio.ts';

const grid=new Grid(['#########','#.......#','#.......#','#.......#','#.......#','#########']);
const at=(x:number,y:number)=>grid.cell(x,y);
const fixtures:Fixture[]=[{id:'lamp',name:'test lamp',kind:'light',cell:at(5,1),radius:3},{id:'case',name:'test case',kind:'case',cell:at(5,3),movedCell:at(5,4)}];
const level:Level={grid,fixtures,spawn:at(5,2),exit:at(7,4),objective:at(7,1),guardSpawn:at(1,3),guardFacing:{x:1,y:0},patrol:[at(2,3)]};
const empty:Observation={seen:null,heard:null,visible:new Set(),evidence:[]};
const clue:Evidence={id:'environment:case:1',tick:1,sensor:'guard-vision',type:'environment',cell:at(5,4),kind:'moved-object',name:'test case'};
const agent=()=>new GuardAgent(createGuardController(),level,42,'A','A');

test('changes persist, interactions require adjacency, and restart creates an undisturbed world',()=>{
  const world=new Environment(grid,fixtures);
  assert.equal(world.interact('lamp',at(1,1)),null);
  assert.ok(world.interact('case',at(5,2)));
  assert.equal(world.snapshot()[1].position,at(5,4));
  assert.equal(world.snapshot()[1].changed,true);
  assert.equal(new Environment(grid,fixtures).snapshot()[1].changed,false);
  assert.equal(world.interact('case',at(5,2)),null); // case is now out of reach
  assert.ok(world.interact('case',at(5,3)));
  assert.equal(world.snapshot()[1].position,at(5,3));
  assert.equal(world.snapshot()[1].changed,false);
});

test('each guard discovers a persistent clue once, only in view, with shared provenance',()=>{
  const world=new Environment(grid,fixtures);
  world.interact('case',at(5,2));
  assert.equal(world.discover('A',new Set()).length,0);
  const a=world.discover('A',new Set([at(5,4)]));
  assert.equal(a.length,1);assert.equal(a[0].cell,at(5,4));
  assert.equal(world.discover('A',new Set([at(5,4)])).length,0);
  assert.deepEqual(world.discover('B',new Set([at(5,4)])),a);
  world.interact('case',at(5,3));
  assert.equal(world.discover('C',new Set([at(5,3)])).length,0);
  world.interact('case',at(5,3));
  assert.notEqual(world.discover('A',new Set([at(5,4)]))[0].id,a[0].id);
});

test('darkness preserves full geometric sight range',()=>{
  const world=new Environment(grid,fixtures);world.interact('lamp',at(5,2));
  const dark=world.darkCells();
  const distant=perceive(grid,at(1,1),{x:1,y:0},at(5,1),[],seededRandom(1),1,undefined,dark);
  assert.equal(distant.seen,at(5,1));assert.equal(distant.visible.has(at(5,1)),true);

  const close=perceive(grid,at(3,1),{x:1,y:0},at(5,1),[],seededRandom(1),2,undefined,dark);
  assert.equal(close.seen,at(5,1));
  world.interact('lamp',at(5,2));assert.equal(world.darkCells().has(at(5,1)),false);
  assert.equal(visibleInLight(grid,at(1,1),{x:1,y:0},6,world.darkCells()).has(at(5,1)),true);
});

test('walls block environmental discovery and overlapping lit lamps keep an area illuminated',()=>{
  const walled=new Grid(['#########','#...#...#','#...#...#','#########']);
  const world=new Environment(walled,[{id:'lamp',name:'lamp',kind:'light',cell:walled.cell(6,1),radius:6}]);
  world.interact('lamp',walled.cell(6,2));
  assert.equal(world.discover('A',walled.visibleFrom(walled.cell(2,1),{x:1,y:0},6)).length,0);
  assert.equal(world.darkCells().has(walled.cell(2,1)),true);
  const overlap=new Environment(grid,[fixtures[0],{id:'second',name:'second',kind:'light',cell:at(6,1),radius:3}]);
  overlap.interact('lamp',at(5,2));assert.equal(overlap.darkCells().has(at(5,1)),false);
});

test('a historical clue raises suspicion and investigation without identifying the hidden player',()=>{
  const guard=agent();
  try {
    guard.step({...empty,evidence:[clue]},1);
    const state=guard.snapshot();
    assert.equal(state.mode,'investigate');assert.equal(state.intrusionConfirmed,false);assert.equal(state.lastConfirmed,null);
    assert.equal(state.reaction?.kind,'environment');assert.ok(state.presence>.12&&state.presence<.8);
    assert.ok(Math.abs(state.belief.reduce((a,b)=>a+b,0)-1)<1e-10);
    assert.ok(state.belief[clue.type==='environment'?clue.cell:0]<.2);
  } finally {guard.dispose();}
});

test('rediscovering the same clue does not compound beliefs or suspicion, even after radio cache expiry',()=>{
  const once=agent(),repeat=agent();
  try {
    once.step({...empty,evidence:[clue]},1);repeat.step({...empty,evidence:[clue]},1);
    for(let tick=2;tick<=30;tick++) {once.step(empty,tick);repeat.step(empty,tick);}
    once.step(empty,31);repeat.step({...empty,evidence:[{...clue,tick:31}]},31);
    assert.deepEqual(once.snapshot().belief,repeat.snapshot().belief);
    assert.equal(once.snapshot().presence,repeat.snapshot().presence);
  } finally {once.dispose();repeat.dispose();}
});

test('direct sight wins over a simultaneous environmental clue',()=>{
  const once=agent(),both=agent();
  const sight:Observation={...empty,seen:at(4,3),evidence:[{id:'1:vision',tick:1,sensor:'guard-vision',type:'sight',cell:at(4,3)}]};
  try {
    once.step(sight,1);both.step({...sight,evidence:[...sight.evidence,clue]},1);
    assert.deepEqual(once.snapshot().belief,both.snapshot().belief);
    assert.equal(both.snapshot().lastConfirmed,at(4,3));
  } finally {once.dispose();both.dispose();}
});

test('radio preserves historical provenance and low suspicion keeps a clue local',()=>{
  const radio=new RadioNetwork();const observation={...empty,evidence:[clue]};
  assert.equal(radio.publish('A',observation,1,.9,.25),false);
  assert.equal(radio.publish('A',observation,2,.9,.9),true);
  const [report]=radio.take(8).reports;
  assert.equal(report.id,clue.id);assert.equal(report.kind,'suspicion');assert.equal(report.historical,true);
  const guard=agent();
  try {
    guard.step(empty,8,{reports:[{...report,sourceId:'B'}],claims:[]});
    assert.equal(guard.snapshot().intrusionConfirmed,false);
    assert.equal(guard.snapshot().lastConfirmed,null);
    const expected=guard.snapshot().presence;
    guard.step({...empty,evidence:[{...clue,tick:9}]},9);
    assert.ok(guard.snapshot().presence<=expected); // direct rediscovery doesn't count again
  } finally {guard.dispose();}
});

test('game discovers a moved case after the player leaves, remembers it, and resets on restart',()=>{
  const mission={...level,guardSpawn:at(4,3),guardFacing:{x:0,y:1},patrol:[at(4,4)],spawn:at(5,2)};
  const game=new Game(createGuardController(),mission),fresh=new Game(createGuardController(),mission);
  try {
    const state=game.step({interact:'case',move:{x:0,y:-1},sneak:false,radioEnabled:false});
    assert.equal(state.fixtures[1].changed,true);
    assert.equal(state.lastConfirmed,null);
    assert.equal(state.reaction?.kind,'environment');
    assert.match(state.lastObservation,/moved object/);
    assert.ok(state.log.some(e=>e.text.includes('Discovered moved object')));
    for(let i=0;i<3;i++)game.step({radioEnabled:false});
    assert.equal(game.snapshot().log.filter(e=>e.text.includes('Discovered moved object')).length,1);
    assert.equal(fresh.snapshot().fixtures.some(f=>f.changed),false);
    assert.equal(fresh.snapshot().presence,.12);
  } finally {game.dispose();fresh.dispose();}
});

test('default mission remains completable with a disabled lamp left as persistent evidence',async()=>{
  const {MULTI_GUARD_LEVEL:mission}=await import('../../src/scenarios/sandbox-levels.ts');
  const game=new Game([createGuardController(),createGuardController()],mission);
  try {
    let state=game.step({interact:'west-light'});
    for(let tick=1;tick<58;tick++)state=game.step();
    for(let tick=0;tick<200&&state.status==='playing';tick++) {
      const a=mission.grid.point(state.player),b=mission.grid.point(mission.grid.nextStep(state.player,state.hasObjective?mission.exit:mission.objective));
      state=game.step({move:{x:b.x-a.x,y:b.y-a.y}});
    }
    assert.equal(state.status,'won');assert.equal(state.tick,116);
    assert.equal(state.fixtures.find(f=>f.id==='west-light')?.changed,true);
    // Discovery is covered by the maintenance tests; this route can now stay hidden in unlit corridors.
    assert.ok(state.darkCells.has(state.fixtures.find(f=>f.id==='west-light')!.cell));
  } finally {game.dispose();}
});


test('rendered lamp coverage agrees with darkness and is blocked by closed doors',()=>{
  const corridor=new Grid(['#########','#.......#','#########']);
  const lamp:Extract<Fixture,{kind:'light'}>={id:'lamp',name:'Lamp',kind:'light',cell:corridor.cell(2,1),radius:4};
  const door:Fixture={id:'door',name:'Door',kind:'door',cell:corridor.cell(4,1)};
  const world=new Environment(corridor,[lamp,door]);
  const closed=lightCoverage(corridor,lamp,world.closedDoors());
  assert.ok(closed.includes(corridor.cell(3,1)));
  assert.ok(!closed.includes(corridor.cell(5,1)));
  world.interact('lamp',lamp.cell);
  assert.equal(world.darkCells().size,corridor.walkable.length);
  world.interact('door',corridor.cell(3,1));
  const open=lightCoverage(corridor,lamp,world.closedDoors());
  assert.ok(open.includes(corridor.cell(6,1)));
  assert.ok(!open.includes(corridor.cell(7,1)));
  assert.equal(world.darkCells().size,corridor.walkable.length);
  world.interact("lamp",lamp.cell);
  assert.ok(world.illumination()[corridor.cell(3,1)]>world.illumination()[corridor.cell(5,1)]);
  assert.equal(world.illumination()[corridor.cell(7,1)],0);
});

test('illumination needs active lamps, fades with distance and adds overlapping sources',()=>{
  const emptyWorld=new Environment(grid);
  assert.equal(emptyWorld.darkCells().size,grid.walkable.length);
  const lamp:Fixture={id:'one',name:'One',kind:'light',cell:at(3,2),radius:3};
  const one=new Environment(grid,[lamp]);
  const brightness=one.illumination();
  assert.equal(brightness[at(3,2)],1);
  assert.ok(brightness[at(4,2)]>brightness[at(5,2)]);
  assert.equal(brightness[at(7,2)],0);
  const two=new Environment(grid,[lamp,{...lamp,id:'two',cell:at(6,2)}]);
  assert.ok(two.illumination()[at(5,2)]>brightness[at(5,2)]);
  two.interact('one',at(3,2));
  assert.ok(two.illumination()[at(5,2)]>0);
  two.interact('two',at(6,2));
  assert.equal(two.darkCells().size,grid.walkable.length);
});


test('lamp falloff preserves the exact twenty-percent exposure boundary',()=>{
  const world=new Environment(grid,[{id:'boundary',name:'Boundary lamp',kind:'light',cell:at(3,2),radius:2}]);
  assert.equal(world.illumination()[at(5,2)],.2);
});
