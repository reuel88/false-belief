import test from 'node:test';
import assert from 'node:assert/strict';
import {Grid} from '../../src/game/world/grid.ts';
import {Environment} from '../../src/game/world/environment.ts';
import {RoomLightingBehaviour} from '../../src/game/people/behaviours/room-lighting-behaviour.ts';
const grid=new Grid(['......','......','......']);
function setup(){const env=new Environment(grid,[{id:'light',name:'Ceiling',kind:'light',cell:7,radius:3}]);env.configureRooms([{name:'Study',cells:[0,1,2,6,7,8,12,13,14],lighting:'occupied'}]);return env;}
test('last person switches lights off before leaving; others keep them on',()=>{
 const env=setup();env.observeOccupancy([{id:'wife',cell:7},{id:'husband',cell:8}]);
 assert.equal(env.roomLightingRequest('wife',7,10),undefined);
 env.observeOccupancy([{id:'wife',cell:7}]);
 assert.deepEqual(env.roomLightingRequest('wife',7,10),{id:'light',off:true});
 assert.ok(env.operateRoomLight('light',7,'wife',true,10));
 assert.equal(env.snapshot()[0].changed,true);
 assert.deepEqual(env.discover('guard',new Set(grid.walkable),1),[]);
});
test('entry restores lights physically after a delay and occupancy is rechecked at commit',()=>{
 const env=setup();env.observeOccupancy([{id:'wife',cell:7}]);env.operateRoomLight('light',7,'wife',true,10);
 const behaviour=new RoomLightingBehaviour();
 assert.equal(behaviour.plan(grid,'wife',7,{x:1.5,y:1.5},8,env)?.operate,false);
 behaviour.plan(grid,'wife',7,{x:1.5,y:1.5},8,env);
 assert.equal(behaviour.plan(grid,'wife',7,{x:1.5,y:1.5},8,env)?.operate,true);
 assert.ok(env.operateRoomLight('light',7,'wife',false,8));
 env.observeOccupancy([{id:'wife',cell:7},{id:'husband',cell:8}]);
 assert.equal(env.operateRoomLight('light',7,'wife',true,10),null);
 assert.equal(env.snapshot()[0].changed,false);
});
