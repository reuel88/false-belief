import {validateYell} from './behaviours/yell-behaviour.ts';
import {validateResponses} from './behaviours/reaction-sequence.ts';
import type {Level,PatrolStopSettings} from '../world/level.ts';
import type {RoutineStop,CivilianDefinition} from '../civilians/civilian-types.ts';
import type {Vector} from '../world/grid.ts';
import type {YellSettings} from './behaviours/yell-behaviour.ts';
import type {ResponseSettings} from './behaviours/reaction-sequence.ts';
import {RULES} from '../config/game-config.ts';

/** Authored identity and behaviour configuration. Occupation is presentation, not a type. */
export type PersonDefinition=Readonly<{
 id:string;name:string;spawn:number;facing:Vector;
 appearance:'uniform'|'worker'|'resident';
 routine:readonly RoutineStop[];routineStyle?:'patrol'|'activities';personality?:import('../ai/personality.ts').PersonalityId;
 behaviours:Readonly<{pursuit:boolean;reportTo?:string;responses?:ResponseSettings;yell?:YellSettings;reportPost:number;safeCell:number}>;
 /** Preserve precise legacy patrol timing and inference settings through migration. */
 patrolSettings?:readonly (PatrolStopSettings|null)[];
 trust?:Readonly<Record<string,number>>;reportReliability?:number;
}>;
export function peopleFromLevel(level:Pick<Level,'guards'|'civilians'>):PersonDefinition[]{
 return [
  ...(level.guards??[]).map(g=>({id:g.id,name:g.name,spawn:g.spawn,facing:g.facing,appearance:g.appearance??'uniform' as const,
   routineStyle:g.routine?'activities' as const:'patrol' as const,personality:g.personality,routine:g.patrol.map((cell,i)=>({cell,activity:g.routine?.[i]?.activity??'wait' as const,duration:g.routine?.[i]?.duration??(g.patrolSettings?.[i]?.waitTicks??5)*RULES.tickMs/1000,facing:g.patrolSettings?.[i]?.facing??g.routine?.[i]?.facing??g.facing})),
   behaviours:{...g.personSettings,pursuit:true,yell:g.yell,reportPost:g.personSettings?.reportPost??g.spawn,safeCell:g.personSettings?.safeCell??g.spawn},patrolSettings:g.patrolSettings,trust:g.trust,reportReliability:g.reportReliability})),
  ...(level.civilians??[]).map(c=>({id:c.id,name:c.name,spawn:c.spawn,facing:c.facing,appearance:c.appearance??(c.role==='janitor'?'worker' as const:'resident' as const),routine:c.routine,
   behaviours:{pursuit:false,reportTo:c.reportTo??c.yell?.recipientId,responses:c.responses,yell:c.yell,reportPost:c.reportPost,safeCell:c.safeCell}}))
 ];
}
export function compilePeople(people:readonly PersonDefinition[]):{guards:NonNullable<Level['guards']>[number][];civilians:CivilianDefinition[]}{
 const guards:NonNullable<Level['guards']>[number][]=[],civilians:CivilianDefinition[]=[];
 for(const p of people){
  if(p.behaviours.pursuit)guards.push({personSettings:p.behaviours,appearance:p.appearance,yell:p.behaviours.yell,id:p.id,name:p.name,spawn:p.spawn,facing:p.facing,patrol:p.routine.map(s=>s.cell),routine:p.routineStyle==='patrol'?undefined:p.routine,personality:p.personality,
   patrolSettings:p.routineStyle==='patrol'?p.patrolSettings:p.patrolSettings??p.routine.map(s=>({behavior:'face',facing:s.facing,waitTicks:Math.max(1,Math.round(s.duration*1000/RULES.tickMs))})),trust:p.trust,reportReliability:p.reportReliability});
  else civilians.push({appearance:p.appearance,id:p.id,name:p.name,spawn:p.spawn,facing:p.facing,role:p.appearance==='worker'?'janitor':'office-worker',routine:p.routine,
   reportTo:p.behaviours.reportTo,reportPost:p.behaviours.reportPost,safeCell:p.behaviours.safeCell,responses:p.behaviours.responses,yell:p.behaviours.yell});
 }
 return {guards,civilians};
}
export function validatePeople(value:unknown):asserts value is readonly PersonDefinition[]{
 if(!Array.isArray(value)||value.length>16)throw new Error('Use at most 16 people.');
 const ids=new Set<string>();
 for(const p of value){
  if(!p||typeof p.id!=='string'||!(/^[A-Za-z0-9_-]{1,24}$/).test(p.id)||ids.has(p.id))throw new Error('People need unique IDs.');ids.add(p.id);
  if(!['uniform','worker','resident'].includes(p.appearance)||!p.behaviours||typeof p.behaviours.pursuit!=='boolean')throw new Error('Invalid person appearance or behaviours.');
  if(!Array.isArray(p.routine)||!p.routine.length||p.routine.length>100)throw new Error('A person needs 1–100 routine stops.');
  validateYell(p.behaviours.yell);validateResponses(p.behaviours.responses);
  if(p.routineStyle!==undefined&&!['patrol','activities'].includes(p.routineStyle))throw new Error('Unknown routine style.');
  for(const s of p.routine)if(!s||!['clean','work','snack','wait','watch-tv','drink'].includes(s.activity)||!Number.isFinite(s.duration)||s.duration<=0||s.duration>120)throw new Error('Invalid routine activity or duration.');
 }
 for(const p of value)if((p.behaviours.reportTo&&!ids.has(p.behaviours.reportTo))||(p.behaviours.yell?.recipientId&&!ids.has(p.behaviours.yell.recipientId)))throw new Error(`Unknown report recipient for ${p.name}.`);
}
