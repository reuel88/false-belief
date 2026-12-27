import test from 'node:test';
import assert from 'node:assert/strict';
import { RadioNetwork } from '../../src/game/ai/radio.ts';
import type { RadioReport } from '../../src/game/ai/radio.ts';
import { GuardAgent } from '../../src/game/ai/guard-agent.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import { Grid } from '../../src/game/world/grid.ts';
import { Game } from '../../src/game/simulation/game.ts';
import type { Level } from '../../src/game/world/level.ts';
import type { Observation } from '../../src/game/ai/perception.ts';
import { RoomSearch } from '../../src/game/ai/room-search.ts';
import { uniformBelief } from '../../src/game/ai/belief.ts';

const grid = new Grid(['############','#.....#....#','#.....#....#','#.....#....#','############']);
const at=(x:number,y:number)=>grid.cell(x,y);
const level:Level={grid,fixtures:grid.walkable.map(cell=>({id:`light-${cell}`,name:"Test light",kind:"light",cell,radius:1})),spawn:at(4,1),exit:at(1,3),objective:at(5,3),guardSpawn:at(8,3),guardFacing:{x:1,y:0},patrol:[at(10,3)]};
const empty:Observation={seen:null,heard:null,visible:new Set(),evidence:[]};
const report=(extra:Partial<RadioReport>={}):RadioReport=>({id:'A:contact',sourceId:'A',observedAt:1,deliverAt:4,reliability:.9,kind:'sight',cells:[at(4,1)],...extra});
const agent=(trust:Record<string,number>={})=>new GuardAgent(createGuardController(),level,42,'B','B',trust);
const delivery=(r:RadioReport)=>({reports:[r],claims:[]});

test('radio delays delivery, reports confirmation once across reacquisitions, and clears its queue',()=>{
  const radio=new RadioNetwork();
  const sight:Observation={...empty,seen:at(4,1),evidence:[{id:'1:vision',tick:1,sensor:'guard-vision',type:'sight',cell:at(4,1)}]};
  radio.publish('A',sight,1,.9); radio.publish('A',sight,2,.9);
  assert.equal(radio.pending,1);assert.equal(radio.take(6).reports.length,0);
  assert.equal(radio.take(7).reports.length,1);assert.equal(radio.take(8).reports.length,0);
  radio.publish('A',empty,9,.9);radio.publish('A',{...sight,evidence:[{...sight.evidence[0],tick:10,id:'10:vision'}]},10,.9);
  assert.equal(radio.pending,0); radio.clear();assert.equal(radio.take(20).reports.length,0);
});

test('trusted reports confirm presence without fabricating sight or tracking hidden players',()=>{
  const guard=agent();
  try {
    guard.step(empty,4,delivery(report()));
    const state=guard.snapshot();
    assert.equal(state.intrusionConfirmed,true);assert.equal(state.lastConfirmed,null);
    assert.equal(state.mode,'investigate');
    assert.match(state.radioMessage,/A: Intruder confirmed/);
    assert.ok(Math.abs(state.belief.reduce((a,b)=>a+b,0)-1)<1e-10);
    assert.ok(state.belief[at(4,1)]<.8); // delayed location has spread, not a perfect fix
    for(let tick=5;tick<80;tick++)guard.step(empty,tick);
    assert.notEqual(guard.snapshot().mode,'patrol');
  } finally {guard.dispose();}
});

test('trust and reliability limit confirmation; zero trust ignores reports',()=>{
  const low=agent({A:.2}),zero=agent({A:0}),unreliable=agent();
  try {
    low.step(empty,4,delivery(report())); zero.step(empty,4,delivery(report()));
    unreliable.step(empty,4,delivery(report({reliability:.1})));
    assert.equal(low.snapshot().intrusionConfirmed,false);assert.equal(low.snapshot().mode,'investigate');
    assert.equal(zero.snapshot().mode,'patrol');assert.equal(zero.snapshot().radioTick,null);
    assert.equal(unreliable.snapshot().intrusionConfirmed,false);
  } finally {low.dispose();zero.dispose();unreliable.dispose();}
});

test('duplicate and correlated reports do not compound belief; stale reports are dropped',()=>{
  const one=agent(),many=agent(),stale=agent();
  try {
    one.step(empty,4,delivery(report()));
    many.step(empty,4,{reports:[report(),report({sourceId:'C'})],claims:[]});
    assert.deepEqual(one.snapshot().belief,many.snapshot().belief);
    one.step(empty,5);many.step(empty,5,delivery(report()));
    assert.deepEqual(one.snapshot().belief,many.snapshot().belief);
    stale.step(empty,30,delivery(report()));assert.equal(stale.snapshot().radioTick,null);
  } finally {one.dispose();many.dispose();stale.dispose();}
});

test('a locally heard event is not counted again when another witness radios it',()=>{
  const a=agent(),b=agent();
  const local:Observation={...empty,heard:{source:at(9,3),kind:'decoy'},evidence:[{id:'1:hearing',tick:1,sensor:'guard-hearing',type:'sound',source:at(9,3),category:'clang'}]};
  try {
    a.step(local,1);b.step(local,1);
    a.step(empty,4);b.step(empty,4,delivery(report({id:'1:sound:clang',kind:'sound',cells:[at(9,3)]})));
    assert.deepEqual(a.snapshot().belief,b.snapshot().belief);assert.equal(b.snapshot().radioTick,null);
  } finally {a.dispose();b.dispose();}
});

test('direct visual evidence overrides a delayed radio location',()=>{
  const a=agent(),b=agent();
  const local:Observation={...empty,seen:at(9,3),evidence:[{id:'4:vision',tick:4,sensor:'guard-vision',type:'sight',cell:at(9,3)}]};
  try {
    a.step(local,4);b.step(local,4,delivery(report()));
    assert.deepEqual(a.snapshot().belief,b.snapshot().belief);
    assert.equal(b.snapshot().lastConfirmed,at(9,3));
  } finally {a.dispose();b.dispose();}
});

test('room claims avoid a teammate area, expire, and release without claiming it was searched',()=>{
  const areas=[{name:'left',cells:[at(8,1),at(8,2)]},{name:'right',cells:[at(10,1),at(10,2)]}];
  const search=new RoomSearch(grid,at(8,3),areas);
  search.setClaims(['left']);search.select(uniformBelief(grid),at(8,3));assert.equal(search.area,'right');
  search.setClaims(['right']);search.select(uniformBelief(grid),at(8,3));assert.equal(search.area,'left');
  const guard=agent();
  try {
    guard.step(empty,4,{reports:[],claims:[{sourceId:'A',area:'left',sentAt:1,deliverAt:4,expiresAt:6}]});
    assert.equal(guard.snapshot().radioClaims.length,1);
    guard.step(empty,6);assert.equal(guard.snapshot().radioClaims.length,0);
  } finally {guard.dispose();}
});

test('game delivers reports after six ticks across walls, with no sight, and radio off prevents delivery',()=>{
  const mission:Level={...level,guards:[
    {id:'A',name:'A',spawn:at(1,1),facing:{x:1,y:0},patrol:[at(5,1)]},
    {id:'B',name:'B',spawn:at(8,3),facing:{x:1,y:0},patrol:[at(10,3)]},
  ]};
  const make=()=>new Game([createGuardController(),createGuardController()],mission);
  const on=make(),off=make();
  try {
    for(let tick=1;tick<=7;tick++) {
      const input={gradualDetection:false,move:{x:0,y:tick===1?1:0}};
      const active=on.step(input),silent=off.step({...input,radioEnabled:false});
      assert.equal(silent.guards[1].intrusionConfirmed,false);
      assert.equal(active.guards[1].intrusionConfirmed,tick===7);
    }
    assert.equal(on.snapshot().guards[1].lastConfirmed,null);
    assert.notEqual(on.snapshot().guards[1].mode,'chase');
  } finally {on.dispose();off.dispose();}
});

test('delayed search claims resolve a same-room conflict deterministically',()=>{
  const areas=[{name:'north',cells:[at(8,1),at(9,1),at(10,1)]},{name:'south',cells:[at(8,3),at(9,3),at(10,3)]}];
  const searchLevel={...level,searchAreas:areas};
  const a=new GuardAgent(createGuardController(),searchLevel,1,'A','A');
  const b=new GuardAgent(createGuardController(),searchLevel,2,'B','B');
  const radio=new RadioNetwork();
  try {
    for(let tick=1;tick<=12;tick++) {
      const incoming=radio.take(tick);
      const reports=tick===1?[report({id:'objective:missing',sourceId:'C',kind:'theft',observedAt:0,deliverAt:1})]:[];
      for(const guard of [a,b]) guard.step(empty,tick,{...incoming,reports});
      for(const guard of [a,b])radio.claim(guard.id,guard.snapshot().searchArea,tick);
    }
    assert.ok(a.snapshot().searchArea);assert.ok(b.snapshot().searchArea);
    assert.notEqual(a.snapshot().searchArea,b.snapshot().searchArea);
    assert.equal(a.snapshot().theftKnown,true);assert.equal(b.snapshot().theftKnown,true);
  } finally {a.dispose();b.dispose();}
});

test('radio simulation is guard-order independent and fresh games clear communication state',async()=>{
  const {MULTI_GUARD_LEVEL}=await import('../../src/scenarios/sandbox-levels.ts');
  const make=(reverse=false)=>new Game([createGuardController(),createGuardController()],{...MULTI_GUARD_LEVEL,guards:reverse?[...MULTI_GUARD_LEVEL.guards!].reverse():MULTI_GUARD_LEVEL.guards});
  const a=make(),b=make(true),fresh=make();
  try {
    let state=a.snapshot();
    for(let tick=0;tick<100&&state.status==='playing';tick++) {
      const g=MULTI_GUARD_LEVEL.grid;
      const from=g.point(state.player),to=g.point(g.nextStep(state.player,state.hasObjective?MULTI_GUARD_LEVEL.exit:MULTI_GUARD_LEVEL.objective));
      const input=tick<7?{}:{move:{x:to.x-from.x,y:to.y-from.y}};
      state=a.step(input); const other=b.step(input);
      for(const guard of state.guards)assert.deepEqual(guard,other.guards.find(item=>item.id===guard.id));
    }
    assert.equal(state.status,'won');
    assert.ok(state.guards.some(g=>g.radioTick!==null));
    assert.equal(fresh.snapshot().radioPending,0);
    assert.ok(fresh.snapshot().guards.every(g=>g.radioTick===null&&g.radioClaims.length===0&&!g.intrusionConfirmed));
  } finally {a.dispose();b.dispose();fresh.dispose();}
});

test('switching radio off drops queued reports before they arrive',()=>{
  const mission:Level={...level,guards:[
    {id:'A',name:'A',spawn:at(1,1),facing:{x:1,y:0},patrol:[at(5,1)]},
    {id:'B',name:'B',spawn:at(8,3),facing:{x:1,y:0},patrol:[at(10,3)]},
  ]};
  const game=new Game([createGuardController(),createGuardController()],mission);
  try {
    assert.ok(game.step({gradualDetection:false}).radioPending>0);
    for(let tick=2;tick<=7;tick++)game.step({radioEnabled:false,move:{x:0,y:tick===2?1:0}});
    assert.equal(game.snapshot().radioPending,0);
    assert.equal(game.snapshot().guards[1].radioTick,null);
    assert.equal(game.snapshot().guards[1].intrusionConfirmed,false);
    assert.equal(game.snapshot().guards[0].intrusionConfirmed,true);
  } finally {game.dispose();}
});

test('sending freezes movement for six ticks even in chase, then pursuit resumes',()=>{
  const guard=agent();
  const local:Observation={...empty,seen:at(10,3),evidence:[{id:'1:vision',tick:1,sensor:'guard-vision',type:'sight',cell:at(10,3)}]};
  try {
    const start=guard.snapshot().guard;
    for(let tick=1;tick<=6;tick++) {
      guard.step(local,tick,{reports:[],claims:[]},tick===1);
      assert.equal(guard.snapshot().guard,start);
      assert.equal(guard.snapshot().radioHolding,true);
      assert.equal(guard.snapshot().mode,'chase');
      assert.equal(guard.snapshot().lastConfirmed,at(10,3));
    }
    assert.equal(guard.snapshot().radioActivity?.kind,'sending');
    guard.step(local,7);assert.notEqual(guard.snapshot().guard,start);
    assert.equal(guard.snapshot().radioHolding,false);
  } finally {guard.dispose();}
});

test('receiving pauses movement and shows feedback even when direct sight takes priority',()=>{
  const guard=agent();
  const local:Observation={...empty,seen:at(10,3),evidence:[{id:'4:vision',tick:4,sensor:'guard-vision',type:'sight',cell:at(10,3)}]};
  try {
    const start=guard.snapshot().guard;
    guard.step(local,4,delivery(report()));
    assert.equal(guard.snapshot().radioActivity?.kind,'receiving');
    assert.equal(guard.snapshot().lastConfirmed,at(10,3));
    for(let tick=5;tick<=9;tick++)guard.step(local,tick);
    assert.equal(guard.snapshot().guard,start);
    guard.step(local,10);assert.notEqual(guard.snapshot().guard,start);
  } finally {guard.dispose();}
});

test('continuous radio traffic cannot extend a pause indefinitely and disabling clears feedback',()=>{
  const guard=agent();
  try {
    for(let tick=1;tick<=8;tick++) {
      guard.step(empty,tick,delivery(report({id:`message:${tick}`,observedAt:tick})),true);
      assert.equal(guard.snapshot().radioHolding,tick<=6);
      assert.equal(guard.snapshot().radioActivity?.kind,'both');
    }
    guard.clearRadio();
    assert.equal(guard.snapshot().radioHolding,false);
    assert.equal(guard.snapshot().radioActivity,null);
  } finally {guard.dispose();}
});

test('game shows sender feedback immediately and receiver feedback on delayed delivery',()=>{
  const mission:Level={...level,guards:[
    {id:'A',name:'A',spawn:at(1,1),facing:{x:1,y:0},patrol:[at(5,1)]},
    {id:'B',name:'B',spawn:at(8,3),facing:{x:1,y:0},patrol:[at(10,3)]},
  ]};
  const game=new Game([createGuardController(),createGuardController()],mission);
  try {
    const first=game.step({gradualDetection:false});
    assert.equal(first.guards[0].guard,at(1,1));
    assert.equal(first.guards[0].radioActivity?.kind,'sending');
    assert.equal(first.guards[1].radioActivity,null);
    game.step({move:{x:0,y:1}});
    for(let tick=3;tick<=5;tick++) {
      const pending=game.step();
      assert.equal(pending.guards[1].radioActivity,null);
    }
    const before=game.step();
    assert.equal(before.guards[1].radioActivity,null);
    const delivered=game.step();
    assert.equal(delivered.guards[1].guard,before.guards[1].guard);
    assert.equal(delivered.guards[1].radioActivity?.kind,'receiving');
    assert.equal(delivered.guards[1].radioHolding,true);
  } finally {game.dispose();}
});

test('suspicion calls require the threshold, send once, and rearm only after calming down',()=>{
  const radio=new RadioNetwork();
  const uncertain=(tick:number):Observation=>({...empty,heard:{source:at(9,3),kind:'footstep'},evidence:[{id:`${tick}:hearing`,tick,sensor:'guard-hearing',type:'sound',source:at(9,3),category:'footstep'}]});
  assert.equal(radio.publish('A',uncertain(1),1,.9,.6),false);
  assert.equal(radio.publish('A',uncertain(2),2,.9,.81),true);
  assert.equal(radio.publish('A',uncertain(3),3,.9,.95),false);
  assert.equal(radio.publish('A',uncertain(4),4,.9,.5),false);
  assert.equal(radio.publish('A',uncertain(5),5,.9,.85),false);
  const first=radio.take(8).reports;
  assert.equal(first.length,1);assert.equal(first[0].kind,'suspicion');assert.equal(first[0].observedAt,2);
  radio.publish('A',empty,9,.9,.2);
  assert.equal(radio.publish('A',uncertain(10),10,.9,.81),true);
});

test('suspicion escalates once to confirmation; theft discovery adds new information',()=>{
  const radio=new RadioNetwork();
  const glimpse:Observation={...empty,evidence:[{id:'1:glimpse',tick:1,sensor:'guard-vision',type:'glimpse',cells:[at(9,3),at(9,2)]}]};
  assert.equal(radio.publish('A',glimpse,1,.9,.85),true);
  const sight:Observation={...empty,seen:at(9,3),evidence:[{id:'2:vision',tick:2,sensor:'guard-vision',type:'sight',cell:at(9,3)}]};
  assert.equal(radio.publish('A',sight,2,.9,1,true),true);
  assert.equal(radio.publish('A',glimpse,3,.9,1,true),false);
  radio.publish('A',empty,4,.9,1,true);
  assert.equal(radio.publish('A',sight,5,.9,1,true),false);
  const theft:Observation={...empty,evidence:[{id:'objective:missing',tick:6,sensor:'guard-vision',type:'theft',cell:level.objective}]};
  assert.equal(radio.publish('A',theft,6,.9,1,true),true);
  assert.equal(radio.publish('A',theft,7,.9,1,true),false);
  assert.deepEqual(radio.take(12).reports.map(r=>r.kind),['suspicion','sight','theft']);
});

test('possible-intruder reports cause investigation but never confirm intrusion or theft',()=>{
  const guard=agent();
  try {
    guard.step(empty,4,delivery(report({kind:'suspicion'})));
    const state=guard.snapshot();
    assert.equal(state.mode,'investigate');assert.equal(state.intrusionConfirmed,false);
    assert.equal(state.theftKnown,false);assert.equal(state.lastConfirmed,null);
    assert.match(state.radioMessage,/Possible intruder/);
  } finally {guard.dispose();}
});

test('radio gating uses updated local suspicion and only actual calls pause the sender',()=>{
  const guard=agent(),radio=new RadioNetwork();
  const step=(tick:number)=>{
    const observation:Observation={...empty,heard:{source:at(9,3),kind:'footstep'},evidence:[{id:`${tick}:hearing`,tick,sensor:'guard-hearing',type:'sound',source:at(9,3),category:'footstep'}]};
    guard.step(observation,tick,{reports:[],claims:[]},(presence,confirmed)=>radio.publish('B',observation,tick,.9,presence,confirmed));
    return guard.snapshot();
  };
  try {
    const first=step(1);
    assert.equal(first.mode,'investigate');assert.equal(first.radioActivity,null);assert.equal(first.radioHolding,false);
    const second=step(2);
    assert.equal(second.intrusionConfirmed,false);assert.equal(second.radioActivity?.kind,'sending');
    assert.equal(second.radioHolding,true);assert.equal(radio.pending,1);
    step(3);assert.equal(radio.pending,1);
  } finally {guard.dispose();}
});

test('received alerts cannot originate another call without fresh local evidence',()=>{
  const guard=agent(),radio=new RadioNetwork();
  try {
    guard.step(empty,4,delivery(report()),(presence,confirmed)=>radio.publish('B',empty,4,.9,presence,confirmed));
    assert.equal(guard.snapshot().intrusionConfirmed,true);
    assert.equal(guard.snapshot().radioActivity?.kind,'receiving');
    assert.equal(radio.pending,0);
  } finally {guard.dispose();}
});
