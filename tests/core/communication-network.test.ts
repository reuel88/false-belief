import test from 'node:test';
import assert from 'node:assert/strict';
import {CommunicationNetwork} from '../../src/game/people/communication/communication-network.ts';
import {YellBehaviour} from '../../src/game/people/behaviours/yell-behaviour.ts';
import {Grid} from '../../src/game/world/grid.ts';
const grid=new Grid(Array(5).fill('.'.repeat(20)));
test('acknowledgement is delayed, audible, and cannot be inferred from delivery alone',()=>{
 const network=new CommunicationNetwork(),warning=new YellBehaviour().propose('wife',21,22,1,1,{range:20,recipientId:'husband'})!;
 const people=[{id:'wife',cell:21},{id:'husband',cell:36}];
 assert.equal(network.sendWarning(grid,warning,people,true,1).length,1);
 assert.deepEqual(network.hearReplies(grid,1,people,true),[]);
 assert.deepEqual(network.hearReplies(grid,2,people,true),[]); // Husband heard the long yell; wife cannot hear his shorter reply.
 assert.equal(network.sendWarning(grid,warning,people,true,3).length,0);
});
test('nearby replies acknowledge receipt exactly once',()=>{
 const network=new CommunicationNetwork(),warning=new YellBehaviour().propose('wife',21,22,1,1,{range:10})!;
 const people=[{id:'wife',cell:21},{id:'husband',cell:23}];
 network.sendWarning(grid,warning,people,true,1);
 assert.deepEqual(network.hearReplies(grid,2,people,true),['wife']);assert.deepEqual(network.hearReplies(grid,3,people,true),[]);
});
