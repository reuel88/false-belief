import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_SCENARIO,parseScenario} from '../../src/scenarios/scenario.ts';

test('car orientation survives scenario serialization in all four directions',()=>{
  for(const rotation of [0,90,180,270]){
    const draft={...structuredClone(DEFAULT_SCENARIO),rows:Array(12).fill('.'.repeat(12)),boundaries:[],spawn:0,exit:0,objective:11,guards:[{id:'A',name:'Guard',spawn:132,patrol:[132],facing:{x:1,y:0}}],civilians:[],searchAreas:undefined,fixtures:[{id:'car',name:'Car',cell:65,kind:'furniture' as const,style:'car' as const,cover:'low' as const,rotation:rotation as 0|90|180|270}]};
    const i=0;
    const loaded=parseScenario(JSON.parse(JSON.stringify(draft)));
    const car=loaded.fixtures[i];
    assert.equal(car.kind,'furniture');
    assert.equal(car.kind==='furniture'&&car.rotation,rotation);
  }
});
test('scenario rejects unsupported car orientations',()=>{
  const draft=JSON.parse(JSON.stringify(DEFAULT_SCENARIO));
  const car=draft.fixtures.find((f:{kind:string})=>f.kind==='furniture');
  car.style='car';car.rotation=45;
  assert.throws(()=>parseScenario(draft),/rotation/);
});
