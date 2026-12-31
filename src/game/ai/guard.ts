import { AI } from '../config/ai-config.ts';
import type { Belief } from './belief.ts';
import type { Cell, Grid } from '../world/grid.ts';

export type GuardMode = 'patrol' | 'suspicious' | 'investigate' | 'search' | 'chase' | 'panic';
export type Assessment = Readonly<{
  suspicious?: boolean;
  inspectionComplete?: boolean;
  theftKnown?: boolean;
  intrusionConfirmed?: boolean;
  reported?: boolean;
  seesPlayer: boolean;
  glimpsed?: boolean;
  heardNoise: boolean;
  reachedTarget: boolean;
  evidenceExpired: boolean;
}>;

export interface GuardController {
  readonly mode: GuardMode;
  evaluate(assessment: Assessment): GuardMode;
  dispose(): void;
}

/** Utility is separate from inference. Prefer likely, reachable, not-recently-visited cells. */
export function chooseTarget(grid: Grid, belief: Belief, from: Cell, visited: ReadonlyMap<Cell, number>, tick: number): Cell {
  const distance = grid.distances(from);
  let best = from, bestScore = -Infinity;
  for (const cell of grid.walkable) {
    if (distance[cell] <= 0) continue;
    const localMass = belief[cell] + AI.neighbourWeight * grid.neighbours[cell].reduce((sum, next) => sum + belief[next], 0);
    const lastVisit = visited.get(cell);
    const revisitPenalty = lastVisit !== undefined && tick - lastVisit < AI.revisitTicks ? AI.revisitPenalty : 1;
    const score = localMass * revisitPenalty / (1 + AI.travelWeight * distance[cell]);
    if (score > bestScore) { bestScore = score; best = cell; }
  }
  return best;
}

/** A transient sound requests a later reassessment even after its emission tick. */
export function shouldRetarget(mode: GuardMode, previous: GuardMode, reached: boolean, elapsed: number, pendingSound: boolean, normalInterval: number): boolean {
  return mode !== previous || reached ||
    (pendingSound && elapsed >= AI.soundRetargetEvery) ||
    ((mode === 'search' || mode === 'panic') && elapsed >= (mode === 'panic' ? AI.panicRetargetEvery : normalInterval));
}
