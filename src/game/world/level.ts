import type { CivilianDefinition } from '../civilians/civilian-types.ts';
import type { PersonalityId } from '../ai/personality.ts';
import type { Fixture } from './environment.ts';
import type { SearchArea } from '../ai/room-search.ts';
import type { Grid } from './grid.ts';
import type { Cell, Vector } from './grid.ts';

export type PatrolStopSettings = Readonly<{ behavior: 'look-around' | 'face'; facing?: Vector; waitTicks?: number }>;

export type Level = Readonly<{
  personRoutine?:readonly import('../civilians/civilian-types.ts').RoutineStop[];
  personAppearance?:'uniform'|'worker'|'resident';
  civilians?: readonly CivilianDefinition[];
  fixtures?: readonly Fixture[];
  guards?: readonly Readonly<{ personSettings?:import('../people/person-definition.ts').PersonDefinition['behaviours']; appearance?:'uniform'|'worker'|'resident'; yell?:import('../people/behaviours/yell-behaviour.ts').YellSettings; routine?:readonly import('../civilians/civilian-types.ts').RoutineStop[]; id: string; name: string; spawn: Cell; facing: Vector; patrol: readonly Cell[]; patrolSettings?: readonly (PatrolStopSettings | null)[]; trust?: Readonly<Record<string, number>>; reportReliability?: number; personality?: PersonalityId }>[];
  grid: Grid;
  searchAreas?: readonly SearchArea[];
  spawn: Cell;
  exit: Cell;
  objective: Cell;
  guardSpawn: Cell;
  guardFacing: Vector;
  patrol: readonly Cell[]; patrolSettings?: readonly (PatrolStopSettings | null)[];
}>;

