import test from 'node:test';
import assert from 'node:assert/strict';
import { Deception } from '../../src/game/ai/deception.ts';
import { DecoyDevices } from '../../src/game/simulation/decoy-devices.ts';
import { Grid } from '../../src/game/world/grid.ts';
import { evidenceRoot, RadioNetwork } from '../../src/game/ai/radio.ts';
import { VisualDetection } from '../../src/game/ai/visual-detection.ts';
import { perceive } from '../../src/game/ai/perception.ts';
import type { Evidence, Observation } from '../../src/game/ai/perception.ts';

const grid=new Grid(['###########','#.........#','#.........#','#.........#','###########']);
const at=(x:number,y=2)=>grid.cell(x,y);
const empty:Observation={seen:null,heard:null,visible:new Set(),evidence:[]};
const clang=(id:string,tick:number,cell=at(7)):Observation=>({...empty,heard:{source:cell,kind:'decoy',eventId:id},evidence:[{type:'sound',id,eventId:id,tick,sensor:'guard-hearing',source:cell,category:'clang'}]});
const clue=(id:string,tick:number,cell=at(7)):Evidence=>({type:'environment',id,tick,sensor:'guard-vision',cell,kind:'moved-object',name:'supply case'});
const device=(id:string,soundId:string,tick:number):Evidence=>({type:'environment',id,soundId,tick,sensor:'guard-vision',cell:at(7),kind:'spent-decoy',name:'spent device'});
const model=()=>{const m=new Deception(grid);m.configure(true);return m;};

test('an unobserved device is not known, and a noise alone remains uncertain',()=>{
  const m=model();m.observe(clang('sound:one',1),1);
  assert.equal(m.snapshot(1).discoveredDecoys,0);
  assert.equal(m.snapshot(1).leads[0].status,'unverified');
  assert.equal(m.weight(1,'sound:one'),.7);
});

test('nearby independently observed traces corroborate a sound, distant and stale traces do not',()=>{
  const m=model();m.observe({...empty,evidence:[clue('case',1)]},1);m.observe(clang('sound:one',3),3);
  assert.equal(m.snapshot(3).leads[0].status,'supported');assert.equal(m.weight(3,'sound:one'),.95);
  const far=model();far.observe({...empty,evidence:[clue('case',1,at(1))]},1);far.observe(clang('sound:one',3),3);
  assert.equal(far.snapshot(3).leads[0].status,'unverified');
  const stale=model();stale.observe({...empty,evidence:[clue('case',1)]},1);stale.observe(clang('sound:one',22),22);
  assert.equal(stale.snapshot(22).leads[0].status,'unverified');
});

test('two actually inspected empty leads reduce future clang influence, then expire',()=>{
  const m=model();
  for(let tick=1;tick<=3;tick+=2){
    m.observe(clang(`sound:${tick}`,tick),tick);
    m.observe({...empty,evidence:[{type:'empty',id:`empty:${tick}`,tick:tick+1,sensor:'guard-vision',cells:new Set([at(7)])}]},tick+1);
  }
  assert.equal(m.weight(5),.45);assert.ok(m.snapshot(5).leads.every(l=>l.status==='checked-empty'));
  m.observe(empty,45);assert.equal(m.weight(45),.7);assert.equal(m.snapshot(45).leads.length,0);
});

test('recognising a device resolves the matching lead only and distrust recovers',()=>{
  const m=model();m.observe(clang('sound:one',1),1);m.observe(clang('sound:two',2,at(2)),2);
  const found={...empty,evidence:[device('device:one','sound:one',3)]};m.observe(found,3);
  assert.equal(m.snapshot(3).leads[0].status,'diversion');assert.equal(m.snapshot(3).leads[1].status,'unverified');
  assert.equal(m.weight(4),.3);m.observe(found,50);assert.equal(m.snapshot(50).discoveredDecoys,1);
  assert.equal(m.weight(84),.7);
});

test('a device inspected on its firing tick is immediately recognised as a diversion',()=>{
  const m=model(),sound=clang('sound:one',1);
  m.observe({...sound,evidence:[...sound.evidence,device('device:one','sound:one',1)]},1);
  assert.equal(m.snapshot(1).leads[0].status,'diversion');assert.equal(m.weight(1,'sound:one'),.15);
});

test('a simultaneous sighting elsewhere contradicts a noise without identifying its device',()=>{
  const m=model();m.observe({...clang('sound:one',1),seen:at(1)},1);
  assert.equal(m.snapshot(1).leads[0].status,'diversion');assert.equal(m.snapshot(1).discoveredDecoys,0);
});

test('comparison toggle clears only interpretation memory and restores baseline influence',()=>{
  const m=model();m.observe(clang('sound:one',1),1);m.configure(false);
  assert.equal(m.weight(2),1);assert.equal(m.snapshot(2).leads.length,0);
  m.configure(true);assert.equal(m.weight(3),.7);
});

test('timed devices fire once and recognition requires spent state, close range, and actual visibility',()=>{
  const devices=new DecoyDevices();const one=devices.place(at(7),1,3);
  assert.equal(devices.trigger(3).length,0);assert.equal(devices.discover('A',grid,at(6),new Set([at(7)])).length,0);
  assert.equal(devices.trigger(4)[0].id,one.id);assert.equal(devices.trigger(5).length,0);
  assert.equal(devices.discover('A',grid,at(1),new Set([at(7)])).length,0);
  assert.equal(devices.discover('A',grid,at(6),new Set()).length,0);
  assert.equal(devices.discover('A',grid,at(6),new Set([at(7)])).length,1);
  assert.equal(devices.discover('A',grid,at(6),new Set([at(7)])).length,0);
  assert.equal(devices.discover('B',grid,at(6),new Set([at(7)])).length,1);
});

test('simultaneous devices retain independent sound provenance and fire together',()=>{
  const devices=new DecoyDevices();devices.place(at(7),1,2);devices.place(at(2),2,1);
  const due=devices.trigger(3);assert.equal(due.length,2);assert.notEqual(due[0].id,due[1].id);
  const a=clang(`sound:${due[0].id}`,3),b=clang(`sound:${due[1].id}`,3);
  assert.notEqual(evidenceRoot('A',a.evidence[0]),evidenceRoot('A',b.evidence[0]));
  assert.equal(evidenceRoot('A',a.evidence[0]),evidenceRoot('B',a.evidence[0]));
});

test('gradual identification preserves sound identity and through-wall interpretation',()=>{
  const raw=perceive(grid,at(1),{x:1,y:0},at(5),[{source:at(4),kind:'decoy',eventId:'sound:one'}],()=>0,1,undefined,new Set(),new Set(),true);
  const obs=new VisualDetection().update(grid,at(1),raw,1,true);
  const sound=obs.evidence.find(e=>e.type==='sound');assert.ok(sound);
  assert.equal(sound.eventId,'sound:one');assert.equal(sound.throughWalls,true);assert.equal(obs.seen,null);
});

test('device reports raise suspicion without pretending to locate a current player',()=>{
  const radio=new RadioNetwork();radio.publish('A',{...empty,evidence:[device('device:one','sound:one',1)]},1,.9,.9,false);
  assert.equal(radio.take(7).reports[0].nonSpatial,true);
});
