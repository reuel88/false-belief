import {peopleFromLevel,compilePeople,validatePeople} from '../game/people/person-definition.ts';
import { floorAreaRows, type FloorArea } from './floor-area.ts';
import { validateEntities } from '../game/world/validate-entities.ts';
import { Environment } from '../game/world/environment.ts';
import type { Boundary } from '../game/world/edge-geometry.ts';
import { Grid } from '../game/world/grid.ts';
import type { Level } from '../game/world/level.ts';
import { EDGE_SANDBOX_LEVEL } from './sandbox-levels.ts';
import { AI } from '../game/config/ai-config.ts';

export type Scenario = {
  floorBaseRows?: string[]; floorAreas?: FloorArea[];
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
    rows:Array.from({length:grid.height},(_,y)=>Array.from({length:grid.width},(_,x)=>grid.voids.has(grid.cell(x,y))?' ':grid.walls.has(grid.cell(x,y))?'#':'.').join('')),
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
  let s=object(value);
  if(s.schemaVersion===3){
    validatePeople(s.people);
    const {people,...rest}=s;
    s={...rest,...compilePeople(people as import('../game/people/person-definition.ts').PersonDefinition[]),schemaVersion:2,boundaries:s.boundaries??[]};
  }
  requireValid(s.schemaVersion===1||s.schemaVersion===2,'Unsupported scenario version.');
  requireValid(s.schemaVersion===2||s.boundaries===undefined,'Boundary geometry requires scenario version 2.');
  if(s.schemaVersion===2)requireValid(Array.isArray(s.boundaries)&&s.boundaries.length<=2048,'Version 2 needs a boundary list (at most 2048).');
  requireValid(shortText(s.name),'Give the scenario a name (1–100 characters).');
  requireValid(Number.isInteger(s.seed) && Number(s.seed)>=0 && Number(s.seed)<=0xffffffff,'Seed must be an integer from 0 to 4294967295.');
  requireValid(Array.isArray(s.rows) && s.rows.length>=5 && s.rows.length<=24,'Use 5–24 map rows.');
  const rows=s.rows;
  requireValid(typeof rows[0]==='string' && rows[0].length>=5 && rows[0].length<=32,'Map width must be 5–32 tiles.');
  requireValid(rows.every(r=>typeof r==='string' && r.length===rows[0].length && /^[.# ]+$/.test(r)),'Map rows must have equal width and contain only floor (.), wall (#), and empty space ( ).');
  if(s.floorAreas!==undefined||s.floorBaseRows!==undefined){
    requireValid(Array.isArray(s.floorAreas)&&s.floorAreas.length<=768,'Invalid floor rectangles.');
    requireValid(Array.isArray(s.floorBaseRows)&&s.floorBaseRows.length===rows.length&&s.floorBaseRows.every(r=>typeof r==='string'&&r.length===rows[0].length&&/^[.# ]+$/.test(r)),'Invalid floor rectangle base.');
    const ids=new Set<string>();
    for(const value of s.floorAreas){
      const a=object(value);
      requireValid(shortText(a.id)&&!ids.has(String(a.id)),'Floor rectangles need unique IDs.');ids.add(String(a.id));
      requireValid([a.x,a.y,a.width,a.height].every(Number.isInteger)&&Number(a.x)>=0&&Number(a.y)>=0&&Number(a.width)>0&&Number(a.height)>0&&Number(a.x)+Number(a.width)<=rows[0].length&&Number(a.y)+Number(a.height)<=rows.length,'Floor rectangle is outside the canvas.');
    }
    requireValid(floorAreaRows(s.floorBaseRows as string[],s.floorAreas as FloorArea[]).every((row,i)=>row===rows[i]),'Floor rectangles must match the painted floor.');
  }
  const grid=new Grid(rows as string[],(s.boundaries??[]) as Boundary[]);
  const cell=(v:unknown,label:string) => requireValid(Number.isInteger(v) && grid.isWalkable(Number(v)),`${label} must be on a floor tile.`);
  cell(s.spawn,'Player');cell(s.exit,'Exit');cell(s.objective,'Data');
  requireValid(s.spawn!==s.objective,'Place the data away from the player spawn.');
  const distance=grid.distances(Number(s.spawn));
  requireValid(grid.walkable.every(c=>distance[c]>=0),'All floor tiles must be connected (doors may divide rooms).');
  validateEntities(s,grid);
  if(s.searchAreas!==undefined) {
    requireValid(Array.isArray(s.searchAreas) && s.searchAreas.length>0 && s.searchAreas.length<=32,'Use 1–32 search areas.');
    const covered=new Set<number>(), names=new Set<string>();
    for(const entry of s.searchAreas) {
      const a=object(entry);requireValid(a.lighting===undefined||['manual','occupied','always-on'].includes(String(a.lighting)),'Unknown room lighting policy.');requireValid(shortText(a.name) && !names.has(String(a.name)),'Search areas need unique names.');names.add(String(a.name));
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
    guardSpawn:first?.spawn??s.spawn,guardFacing:first?.facing??{x:1,y:0},patrol:first?.patrol??[],patrolSettings:first?.patrolSettings};
}

/** Version 3 is the public person-based format; versions 1/2 remain readable. */
export function serializeScenario(value:Scenario){
 const s=parseScenario(value);const {guards,civilians,...rest}=s;
 return {...rest,schemaVersion:3,boundaries:s.boundaries??[],people:peopleFromLevel({guards,civilians})};
}
