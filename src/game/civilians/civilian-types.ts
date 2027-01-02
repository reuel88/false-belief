import {validateResponses, type ResponseSettings} from '../people/behaviours/reaction-sequence.ts';
import {validateYell, type YellSettings} from '../people/behaviours/yell-behaviour.ts';
import type { DetectionSnapshot } from '../ai/visual-detection.ts';
import type { Cell, Grid, Vector } from '../world/grid.ts';
export type CivilianRole = 'janitor' | 'office-worker';
export type RoutineActivity = 'clean' | 'work' | 'snack' | 'wait' | 'watch-tv' | 'drink';
export type RoutineStop = Readonly<{cell:Cell;activity:RoutineActivity;duration:number;facing:Vector}>;
export type CivilianDefinition = Readonly<{appearance?:'uniform'|'worker'|'resident';reportTo?:string;responses?:ResponseSettings;yell?:YellSettings;id:string;name:string;role:CivilianRole;spawn:Cell;facing:Vector;routine:readonly RoutineStop[];reportPost:Cell;safeCell:Cell}>;
export type CivilianMode = 'routine' | 'checking' | 'reacting' | 'seeking-help' | 'reporting' | 'sheltering';
export type CivilianSnapshot = Readonly<{appearance?:'uniform'|'worker'|'resident';id:string;name:string;role:CivilianRole;cell:Cell;position:Vector;facing:Vector;expression?:'cry';mode:CivilianMode;activity:string;routineIndex:number;target:Cell;detection?:DetectionSnapshot;listenerId?:string;confirmed:boolean;lastSeen:Cell|null}>;
export function validateCivilians(value:unknown,grid:Grid,occupied:ReadonlySet<Cell>=new Set()):asserts value is readonly CivilianDefinition[] {
 if(value===undefined)return;
 if(!Array.isArray(value)||value.length>12)throw new Error('Use at most 12 civilians.');
 const ids=new Set<string>(),spawns=new Set(occupied);
 const cell=(v:unknown)=>{if(!Number.isInteger(v)||!grid.isWalkable(Number(v)))throw new Error('Civilian locations must be floor tiles.');};
 const facing=(v:any)=>{if(!v||typeof v.x!=='number'||typeof v.y!=='number'||!Number.isFinite(v.x)||!Number.isFinite(v.y)||Math.abs(Math.hypot(v.x,v.y)-1)>1e-8)throw new Error('Civilian facing must be a unit vector.');};
 for(const c of value){
  validateYell(c?.yell);validateResponses(c?.responses);
  if(!c||typeof c!=='object'||typeof c.id!=='string'||!/^[A-Za-z0-9_-]{1,24}$/.test(c.id)||ids.has(c.id))throw new Error('People need unique IDs.');ids.add(c.id);
  if(typeof c.name!=='string'||!c.name.trim()||c.name.length>100||!['janitor','office-worker'].includes(c.role))throw new Error('Invalid civilian name or job.');
  cell(c.spawn);cell(c.reportPost);cell(c.safeCell);facing(c.facing);
  if(spawns.has(c.spawn))throw new Error('Civilian spawns must be separate from other actors.');spawns.add(c.spawn);
  if(!Array.isArray(c.routine)||c.routine.length<1||c.routine.length>32)throw new Error('Civilian routines need 1–32 stops.');
  for(const stop of c.routine){if(!stop||!['clean','work','snack','wait','watch-tv','drink'].includes(stop.activity)||!Number.isFinite(stop.duration)||stop.duration<=0||stop.duration>120)throw new Error('Routine activities need a duration of 1–120 seconds.');cell(stop.cell);facing(stop.facing);}
 }
}
