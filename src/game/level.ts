import type { PersonalityId } from './personality.ts';
import type { Fixture } from './environment.ts';
import type { SearchArea } from './roomSearch.ts';
import { Grid } from './grid.ts';
import type { Cell, Vector } from './grid.ts';

export type PatrolStopSettings = Readonly<{ behavior: 'look-around' | 'face'; facing?: Vector; waitTicks?: number }>;

export type Level = Readonly<{
  fixtures?: readonly Fixture[];
  guards?: readonly Readonly<{ id: string; name: string; spawn: Cell; facing: Vector; patrol: readonly Cell[]; patrolSettings?: readonly (PatrolStopSettings | null)[]; trust?: Readonly<Record<string, number>>; reportReliability?: number; personality?: PersonalityId }>[];
  grid: Grid;
  searchAreas?: readonly SearchArea[];
  spawn: Cell;
  exit: Cell;
  objective: Cell;
  guardSpawn: Cell;
  guardFacing: Vector;
  patrol: readonly Cell[]; patrolSettings?: readonly (PatrolStopSettings | null)[];
}>;

// 23 x 15. Wall segments are data, not part of the AI.
const width = 23, height = 15;
const rows = Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) =>
  x === 0 || y === 0 || x === width - 1 || y === height - 1 ? '#' : '.'));
for (let y = 1; y <= 8; y++) if (y !== 3 && y !== 7) rows[y][7] = '#';
for (let y = 1; y <= 13; y++) if (y !== 4 && y !== 10) rows[y][15] = '#';
for (let x = 8; x <= 14; x++) if (x !== 11) rows[6][x] = '#';
for (let x = 1; x <= 7; x++) if (x !== 3 && x !== 6) rows[9][x] = '#';
for (let x = 16; x <= 21; x++) if (x !== 19) rows[11][x] = '#';
for (let y = 10; y <= 13; y++) if (y !== 12) rows[y][10] = '#';

const grid = new Grid(rows.map(row => row.join('')));
const at = (x: number, y: number) => grid.cell(x, y);

export const LEVEL: Level = {
  grid,
  searchAreas: [
    { name: 'West rooms', entrances: [at(7,3),at(7,7),at(3,9),at(6,9)], viewpoints: [at(4,3),at(4,7)], cells: grid.walkable.filter(c => { const p=grid.point(c); return p.x<=7 && p.y<=9; }) },
    { name: 'Extraction room', entrances: [at(3,10),at(6,10),at(10,12)], viewpoints: [at(3,12),at(8,12)], cells: grid.walkable.filter(c => { const p=grid.point(c); return p.x<=10 && p.y>9; }) },
    { name: 'Central office', entrances: [at(8,3),at(11,6),at(15,4)], viewpoints: [at(10,3),at(13,4)], cells: grid.walkable.filter(c => { const p=grid.point(c); return p.x>7 && p.x<=15 && p.y<=6; }) },
    { name: 'Central corridor', entrances: [at(8,7),at(11,7),at(15,10),at(11,12)], viewpoints: [at(11,8),at(13,12)], cells: grid.walkable.filter(c => { const p=grid.point(c); return p.x>7 && p.x<=15 && p.y>6 && (p.x>10 || p.y<=9); }) },
    { name: 'Data room', entrances: [at(16,4),at(16,10),at(19,11)], viewpoints: [at(19,3),at(19,8)], cells: grid.walkable.filter(c => { const p=grid.point(c); return p.x>15 && p.y<=11; }) },
    { name: 'East storage', entrances: [at(19,12)], viewpoints: [at(17,13),at(21,13)], cells: grid.walkable.filter(c => { const p=grid.point(c); return p.x>15 && p.y>11; }) },
  ],
  spawn: at(2, 13),
  exit: at(2, 13),
  objective: at(20, 2),
  guardSpawn: at(11, 3),
  guardFacing: { x: 1, y: 0 },
  patrol: [at(13, 3), at(13, 8), at(19, 8), at(19, 3), at(20, 2), at(19, 4), at(10, 3), at(4, 3), at(4, 7), at(11, 8), at(11, 3)],
};

export const RULES = {
  tickMs: 220,
  aimTimeScale: 0.25,
  visionRange: 6,
  footstepRange: 3,
  sneakRange: 1,
  decoyRange: 9,
  throwRange: 6,
  initialDecoys: 3,
  calmPatrolMoveEvery: 4,
  patrolMoveEvery: 2,
  evidenceTimeout: 32,
  retargetEvery: 6,
} as const;

/** v0.3 mission; LEVEL remains the original single-guard scenario for regression testing. */
export const MULTI_GUARD_LEVEL: Level = {
  ...LEVEL,
  fixtures: [
    {id:'west-light',name:'west lamp',kind:'light',cell:at(3,13),radius:3},
    {id:'office-light',name:'office lamp',kind:'light',cell:at(12,4),radius:3},
    {id:'data-light',name:'data-room lamp',kind:'light',cell:at(19,7),radius:3},
    {id:'west-case',name:'west supply case',kind:'case',cell:at(5,7),movedCell:at(5,8)},
    {id:'office-case',name:'office supply case',kind:'case',cell:at(13,3),movedCell:at(14,3)},
  ],
  guards: [
    { id: 'A', name: 'A · Roaming patrol', spawn: LEVEL.guardSpawn, facing: LEVEL.guardFacing, patrol: LEVEL.patrol },
    { id: 'B', name: 'B · East patrol', spawn: at(19,13), facing: {x:1,y:0}, patrol: [at(21,13),at(19,12),at(19,8),at(17,4),at(20,2),at(19,8),at(19,13)] },
  ],
};


/** Current interactive mission; earlier fixtures remain available for isolated regressions. */
export const INTERACTIVE_LEVEL: Level = {
  ...MULTI_GUARD_LEVEL,
  fixtures: [...(MULTI_GUARD_LEVEL.fixtures ?? []),
    {id:'west-door',name:'west office door',kind:'door',cell:at(7,7)},
    {id:'office-door',name:'central office door',kind:'door',cell:at(11,6)},
    {id:'data-door',name:'data-room door',kind:'door',cell:at(15,4)},
    {id:'storage-door',name:'storage door',kind:'door',cell:at(19,11)},
  ],
};


/** v0.6 default: same world, distinct decision policies for each guard. */
export const PERSONALITY_LEVEL: Level = {
  ...INTERACTIVE_LEVEL,
  guards: INTERACTIVE_LEVEL.guards!.map(g => ({...g,personality:g.id === 'A' ? 'methodical' : 'impulsive'})),
};
