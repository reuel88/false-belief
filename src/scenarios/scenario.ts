import { validateCivilians } from '../game/civilians/civilian-types.ts';
import { Environment } from '../game/world/environment.ts';
import type { Boundary } from '../game/world/edge-geometry.ts';
import { Grid } from '../game/world/grid.ts';
import type { Level } from '../game/world/level.ts';
import { EDGE_SANDBOX_LEVEL } from './sandbox-levels.ts';
import { PERSONALITIES } from '../game/ai/personality.ts';
import { AI } from '../game/config/ai-config.ts';

export type Scenario = {
  schemaVersion: 1 | 2; boundaries?: Boundary[]; name: string; seed: number; rows: string[];
  spawn: number; exit: number; objective: number;
  guards: NonNullable<Level['guards']>[number][];
  fixtures: NonNullable<Level['fixtures']>[number][];
  civilians?: Level['civilians'];
  searchAreas?: Level['searchAreas'];
};
export function scenarioFromLevel(level: Level, name = 'Stealth laboratory', seed: number = AI.seed): Scenario {
  const { grid } = level;

  return structuredClone({schemaVersion:grid.boundaries.length?2:1, ...(grid.boundaries.length?{boundaries:[...grid.boundaries]}:{}), name, seed,
    rows:Array.from({length:grid.height},(_,y)=>Array.from({length:grid.width},(_,x)=>grid.walls.has(grid.cell(x,y))?'#':'.').join('')),
    spawn:level.spawn,exit:level.exit,objective:level.objective,
    guards:[...(level.guards ?? [{id:'A',name:'Guard A',spawn:level.guardSpawn,facing:level.guardFacing,patrol:level.patrol,patrolSettings:level.patrolSettings,personality:'balanced'}])],
    fixtures:[...(level.fixtures ?? [])],...(level.civilians?{civilians:level.civilians}:{}),searchAreas:level.searchAreas});
}
export const DEFAULT_SCENARIO = scenarioFromLevel(EDGE_SANDBOX_LEVEL);
const requireValid: (condition: unknown, message: string) => asserts condition = (condition,message) => { if(!condition) throw new Error(message); };
const object = (value: unknown): Record<string,unknown> => {
  requireValid(value && typeof value === 'object' && !Array.isArray(value),'Expected an object.');
  return value as Record<string,unknown>;
};
const shortText = (value: unknown) => typeof value==='string' && value.trim().length>0 && value.length<=100;

/** Validate imported data before constructing a grid, actor, or editable scenario. */
export function parseScenario(value: unknown): Scenario {
  const s=object(value);
  requireValid(s.schemaVersion===1||s.schemaVersion===2,'Unsupported scenario version.');
  requireValid(s.schemaVersion===2||s.boundaries===undefined,'Boundary geometry requires scenario version 2.');
  if(s.schemaVersion===2)requireValid(Array.isArray(s.boundaries)&&s.boundaries.length<=2048,'Version 2 needs a boundary list (at most 2048).');
  requireValid(shortText(s.name),'Give the scenario a name (1–100 characters).');
  requireValid(Number.isInteger(s.seed) && Number(s.seed)>=0 && Number(s.seed)<=0xffffffff,'Seed must be an integer from 0 to 4294967295.');
  requireValid(Array.isArray(s.rows) && s.rows.length>=5 && s.rows.length<=24,'Use 5–24 map rows.');
  const rows=s.rows;
  requireValid(typeof rows[0]==='string' && rows[0].length>=5 && rows[0].length<=32,'Map width must be 5–32 tiles.');
  requireValid(rows.every(r=>typeof r==='string' && r.length===rows[0].length && /^[.#]+$/.test(r)),'Map rows must have equal width and contain only . and #.');
  const grid=new Grid(rows as string[],(s.boundaries??[]) as Boundary[]);
  const cell=(v:unknown,label:string) => requireValid(Number.isInteger(v) && grid.isWalkable(Number(v)),`${label} must be on a floor tile.`);
  cell(s.spawn,'Player');cell(s.exit,'Exit');cell(s.objective,'Data');
  requireValid(s.spawn!==s.objective,'Place the data away from the player spawn.');
  const distance=grid.distances(Number(s.spawn));
  requireValid(grid.walkable.every(c=>distance[c]>=0),'All floor tiles must be connected (doors may divide rooms).');
  requireValid(Array.isArray(s.guards) && s.guards.length>=1 && s.guards.length<=4,'Use 1–4 guards.');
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
        if(stop.waitTicks!==undefined)requireValid(Number.isInteger(stop.waitTicks) && Number(stop.waitTicks)>=1 && Number(stop.waitTicks)<=136,'Patrol waits must be 1–136 ticks (up to 30 seconds).');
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
    if(f.kind==='furniture')requireValid(['none','low','tall'].includes(String(f.cover))&&['chair','counter','desk','cabinet'].includes(String(f.style)),'Invalid furniture.');
    if(f.kind==='light')requireValid(f.mounting===undefined||['ceiling','lamp'].includes(String(f.mounting)),'Unknown light mounting.');
    if(f.kind==='light')requireValid(Number.isInteger(f.radius) && Number(f.radius)>=1 && Number(f.radius)<=15,'Light radius must be 1–15.');
    if(f.kind==='case'){cell(f.movedCell,'Moved case');requireValid(f.movedCell!==f.cell,'A case needs a different moved position.');}
  }
  const furniture=new Set((s.fixtures as Scenario['fixtures']).filter(f=>f.kind==='furniture').map(f=>f.cell));
  if(furniture.size){
    requireValid(![s.spawn,s.exit,s.objective,...(s.guards as Scenario['guards']).flatMap(g=>[g.spawn,...g.patrol])].some(c=>furniture.has(Number(c))),'Furniture must not overlap actors, objectives or patrol stops.');
    const reachable=grid.distances(Number(s.spawn),furniture);
    requireValid(grid.walkable.every(c=>furniture.has(c)||reachable[c]>=0),'Furniture must leave the floor connected.');
  }
  validateCivilians(s.civilians,grid,new Set([Number(s.spawn),...(s.guards as Scenario['guards']).map(g=>g.spawn)]));
  for(const c of (s.civilians??[]) as NonNullable<Level['civilians']>)if([c.spawn,c.safeCell,c.reportPost,...c.routine.map(r=>r.cell)].some(cell=>furniture.has(cell)))throw new Error('Civilian locations cannot overlap furniture.');
  const controlled=new Set<string>();
  for(const f of s.fixtures)if(f.kind==='switch'){
    requireValid(Array.isArray(f.lightIds)&&new Set(f.lightIds).size===f.lightIds.length,'Switch links must be a unique list of lights.');
    for(const id of f.lightIds){requireValid(s.fixtures.some(l=>l.kind==='light'&&l.id===id)&&!controlled.has(id),'Each linked light needs to exist and have only one switch.');controlled.add(id);}
  }
  if(s.searchAreas!==undefined) {
    requireValid(Array.isArray(s.searchAreas) && s.searchAreas.length>0 && s.searchAreas.length<=32,'Use 1–32 search areas.');
    const covered=new Set<number>(), names=new Set<string>();
    for(const entry of s.searchAreas) {
      const a=object(entry);requireValid(shortText(a.name) && !names.has(String(a.name)),'Search areas need unique names.');names.add(String(a.name));
      requireValid(Array.isArray(a.cells) && a.cells.length>0,'Search areas need floor tiles.');
      for(const c of a.cells){cell(c,'Search area');requireValid(!covered.has(Number(c)),'Search areas cannot overlap.');covered.add(Number(c));}
      for(const key of ['entrances','viewpoints'])if(a[key]!==undefined){requireValid(Array.isArray(a[key]),`Invalid ${key}.`);(a[key] as unknown[]).forEach(c=>cell(c,key));}
    }
    requireValid(covered.size===grid.walkable.length,'Search areas must cover every floor tile.');
  }
  new Environment(grid,s.fixtures as unknown as NonNullable<Level['fixtures']>);
  return structuredClone(s) as unknown as Scenario;
}
export function levelFromScenario(value: Scenario): Level {
  const s=parseScenario(value), first=s.guards[0];
  return {grid:new Grid(s.rows,s.boundaries),spawn:s.spawn,exit:s.exit,objective:s.objective,guards:s.guards,civilians:s.civilians,fixtures:s.fixtures,searchAreas:s.searchAreas,
    guardSpawn:first.spawn,guardFacing:first.facing,patrol:first.patrol,patrolSettings:first.patrolSettings};
}
