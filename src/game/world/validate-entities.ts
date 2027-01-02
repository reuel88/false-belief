import {fixtureCells as occupiedFixtureCells,assertCarFootprints} from './fixture-footprint.ts';
import { validateCivilians } from '../civilians/civilian-types.ts';
import { PERSONALITIES } from '../ai/personality.ts';
import { Environment } from './environment.ts';
import type { Grid } from './grid.ts';
import type { Level } from './level.ts';
const requireValid: (condition: unknown, message: string) => asserts condition = (condition,message) => { if(!condition) throw new Error(message); };
const object = (value: unknown): Record<string,unknown> => {
  requireValid(value && typeof value === 'object' && !Array.isArray(value),'Expected an object.');
  return value as Record<string,unknown>;
};
const shortText = (value: unknown) => typeof value==='string' && value.trim().length>0 && value.length<=100;

export function validateEntities(s:Record<string,unknown>,grid:Grid,options:{allowDisconnected?:boolean}={}):void {
  const cell=(v:unknown,label:string)=>requireValid(Number.isInteger(v)&&grid.isWalkable(Number(v)),`${label} must be on a floor tile.`);
  requireValid(Array.isArray(s.guards) && s.guards.length>=0 && s.guards.length<=16,'Use at most 16 pursuing people.');
  const ids=new Set<string>(), spawns=new Set<number>();
  for(const entry of s.guards) {
    const g=object(entry);
    requireValid(typeof g.id==='string' && /^[A-Za-z0-9_-]{1,24}$/.test(g.id) && !ids.has(g.id),'Guards need unique IDs (letters, digits, - or _).');ids.add(g.id);
    requireValid(shortText(g.name),'Each guard needs a name.');cell(g.spawn,'Guard spawn');
    requireValid(g.spawn!==s.spawn && !spawns.has(Number(g.spawn)),'Player and guard spawns must be separate.');spawns.add(Number(g.spawn));
    const facing=object(g.facing);
    requireValid(typeof facing.x==='number' && typeof facing.y==='number' && Number.isFinite(facing.x) && Number.isFinite(facing.y) && Math.abs(Math.hypot(facing.x,facing.y)-1)<1e-8,'Guard facing must be a unit vector.');
    requireValid(Array.isArray(g.patrol) && g.patrol.length>0 && g.patrol.length<=100,'Each guard needs 1–100 patrol stops.');g.patrol.forEach(c=>cell(c,'Patrol stop'));
    if(g.patrolSettings!==undefined) {
      requireValid(Array.isArray(g.patrolSettings) && g.patrolSettings.length===g.patrol.length,'Patrol settings must match the route length.');
      for(const value of g.patrolSettings) {
        if(value===null)continue;
        const stop=object(value);
        requireValid(stop.behavior==='look-around' || stop.behavior==='face','Unknown patrol stop behavior.');
        if(stop.waitTicks!==undefined)requireValid(Number.isInteger(stop.waitTicks) && Number(stop.waitTicks)>=1 && Number(stop.waitTicks)<=600,'Routine waits must be 1–600 ticks.');
        if(stop.behavior==='face' || stop.facing!==undefined) {
          const direction=object(stop.facing);
          requireValid(typeof direction.x==='number' && typeof direction.y==='number' && Number.isFinite(direction.x) && Number.isFinite(direction.y) && Math.abs(Math.hypot(direction.x,direction.y)-1)<1e-8,'Patrol facing must be a unit vector.');
        }
      }
    }
    requireValid(g.personality===undefined || (typeof g.personality==='string' && Object.hasOwn(PERSONALITIES,g.personality)),'Unknown personality.');
    if(g.reportReliability!==undefined) requireValid(typeof g.reportReliability==='number' && g.reportReliability>=0 && g.reportReliability<=1,'Report reliability must be 0–1.');
    if(g.trust!==undefined) requireValid(Object.values(object(g.trust)).every(v=>typeof v==='number' && v>=0 && v<=1),'Trust weights must be 0–1.');
  }
  requireValid(Array.isArray(s.fixtures) && s.fixtures.length<=100,'Use at most 100 fixtures.');
  const fixtureIds=new Set<string>(), fixtureCells=new Set<number>();
  for(const entry of s.fixtures) {
    const f=object(entry);requireValid(f.edgeId===undefined||(s.schemaVersion===2&&f.kind==='door'&&typeof f.edgeId==='string'),'Invalid boundary door.');cell(f.cell,'Fixture');
    requireValid(shortText(f.id) && !fixtureIds.has(String(f.id)) && shortText(f.name),'Fixtures need unique IDs and names.');fixtureIds.add(String(f.id));
    requireValid(!fixtureCells.has(Number(f.cell)),'Place fixtures on separate tiles.');fixtureCells.add(Number(f.cell));
    requireValid(['door','light','case','switch','furniture'].includes(String(f.kind)),'Unknown fixture type.');
    if(f.kind==='furniture')requireValid(['none','low','tall'].includes(String(f.cover))&&['chair','counter','desk','cabinet','car'].includes(String(f.style)),'Invalid furniture.');
    if(f.kind==='furniture')requireValid(f.rotation===undefined||[0,90,180,270].includes(Number(f.rotation))&&typeof f.rotation==='number','Furniture rotation must be 0, 90, 180 or 270 degrees.');
    if(f.kind==='light')requireValid(f.mounting===undefined||['ceiling','lamp'].includes(String(f.mounting)),'Unknown light mounting.');
    if(f.kind==='light')requireValid(Number.isInteger(f.radius) && Number(f.radius)>=1 && Number(f.radius)<=15,'Light radius must be 1–15.');
    if(f.kind==='case'){cell(f.movedCell,'Moved case');requireValid(f.movedCell!==f.cell,'A case needs a different moved position.');}
  }
  const furniture=new Set((s.fixtures as NonNullable<Level['fixtures']>).filter(f=>f.kind==='furniture').flatMap(f=>occupiedFixtureCells(f,grid.width)));
  assertCarFootprints(grid,s.fixtures as NonNullable<Level['fixtures']>,new Set([Number(s.spawn),Number(s.exit),Number(s.objective),...(s.guards as NonNullable<Level['guards']>).flatMap(g=>[g.spawn,...g.patrol])]));
  if(furniture.size){
    requireValid(![s.spawn,s.exit,s.objective,...(s.guards as NonNullable<Level['guards']>).flatMap(g=>[g.spawn,...g.patrol])].some(c=>furniture.has(Number(c))),'Furniture must not overlap actors, objectives or patrol stops.');
    const reachable=options.allowDisconnected?undefined:grid.distances(Number(s.spawn),furniture);
    requireValid(!reachable||grid.walkable.every(c=>furniture.has(c)||reachable[c]>=0),'Furniture must leave the floor connected.');
  }
  for(const g of s.guards as NonNullable<Level['guards']>)if(g.routine)validateCivilians([{id:g.id,name:g.name,spawn:g.spawn,facing:g.facing,role:'office-worker',routine:g.routine,reportPost:g.spawn,safeCell:g.spawn}],grid);
  validateCivilians(s.civilians,grid,new Set([Number(s.spawn),...(s.guards as NonNullable<Level['guards']>).map(g=>g.spawn)]));
  for(const c of (s.civilians??[]) as NonNullable<Level['civilians']>)if([c.spawn,c.safeCell,c.reportPost,...c.routine.map(r=>r.cell)].some(cell=>furniture.has(cell)))throw new Error('Civilian locations cannot overlap furniture.');
  const people=[...(s.guards as NonNullable<Level['guards']>),...((s.civilians??[]) as NonNullable<Level['civilians']>)];
  requireValid(people.length<=16&&new Set(people.map(p=>p.id)).size===people.length,'Use at most 16 people with unique IDs.');
  const controlled=new Set<string>();
  for(const f of s.fixtures)if(f.kind==='switch'){
    requireValid(Array.isArray(f.lightIds)&&new Set(f.lightIds).size===f.lightIds.length,'Switch links must be a unique list of lights.');
    for(const id of f.lightIds){requireValid(s.fixtures.some(l=>l.kind==='light'&&l.id===id)&&!controlled.has(id),'Each linked light needs to exist and have only one switch.');controlled.add(id);}
  }
  new Environment(grid,s.fixtures as NonNullable<Level['fixtures']>);
}
