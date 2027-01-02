import test from 'node:test';
import assert from 'node:assert/strict';
import {Grid} from '../../src/game/world/grid.ts';
import {YellBehaviour, warningRecipients, validateYell} from '../../src/game/people/behaviours/yell-behaviour.ts';

test('a warning carries only witnessed information and is emitted once per sighting',()=>{
 const behaviour=new YellBehaviour();
 const warning=behaviour.propose('wife',6,8,10,12,{range:4,recipientId:'husband'})!;
 assert.deepEqual(warning.report.cells,[8]);
 assert.equal(warning.report.observedAt,10);
 assert.equal(behaviour.propose('wife',6,8,10,13,{range:4}),undefined);
 assert.equal(behaviour.propose('wife',6,null,14,14,{range:4}),undefined);
});
test('warnings respect sound range and explicit recipients',()=>{
 const grid=new Grid(['.......','.......','.......']);
 const warning=new YellBehaviour().propose('wife',8,9,1,1,{range:2,recipientId:'husband'})!;
 assert.deepEqual(warningRecipients(grid,warning,[{id:'wife',cell:8},{id:'husband',cell:9},{id:'visitor',cell:9}],true).map(p=>p.id),['husband']);
 assert.deepEqual(warningRecipients(grid,warning,[{id:'husband',cell:20}],true),[]);
});
test('invalid yell configuration is rejected',()=>{
 for(const range of [NaN,Infinity,-1,0,31])assert.throws(()=>validateYell({range}));
 validateYell(undefined);validateYell({range:10});
});
