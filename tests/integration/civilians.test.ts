import test from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../../src/game/world/grid.ts';
import { Environment } from '../../src/game/world/environment.ts';
import { CivilianAgent } from '../../src/game/civilians/civilian-agent.ts';
import { CivilianSystem } from '../../src/game/civilians/civilian-system.ts';
import type { CivilianDefinition } from '../../src/game/civilians/civilian-types.ts';
import { validateCivilians } from '../../src/game/civilians/civilian-types.ts';
import { Game } from '../../src/game/simulation/game.ts';
import { createGuardController } from '../../src/game/ai/guard-machine.ts';
import { GuardAgent } from '../../src/game/ai/guard-agent.ts';
import { scenarioFromLevel, parseScenario, levelFromScenario } from '../../src/scenarios/scenario.ts';
import { parseRecording } from '../../src/replay/recording.ts';
import { ReplaySession } from '../../src/replay/replay-session.ts';
const grid=new Grid(['#########','#.......#','#.......#','#.......#','#########']);
const at=(x:number,y:number)=>grid.cell(x,y);
const definition:CivilianDefinition={id:'c-worker',name:'Worker',role:'office-worker',spawn:at(3,2),facing:{x:1,y:0},reportPost:at(1,2),safeCell:at(1,1),routine:[{cell:at(3,2),activity:'work',duration:1,facing:{x:1,y:0}},{cell:at(5,2),activity:'snack',duration:1,facing:{x:0,y:-1}}]};
const empty={seen:null,exposed:false,heard:null,guards:[]};
const environment=()=>new Environment(grid,[]);
const level={grid,spawn:at(7,3),exit:at(7,3),objective:at(7,1),guardSpawn:at(1,2),guardFacing:{x:-1,y:0},patrol:[at(1,2)],guards:[{id:'A',name:'Guard A',spawn:at(1,2),facing:{x:-1,y:0},patrol:[at(1,2)]}],civilians:[definition]};
test('routine visits work and snack stops and loops with authored durations',()=>{
 const c=new CivilianAgent(grid,definition),env=environment(),activities=new Set();
 for(let tick=1;tick<=50;tick++){c.step(empty,tick,env);for(let f=0;f<11;f++)c.advance(.04,env);activities.add(c.snapshot().activity);}
 assert.ok(activities.has('Working at desk'));assert.ok(activities.has('Making a snack'));assert.ok(activities.has('Going to the kitchen'));
});
test('a single disturbance checks then resumes; three spaced events seek help',()=>{
 const c=new CivilianAgent(grid,definition),env=environment();c.step({...empty,heard:at(5,2)},1,env);assert.equal(c.snapshot().mode,'checking');
 for(let t=2;t<12;t++)c.step(empty,t,env);assert.equal(c.snapshot().mode,'routine');
 c.step({...empty,heard:at(5,2)},12,env);c.step({...empty,heard:at(5,2)},22,env);assert.equal(c.snapshot().mode,'seeking-help');
});
test('civilian shadow detection matches the guard detector and tuning',async()=>{
 const {VisualDetection}=await import('../../src/game/ai/visual-detection.ts');
 const {perceive}=await import('../../src/game/ai/perception.ts');
 for(const settings of [{gradual:true,fillSpeed:1,darknessSpeed:.25},{gradual:true,fillSpeed:2,darknessSpeed:.5},{gradual:false,fillSpeed:1,darknessSpeed:.25}]){
  const civ=new CivilianSystem(grid,[definition]),detector=new VisualDetection(),env=environment();let recognized=false;
  for(let tick=1;tick<=40;tick++){
   const raw=perceive(grid,definition.spawn,definition.facing,at(5,2),[],()=>.5,tick,undefined,new Set(),new Set(),false,{guard:{x:3.5,y:2.5},player:{x:5.5,y:2.5}},{enabled:false,brightness:0});
   const observed=detector.update(grid,definition.spawn,raw,tick,settings.gradual,false,0,settings.darknessSpeed,settings.fillSpeed);
   civ.step(tick,at(5,2),{x:5.5,y:2.5},false,[],false,[],env,()=>{},settings);
   assert.equal(civ.snapshot()[0].confirmed,observed.seen!==null);
   assert.deepEqual(civ.snapshot()[0].detection,detector.snapshot());
   if(observed.seen!==null){recognized=true;break;}
  }
  assert.equal(recognized,true);
 }
});
test('witness reports only after in-person delay and preserves original location and time',()=>{
 const c=new CivilianAgent(grid,definition),env=environment();c.step({...empty,seen:at(5,2),exposed:true},1,env);
 for(let t=2;t<7;t++)assert.equal(c.step(empty,t,env).delivery,undefined);
 const guards=[{id:'A',cell:at(2,2),position:{x:2.5,y:2.5}}];
 assert.equal(c.step({...empty,guards},7,env).delivery,undefined);assert.equal(c.step({...empty,guards},8,env).delivery,undefined);
 const delivery=c.step({...empty,guards},9,env).delivery!;assert.equal(delivery.guardId,'A');assert.deepEqual(delivery.report.cells,[at(5,2)]);assert.equal(delivery.report.observedAt,1);assert.equal(c.snapshot().mode,'sheltering');
 assert.equal(c.step({...empty,guards},10,env).delivery,undefined);
});
test('confirmed witness delivery establishes intrusion without fake visual contact',()=>{
 const g=new GuardAgent(createGuardController(),level,42,'A','A');
 try{g.step({seen:null,heard:null,visible:new Set(),evidence:[]},100,{claims:[],reports:[{id:'witness:c-worker:1',sourceId:'c-worker',observedAt:1,deliverAt:100,kind:'sight',reliability:1,cells:[at(5,2)],witness:true,channel:'witness'}]});const s=g.snapshot();assert.equal(s.intrusionConfirmed,true);assert.notEqual(s.mode,'chase');assert.equal(s.lastConfirmed,null);assert.ok(s.log.some(e=>e.text.startsWith('Witness')));}finally{g.dispose();}
});
test('walls block civilian sight and guards are not exposed through walls',()=>{
 const walls=new Grid(['#########','#...#...#','#...#...#','#...#...#','#########']);const env=new Environment(walls,[]),civ=new CivilianSystem(walls,[definition]);
 for(let t=1;t<=10;t++)civ.step(t,at(6,2),{x:6.5,y:2.5},false,[],false,[{id:'A',cell:at(6,2),position:{x:6.5,y:2.5}}],env,()=>{});
 assert.equal(civ.snapshot()[0].confirmed,false);assert.equal(civ.snapshot()[0].mode,'routine');
});
test('civilian toggle freezes and hides civilians, then resumes them',()=>{
 const g=new Game(createGuardController(),level,42,true);
 try{const before=g.snapshot().civilians![0];for(let i=0;i<40;i++)g.step({civiliansEnabled:false});assert.deepEqual(g.snapshot().civilians,[]);g.step({civiliansEnabled:true});assert.deepEqual(g.snapshot().civilians![0].position,before.position);}finally{g.dispose();}
});
test('civilian paths open and close boundary doors without getting stuck',()=>{
 const edges=new Grid(['.....','.....','.....','.....','.....'],Array.from({length:5},(_,y)=>({id:`edge-${y}`,axis:'x' as const,x:2,y,kind:y===2?'door' as const:'wall' as const})));
 const env=new Environment(edges,[{id:'door',name:'door',kind:'door',edgeId:'edge-2',cell:11}]);
 const c=new CivilianAgent(edges,{...definition,spawn:11,reportPost:11,safeCell:11,routine:[{cell:13,activity:'clean',duration:20,facing:{x:1,y:0}}]});let opened=false,closed=false;
 const apply=(e:any)=>{env.guardAction(e.id,e.from,'civilian',e.kind,new Set([c.cell]),[c.position]);if(e.kind==='open-door')opened=true;if(e.kind==='close-door')closed=true;};
 for(let t=1;t<30;t++){const r=c.step(empty,t,env);r.effects.forEach(apply);for(let f=0;f<11;f++){const effect=c.advance(.04,env);if(effect)apply(effect);}}
 assert.equal(c.cell,13);assert.equal(opened,true);assert.equal(closed,true);assert.equal(env.snapshot()[0].changed,false);
});
test('unreachable reporting point falls back to safe shelter',()=>{
 const isolated=new Grid(['.........','.........','.........','.........','.........']);
 const furniture=Array.from({length:5},(_,y)=>({id:`f-${y}`,name:'cabinet',kind:'furniture' as const,style:'cabinet' as const,cover:'tall' as const,cell:y*9+4}));
 const env=new Environment(isolated,furniture),c=new CivilianAgent(isolated,{...definition,reportPost:at(7,2)});
 c.step({...empty,seen:at(2,2),exposed:true},1,env);
 for(let t=2;t<80;t++){c.step(empty,t,env);for(let f=0;f<11;f++)c.advance(.04,env);}
 assert.equal(c.snapshot().mode,'sheltering');assert.equal(c.cell,definition.safeCell);
});
test('scenario and recording round trips include civilians and legacy omission remains empty',()=>{
 const s=scenarioFromLevel(level);assert.deepEqual(levelFromScenario(parseScenario(s)).civilians,[definition]);
 const legacy={...s,civilians:undefined};assert.equal(levelFromScenario(parseScenario(legacy)).civilians,undefined);
 const recording=parseRecording({schemaVersion:1,engineVersion:'1.3',initialFreeMovement:true,scenario:s,inputs:Array.from({length:40},()=>({civiliansEnabled:true})),edits:[{tick:20,label:'Move worker',patch:{civilians:[{...definition,spawn:at(4,3)}]}}]});
 const replay=new ReplaySession(recording);try{const end=replay.seek(40);replay.seek(0);assert.deepEqual(replay.seek(40),end);assert.equal(replay.seek(20).civilians![0].cell,at(4,3));}finally{replay.dispose();}
});
test('invalid civilian data is rejected before simulation',()=>{
 assert.throws(()=>validateCivilians([{...definition,routine:[]}],grid));assert.throws(()=>validateCivilians([{...definition,spawn:-1}],grid));assert.throws(()=>validateCivilians([definition,definition],grid));assert.throws(()=>validateCivilians([{...definition,routine:[{...definition.routine[0],duration:Infinity}]}],grid));
});

test('low cover hides crouched players from civilians but standing players remain visible',()=>{
 const env=new Environment(grid,[{id:'counter',name:'counter',kind:'furniture',style:'counter',cover:'low',cell:at(4,2)},{id:'light',name:'light',kind:'light',mounting:'ceiling',cell:at(6,2),radius:5}]);
 const crouched=new CivilianSystem(grid,[definition]),standing=new CivilianSystem(grid,[definition]);
 crouched.step(1,at(5,2),{x:5.5,y:2.5},true,[],false,[],env,()=>{});
 standing.step(1,at(5,2),{x:5.5,y:2.5},false,[],false,[],env,()=>{});
 assert.equal(crouched.snapshot()[0].mode,'routine');assert.equal(standing.snapshot()[0].confirmed,true);
});
test('janitor restores a nearby linked light while cleaning',()=>{
 const env=new Environment(grid,[{id:'light',name:'light',kind:'light',mounting:'ceiling',cell:at(5,2),radius:3},{id:'switch',name:'switch',kind:'switch',cell:at(3,2),lightIds:['light']}]);
 env.interact('switch',at(3,2));assert.equal(env.snapshot()[0].changed,true);
 const janitor=new CivilianAgent(grid,{...definition,role:'janitor',routine:[{...definition.routine[0],activity:'clean'}]});
 janitor.step(empty,1,env);janitor.step(empty,2,env);const result=janitor.step(empty,3,env);assert.equal(result.effects[0].kind,'restore-light');
 env.guardAction(result.effects[0].id,result.effects[0].from,'janitor',result.effects[0].kind);assert.equal(env.snapshot()[0].changed,false);
});
test('a suspicious witness report does not confirm an intruder',()=>{
 const g=new GuardAgent(createGuardController(),level,42,'A','A');
 try{g.step({seen:null,heard:null,visible:new Set(),evidence:[]},8,{claims:[],reports:[{id:'witness:uncertain',sourceId:'c-worker',observedAt:1,deliverAt:8,kind:'suspicion',reliability:1,cells:[at(5,2)],witness:true,channel:'witness'}]});assert.equal(g.snapshot().intrusionConfirmed,false);assert.equal(g.snapshot().mode,'investigate');}finally{g.dispose();}
});
test('full simulation delivers civilian reports locally even with radios disabled',()=>{
 const l={...level,spawn:at(5,2),fixtures:[{id:'light',name:'light',kind:'light' as const,mounting:'ceiling' as const,cell:at(5,2),radius:6}],civilians:[{...definition,spawn:at(3,2)}]};
 const g=new Game(createGuardController(),l,42,true);
 try{let received=false;for(let f=0;f<300;f++){const s=g.step({radioEnabled:false});if(s.log.some(e=>e.text.startsWith('Witness'))){received=true;assert.equal(s.guards[0].intrusionConfirmed,true);assert.equal(s.radioPending,0);break;}}assert.equal(received,true);}finally{g.dispose();}
});

test('guard relays retain witness identity and old observation time through radio delay',async()=>{
 const {RadioNetwork}=await import('../../src/game/ai/radio.ts');
 const radio=new RadioNetwork(),report={id:'witness:c-worker:1',sourceId:'c-worker',observedAt:1,deliverAt:100,kind:'sight' as const,reliability:1,cells:[at(5,2)],witness:true,channel:'witness' as const};
 radio.relayWitness('A',report,100);assert.equal(radio.take(100).reports.length,0);
 const delivered=radio.take(120).reports;assert.equal(delivered.length,1);assert.equal(delivered[0].observedAt,1);assert.equal(delivered[0].id,report.id);assert.equal(delivered[0].sourceId,'A');assert.equal(delivered[0].channel,'radio');assert.deepEqual(radio.take(121).reports,[]);
});
test('timeline relocation retains an undelivered confirmed report',()=>{
 const c=new CivilianAgent(grid,definition),env=environment();c.step({...empty,seen:at(5,2),exposed:true},1,env);
 c.edit({...definition,spawn:at(2,2)},true);
 assert.equal(c.snapshot().confirmed,true);assert.equal(c.snapshot().mode,'seeking-help');assert.equal(c.snapshot().lastSeen,at(5,2));
});

test('guards stop to hear witnesses and direct sight interrupts listening',()=>{
 const g=new GuardAgent(createGuardController(),level,42,'A','A');
 try{g.setFreeMovement(true);g.step({seen:null,heard:null,visible:new Set(),evidence:[]},1,undefined,false,undefined,false,false,true);
 assert.equal(g.snapshot().activity,'Listening to civilian');const before=g.snapshot().position;g.advanceMotion(.4,new Set(),undefined);assert.deepEqual(g.snapshot().position,before);
 g.step({seen:at(4,2),seenPosition:{x:4.5,y:2.5},heard:null,visible:new Set([at(4,2)]),evidence:[]},2,undefined,false,undefined,false,false,true);assert.equal(g.snapshot().mode,'chase');assert.notEqual(g.snapshot().activity,'Listening to civilian');
 }finally{g.dispose();}
});

test('civilian long-range recognition uses the guard toggle and exposed threshold',()=>{
 const wide=new Grid(['...............','...............','...............','...............','...............']);
 const def={...definition,spawn:wide.cell(2,2),reportPost:wide.cell(1,2),safeCell:wide.cell(1,1),routine:[{cell:wide.cell(2,2),activity:'work' as const,duration:120,facing:{x:1,y:0}}]};
 const player=wide.cell(10,2),env=new Environment(wide,[{id:'light',name:'light',kind:'light',mounting:'ceiling',cell:player,radius:3}]);
 for(const longRange of [false,true]){
  const civ=new CivilianSystem(wide,[def]);civ.step(1,player,{x:10.5,y:2.5},false,[],false,[],env,()=>{},{longRange});
  assert.equal(civ.snapshot()[0].confirmed,longRange);
 }
});

test('decoys turn a civilian without investigation or escalating repeated distractions',()=>{
 const c=new CivilianAgent(grid,definition),env=environment(),start={...c.position};
 for(const tick of [1,12,23]){
  c.step({...empty,heard:at(3,1),heardKind:'decoy'},tick,env);
  assert.equal(c.snapshot().mode,'routine');
  assert.equal(c.snapshot().activity,'Looking toward a sound');
  assert.ok(c.facing.y<0);
  c.advance(.2,env);assert.deepEqual(c.position,start);
  for(let t=tick+1;t<tick+6;t++)c.step(empty,t,env);
 }
 c.step(empty,30,env);assert.equal(c.snapshot().activity,'Working at desk');
 assert.equal(c.snapshot().lastSeen,null);
});
test('visual confirmation takes priority over a distraction glance',()=>{
 const c=new CivilianAgent(grid,definition),env=environment();
 c.step({...empty,heard:at(3,1),heardKind:'decoy'},1,env);
 c.step({...empty,seen:at(5,2),exposed:true,heard:at(3,1),heardKind:'decoy'},2,env);
 assert.equal(c.snapshot().confirmed,true);assert.equal(c.snapshot().mode,'reacting');
});

test('office worker walks to a switch, restores linked lights, then resumes routine',()=>{
 const env=new Environment(grid,[{id:'light',name:'light',kind:'light',mounting:'ceiling',cell:at(5,2),radius:3},{id:'switch',name:'switch',kind:'switch',cell:at(6,2),lightIds:['light']}]);
 env.interact('switch',at(6,2));const c=new CivilianAgent(grid,{...definition,routine:[{...definition.routine[0],duration:120}]});
 const visited=new Set<number>();let restored=false;
 for(let t=1;t<80;t++){
  const result=c.step(empty,t,env);for(const e of result.effects)env.guardAction(e.id,e.from,c.definition.id,e.kind);
  for(let f=0;f<11;f++)c.advance(.04,env);
  visited.add(c.cell);if(!env.snapshot()[0].changed)restored=true;
 }
 assert.ok(restored);assert.ok(visited.has(at(5,2)));assert.equal(c.snapshot().mode,'routine');assert.equal(c.snapshot().activity,'Working at desk');assert.equal(c.cell,definition.spawn);
});
test('unseen outages are ignored and visual threats interrupt light maintenance',()=>{
 const env=new Environment(grid,[{id:'lamp',name:'lamp',kind:'light',mounting:'lamp',cell:at(6,2),radius:3}]);env.interact('lamp',at(6,2));
 const c=new CivilianAgent(grid,definition);
 c.step({...empty,visible:new Set()},1,env);assert.equal(c.snapshot().activity,'Working at desk');
 c.step({...empty,visible:new Set([at(6,2)])},2,env);assert.equal(c.snapshot().activity,'Going to turn lights on');
 const reaction=c.step({...empty,seen:at(5,2),exposed:true},3,env);assert.equal(c.snapshot().mode,'reacting');assert.equal(reaction.effects.length,0);
});
test('civilian abandons an outage task already restored by another actor',()=>{
 const env=new Environment(grid,[{id:'lamp',name:'lamp',kind:'light',mounting:'lamp',cell:at(6,2),radius:3}]);env.interact('lamp',at(6,2));
 const c=new CivilianAgent(grid,definition);c.step({...empty,visible:new Set([at(6,2)])},1,env);
 env.guardAction('lamp',at(6,2),'A','restore-light');
 const result=c.step(empty,2,env);assert.equal(c.snapshot().activity,'Working at desk');assert.equal(result.effects.length,0);
});

test('a configured witness yells once and keeps seeking help without an acknowledgement',()=>{
 const c=new CivilianAgent(grid,{...definition,yell:{range:8,recipientId:'A'}}),env=environment();
 const first=c.step({...empty,seen:at(5,2),exposed:true},1,env);
 assert.equal(first.warning?.recipientId,'A');
 assert.deepEqual(first.warning?.report.cells,[at(5,2)]);
 assert.equal(c.snapshot().activity,'! Yelling for help');
 assert.equal(c.step({...empty,seen:at(5,2),exposed:true},2,env).warning,undefined);
 for(let tick=3;tick<=6;tick++)c.step(empty,tick,env);
 assert.equal(c.snapshot().mode,'seeking-help');
});

test('the perception system delivers a yell only to the selected responder in earshot',()=>{
 const env=environment();
 const system=new CivilianSystem(grid,[{...definition,yell:{range:8,recipientId:'A'}}]);
 const guards=[{id:'A',cell:at(1,2),position:{x:1.5,y:2.5}},{id:'B',cell:at(2,2),position:{x:2.5,y:2.5}}];
 const reports=system.step(1,at(4,2),{x:4.5,y:2.5},false,[],true,guards,env,()=>{},{gradual:false});
 assert.equal(reports.length,1);
 assert.equal(reports[0].guardId,'A');
 assert.deepEqual(reports[0].report.cells,[at(4,2)]);
 assert.equal(system.step(2,at(4,2),{x:4.5,y:2.5},false,[],true,guards,env,()=>{},{gradual:false}).length,0);
});

test('a brave investigator can yell, cry, and retreat after personally seeing danger',()=>{
 const c=new CivilianAgent(grid,{...definition,responses:{onDisturbance:'investigate',onDanger:[{kind:'yell'},{kind:'cry',seconds:.5},{kind:'retreat'}]}}),env=environment();
 c.step({...empty,heard:at(5,2),heardKind:'decoy'},1,env);
 assert.equal(c.snapshot().activity,'Investigating disturbance');
 const sight=c.step({...empty,seen:at(5,2),exposed:true},2,env);
 assert.ok(sight.warning);
 c.step(empty,3,env);assert.equal(c.snapshot().activity,'Crying — frightened');
 c.step(empty,4,env);c.step(empty,5,env);
 assert.equal(c.snapshot().mode,'sheltering');
});

test('a yell brings a responder toward reported evidence and an audible reply releases the witness',()=>{
 const l={...level,spawn:at(5,2),fixtures:[{id:'light',name:'light',kind:'light' as const,cell:at(5,2),radius:6}],civilians:[{...definition,yell:{range:8,recipientId:'A'}}]};
 const game=new Game(createGuardController(),l);
 try{
  const first=game.step({gradualDetection:false,radioEnabled:false});
  assert.equal(first.guards[0].intrusionConfirmed,true);assert.notEqual(first.guards[0].mode,'patrol');
  const second=game.step({gradualDetection:false,radioEnabled:false});assert.equal(second.civilians![0].mode,'sheltering');
 }finally{game.dispose();}
});
