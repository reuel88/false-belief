import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../../src/game/game.ts';
import { Grid } from '../../src/game/grid.ts';
import { createGuardController } from '../../src/game/guardMachine.ts';

const grid=new Grid(['#########','#...#...#','#...#...#','#...#...#','#########']);
const at=(x:number,y:number)=>grid.cell(x,y);
const level={grid,spawn:at(1,1),exit:at(1,1),objective:at(3,3),guardSpawn:at(5,1),guardFacing:{x:-1,y:0},patrol:[at(5,1)]};

test('live sound settings affect guard hearing and each new ripple without rewriting old ripples',()=>{
  const game=new Game(createGuardController(),level);
  try {
    let state=game.step({move:{x:1,y:0},soundThroughWalls:false,footstepRange:6});
    assert.match(state.lastObservation,/Inspected/);
    assert.equal(state.steps[0].throughWalls,false);assert.equal(state.steps[0].range,6);
    state=game.step({move:{x:1,y:0},soundThroughWalls:true,sneak:true,audibleSneaking:true,sneakRange:4});
    assert.match(state.lastObservation,/Heard footsteps/);
    assert.equal(state.steps[1].throughWalls,true);assert.equal(state.steps[1].range,4);
    assert.equal(state.steps[0].throughWalls,false);assert.equal(state.steps[0].range,6);
    state=game.step({decoy:at(2,1),soundThroughWalls:true,decoyRange:1});
    assert.deepEqual(state.lastNoise,{cell:at(2,1),tick:3,range:1,throughWalls:true});
    assert.match(state.lastObservation,/Inspected/);
    state=game.step({decoy:at(2,1),soundThroughWalls:true,decoyRange:15});
    assert.match(state.lastObservation,/Heard clang/);
    assert.equal(state.lastNoise?.range,15);
    assert.equal(game.step({decoyRange:1,soundThroughWalls:false}).lastNoise?.range,15);
  } finally {game.dispose();}
});

test('silent sneaking stays inaudible with through-wall sound enabled',()=>{
  const game=new Game(createGuardController(),level);
  try {
    game.step();
    const state=game.step({move:{x:1,y:0},sneak:true,audibleSneaking:false,soundThroughWalls:true,sneakRange:15});
    assert.equal(state.steps[0].silent,true);assert.equal(state.steps[0].range,0);
    assert.match(state.lastObservation,/Inspected/);
  } finally {game.dispose();}
});
