import test from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../../src/game/world/grid.ts';
import { Environment } from '../../src/game/world/environment.ts';
import type { GuardEnvironmentActions } from '../../src/game/world/environment.ts';
import { Game } from '../../src/game/simulation/game.ts';
import { GuardAgent } from '../../src/game/ai/guard-agent.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import { perceive, seededRandom } from '../../src/game/ai/perception.ts';
import type { Observation } from '../../src/game/ai/perception.ts';
import type { Level } from '../../src/game/world/level.ts';

const grid=new Grid(['#########','#...#...#','#.......#','#...#...#','#########']);
const at=(x:number,y:number)=>grid.cell(x,y);
const door={id:'door',name:'test door',kind:'door' as const,cell:at(4,2)};
const level:Level={grid,fixtures:[door],spawn:at(3,2),exit:at(1,1),objective:at(7,1),guardSpawn:at(7,3),guardFacing:{x:1,y:0},patrol:[at(7,3)]};
const empty:Observation={seen:null,heard:null,visible:new Set(),evidence:[]};

test('closed doors block movement, sight, negative evidence and throws until opened',()=>{
  const game=new Game(createGuardController(),level);
  try {
    const blocked=game.step({move:{x:1,y:0}});
    assert.equal(blocked.player,level.spawn);assert.equal(blocked.steps.length,0);
    assert.match(game.canThrow(at(6,2))!,/closed door/);
    const observation=perceive(grid,at(2,2),{x:1,y:0},at(6,2),[],seededRandom(1),1,undefined,new Set(),blocked.closedDoors);
    assert.equal(observation.seen,null);assert.equal(observation.visible.has(at(6,2)),false);
    const opened=game.step({interact:'door',move:{x:1,y:0}});
    assert.equal(opened.player,at(4,2));assert.equal(opened.closedDoors.size,0);
    assert.equal(game.canThrow(at(6,2)),null);
    const visible=perceive(grid,at(2,2),{x:1,y:0},at(6,2),[],seededRandom(1),2,undefined,new Set(),opened.closedDoors);
    assert.equal(visible.seen,at(6,2));
  } finally {game.dispose();}
});

test('an occupied doorway cannot close on a player or guard',()=>{
  const world=new Environment(grid,[door]);world.interact('door',at(3,2));
  assert.match(world.interact('door',at(4,2))!,/occupied/);assert.equal(world.closedDoors().size,0);
  assert.match(world.interact('door',at(3,2),new Set([at(4,2)]))!,/occupied/);
  world.interact('door',at(3,2));assert.equal(world.closedDoors().size,1);
});

test('guards stop to open a door and continue their patrol through it',()=>{
  const mission={...level,spawn:at(7,1),guardSpawn:at(6,2),guardFacing:{x:-1,y:0},patrol:[at(2,2)]};
  const game=new Game(createGuardController(),mission);
  try {
    let state=game.snapshot();const opening:number[]=[];
    for(let tick=1;tick<=12;tick++) {
      const before=state.guard;state=game.step();
      if(state.environmentActivity==='Opening door…') {opening.push(tick);assert.equal(state.guard,before);}
      if(state.closedDoors.has(door.cell))assert.notEqual(state.guard,door.cell);
    }
    assert.equal(opening.length,2);assert.ok(grid.point(state.guard).x<=3);
    assert.equal(state.closedDoors.size,0);assert.ok(state.log.some(e=>e.text.includes('opened test door')));
    assert.ok(!state.log.some(e=>e.text.includes('unexpectedly open door')));
  } finally {game.dispose();}
});

test('player-opened doors are one-time clues; guard-opened doors are normal',()=>{
  const world=new Environment(grid,[door]),view=new Set([door.cell]);
  world.interact('door',at(3,2));
  assert.equal(world.discover('A',view,1)[0].kind,'opened-door');
  assert.equal(world.discover('A',view,2).length,0);
  world.interact('door',at(3,2));world.guardAction('door',at(3,2),'A','open-door');
  assert.equal(world.discover('A',view,3).length,0);assert.equal(world.discover('B',view,3).length,0);
});

const room=new Grid(['#########','#.......#','#.......#','#.......#','#########']);
const cell=(x:number,y:number)=>room.cell(x,y);
const lamp={id:'lamp',name:'test lamp',kind:'light' as const,cell:cell(5,2),radius:3};
const lightLevel:Level={grid:room,fixtures:[lamp],spawn:cell(5,3),exit:cell(1,1),objective:cell(7,1),guardSpawn:cell(1,2),guardFacing:{x:1,y:0},patrol:[cell(2,2)]};

test('guard approaches a disabled light, inspects it for three ticks and restores illumination',()=>{
  const game=new Game(createGuardController(),{...lightLevel,grid:new Grid(["#########","#.......#","#.......#","#...#...#","#########"])});
  try {
    let state=game.step({interact:'lamp'});
    assert.equal(state.fixtures[0].changed,true);
    // Keep the maintenance fixture out of player sight; darkness now only delays detection.
    game.applyTimelineEdit({player:cell(1,1)});
    const inspection:string[]=[];
    for(let tick=0;tick<20&&state.fixtures[0].changed;tick++) {
      state=game.step();
      if(state.environmentActivity==='Checking light…'||state.environmentActivity==='Restoring light…')inspection.push(state.environmentActivity);
    }
    assert.deepEqual(inspection,['Checking light…','Checking light…','Restoring light…']);
    assert.equal(state.fixtures[0].changed,false);assert.equal(state.darkCells.has(state.fixtures[0].cell),false);
    assert.ok(state.log.some(e=>e.text.includes('restored test lamp')));
    assert.ok(state.log.some(e=>e.text.includes('Discovered disabled light')));
    assert.deepEqual(state.noticedOutages,[{name:'test lamp',count:1}]);
  } finally {game.dispose();}
});

test('repeated witnessed outages increase suspicion without confirming an intruder',()=>{
  const world=new Environment(room,[lamp]),guard=new GuardAgent(createGuardController(),lightLevel,42,'A','A');
  const actions:GuardEnvironmentActions={doorAt:c=>world.doorAt(c),openDoor:(id,from)=>{world.guardAction(id,from,'A','open-door');},restoreLight:(id,from)=>{world.guardAction(id,from,'A','restore-light');}};
  let tick=0;const suspicion:number[]=[];
  try {
    for(let episode=1;episode<=3;episode++) {
      world.interact('lamp',cell(5,3));
      for(let i=0;i<25&&world.snapshot()[0].changed;i++) {
        tick++;const sensor=guard.sensorState();
        const clues=world.discover('A',room.visibleFrom(sensor.guard,sensor.facing,6),tick);
        guard.step({...empty,evidence:clues.map(c=>({...c,type:'environment' as const,sensor:'guard-vision' as const,tick}))},tick,undefined,false,actions);
      }
      assert.equal(world.snapshot()[0].changed,false);
      assert.equal(guard.snapshot().noticedOutages[0].count,episode);
      suspicion.push(guard.snapshot().presence);
    }
    assert.ok(suspicion[1]>suspicion[0]);assert.ok(suspicion[2]>suspicion[1]);
    assert.equal(guard.snapshot().intrusionConfirmed,false);
    assert.ok(guard.snapshot().log.some(e=>e.text.includes('possible sabotage')));
  } finally {guard.dispose();}
});

test('visual contact interrupts light inspection without forgetting the repair',()=>{
  const guard=new GuardAgent(createGuardController(),{...lightLevel,guardSpawn:cell(4,2)},42,'A','A');
  let restored=0;
  const actions:GuardEnvironmentActions={doorAt:()=>undefined,openDoor:()=>{},restoreLight:()=>{restored++;}};
  try {
    guard.step({...empty,evidence:[{type:'environment',id:'environment:lamp:1',fixtureId:'lamp',kind:'disabled-light',name:'test lamp',cell:lamp.cell,tick:1,sensor:'guard-vision'}]},1,undefined,false,actions);
    assert.equal(guard.snapshot().environmentActivity,'Checking light…');
    guard.step({...empty,seen:cell(6,2),evidence:[{type:'sight',id:'2:vision',cell:cell(6,2),tick:2,sensor:'guard-vision'}]},2,undefined,false,actions);
    assert.equal(guard.snapshot().mode,'chase');assert.equal(guard.snapshot().environmentActivity,null);assert.equal(restored,0);
    for(let tick=3;tick<=7;tick++)guard.step(empty,tick,undefined,false,actions);
    assert.equal(restored,1);assert.equal(guard.snapshot().intrusionConfirmed,true);
  } finally {guard.dispose();}
});

test('outage history counts observed episodes, not unseen flickers, and expires',()=>{
  const world=new Environment(room,[lamp]);
  world.interact('lamp',cell(5,3));world.interact('lamp',cell(5,3));world.interact('lamp',cell(5,3));
  assert.equal(world.discover('A',new Set([lamp.cell]),1)[0].occurrences,1);
  world.guardAction('lamp',cell(5,3),'A','restore-light');world.interact('lamp',cell(5,3));
  assert.equal(world.discover('A',new Set([lamp.cell]),200)[0].occurrences,1);
});

test('room searches can open closed doors rather than treating rooms as unreachable',()=>{
  const mission={...level,guardSpawn:at(6,2),guardFacing:{x:-1,y:0},searchAreas:[{name:'west room',cells:[at(1,2),at(2,2),at(3,2)],entrances:[at(3,2)],viewpoints:[at(2,2)]}]};
  const world=new Environment(grid,[door]);const guard=new GuardAgent(createGuardController(),mission,42,'A','A');
  const actions:GuardEnvironmentActions={doorAt:c=>world.doorAt(c),openDoor:(id,from)=>{world.guardAction(id,from,'A','open-door');},restoreLight:()=>{}};
  let crossed=false;
  try {
    for(let tick=1;tick<=25;tick++) {
      guard.step(tick===1?{...empty,evidence:[{type:'theft',id:'objective:missing',cell:level.objective,tick,sensor:'guard-vision'}]}:empty,tick,undefined,false,actions);
      if(grid.point(guard.snapshot().guard).x<4)crossed=true;
    }
    assert.equal(world.closedDoors().size,0);assert.equal(crossed,true);
    assert.equal(guard.snapshot().mode,'panic');assert.equal(guard.snapshot().searchArea,'west room');
  } finally {guard.dispose();}
});

test('interactive mission supports extraction and remains independent of guard iteration order',async()=>{
  const {INTERACTIVE_LEVEL:mission}=await import('../../src/scenarios/sandbox-levels.ts');
  const make=(reverse:boolean)=>new Game([createGuardController(),createGuardController()],{...mission,guards:reverse?[...mission.guards!].reverse():mission.guards});
  const a=make(false),b=make(true);
  try {
    let state=a.snapshot();let opened=0;
    for(let tick=0;tick<160&&state.status==='playing';tick++) {
      let input={};
      if(tick>=44) {
        const next=mission.grid.nextStep(state.player,state.hasObjective?mission.exit:mission.objective);
        const door=state.fixtures.find(f=>f.kind==='door'&&f.cell===next&&!f.changed);
        if(door){input={interact:door.id};opened++;}
        else{const from=mission.grid.point(state.player),to=mission.grid.point(next);input={move:{x:to.x-from.x,y:to.y-from.y}};}
      }
      state=a.step(input);const other=b.step(input);
      assert.deepEqual(state.fixtures,other.fixtures);
      for(const guard of state.guards)assert.deepEqual(guard,other.guards.find(g=>g.id===guard.id));
    }
    assert.equal(state.status,'won');assert.equal(state.tick,105);assert.equal(opened,3);
    assert.ok(state.log.some(e=>e.text.includes('Guard A opened')));
    assert.ok(state.log.some(e=>e.text.includes('Guard B opened')));
  } finally {a.dispose();b.dispose();}
});
