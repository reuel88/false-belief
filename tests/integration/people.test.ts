import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_SCENARIO,serializeScenario,parseScenario} from '../../src/scenarios/scenario.ts';
import {compilePeople,peopleFromLevel,type PersonDefinition} from '../../src/game/people/person-definition.ts';
import {createScenarioGame} from '../../src/scenarios/create-scenario-game.ts';
import {parseRecording,serializeRecording,type Recording} from '../../src/replay/recording.ts';
import {replayAt} from '../../src/replay/replay-session.ts';
import {framePatch} from '../../src/replay/timeline.ts';
import {draftPreview} from '../../src/editor/draft-preview.ts';
const base=()=>structuredClone(DEFAULT_SCENARIO);
test('version 3 uses one people list and preserves legacy patrol timing',()=>{
 const original=base(),wire=serializeScenario(original);
 assert.equal(wire.schemaVersion,3);assert.ok(!('guards' in wire));assert.ok(!('civilians' in wire));
 const loaded=parseScenario(JSON.parse(JSON.stringify(wire)));
 assert.deepEqual(loaded.guards.map(g=>g.patrolSettings),original.guards.map(g=>g.patrolSettings));
 assert.deepEqual(loaded.guards.map(g=>g.patrol),original.guards.map(g=>g.patrol));
 const a=createScenarioGame(original),b=createScenarioGame(loaded);
 try{for(let i=0;i<30;i++){const x=a.step({}),y=b.step({});assert.deepEqual(y.guards.map(g=>[g.guard,g.mode,g.target]),x.guards.map(g=>[g.guard,g.mode,g.target]));}}finally{a.dispose();b.dispose();}
});
test('a level with no pursuing people or no people runs and previews',()=>{
 for(const civilians of [base().civilians,[]]){
  const scenario={...base(),guards:[],civilians};parseScenario(scenario);
  const game=createScenarioGame(scenario);try{assert.equal(game.step({}).guards.length,0);assert.equal(draftPreview(scenario).state.guards.length,0);}finally{game.dispose();}
 }
});
test('resident appearance is independent from pursuit and routines retain activity labels',()=>{
 const source=peopleFromLevel(base())[0];
 const person:PersonDefinition={...source,appearance:'resident',routineStyle:'activities',patrolSettings:undefined,routine:[{cell:source.spawn,activity:'work',duration:10,facing:source.facing}],behaviours:{...source.behaviours,pursuit:true}};
 const scenario={...base(),...compilePeople([person])};
 const game=createScenarioGame(scenario);
 try{assert.equal(game.snapshot().people?.[0].appearance,'resident');const seen=new Set<string>();for(let i=0;i<8;i++)seen.add(game.step({}).guards[0].activity);assert.ok(seen.has('Working at desk'));}finally{game.dispose();}
 const loaded=peopleFromLevel(parseScenario(serializeScenario(scenario)))[0];assert.equal(loaded.appearance,'resident');assert.equal(loaded.routine[0].activity,'work');
});
test('person behaviours can change in a replay take and survive export/import',()=>{
 const source=base(),people=peopleFromLevel(source),first=people[0];
 const changed={...source,...compilePeople(people.map(p=>p.id===first.id?{...p,behaviours:{...p.behaviours,pursuit:false,yell:{range:8}}}:p))};
 const patch=framePatch(source,changed);assert.ok(patch.entities);
 const recording:Recording={schemaVersion:2,engineVersion:'1.4',scenario:source,inputs:[{},{}],edits:[{tick:0,patch,label:'Change response'}]};
 const loaded=parseRecording(JSON.parse(JSON.stringify(serializeRecording(recording))));
 const a=replayAt(recording,2),b=replayAt(loaded,2);
 assert.deepEqual(b.guards.map(g=>[g.id,g.guard,g.mode]),a.guards.map(g=>[g.id,g.guard,g.mode]));
 assert.ok(b.civilians?.some(c=>c.id===first.id));assert.ok(!b.guards.some(g=>g.id===first.id));
});
test('invalid person recipients and reaction sequences are rejected before runtime',()=>{
 const wire=serializeScenario(base());wire.people[0]={...wire.people[0],behaviours:{...wire.people[0].behaviours,yell:{range:8,recipientId:'missing'}}};
 assert.throws(()=>parseScenario(wire),/recipient/);
});

test('mansion example validates and both people follow room-to-room routines',async()=>{
 const {mansionExample}=await import('../../src/scenarios/mansion-example.ts');
 const scenario=mansionExample();parseScenario(scenario);const game=createScenarioGame(scenario,true);
 try{
  const activities=new Set<string>();
  for(let i=0;i<1800&&game.snapshot().status==='playing';i++){const state=game.step({freeMovement:true});for(const g of state.guards)activities.add(g.activity);for(const c of state.civilians??[])activities.add(c.activity);}
  assert.ok(activities.has('Working at desk'));assert.ok(activities.has('Watching TV'));assert.ok(activities.has('Switching lights off before leaving'));
 }finally{game.dispose();}
});
