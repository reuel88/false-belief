import type { CivilianDefinition } from '../civilians/civilian-types.ts';
import type { PersonalityId } from '../ai/personality.ts';
import type { Fixture } from './environment.ts';
import type { SearchArea } from '../ai/room-search.ts';
import type { Grid } from './grid.ts';
import type { Cell, Vector } from './grid.ts';

export type PatrolStopSettings = Readonly<{ behavior: 'look-around' | 'face'; facing?: Vector; waitTicks?: number }>;

export type Level = Readonly<{
  civilians?: readonly CivilianDefinition[];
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

