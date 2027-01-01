import type { Cell, Grid, Vector } from '../../world/grid.ts';
import type { InvestigationTrail } from '../investigation-trail.ts';
export function destinationInspection(grid: Grid, trail: InvestigationTrail | undefined, atEndpoint: boolean, guard: Cell, facing: Vector, glimpse: boolean) {
  const cover = atEndpoint && trail?.lookAt !== undefined ? grid.point(trail.lookAt) : undefined;
  const here = grid.point(guard);
  return { label: trail?.role === 'watch-exit' ? 'Watching the exit for the other guard' : cover ? 'Checking behind cover' : glimpse ? 'Inspecting the glimpsed area' : 'Inspecting the suspected sound location', facing: cover ? { x: cover.x - here.x, y: cover.y - here.y } : facing, fixed: !!cover };
}
