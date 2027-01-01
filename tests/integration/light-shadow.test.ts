import test from 'node:test';
import assert from 'node:assert/strict';
import { lightShadow } from '../../src/rendering/light-shadow.ts';
test('furniture shadows use continuous projected corners rather than tile steps',()=>{
 const origin={x:2.5,y:2.5},corner={x:2,y:3};
 const ceiling=lightShadow(origin,3,0,corner,1.1,30);
 const lamp=lightShadow(origin,1.2,0,corner,1.1,30);
 assert.ok(ceiling.length>=4&&ceiling.length<=6);
 assert.ok(ceiling.some(p=>p.y%1!==0));
 assert.ok(Math.max(...lamp.map(p=>p.y))>Math.max(...ceiling.map(p=>p.y)));
 assert.deepEqual(lightShadow(origin,1.2,1.6,corner,1.1,30),[]);
 assert.ok(lightShadow(origin,1.2,.7,corner,1.1,30).length>0);
});
