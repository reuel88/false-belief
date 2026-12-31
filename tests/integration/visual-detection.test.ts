import test from 'node:test';
import assert from 'node:assert/strict';
import { VisualDetection } from '../../src/game/ai/visual-detection.ts';
import { Grid } from '../../src/game/world/grid.ts';
import { perceive, seededRandom } from '../../src/game/ai/perception.ts';
import { Game } from '../../src/game/simulation/game.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import { initialSuspicion, updateSuspicion } from '../../src/game/ai/suspicion.ts';
import { uniformBelief } from '../../src/game/ai/belief.ts';
import type { Level } from '../../src/game/world/level.ts';

const grid = new Grid(['#########','#.......#','#.......#','#.......#','#########']);
const at=(x:number,y:number)=>grid.cell(x,y);
const guard=at(1,1);
const raw=(player:number,tick:number)=>perceive(grid,guard,{x:1,y:0},player,[],seededRandom(1),tick);

test('distance controls identification delay and close contact confirms earlier',()=>{
  for(const distance of [1,3,6]) {
    const detector=new VisualDetection(),player=at(1+distance,1);
    for(let tick=1;tick<=distance;tick++) {
      const observation=detector.update(grid,guard,raw(player,tick),tick,true);
      assert.equal(observation.seen,tick===distance?player:null);
      assert.equal(detector.snapshot().radius,tick);
    }
  }
});

test('glimpses are uncertain, emitted once per continuous contact, and not contradicted by empty evidence',()=>{
  const detector=new VisualDetection(),player=at(6,1),prior=uniformBelief(grid);
  const first=detector.update(grid,guard,raw(player,1),1,true);
  const glimpse=first.evidence.find(e=>e.type==='glimpse');
  assert.ok(glimpse && glimpse.type==='glimpse');
  assert.ok(glimpse.cells.length>1);
  assert.ok(!first.evidence.some(e=>e.type==='sight'));
  for(const evidence of first.evidence) if(evidence.type==='empty') assert.ok(!evidence.cells.has(player));
  const suspicion=updateSuspicion(initialSuspicion(),glimpse,prior);
  assert.ok(suspicion.presence>initialSuspicion().presence && suspicion.presence<1);
  assert.equal(suspicion.intrusionConfirmed,false);
  const second=detector.update(grid,guard,raw(player,2),2,true);
  assert.ok(!second.evidence.some(e=>e.type==='glimpse'));
});

test('breaking sight fades progress, a new crossing produces a fresh glimpse, and hidden position is not exposed',()=>{
  const detector=new VisualDetection(),player=at(6,1);
  detector.update(grid,guard,raw(player,1),1,true);
  detector.update(grid,guard,raw(player,2),2,true);
  const hidden=detector.update(grid,guard,raw(at(1,3),3),3,true);
  assert.equal(detector.snapshot().radius,0);
  assert.equal(hidden.seen,null);
  assert.ok(!hidden.evidence.some(e=>e.type==='glimpse'));
  const again=detector.update(grid,guard,raw(player,4),4,true);
  assert.ok(again.evidence.some(e=>e.type==='glimpse'));
});

test('walls block detection and disabling the experiment restores instant sight',()=>{
  const walled=new Grid(['#######','#..#..#','#..#..#','#######']);
  const detector=new VisualDetection();
  const blocked=perceive(walled,walled.cell(1,1),{x:1,y:0},walled.cell(5,1),[],seededRandom(1));
  for(let tick=1;tick<=10;tick++)assert.equal(detector.update(walled,walled.cell(1,1),blocked,tick,true).seen,null);
  assert.equal(detector.snapshot().radius,0);
  assert.equal(detector.update(grid,guard,raw(at(6,1),11),11,false).seen,at(6,1));
  assert.equal(detector.update(grid,guard,raw(at(6,1),12),12,true).seen,null);
});

const level:Level={grid,fixtures:grid.walkable.map(cell=>({id:`light-${cell}`,name:"Test light",kind:"light",cell,radius:1})),spawn:at(5,1),exit:at(5,1),objective:at(7,3),guardSpawn:guard,guardFacing:{x:1,y:0},patrol:[at(7,1)]};
test('default game investigates glimpses, confirms only after the wave reaches the player, and resets on restart',()=>{
  const game=new Game(createGuardController(),level),fresh=new Game(createGuardController(),level);
  try {
    const first=game.step();
    assert.equal(first.mode,'investigate');assert.equal(first.intrusionConfirmed,false);assert.equal(first.lastConfirmed,null);
    assert.equal(first.guard,guard);assert.equal(first.reaction?.kind,'glimpse');
    game.step();game.step();const identified=game.step();
    assert.equal(identified.mode,'chase');assert.equal(identified.intrusionConfirmed,true);
    assert.equal(fresh.snapshot().guards[0].detection.radius,0);
    assert.equal(fresh.snapshot().intrusionConfirmed,false);
  } finally {game.dispose();fresh.dispose();}
});

test('guards have independent wave progress and capture by contact is still immediate',()=>{
  const game=new Game([createGuardController(),createGuardController()],{...level,guards:[
    {id:'A',name:'A',spawn:guard,facing:{x:1,y:0},patrol:[at(7,1)]},
    {id:'B',name:'B',spawn:at(7,3),facing:{x:1,y:0},patrol:[at(7,3)]},
  ]});
  const contact=new Game(createGuardController(),{...level,spawn:at(2,1)});
  try {
    const state=game.step();assert.equal(state.guards[0].detection.radius,1);assert.equal(state.guards[1].detection.radius,0);
    assert.equal(state.guards[1].mode,'patrol');
    assert.equal(contact.step({move:{x:-1,y:0}}).status,'caught');
  } finally {game.dispose();contact.dispose();}
});

test('a quick crossing can escape identification while leaving an investigation',()=>{
  const game=new Game(createGuardController(),{...level,spawn:at(2,2)});
  try {
    assert.equal(game.step().intrusionConfirmed,false);
    const escaped=game.step({move:{x:0,y:1}});
    assert.equal(escaped.intrusionConfirmed,false);
    assert.equal(escaped.lastConfirmed,null);
    assert.equal(escaped.mode,'investigate');
    assert.equal(escaped.guards[0].detection.radius,0);
  } finally {game.dispose();}
});

test('two-guard mission remains completable with gradual detection enabled by default', async()=>{
  const { MULTI_GUARD_LEVEL: mission } = await import('../../src/scenarios/sandbox-levels.ts');
  const game=new Game([createGuardController(),createGuardController()],mission);
  try {
    let state=game.snapshot();
    for(let tick=0;tick<7;tick++)state=game.step();
    for(let tick=0;tick<200&&state.status==='playing';tick++) {
      const a=mission.grid.point(state.player),b=mission.grid.point(mission.grid.nextStep(state.player,state.hasObjective?mission.exit:mission.objective));
      state=game.step({move:{x:b.x-a.x,y:b.y-a.y}});
    }
    assert.equal(state.status,'won');assert.equal(state.tick,65);
  } finally {game.dispose();}
});

test('confirmed guards instantly reacquire, but cannot see outside their cone or through walls',()=>{
  const detector=new VisualDetection(),player=at(6,1);
  detector.update(grid,guard,raw(player,1),1,true);
  const hidden=detector.update(grid,guard,raw(at(1,3),2),2,true,true);
  assert.equal(hidden.seen,null);
  assert.equal(detector.snapshot().acquiring,false);
  assert.equal(detector.snapshot().radius,0);
  for(const enabled of [true,false,true]) {
    const sight=detector.update(grid,guard,raw(player,3),3,enabled,true);
    assert.equal(sight.seen,player);
    assert.ok(!sight.evidence.some(e=>e.type==='glimpse'));
    assert.equal(detector.snapshot().acquiring,false);
  }
  const walled=new Grid(['#########','#..#....#','#..#....#','#########']);
  const blocked=perceive(walled,walled.cell(1,1),{x:1,y:0},walled.cell(6,1),[],seededRandom(1));
  assert.equal(detector.update(walled,walled.cell(1,1),blocked,4,true,true).seen,null);
});

test('game keeps confirmation per guard across experiment toggles and clears it in a new game',()=>{
  const mission={...level,guards:[
    {id:'A',name:'A',spawn:guard,facing:{x:1,y:0},patrol:[at(7,1)]},
    {id:'B',name:'B',spawn:at(7,3),facing:{x:1,y:0},patrol:[at(7,3)]},
  ]};
  const game=new Game([createGuardController(),createGuardController()],mission);
  const fresh=new Game([createGuardController(),createGuardController()],mission);
  try {
    const identified=game.step({gradualDetection:false});
    assert.equal(identified.guards[0].intrusionConfirmed,true);
    assert.equal(identified.guards[1].intrusionConfirmed,false);
    const next=game.step({gradualDetection:true});
    assert.equal(next.guards[0].mode,'chase');
    assert.equal(next.guards[0].detection.acquiring,false);
    assert.equal(next.guards[0].detection.radius,0);
    assert.equal(next.guards[1].intrusionConfirmed,false);
    assert.equal(fresh.step().guards[0].detection.acquiring,true);
    assert.equal(fresh.snapshot().guards[0].intrusionConfirmed,false);
  } finally {game.dispose();fresh.dispose();}
});

test('dim illumination slows acquisition while confirmed guards instantly reacquire in darkness',()=>{
  const bright=new VisualDetection(),dim=new VisualDetection();
  bright.update(grid,guard,raw(at(6,1),1),1,true,false,1);
  dim.update(grid,guard,raw(at(6,1),1),1,true,false,.2);
  assert.ok(dim.snapshot().radius<bright.snapshot().radius);
  const dark=perceive(grid,guard,{x:1,y:0},at(6,1),[],seededRandom(1),2,undefined,new Set(grid.walkable));
  assert.equal(bright.update(grid,guard,dark,2,true,true,0).seen,at(6,1));
});


test('complete darkness still identifies a distant player after sufficient exposure',()=>{
  const detector=new VisualDetection();
  let observation=raw(at(6,1),1);
  for(let tick=1;tick<=20;tick++) {
    observation=detector.update(grid,guard,raw(at(6,1),tick),tick,true,false,0);
    assert.equal(observation.seen,tick===20?at(6,1):null);
  }
});

test('darkness tuning applies live, blends in dim light and leaves full light unchanged',()=>{
  const detector=new VisualDetection();
  detector.update(grid,guard,raw(at(6,1),1),1,true,false,0,.05);
  assert.equal(detector.snapshot().radius,.05);
  detector.update(grid,guard,raw(at(6,1),2),2,true,false,0,1);
  assert.equal(detector.snapshot().radius,1.05);
  const dim=new VisualDetection(),bright=new VisualDetection();
  dim.update(grid,guard,raw(at(6,1),1),1,true,false,.5,.2);
  assert.ok(Math.abs(dim.snapshot().radius-.6)<1e-10);
  bright.update(grid,guard,raw(at(6,1),1),1,true,false,1,.05);
  assert.equal(bright.snapshot().radius,1);
  assert.equal(detector.update(grid,guard,raw(at(6,1),3),3,true,true,0,.05).seen,at(6,1));
});
