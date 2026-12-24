import test from 'node:test';
import assert from 'node:assert/strict';
import { PERSONALITIES } from '../../src/game/ai/personality.ts';
import type { PersonalityId } from '../../src/game/ai/personality.ts';
import { Grid } from '../../src/game/world/grid.ts';
import { GuardAgent } from '../../src/game/ai/guard-agent.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import { Game } from '../../src/game/simulation/game.ts';
import { PERSONALITY_LEVEL } from '../../src/scenarios/sandbox-levels.ts';
import type { Level } from '../../src/game/world/level.ts';
import { Environment } from '../../src/game/world/environment.ts';
import { RadioNetwork } from '../../src/game/ai/radio.ts';
import type { Observation } from '../../src/game/ai/perception.ts';

const grid = new Grid(['#########','#.......#','#.......#','#.......#','#########']);
const at = (x:number,y:number) => grid.cell(x,y);
const level:Level = {grid,spawn:at(7,3),exit:at(1,3),objective:at(7,1),guardSpawn:at(2,2),guardFacing:{x:1,y:0},patrol:[at(2,2),at(6,2)]};
const empty:Observation = {seen:null,heard:null,visible:new Set(),evidence:[]};
const sound:Observation = {...empty,heard:{source:at(6,2),kind:'decoy'},evidence:[{type:'sound',source:at(6,2),category:'clang',id:'1:sound',tick:1,sensor:'guard-hearing'}]};
const make = (id:PersonalityId) => new GuardAgent(createGuardController(),level,42,'A','Guard A',{},undefined,id);

test('identical belief models can produce different investigation decisions', () => {
  const methodical=make('methodical'), impulsive=make('impulsive');
  try {
    methodical.step(sound,1);impulsive.step(sound,1);
    assert.equal(methodical.snapshot().presence,impulsive.snapshot().presence);
    assert.deepEqual(methodical.snapshot().belief,impulsive.snapshot().belief);
    assert.equal(methodical.snapshot().mode,'patrol');
    assert.equal(impulsive.snapshot().mode,'investigate');
    assert.deepEqual(methodical.snapshot().facing,{x:1,y:0});
  } finally {methodical.dispose();impulsive.dispose();}
});

test('priors and hearing assumptions differ without confirming ambiguous sounds', () => {
  const paranoid=make('paranoid'),careless=make('careless');
  try {
    assert.ok(paranoid.snapshot().presence>careless.snapshot().presence);
    paranoid.step(sound,1);careless.step(sound,1);
    assert.ok(paranoid.snapshot().presence>careless.snapshot().presence);
    assert.ok(paranoid.snapshot().belief[at(6,2)]>careless.snapshot().belief[at(6,2)]);
    assert.equal(paranoid.snapshot().intrusionConfirmed,false);
    assert.equal(careless.snapshot().intrusionConfirmed,false);
  } finally {paranoid.dispose();careless.dispose();}
});

test('personalities use different radio thresholds for the same uncertain evidence', () => {
  const network=new RadioNetwork();
  assert.equal(network.publish('A',sound,1,.9,.7,false,PERSONALITIES.methodical.policy.radioThreshold),false);
  assert.equal(network.publish('B',sound,1,.9,.7,false,PERSONALITIES.impulsive.policy.radioThreshold),true);
  assert.equal(network.take(7).reports[0].kind,'suspicion');
});

test('methodical patrol inspections last longer than impulsive inspections', () => {
  const methodical=make('methodical'),impulsive=make('impulsive');
  try {
    for(let tick=1;tick<=16;tick++){methodical.step(empty,tick);impulsive.step(empty,tick);}
    assert.equal(methodical.snapshot().guard,level.guardSpawn);
    assert.notEqual(impulsive.snapshot().guard,level.guardSpawn);
  } finally {methodical.dispose();impulsive.dispose();}
});

test('every personality pursues confirmed sightings and never returns to patrol', () => {
  for(const id of Object.keys(PERSONALITIES) as PersonalityId[]){
    const guard=make(id);
    try {
      guard.step({...empty,seen:at(6,2),evidence:[{type:'sight',cell:at(6,2),id:'1:vision',tick:1,sensor:'guard-vision'}]},1);
      assert.equal(guard.snapshot().mode,'chase',id);
      for(let tick=2;tick<65;tick++)guard.step(empty,tick);
      assert.equal(guard.snapshot().intrusionConfirmed,true,id);
      assert.notEqual(guard.snapshot().mode,'patrol',id);
    } finally {guard.dispose();}
  }
});

test('methodical guard replaces a repeatedly failing bulb after a longer stationary inspection', () => {
  const lamp={id:'lamp',name:'test lamp',kind:'light' as const,cell:at(3,2),radius:3};
  const world=new Environment(grid,[lamp]),guard=make('methodical');
  let tick=0;const repairs:string[]=[];const durations:number[]=[];
  const actions={doorAt:()=>undefined,openDoor:()=>{},restoreLight:(id:string,from:number)=>{repairs.push(world.guardAction(id,from,'A','restore-light')!);},replaceBulb:(id:string,from:number)=>{repairs.push(world.guardAction(id,from,'A','replace-bulb')!);}};
  try {
    for(let episode=1;episode<=3;episode++){
      world.interact('lamp',lamp.cell);
      const clues=world.discover('A',new Set([lamp.cell]),tick+1);
      let holds=0;
      for(let step=0;step<30&&world.snapshot()[0].changed;step++){
        tick++;const before=guard.snapshot().guard;
        guard.step({...empty,evidence:step===0?clues.map(c=>({...c,type:'environment' as const,tick,sensor:'guard-vision' as const})):[]},tick,undefined,false,actions);
        if(guard.snapshot().looking){holds++;assert.equal(guard.snapshot().guard,before);}
      }
      assert.equal(world.snapshot()[0].changed,false);
      durations.push(holds);
    }
    assert.deepEqual(durations,[4,7,4]);
    assert.match(repairs[0],/restored/);assert.match(repairs[1],/replaced the bulb/);assert.match(repairs[2],/restored/);
    assert.equal(guard.snapshot().intrusionConfirmed,false);
  } finally {guard.dispose();}
});

test('default personalities are applied independently and guard iteration order does not change the world', () => {
  const a=new Game([createGuardController(),createGuardController()],PERSONALITY_LEVEL);
  const b=new Game([createGuardController(),createGuardController()],{...PERSONALITY_LEVEL,guards:[...PERSONALITY_LEVEL.guards!].reverse()});
  try {
    assert.deepEqual(a.snapshot().guards.map(g=>g.personality.id),['methodical','impulsive']);
    for(let tick=0;tick<100;tick++){
      const state=a.step(),other=b.step();
      assert.deepEqual(state.fixtures,other.fixtures);
      for(const guard of state.guards)assert.deepEqual(guard,other.guards.find(g=>g.id===guard.id));
    }
  } finally {a.dispose();b.dispose();}
});

test('default personality mission supports full extraction with doors and radio enabled', () => {
  const game=new Game([createGuardController(),createGuardController()],PERSONALITY_LEVEL);
  const grid=PERSONALITY_LEVEL.grid;
  try {
    let state=game.snapshot();
    for(let tick=0;tick<180&&state.status==='playing';tick++){
      let input={};
      if(tick>=7){
        const next=grid.nextStep(state.player,state.hasObjective?PERSONALITY_LEVEL.exit:PERSONALITY_LEVEL.objective);
        const door=state.fixtures.find(f=>f.kind==='door'&&f.cell===next&&!f.changed);
        if(door)input={interact:door.id};
        else {const from=grid.point(state.player),to=grid.point(next);input={move:{x:to.x-from.x,y:to.y-from.y}};}
      }
      state=game.step(input);
      for(const guard of state.guards){
        assert.ok(guard.belief.every(p=>Number.isFinite(p)&&p>=0));
        assert.ok(Math.abs(guard.belief.reduce((a,b)=>a+b,0)-1)<1e-9);
      }
    }
    assert.equal(state.status,'won');assert.equal(state.hasObjective,true);
  } finally {game.dispose();}
});

test('every personality checks a visual glimpse without confirming an intruder',()=>{
  const cells=[at(5,2),at(6,2),at(6,3)];
  for(const id of Object.keys(PERSONALITIES) as PersonalityId[])for(const free of [false,true]){
    const guard=make(id);guard.setFreeMovement(free);
    try {
      // Start during a patrol stop: the glimpse must cancel that stop even at low suspicion.
      guard.step(empty,1);
      guard.step({...empty,acquiring:true,evidence:[{type:'glimpse',cells,id:'2:glimpse',tick:2,sensor:'guard-vision'}]},2);
      const first=guard.snapshot(),destination=first.target;
      assert.equal(first.mode,'investigate',id);assert.ok(cells.includes(destination),id);
      assert.equal(first.intrusionConfirmed,false);assert.equal(first.lastConfirmed,null);
      if(id==='careless'||id==='methodical')assert.ok(first.presence<PERSONALITIES[id].policy.investigateThreshold);
      let inspected=false;
      for(let tick=3;tick<70;tick++){
        guard.step(empty,tick);
        if(free)for(let frame=0;frame<11;frame++)guard.advanceMotion(.02,new Set(),()=>undefined);
        const state=guard.snapshot();
        if(state.activity==='Inspecting the glimpsed area'){inspected=true;assert.equal(state.target,destination);}
        if(inspected&&state.mode!=='investigate')break;
      }
      assert.ok(inspected,`${id} must reach and inspect the area (${free?'free':'grid'})`);
      assert.equal(guard.snapshot().intrusionConfirmed,false);
    } finally {guard.dispose();}
  }
});

test('a glimpse investigation takes priority over pending light maintenance',()=>{
  const guard=make('careless');let repairs=0;
  const actions={restoreLight:()=>{repairs++;},doorAt:()=>undefined,openDoor:()=>{}};
  try {
    guard.step({...empty,evidence:[{type:'environment',kind:'disabled-light',fixtureId:'lamp',name:'Lamp',cell:at(2,2),id:'lamp:1',tick:1,sensor:'guard-vision'},{type:'glimpse',cells:[at(6,2)],id:'1:glimpse',tick:1,sensor:'guard-vision'}]},1,undefined,false,actions);
    for(let tick=2;tick<=5;tick++)guard.step(empty,tick,undefined,false,actions);
    assert.equal(guard.snapshot().target,at(6,2));assert.equal(guard.snapshot().mode,'investigate');assert.equal(repairs,0);
  } finally {guard.dispose();}
});
