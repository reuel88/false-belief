import test from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../../src/game/world/grid.ts';
import { Environment } from '../../src/game/world/environment.ts';
import type { GuardEnvironmentActions } from '../../src/game/world/environment.ts';
import { GuardAgent } from '../../src/game/ai/guard-agent.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import type { Observation } from '../../src/game/ai/perception.ts';

const grid=new Grid(['#########','#...#...#','#.......#','#...#...#','#########']);
const at=(x:number,y:number)=>grid.cell(x,y),doorCell=at(4,2);
const empty:Observation={seen:null,heard:null,visible:new Set(),evidence:[]};
function fixture(reverse=false,initiallyOpen=false) {
  const from=reverse?at(2,2):at(6,2),goal=reverse?at(6,2):at(2,2);
  const world=new Environment(grid,[{id:'door',name:'test door',kind:'door',cell:doorCell}]);
  if(initiallyOpen)world.guardAction('door',at(3,2),'C','open-door');
  const guard=new GuardAgent(createGuardController(),{grid,spawn:at(7,1),exit:at(7,1),objective:at(1,1),guardSpawn:from,guardFacing:{x:reverse?1:-1,y:0},patrol:[goal]},42,'A','A');
  const occupied=new Set<number>();let rejected=false;
  const actions:GuardEnvironmentActions={doorAt:c=>world.doorAt(c),doorState:c=>world.doorState(c),doorOccupied:c=>occupied.has(c),
    openDoor:(id,from)=>{world.guardAction(id,from,'A','open-door');},restoreLight:()=>{},
    closeDoor:(id,from)=>{world.guardAction(id,from,'A','close-door',occupied); if(occupied.has(doorCell))rejected=true;}};
  return {world,guard,actions,occupied,wasRejected:()=>rejected};
}

test('unconfirmed guards close behind them in both directions, including already-open doors',()=>{
  for(const reverse of [false,true])for(const open of [false,true]) {
    const f=fixture(reverse,open);let crossed=false,closing=0;
    try {
      for(let tick=1;tick<=18;tick++) {
        const before=f.guard.snapshot().guard;
        f.guard.step(empty,tick,undefined,false,f.actions);
        const state=f.guard.snapshot();
        if(state.guard===doorCell)crossed=true;
        if(state.environmentActivity==='Closing door…'){closing++;assert.equal(state.guard,before);assert.notEqual(state.guard,doorCell);}
      }
      assert.equal(crossed,true);assert.equal(closing,2);assert.equal(f.world.closedDoors().has(doorCell),true);
      assert.equal(f.guard.snapshot().intrusionConfirmed,false);
    } finally {f.guard.dispose();}
  }
});

test('a merely suspicious guard still closes the door',()=>{
  const f=fixture();
  try {
    for(let tick=1;tick<=24;tick++)f.guard.step(tick===1?{...empty,heard:{source:at(2,2),kind:'footstep'},evidence:[{type:'sound',id:'1:hearing',tick,sensor:'guard-hearing',source:at(2,2),category:'footstep'}]}:empty,tick,undefined,false,f.actions);
    assert.equal(f.guard.snapshot().intrusionConfirmed,false);
    assert.equal(f.world.closedDoors().has(doorCell),true);
  } finally {f.guard.dispose();}
});

test('a guard waits for an occupied doorway and closes only after it clears',()=>{
  const f=fixture();let tick=0;
  try {
    while(f.guard.snapshot().guard!==at(3,2)&&tick<20)f.guard.step(empty,++tick,undefined,false,f.actions);
    assert.equal(f.guard.snapshot().guard,at(3,2));
    f.occupied.add(doorCell);
    for(let i=0;i<3;i++) {
      f.guard.step(empty,++tick,undefined,false,f.actions);
      assert.equal(f.guard.snapshot().environmentActivity,'Waiting for doorway…');
      assert.equal(f.guard.snapshot().guard,at(3,2));assert.equal(f.world.closedDoors().size,0);
    }
    f.occupied.clear();
    f.guard.step(empty,++tick,undefined,false,f.actions);assert.equal(f.world.closedDoors().size,0);
    f.guard.step(empty,++tick,undefined,false,f.actions);assert.equal(f.world.closedDoors().size,1);
  } finally {f.guard.dispose();}
});

test('a rejected close is retried rather than forgotten if someone enters during the tick',()=>{
  const f=fixture();let tick=0,attempts=0;
  const close=f.actions.closeDoor!;
  const actions={...f.actions,closeDoor:(id:string,from:number)=>{attempts++;if(attempts===1)f.occupied.add(doorCell);close(id,from);f.occupied.clear();}};
  try {
    while(attempts<2&&tick<20)f.guard.step(empty,++tick,undefined,false,actions);
    assert.equal(f.wasRejected(),true);assert.equal(attempts,2);assert.equal(f.world.closedDoors().size,1);
  } finally {f.guard.dispose();}
});

test('radio confirmation received inside a doorway cancels closing and leaves it open',()=>{
  const f=fixture();let tick=0;
  try {
    while(f.guard.snapshot().guard!==doorCell&&tick<20)f.guard.step(empty,++tick,undefined,false,f.actions);
    assert.equal(f.guard.snapshot().guard,doorCell);
    f.guard.step(empty,++tick,{claims:[],reports:[{id:'B:confirmed',sourceId:'B',kind:'sight',cells:[at(2,2)],observedAt:tick-3,deliverAt:tick,reliability:.9}]},false,f.actions);
    assert.equal(f.guard.snapshot().intrusionConfirmed,true);
    for(let i=0;i<15;i++) {
      f.guard.step(empty,++tick,undefined,false,f.actions);
      assert.notEqual(f.guard.snapshot().environmentActivity,'Closing door…');
    }
    assert.equal(f.world.closedDoors().size,0);
  } finally {f.guard.dispose();}
});

test('direct confirmation after crossing cancels an in-progress closing pause',()=>{
  const f=fixture();let tick=0;
  try {
    while(f.guard.snapshot().guard!==at(3,2)&&tick<20)f.guard.step(empty,++tick,undefined,false,f.actions);
    f.guard.step(empty,++tick,undefined,false,f.actions);
    assert.equal(f.guard.snapshot().environmentActivity,'Closing door…');
    const seen=at(2,2);tick++;
    f.guard.step({...empty,seen,evidence:[{type:'sight',id:`${tick}:sight`,tick,sensor:'guard-vision',cell:seen}]},tick,undefined,false,f.actions);
    assert.equal(f.guard.snapshot().intrusionConfirmed,true);
    assert.notEqual(f.guard.snapshot().environmentActivity,'Closing door…');assert.equal(f.world.closedDoors().size,0);
  } finally {f.guard.dispose();}
});

test('two guards sharing a doorway both cross safely and do not get stuck closing it',()=>{
  const f=fixture(),second=new GuardAgent(createGuardController(),{grid,spawn:at(7,1),exit:at(7,1),objective:at(1,1),guardSpawn:at(2,2),guardFacing:{x:1,y:0},patrol:[at(6,2)]},43,'B','B');
  const guards=[f.guard,second];let closures=0;
  try {
    for(let tick=1;tick<=20;tick++) {
      const before=new Set(guards.map(g=>g.sensorState().guard));
      const requests:{id:string;from:number;source:string;kind:'open-door'|'close-door'}[]=[];
      for(const guard of guards)guard.step(empty,tick,undefined,false,{
        doorAt:c=>f.world.doorAt(c),doorState:c=>f.world.doorState(c),doorOccupied:c=>before.has(c),restoreLight:()=>{},
        openDoor:(id,from)=>requests.push({id,from,source:guard.id,kind:'open-door'}),
        closeDoor:(id,from)=>requests.push({id,from,source:guard.id,kind:'close-door'}),
      });
      const after=new Set(guards.map(g=>g.sensorState().guard));
      for(const request of requests){const changed=f.world.guardAction(request.id,request.from,request.source,request.kind,after);if(changed&&request.kind==='close-door')closures++;}
      if(after.has(doorCell))assert.equal(f.world.closedDoors().size,0);
    }
    assert.equal(f.guard.snapshot().guard,at(2,2));assert.equal(second.snapshot().guard,at(6,2));
    assert.equal(closures,1);assert.equal(f.world.closedDoors().size,1);
  } finally {f.guard.dispose();second.dispose();}
});
