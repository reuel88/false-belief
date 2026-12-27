import test from 'node:test';
import assert from 'node:assert/strict';
import { initialSuspicion, predictSuspicion, updateSuspicion } from '../../src/game/ai/suspicion.ts';
import { uniformBelief } from '../../src/game/ai/belief.ts';
import { perceive, seededRandom } from '../../src/game/ai/perception.ts';
import { Grid } from '../../src/game/world/grid.ts';
import { Game } from '../instant-game.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import type { Level } from '../../src/game/world/level.ts';

const grid = new Grid(['#########', '#.......#', '#.......#', '#.......#', '#########']);
const at = (x: number, y: number) => grid.cell(x,y);
const prior = uniformBelief(grid);
const sound = { id: '1:hearing', tick: 1, sensor: 'guard-hearing' as const, type: 'sound' as const, source: at(2,2) };

test('binary Bayes distinguishes footsteps from clangs and stays separate from location mass', () => {
  const start = initialSuspicion();
  const footstep = updateSuspicion(start, {...sound, category: 'footstep'}, prior);
  const clang = updateSuspicion(start, {...sound, category: 'clang'}, prior);
  assert.ok(footstep.presence > clang.presence);
  assert.ok(clang.presence > start.presence);
  assert.ok(Math.abs(footstep.presence - .102 / (.102 + .88 * .08)) < 1e-12);
  assert.ok(Math.abs(prior.reduce((a,b)=>a+b,0)-1)<1e-12);
});

test('empty scans reduce suspicion, but theft knowledge survives prediction and negative evidence', () => {
  const empty = {id:'2:vision', tick:2, sensor:'guard-vision' as const, type:'empty' as const, cells:new Set(grid.walkable)};
  assert.ok(updateSuspicion(initialSuspicion(), empty, prior).presence < initialSuspicion().presence);
  const theft = updateSuspicion(initialSuspicion(), {id:'objective:missing',tick:1,sensor:'guard-vision',type:'theft',cell:at(7,1)},prior);
  for(let i=0;i<100;i++) assert.deepEqual(updateSuspicion(predictSuspicion(theft),empty,prior),theft);
});

test('theft is observed only in view, once; neither theft nor sound exposes hidden player coordinates', () => {
  const objective = {cell:at(7,1),missing:true,discovered:false};
  const hidden = perceive(grid, at(4,1), {x:-1,y:0}, at(7,3), [], seededRandom(1), 1, objective);
  assert.ok(!hidden.evidence.some(e=>e.type==='theft'));
  const found = perceive(grid, at(4,1), {x:1,y:0}, at(1,3), [], seededRandom(1), 2, objective);
  assert.equal(found.seen,null);
  assert.ok(found.evidence.some(e=>e.type==='theft'));
  const again = perceive(grid, at(4,1), {x:1,y:0}, at(1,3), [], seededRandom(1), 3, {...objective,discovered:true});
  assert.ok(!again.evidence.some(e=>e.type==='theft'));
});

test('walking alerts a nearby guard while sneaking past the same area stays quiet', () => {
  const level: Level = {grid,spawn:at(2,3),exit:at(2,3),objective:at(7,3),guardSpawn:at(4,1),guardFacing:{x:1,y:0},patrol:[at(7,1)]};
  const walk = new Game(createGuardController(),level), sneak = new Game(createGuardController(),level);
  try {
    walk.step(); sneak.step();
    const loud=walk.step({move:{x:1,y:0}}), quiet=sneak.step({move:{x:1,y:0},sneak:true});
    assert.equal(loud.player,quiet.player);
    assert.equal(loud.mode,'investigate'); assert.equal(quiet.mode,'patrol');
    assert.equal(loud.reaction?.kind,'sound');
    assert.equal(quiet.reaction,null);
    assert.ok(loud.presence > quiet.presence);
    const distracted=sneak.step({decoy:at(2,2)});
    assert.equal(distracted.mode,'investigate');
    assert.notEqual(distracted.target,quiet.target);
    assert.equal(distracted.lastConfirmed,null);
  } finally {walk.dispose();sneak.dispose();}
});

test('discovered theft causes panic, chase has priority, and losing sight returns to panic', () => {
  const guard=createGuardController();
  const assessment={seesPlayer:false,heardNoise:false,reachedTarget:false,evidenceExpired:true,theftKnown:true};
  try {
    assert.equal(guard.evaluate(assessment),'panic');
    assert.equal(guard.evaluate({...assessment,heardNoise:true}),'panic');
    assert.equal(guard.evaluate({...assessment,seesPlayer:true}),'chase');
    assert.equal(guard.evaluate(assessment),'panic');
  } finally {guard.dispose();}
});

test('collecting unseen data does not alert guard; later inspection does', () => {
  const level: Level={grid,fixtures:[{id:"light",name:"Test light",kind:"light",cell:at(1,3),radius:6}],spawn:at(2,3),exit:at(1,3),objective:at(3,3),guardSpawn:at(5,1),guardFacing:{x:1,y:0},patrol:[at(4,2),at(3,3)]};
  const game=new Game(createGuardController(),level);
  try {
    game.step();
    const collected=game.step({move:{x:1,y:0},sneak:true});
    assert.equal(collected.hasObjective,true); assert.equal(collected.theftKnown,false);
    game.step({move:{x:-1,y:0},sneak:true});
    game.step({move:{x:-1,y:0},sneak:true});
    let discovered=game.step();
    for(let tick=0;tick<12&&!discovered.theftKnown;tick++)discovered=game.step();
    assert.equal(discovered.theftKnown,true);
    assert.equal(discovered.mode,'chase'); // The player is also visible on this scan: sight takes priority.
    assert.equal(discovered.lastConfirmed,discovered.player);
    assert.equal(discovered.log.filter(entry=>entry.text.includes('Data missing!')).length,1);
  } finally {game.dispose();}
});

test('audible sneaking toggle changes hearing and ripple range without changing movement speed', () => {
  const level: Level = {grid,spawn:at(2,3),exit:at(2,3),objective:at(7,3),guardSpawn:at(4,1),guardFacing:{x:1,y:0},patrol:[at(7,1)]};
  const audible = new Game(createGuardController(),level), silent = new Game(createGuardController(),level);
  try {
    audible.step(); silent.step();
    const on = audible.step({move:{x:1,y:0},sneak:true,audibleSneaking:true,sneakRange:3});
    const off = silent.step({move:{x:1,y:0},sneak:true,audibleSneaking:false});
    assert.equal(on.player,off.player);
    assert.equal(on.reaction?.kind,'sound'); assert.equal(off.reaction,null);
    assert.equal(on.steps[0].range,3); assert.equal(off.steps[0].range,0);
    assert.equal(on.steps[0].silent,false); assert.equal(off.steps[0].silent,true);
    audible.step({sneak:true,audibleSneaking:false});
    const switched = audible.step({move:{x:-1,y:0},sneak:true,audibleSneaking:false});
    assert.equal(switched.steps.at(-1)?.range,0);
    assert.equal(switched.steps[0].range,3); // Existing ripples retain their original sound range.
  } finally {audible.dispose();silent.dispose();}
});

test('quiet footsteps stop at three acoustic tiles, while walking carries farther', () => {
  const guard=at(4,1), player=at(2,3); // Four graph steps; outside vision.
  const quiet=perceive(grid,guard,{x:1,y:0},player,[{source:player,kind:'footstep',range:3}],seededRandom(1));
  const walking=perceive(grid,guard,{x:1,y:0},player,[{source:player,kind:'footstep',range:7}],seededRandom(1));
  assert.equal(quiet.heard,null);
  assert.notEqual(walking.heard,null);
});

test('confirmed visual intrusion survives long silence and empty scans without implying theft', () => {
  let state=updateSuspicion(initialSuspicion(),{id:'seen',tick:1,sensor:'guard-vision',type:'sight',cell:at(2,2)},prior);
  for(let tick=2;tick<500;tick++) state=updateSuspicion(predictSuspicion(state),{id:`empty:${tick}`,tick,sensor:'guard-vision',type:'empty',cells:new Set(grid.walkable)},prior);
  assert.equal(state.presence,1);
  assert.equal(state.intrusionConfirmed,true);
  assert.equal(state.theftKnown,false);
  assert.equal(initialSuspicion().intrusionConfirmed,false);
});
