import { soundDistances } from '../world/sound.ts';
import { AI } from '../config/ai-config.ts';
import type { Cell, Grid } from '../world/grid.ts';

export type Belief = Float64Array;
export type NoiseKind = 'footstep' | 'decoy' | 'door';

export function uniformBelief(grid: Grid): Belief {
  const belief = new Float64Array(grid.size);
  if (grid.walkable.length === 0) throw new Error('Belief requires walkable cells.');
  for (const cell of grid.walkable) belief[cell] = 1 / grid.walkable.length;
  return belief;
}

/** Markov prediction: stay or move one legal step, then mix in a tiny uncertainty floor. */
export function predict(grid: Grid, prior: Belief, stay: number = AI.stayProbability, uncertainty: number = AI.uncertaintyFloor): Belief {
  const next = new Float64Array(grid.size);
  for (const cell of grid.walkable) {
    const neighbours = grid.neighbours[cell];
    if (!neighbours.length) { next[cell] += prior[cell]; continue; }
    next[cell] += stay * prior[cell];
    for (const other of neighbours) next[other] += (1 - stay) * prior[cell] / neighbours.length;
  }
  for (const cell of grid.walkable) next[cell] = (1 - uncertainty) * next[cell] + uncertainty / grid.walkable.length;
  return next;
}

/** Bayes: posterior ∝ prior × P(observation | candidate player cell). */
export function updateBelief(grid: Grid, prior: Belief, likelihood: (cell: Cell) => number): Belief {
  const next = new Float64Array(grid.size);
  let total = 0;
  for (const cell of grid.walkable) {
    const weight = likelihood(cell);
    if (!Number.isFinite(weight) || weight < 0 || weight > 1) throw new Error('Invalid observation likelihood.');
    next[cell] = prior[cell] * weight;
    total += next[cell];
  }
  // An impossible observation should not poison the simulation with NaNs.
  if (total <= 0 || !Number.isFinite(total)) return prior.slice();
  for (const cell of grid.walkable) next[cell] /= total;
  return next;
}

export function hear(grid: Grid, prior: Belief, perceivedSource: Cell, kind: NoiseKind, spreadScale = 1, throughWalls = false): Belief {
  const distance = soundDistances(grid, perceivedSource, throughWalls);
  // Decoys are more ambiguous than footsteps; both retain a background probability.
  const spread = (kind === 'footstep' ? AI.footstepSpread : AI.clangSpread) * spreadScale;
  const floor = kind === 'footstep' ? AI.footstepFloor : AI.clangFloor;
  return updateBelief(grid, prior, cell => distance[cell] < 0 ? floor :
    floor + (1 - floor) * Math.exp(-distance[cell] / spread));
}

export function noSight(grid: Grid, prior: Belief, visible: ReadonlySet<Cell>, missedDetection: number = AI.missedDetection): Belief {
  // Nonzero miss probability keeps the guard from becoming mathematically overconfident.
  return updateBelief(grid, prior, cell => visible.has(cell) ? missedDetection : 1);
}

/** Direct visual contact is treated as a perfect observation in the MVP. */
export function sight(grid: Grid, player: Cell): Belief {
  if (!grid.isWalkable(player)) throw new Error('Sight observation must be walkable.');
  const result = new Float64Array(grid.size);
  result[player] = 1;
  return result;
}

export function topCells(grid: Grid, belief: Belief, count = 3): { cell: Cell; probability: number }[] {
  return grid.walkable.map(cell => ({ cell, probability: belief[cell] }))
    .sort((a, b) => b.probability - a.probability).slice(0, count);
}
