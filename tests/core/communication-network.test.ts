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

test('yell waves exist even without listeners and expire in simulation time',()=>{
 const network=new CommunicationNetwork(),warning=new YellBehaviour().propose('wife',21,22,10,10,{range:6})!;
 network.sendWarning(grid,warning,[],false,10);
 const waves=network.warningRipples(11.5);
 assert.equal(waves.length,1);assert.equal(waves[0].age,1.5);
 assert.equal(waves[0].cell,21);assert.equal(waves[0].range,6);assert.equal(waves[0].throughWalls,false);
 assert.deepEqual(waves[0].listeners,[]);
 network.sendWarning(grid,warning,[],false,12);
 assert.equal(network.warningRipples(12).length,1);
 assert.equal(network.warningRipples(15).length,0);
});
test('wave listener indicators contain only recipients that actually heard the warning',()=>{
 const network=new CommunicationNetwork(),warning=new YellBehaviour().propose('wife',21,22,1,1,{range:4,recipientId:'husband'})!;
 network.sendWarning(grid,warning,[{id:'husband',cell:23},{id:'visitor',cell:22},{id:'far',cell:39}],true,1);
 assert.deepEqual(network.warningRipples(1)[0].listeners,[{id:'husband',cell:23}]);
});
