import type { Snapshot } from '../game/simulation/snapshot.ts';
import type { Level } from '../game/world/level.ts';
import type { TimelineEdit } from '../game/simulation/timeline-edit.ts';
import type { Scenario } from '../scenarios/scenario.ts';
import type { Recording } from './recording.ts';
import { recordingLimit, parseRecording } from './recording.ts';

/** Project physical positions into the existing inspector, without replacing simulation memory. */
export function frameScenario(source:Scenario,level:Level,state:Snapshot):Scenario {
  return {...structuredClone(source),spawn:state.player,objective:level.objective,exit:level.exit,
    civilians:level.civilians?.map(c=>{const actor=state.civilians?.find(a=>a.id===c.id);return actor?{...c,spawn:actor.cell,facing:actor.facing}:c;}),
    guards:source.guards.map(g=>{const agent=state.guards.find(a=>a.id===g.id)!,definition=level.guards!.find(a=>a.id===g.id)!;return {...g,spawn:agent.guard,facing:agent.facing,patrol:[...agent.patrol],patrolSettings:definition.patrolSettings};}),
    fixtures:state.fixtures.map(f=>({...f,cell:f.position,...(f.kind==='case'?{movedCell:f.changed?f.cell:f.movedCell}:{})}))};
}
export function framePatch(before:Scenario,after:Scenario):TimelineEdit {
  const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
  if(!same(before.boundaries,after.boundaries)||!same(before.rows,after.rows)||before.seed!==after.seed||!same(before.guards.map(g=>g.id),after.guards.map(g=>g.id))||!same(before.fixtures.map(f=>[f.id,f.kind]),after.fixtures.map(f=>[f.id,f.kind])))throw new Error('Edit terrain and object counts in the base layout.');
  if(!same((before.civilians??[]).map(c=>c.id),(after.civilians??[]).map(c=>c.id)))throw new Error('Add or remove civilians in Base layout.');
  const patch:TimelineEdit={};
  const civilians=(after.civilians??[]).filter((c,i)=>!same(c,before.civilians?.[i]));if(civilians.length)patch.civilians=civilians;
  if(before.spawn!==after.spawn)patch.player=after.spawn;
  if(before.exit!==after.exit)patch.exit=after.exit;
  if(before.objective!==after.objective)patch.objective=after.objective;
  const guards:NonNullable<TimelineEdit['guards']>=[];
  after.guards.forEach((g,i)=>{const old=before.guards[i],e:NonNullable<TimelineEdit['guards']>[number]={id:g.id};
    if(old.spawn!==g.spawn)e.cell=g.spawn;
    if(!same(old.facing,g.facing))e.facing=g.facing;
    if(!same(old.patrol,g.patrol)||!same(old.patrolSettings,g.patrolSettings)){e.patrol=[...g.patrol];e.patrolSettings=g.patrol.map((_,j)=>g.patrolSettings?.[j]??null);}
    if(Object.keys(e).length>1)guards.push(e);
  });
  if(guards.length)patch.guards=guards;
  const fixtures=after.fixtures.filter((f,i)=>f.cell!==before.fixtures[i].cell).map(f=>({id:f.id,position:f.cell}));
  if(fixtures.length)patch.fixtures=fixtures;
  return patch;
}
export function forkRecording(source:Recording,tick:number,patch:TimelineEdit,label:string):Recording {
  if(!Number.isInteger(tick)||tick<0||tick>source.inputs.length)throw new Error('Invalid edit time.');
  return parseRecording({...structuredClone(source),engineVersion:source.engineVersion==='1.3'?'1.3':'1.1',edits:[...(source.edits??[]).filter(e=>e.tick<=tick),{tick,patch,label}]});
}
/** Extend time with waiting, preserving experiment settings but never repeating actions. */
export function extendRecording(source:Recording):Recording {
  if(source.inputs.length>=recordingLimit(source))throw new Error('This take has reached its frame limit.');
  const {move:_move,decoy:_decoy,interact:_interact,...settings}=source.inputs.at(-1)??{};
  return {...source,inputs:[...source.inputs,settings]};
}
