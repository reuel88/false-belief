import test from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../../src/game/world/grid.ts';
import type { Level } from '../../src/game/world/level.ts';
import { Game } from '../../src/game/simulation/game.ts';
import type { GameInput } from '../../src/game/simulation/snapshot.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import { GuardAgent } from '../../src/game/ai/guard-agent.ts';
import type { Observation } from '../../src/game/ai/perception.ts';
import { Environment } from '../../src/game/world/environment.ts';
import { MOVEMENT, cellCenter, distance, fits, occupiedCells } from '../../src/game/world/movement.ts';
import { RULES } from '../../src/game/config/game-config.ts';
import { AI } from '../../src/game/config/ai-config.ts';
import { scenarioFromLevel } from '../../src/scenarios/scenario.ts';
import { parseRecording } from '../../src/replay/recording.ts';
import type { Recording } from '../../src/replay/recording.ts';
import { ReplaySession, replayAt } from '../../src/replay/replay-session.ts';
import { forkRecording, extendRecording } from '../../src/replay/timeline.ts';

const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-7,`${a} differs from ${b}`);
function fixture(door=false){
  const rows=Array.from({length:10},(_,y)=>Array.from({length:20},(_,x)=>y===0||y===9||x===0||x===19||(x===12&&y!==1)?'#':'.').join(''));
  const grid=new Grid(rows),at=(x:number,y:number)=>grid.cell(x,y);
  const guard={id:'A',name:'Guard A',spawn:at(16,5),facing:{x:1,y:0},patrol:[at(16,5)]};
  const level:Level={grid,spawn:at(4,4),exit:at(1,1),objective:at(10,8),guards:[guard],guardSpawn:guard.spawn,guardFacing:guard.facing,patrol:guard.patrol,fixtures:door?[{id:'door',kind:'door',name:'Door',cell:at(6,4)}]:[{id:"light",kind:"light",name:"Test light",cell:at(7,4),radius:8}]};
  return {level,game:new Game(createGuardController(),level,42,true),at};
}
function advance(game:Game,frames:number,input:GameInput={}){let state=game.snapshot();for(let i=0;i<frames&&state.status==='playing';i++)state=game.step({freeMovement:true,radioEnabled:false,...input});return state;}

test('free movement is fractional, normalizes diagonals and uses the configured default sneak speed',()=>{
  for(const [move,sneak] of [[{x:1,y:0},false],[{x:1,y:1},false],[{x:1,y:0},true]] as const){
    const {game,level}=fixture();
    try{
      const start=cellCenter(level.grid,level.spawn),first=advance(game,1,{move,sneak});
      near(distance(start,first.playerPosition),(sneak?2.5:MOVEMENT.playerWalkSpeed)*.04);
      assert.equal(first.frame,1);assert.equal(first.tick,0);
      const state=advance(game,10,{move,sneak});near(distance(start,state.playerPosition),(sneak?2.5:MOVEMENT.playerWalkSpeed)*.44);
      assert.equal(state.tick,1);assert.equal(state.elapsedMs,RULES.tickMs);
    }finally{game.dispose();}
  }
});

test('footsteps follow distance travelled, including silent sneaking, and stop against walls',()=>{
  const {game,at}=fixture();
  try{
    let state=advance(game,8,{move:{x:1,y:0}});assert.equal(state.steps.length,0);
    state=advance(game,1,{move:{x:1,y:0}});assert.equal(state.steps.length,1);assert.equal(state.steps[0].range,3);assert.deepEqual(state.steps[0].position,state.playerPosition);
    state=advance(game,22,{move:{x:0,y:1},sneak:true,sneakRange:0});assert.equal(state.steps.length,3);assert.ok(state.steps.slice(1).every(step=>step.silent));
    game.applyTimelineEdit({player:at(1,5)});
    advance(game,10,{move:{x:-1,y:0}});
    state=advance(game,80,{move:{x:-1,y:0}});assert.equal(state.steps.length,0);assert.ok(state.playerPosition.x>=1+MOVEMENT.radius);
  }finally{game.dispose();}
});

test('closed doors block bodies, open doors allow passage, overlapping bodies prevent closure',()=>{
  const {game,at}=fixture(true);
  try{
    let state=advance(game,20,{move:{x:1,y:0}});assert.ok(state.playerPosition.x<6);assert.ok(state.closedDoors.has(at(6,4)));
    state=advance(game,11,{interact:'door'});assert.equal(state.closedDoors.size,0);
    while(game.snapshot().playerPosition.x<6.1)advance(game,1,{move:{x:1,y:0}});
    state=advance(game,11,{interact:'door'});assert.equal(state.closedDoors.size,0);
    state=advance(game,18,{move:{x:1,y:0}});assert.ok(state.playerPosition.x>7);
  }finally{game.dispose();}
});

test('movement modes switch mid-run without resetting inventory, clock or queued actions',()=>{
  const {game,at}=fixture();
  try{
    game.step({freeMovement:true,move:{x:1,y:0},decoy:at(7,4)});
    const before=game.snapshot();
    const grid=game.step({freeMovement:false,move:{x:0,y:1}});
    assert.equal(grid.player,at(4,5));assert.equal(grid.decoys,2);assert.equal(grid.frame,2);assert.equal(grid.tick,1);
    assert.equal(grid.elapsedMs,before.elapsedMs+RULES.tickMs);
    const free=advance(game,1,{move:{x:1,y:0}});assert.ok(free.playerPosition.x>4.5&&free.playerPosition.x<5);assert.equal(free.decoys,2);
  }finally{game.dispose();}
});

test('free patrols cross doors, close behind themselves, and remain still during inspection',()=>{
  for(const reverse of [false,true]){
    const grid=new Grid(['#########','#...#...#','#.......#','#...#...#','#########']),at=(x:number,y:number)=>grid.cell(x,y),door=at(4,2);
    const world=new Environment(grid,[{id:'door',name:'Door',kind:'door',cell:door}]);
    const guard=new GuardAgent(createGuardController(),{grid,spawn:at(7,1),exit:at(7,1),objective:at(1,1),guardSpawn:at(reverse?2:6,2),guardFacing:{x:reverse?1:-1,y:0},patrol:[at(reverse?6:2,2)]},42,'A','Guard A');
    guard.setFreeMovement(true);
    const empty:Observation={seen:null,heard:null,visible:new Set(),evidence:[]};let crossed=false,closed=false,fractional=false;
    try{
      for(let frame=1;frame<=440;frame++){
        if(frame%11===0)guard.step(empty,frame/11,undefined,false,{doorAt:c=>world.doorAt(c),doorState:c=>world.doorState(c),doorOccupied:c=>occupiedCells(grid,guard.sensorState().position).includes(c),restoreLight:()=>{},openDoor:(id,from)=>{world.guardAction(id,from,'A','open-door');},closeDoor:(id,from)=>{world.guardAction(id,from,'A','close-door');closed=true;}});
        const before=guard.snapshot();guard.advanceMotion(.02,world.closedDoors(),c=>world.doorState(c));const after=guard.snapshot();
        assert.ok(fits(grid,after.position,world.closedDoors()));
        if(before.looking||before.radioHolding)assert.deepEqual(after.position,before.position);
        if(after.guard===door)crossed=true;
        if(Math.abs(after.position.x%1-.5)>.001)fractional=true;
      }
      assert.ok(fractional);assert.ok(crossed);assert.ok(closed);assert.ok(world.closedDoors().has(door));
      assert.equal(guard.snapshot().guard,at(reverse?6:2,2));
    }finally{guard.dispose();}
  }
});

test('free guards keep pursuing a visible player during radio calls',()=>{
  const grid=new Grid(['########','#......#','#......#','#......#','########']),at=(x:number,y:number)=>grid.cell(x,y);
  const guard=new GuardAgent(createGuardController(),{grid,spawn:at(5,2),exit:at(1,1),objective:at(6,1),guardSpawn:at(2,2),guardFacing:{x:1,y:0},patrol:[at(6,2)]},42,'A','A');guard.setFreeMovement(true);
  const seen:Observation={seen:at(4,2),seenPosition:{x:4.9,y:2.9},heard:null,visible:new Set([at(4,2)]),evidence:[{id:'sight',tick:1,sensor:'guard-vision',type:'sight',cell:at(4,2)}]};
  try{
    guard.step(seen,1,undefined,true);const start=guard.snapshot().position;
    for(let tick=1;tick<1+AI.radioPauseTicks;tick++){
      if(tick>1)guard.step(seen,tick);
      for(let frame=0;frame<11;frame++)guard.advanceMotion(.02,new Set(),()=>undefined);
      assert.notDeepEqual(guard.snapshot().position,start);
      assert.equal(guard.snapshot().radioHolding,false);
    }
    for(let tick=7;tick<20;tick++){guard.step(seen,tick);for(let frame=0;frame<11;frame++)guard.advanceMotion(.02,new Set(),()=>undefined);}
    near(distance(guard.snapshot().position,seen.seenPosition!),0);
  }finally{guard.dispose();}
});

test('free recordings replay fractional frames and mode changes, including edits between AI ticks',()=>{
  const {game,level}=fixture();
  const tape:Recording={schemaVersion:1,engineVersion:'1.3',initialFreeMovement:true,scenario:scenarioFromLevel(level,'Movement test',42),inputs:[]};
  try{
    for(let frame=0;frame<40;frame++){
      const input:GameInput={freeMovement:frame!==20,move:frame===20?{x:0,y:1}:{x:1,y:1},sneak:true};tape.inputs.push(input);game.step(input);
    }
    const restored=parseRecording(JSON.parse(JSON.stringify(tape))),replay=new ReplaySession(restored);
    try{assert.deepEqual(replay.seek(40),game.snapshot());replay.seek(3);assert.deepEqual(replay.seek(40),game.snapshot());}finally{replay.dispose();}
    const before=replayAt(tape,15),edited=forkRecording(tape,15,{guards:[{id:'A',facing:{x:0,y:1}}]},'Turn');
    const state=replayAt(edited,15);assert.equal(state.frame,15);assert.equal(state.tick,1);assert.deepEqual(state.playerPosition,before.playerPosition);assert.deepEqual(state.guards[0].position,before.guards[0].position);assert.deepEqual(state.guards[0].facing,{x:0,y:1});
    assert.deepEqual(replayAt(edited,14),replayAt(tape,14));
    const extended=extendRecording(tape);assert.equal(extended.inputs.at(-1)?.move,undefined);assert.equal(extended.inputs.at(-1)?.freeMovement,true);
    assert.throws(()=>parseRecording({...tape,inputs:[{freeMovement:false,move:{x:1,y:1}}]}));
    assert.throws(()=>parseRecording({...tape,inputs:[{freeMovement:true,move:{x:Infinity,y:0}}]}));
  }finally{game.dispose();}
});


test('capture uses body contact across tile boundaries, and objectives use physical proximity',()=>{
  const first=fixture();
  try {
    first.game.applyTimelineEdit({guards:[{id:'A',cell:first.at(5,4),facing:{x:1,y:0}}]});
    const state=advance(first.game,5,{move:{x:1,y:0}});
    assert.equal(state.status,'caught');assert.notEqual(state.player,state.guards[0].guard);
    assert.ok(distance(state.playerPosition,state.guards[0].position)<=MOVEMENT.captureDistance);
  } finally {first.game.dispose();}
  const second=fixture();
  try {
    second.game.applyTimelineEdit({objective:second.at(5,4),exit:second.at(4,4)});
    let state=advance(second.game,7,{move:{x:1,y:0}});assert.equal(state.hasObjective,true);assert.equal(state.status,'playing');
    state=advance(second.game,4,{move:{x:-1,y:0}});assert.equal(state.status,'won');
  } finally {second.game.dispose();}
});

test('a sighting replaces an unfinished route and keeps the cone on the visible player',()=>{
  const grid=new Grid(Array.from({length:9},(_,y)=>y===0||y===8?'#########':'#.......#'));
  const at=(x:number,y:number)=>grid.cell(x,y);
  const guard=new GuardAgent(createGuardController(),{grid,spawn:at(6,3),exit:at(1,1),objective:at(7,7),guardSpawn:at(4,4),guardFacing:{x:-1,y:0},patrol:[at(2,4)]},42,'A','A');
  guard.setFreeMovement(true);
  const empty:Observation={seen:null,heard:null,visible:new Set(),evidence:[]};
  const contact:Observation={seen:at(6,3),seenPosition:{x:6.5,y:3.5},heard:null,visible:new Set([at(6,3)]),evidence:[{id:'sight',tick:2,sensor:'guard-vision',type:'sight',cell:at(6,3)}]};
  try {
    guard.step(empty,1);guard.advanceMotion(.02,new Set(),()=>undefined);
    assert.ok(guard.snapshot().position.x<4.5);
    guard.editTimeline({id:'A',facing:{x:1,y:0}},at(7,7),at(1,1));
    const before=guard.snapshot().position;
    guard.step(contact,2);guard.advanceMotion(.02,new Set(),()=>undefined);
    assert.equal(guard.snapshot().mode,'chase');
    assert.ok(guard.snapshot().position.x>before.x);assert.ok(guard.snapshot().position.y<before.y);
    for(let tick=3;tick<7;tick++){
      guard.step(contact,tick);
      for(let frame=0;frame<11;frame++)guard.advanceMotion(.02,new Set(),()=>undefined);
      const state=guard.snapshot(),toward={x:6.5-state.position.x,y:3.5-state.position.y};
      assert.ok(state.facing.x*toward.x+state.facing.y*toward.y>=-1e-7);
      assert.equal(state.mode,'chase');
    }
  } finally {guard.dispose();}
});

test('confirmed guards reacquire on a movement frame, but do not track players behind them',()=>{
  const {game,at}=fixture();
  try {
    game.applyTimelineEdit({player:at(7,4),guards:[{id:'A',cell:at(4,4),facing:{x:1,y:0}}]});
    let state=advance(game,11,{gradualDetection:false});
    assert.equal(state.guards[0].intrusionConfirmed,true);
    game.applyTimelineEdit({player:at(1,4),guards:[{id:'A',cell:at(4,4),facing:{x:1,y:0}}]});
    state=advance(game,11);assert.notEqual(state.guards[0].mode,'chase');
    // Preserve confirmation but place the guard midway through a lost-contact search.
    game.applyTimelineEdit({player:at(7,4),guards:[{id:'A',cell:at(4,4),facing:{x:1,y:0}}]});
    const before=game.snapshot();state=advance(game,1);
    assert.equal(state.tick,before.tick);assert.equal(state.guards[0].mode,'chase');
    assert.equal(state.guards[0].looking,false);assert.ok(state.guards[0].position.x>before.guards[0].position.x);
    assert.equal(state.guards[0].lastConfirmed,at(7,4));
    game.applyTimelineEdit({player:at(1,4)});
    state=advance(game,1);assert.equal(state.guards[0].lastConfirmed,at(7,4));
    state=advance(game,10);assert.notEqual(state.guards[0].mode,'chase');
  } finally {game.dispose();}
});

test('free chase matches player walking speed, including visual reacquisition',()=>{
  const grid=new Grid(['############','#..........#','#..........#','############']),at=(x:number,y:number)=>grid.cell(x,y);
  const guard=new GuardAgent(createGuardController(),{grid,spawn:at(7,1),exit:at(1,2),objective:at(10,2),guardSpawn:at(2,1),guardFacing:{x:1,y:0},patrol:[at(2,1)]},42,'A','A');
  guard.setFreeMovement(true);
  const contact:Observation={seen:at(7,1),seenPosition:{x:7.5,y:1.5},heard:null,visible:new Set([at(7,1)]),evidence:[{id:'sight',tick:1,sensor:'guard-vision',type:'sight',cell:at(7,1)}]};
  try {
    guard.step(contact,1);
    const start=guard.snapshot().position;
    guard.advanceMotion(.02,new Set(),()=>undefined);
    near(distance(start,guard.snapshot().position),.06);
    near(distance(start,guard.snapshot().position),MOVEMENT.playerWalkSpeed*.02);
    guard.step({seen:null,heard:null,visible:new Set(),evidence:[]},2);
    guard.trackConfirmedSight(contact);
    const reacquired=guard.snapshot().position;
    guard.advanceMotion(.02,new Set(),()=>undefined);
    near(distance(reacquired,guard.snapshot().position),.06);
  } finally {guard.dispose();}
});

test('a radio call holds after lost sight, and reacquisition resumes pursuit before the call ends',()=>{
  const grid=new Grid(['############','#..........#','#..........#','############']),at=(x:number,y:number)=>grid.cell(x,y);
  const guard=new GuardAgent(createGuardController(),{grid,spawn:at(7,1),exit:at(1,2),objective:at(10,2),guardSpawn:at(2,1),guardFacing:{x:1,y:0},patrol:[at(2,1)]},42,'A','A');
  guard.setFreeMovement(true);
  const contact:Observation={seen:at(7,1),seenPosition:{x:7.5,y:1.5},heard:null,visible:new Set([at(7,1)]),evidence:[{id:'sight',tick:1,sensor:'guard-vision',type:'sight',cell:at(7,1)}]};
  try {
    guard.step(contact,1,undefined,true);guard.advanceMotion(.02,new Set(),()=>undefined);
    assert.equal(guard.snapshot().radioActivity?.kind,'sending');assert.equal(guard.snapshot().radioHolding,false);
    guard.step({seen:null,heard:null,visible:new Set(),evidence:[]},2);
    const stopped=guard.snapshot().position;guard.advanceMotion(.02,new Set(),()=>undefined);
    assert.deepEqual(guard.snapshot().position,stopped);assert.equal(guard.snapshot().radioHolding,true);
    guard.trackConfirmedSight(contact);guard.advanceMotion(.02,new Set(),()=>undefined);
    assert.ok(guard.snapshot().position.x>stopped.x);assert.equal(guard.snapshot().radioHolding,false);
    assert.equal(guard.snapshot().radioActivity?.kind,'sending');
  } finally {guard.dispose();}
});
