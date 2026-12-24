import type { Cell, Grid, Vector } from './grid.ts';

export type StepRipple = Readonly<{ cell: Cell; position?: Vector; elapsedMs?: number; tick: number; silent: boolean; range: number; throughWalls?: boolean }>;
export const STEP_RIPPLE_TICKS = 5;

/** Shared distance rule for hearing, location inference, and ripple reach. */
export function soundDistances(grid: Grid, origin: Cell, throughWalls = false): ArrayLike<number> {
  if (!throughWalls) return grid.distances(origin);
  const from = grid.point(origin);
  return Float64Array.from({length:grid.size}, (_, cell) => {
    const to = grid.point(cell);
    return Math.hypot(to.x-from.x,to.y-from.y);
  });
}

/** Legacy mode travels around corners; through-wall mode uses a circular radius. */
export function audibleTiles(grid: Grid, origin: Cell, range: number, throughWalls = false): readonly Cell[] {
  const distances = soundDistances(grid, origin, throughWalls);
  return grid.walkable.filter(cell => distances[cell] >= 0 && distances[cell] <= range);
}
