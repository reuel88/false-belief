import type { Cell, Grid } from './grid.ts';

export type StepRipple = Readonly<{ cell: Cell; tick: number; silent: boolean; range: number }>;
export const STEP_RIPPLE_TICKS = 5;

/** Use the hearing graph, not line of sight: sound can travel around corners. */
export function audibleTiles(grid: Grid, origin: Cell, range: number): readonly Cell[] {
  const distances = grid.distances(origin);
  return grid.walkable.filter(cell => distances[cell] >= 0 && distances[cell] <= range);
}
