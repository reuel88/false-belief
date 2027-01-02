import {fixtureCells} from '../world/fixture-footprint.ts';
import { validateEntities } from '../world/validate-entities.ts';
import { validateCivilians } from '../civilians/civilian-types.ts';
import type { CivilianDefinition } from '../civilians/civilian-types.ts';
import type { Level, PatrolStopSettings } from '../world/level.ts';
import type { Vector } from '../world/grid.ts';
export type TimelineEdit = {
  entities?: {fixtures:NonNullable<Level['fixtures']>; guards:NonNullable<Level['guards']>; civilians:readonly CivilianDefinition[]};
  civilians?:CivilianDefinition[];
  player?:number; objective?:number; exit?:number;
  guards?:{id:string;cell?:number;facing?:Vector;patrol?:number[];patrolSettings?:(PatrolStopSettings|null)[]}[];
  fixtures?:{id:string;position:number}[];
};
/** Timeline edits are explicit author actions, never guard observations. */
export function validateTimelineEdit(value:unknown,level:Level):asserts value is TimelineEdit {
  const fail=(message:string):never=>{throw new Error(`Invalid timeline edit: ${message}`);};
  const obj=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:fail('expected an object');
  const keys=(o:Record<string,unknown>,allowed:string[])=>{if(Object.keys(o).some(k=>!allowed.includes(k)))fail('unknown field');};
  const cell=(v:unknown)=>{if(!Number.isInteger(v)||!level.grid.isWalkable(Number(v)))fail('choose a floor tile');};
  const facing=(v:unknown)=>{const f=obj(v);keys(f,['x','y']);if(typeof f.x!=='number'||typeof f.y!=='number'||!Number.isFinite(f.x)||!Number.isFinite(f.y)||Math.abs(Math.hypot(f.x,f.y)-1)>1e-8)fail('facing must be a unit vector');};
  const e=obj(value);keys(e,['player','objective','exit','guards','fixtures','civilians','entities']);
  if(e.entities!==undefined){
    if(e.fixtures!==undefined)fail('entity replacement cannot also relocate fixtures');
    const entities=obj(e.entities);keys(entities,['fixtures','guards','civilians']);
    validateEntities({...entities,schemaVersion:level.grid.boundaries.length?2:1,spawn:e.player??level.spawn,objective:e.objective??level.objective,exit:e.exit??level.exit},level.grid);
    level={...level,...entities as TimelineEdit['entities']};
  }
  for(const k of ['player','objective','exit'])if(e[k]!==undefined)cell(e[k]);
  if(e.guards!==undefined){
    if(!Array.isArray(e.guards)||e.guards.length>16)fail('invalid guards');
    const ids=new Set();
    for(const entry of e.guards as unknown[]){const g=obj(entry);keys(g,['id','cell','facing','patrol','patrolSettings']);
      if(!level.guards?.some(a=>a.id===g.id)||ids.has(g.id))fail('unknown or duplicate guard');ids.add(g.id);
      if(g.cell!==undefined)cell(g.cell);if(g.facing!==undefined)facing(g.facing);
      if(g.patrol!==undefined){if(!Array.isArray(g.patrol)||!g.patrol.length||g.patrol.length>100)fail('route needs 1–100 stops');(g.patrol as unknown[]).forEach(cell);}
      if(g.patrolSettings!==undefined){
        if(!Array.isArray(g.patrol)||!Array.isArray(g.patrolSettings)||g.patrolSettings.length!==g.patrol.length)fail('include the route with its stop settings');
        for(const entry of g.patrolSettings as unknown[]){if(entry===null)continue;const s=obj(entry);keys(s,['behavior','facing','waitTicks']);
          if(s.behavior!=='face'&&s.behavior!=='look-around')fail('unknown stop behavior');
          if(s.behavior==='face'||s.facing!==undefined)facing(s.facing);
          if(s.waitTicks!==undefined&&(!Number.isInteger(s.waitTicks)||Number(s.waitTicks)<1||Number(s.waitTicks)>600))fail('wait must be 1–600 ticks');
        }
      }
    }
  }
  if(e.civilians!==undefined){
    validateCivilians(e.civilians,level.grid);
    for(const c of e.civilians as CivilianDefinition[]){if(!level.civilians?.some(old=>old.id===c.id))fail('unknown civilian');const furniture=new Set(level.fixtures?.filter(f=>f.kind==='furniture').flatMap(f=>fixtureCells(f,level.grid.width)));if([c.spawn,c.safeCell,c.reportPost,...c.routine.map(r=>r.cell)].some(cell=>furniture.has(cell)))fail('civilian location overlaps furniture');}
  }
  if(e.fixtures!==undefined){
    if(!Array.isArray(e.fixtures)||e.fixtures.length>100)fail('invalid fixtures');const ids=new Set();
    for(const entry of e.fixtures as unknown[]){const f=obj(entry);keys(f,['id','position']);if(!level.fixtures?.some(a=>a.id===f.id)||ids.has(f.id))fail('unknown or duplicate fixture');ids.add(f.id);cell(f.position);}
  }
}
