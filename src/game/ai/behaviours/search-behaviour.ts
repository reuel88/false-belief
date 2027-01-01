import type { Cell, Vector } from '../../world/grid.ts';
import type { Belief } from '../belief.ts';
import { guardTiming } from '../guard-policy.ts';
import { RoomSearch } from '../room-search.ts';
/** Shared search planner remains responsible for which rooms have been checked. */
export function searchPlan(search: RoomSearch, belief: Belief, guard: Cell, facing: Vector, panic: boolean, pauseTicks: number) {
  return search.plan(belief, guard, panic, facing, guardTiming.inspection(pauseTicks, true));
}
