import test from 'node:test';
import assert from 'node:assert/strict';
import { selectAction, applyWorldEffects, type ActionIntent } from '../../src/game/ai/actions/action-intent.ts';
import { GuardMemory } from '../../src/game/ai/guard-memory.ts';
import { Grid } from '../../src/game/world/grid.ts';
import { PERSONALITIES } from '../../src/game/ai/personality.ts';

test('action priority is explicit and independent of proposal order',()=>{
 const move:ActionIntent={source:'behaviour',kind:'move',target:4,activity:'Moving'};
 const repair:ActionIntent={source:'maintenance',kind:'inspect',target:2,activity:'Repairing',effects:[{kind:'restore-light',id:'lamp',from:2}]};
 const radio:ActionIntent={source:'radio',kind:'hold',target:1,activity:'Radio'};
 const calls:string[]=[];
 const environment={doorAt:()=>undefined,openDoor:()=>{},restoreLight:(id:string)=>{calls.push(id);}};
 for(const proposals of [[move,repair,radio],[radio,repair,move]]){const chosen=selectAction(proposals);assert.equal(chosen,radio);applyWorldEffects(chosen,environment);}
 assert.deepEqual(calls,[]);
 applyWorldEffects(selectAction([move,repair]),environment);assert.deepEqual(calls,['lamp']);
});
test('spatial invalidation clears checked places but preserves confirmed intrusion',()=>{
 const grid=new Grid(['...','...']);const memory=new GuardMemory(grid,PERSONALITIES.balanced);
 memory.suspicion={...memory.suspicion,intrusionConfirmed:true};memory.clearedSpots.add(1);memory.knownOpenDoors.add('door');memory.visited.set(2,10);
 memory.invalidateSpatial();assert.equal(memory.clearedSpots.size,0);assert.equal(memory.knownOpenDoors.size,0);assert.equal(memory.visited.size,0);assert.equal(memory.suspicion.intrusionConfirmed,true);
});
