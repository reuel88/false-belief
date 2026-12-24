import { AI } from '../config/ai-config.ts';
import { predict } from './belief.ts';
import type { Belief } from './belief.ts';
import type { Cell, Grid, Vector } from '../world/grid.ts';
import type { Observation } from './perception.ts';

export type PlayerIntent = 'roaming' | 'objective' | 'escape';
export type PredictionSnapshot = Readonly<{
  enabled: boolean;
  intentions: Readonly<Record<PlayerIntent, number>>;
  moveProbability: number;
  observedTransitions: number;
  lastSeenTick: number | null;
  heading: Vector | null;
  headingConfidence: number;
  theftKnown: boolean;
}>;
const PRIOR = {roaming:.65,objective:.25,escape:.1};
const INTENTS: readonly PlayerIntent[] = ['roaming','objective','escape'];

/** Observation-only intent filter and movement learning. Never receives hidden player state. */
export class PlayerPrediction {
  private readonly grid: Grid;
  private readonly goals: Record<'objective' | 'escape', Int32Array>;
  private enabled = false;
  private intentions = {...PRIOR};
  private moves = 0;
  private stops = 0;
  private observedTransitions = 0;
  private lastSeen: {cell: Cell; tick: number} | null = null;
  private heading: Vector | null = null;
  private headingTick = -Infinity;
  private theftKnown = false;
  constructor(grid: Grid, objective: Cell, exit: Cell) {
    this.grid = grid;
    this.goals = {objective:grid.distances(objective),escape:grid.distances(exit)};
  }
  setGoals(objective: Cell, exit: Cell): void {
    this.goals.objective=this.grid.distances(objective);this.goals.escape=this.grid.distances(exit);
  }
  configure(enabled: boolean): void {
    if (enabled === this.enabled) return;
    this.enabled = enabled;
    this.intentions = {...PRIOR}; this.moves = 0; this.stops = 0; this.observedTransitions = 0;
    this.lastSeen = null; this.heading = null; this.headingTick = -Infinity; this.theftKnown = false;
  }
  /** Once per tick; forgetting lets new behaviour overturn earlier estimates. */
  advance(): void {
    if (!this.enabled) return;
    this.moves *= .98; this.stops *= .98;
    const baseline = this.theftKnown ? {roaming:.35,objective:.1,escape:.55} : PRIOR;
    for (const intent of INTENTS) this.intentions[intent] = .98*this.intentions[intent] + .02*baseline[intent];
  }
  observe(observation: Observation, tick: number, theftKnown: boolean): void {
    if (!this.enabled) return;
    // Local discovery or an accepted trusted report is evidence; carrying data is not an input.
    if (theftKnown && !this.theftKnown) {
      this.theftKnown = true;
      for (const intent of INTENTS) this.intentions[intent] = .4*this.intentions[intent] + .6*(intent === 'escape' ? .8 : .1);
    }
    const seen = observation.seen;
    if (seen === null) return;
    const previous = this.lastSeen;
    this.lastSeen = {cell:seen,tick};
    // No invented trajectory across gaps, radio reports, glimpses, or noisy sound locations.
    if (!previous || tick-previous.tick !== 1) { this.heading = null; return; }
    if (seen !== previous.cell && !this.grid.neighbours[previous.cell].includes(seen)) { this.heading = null; return; }
    this.observedTransitions++;
    if (seen === previous.cell) { this.stops++; this.heading = null; return; }
    this.moves++;
    const from = this.grid.point(previous.cell), to = this.grid.point(seen);
    this.heading = {x:to.x-from.x,y:to.y-from.y}; this.headingTick = tick;
    for (const intent of ['objective','escape'] as const) {
      const distance = this.goals[intent];
      if (distance[previous.cell] >= 0 && distance[seen] >= 0) {
        this.intentions[intent] *= distance[seen] < distance[previous.cell] ? 1.8 : .65;
      }
    }
    const total = INTENTS.reduce((sum,intent) => sum+this.intentions[intent],0);
    for (const intent of INTENTS) this.intentions[intent] /= total;
  }
  snapshot(tick: number): PredictionSnapshot {
    const confidence = this.heading && tick-this.headingTick <= 12 ? Math.exp(-Math.max(0,tick-this.headingTick)/4) : 0;
    return {enabled:this.enabled,intentions:{...this.intentions},moveProbability:Math.max(.2,Math.min(.85,(2+this.moves)/(4+this.moves+this.stops))),observedTransitions:this.observedTransitions,lastSeenTick:this.lastSeen?.tick ?? null,heading:confidence ? {...this.heading!} : null,headingConfidence:confidence,theftKnown:this.theftKnown};
  }
  /** A mixture of local movement models; every hypothesis retains alternatives. */
  predict(prior: Belief, tick: number): Belief {
    if (!this.enabled || (!this.observedTransitions && !this.theftKnown)) return predict(this.grid,prior);
    const state = this.snapshot(tick), next = new Float64Array(this.grid.size);
    for (const cell of this.grid.walkable) {
      const neighbours = this.grid.neighbours[cell];
      if (!neighbours.length) { next[cell] += prior[cell]; continue; }
      next[cell] += prior[cell]*(1-state.moveProbability);
      const from = this.grid.point(cell);
      for (const intent of INTENTS) {
        const weights = neighbours.map(other => {
          const to = this.grid.point(other);
          const continuing = state.heading && (to.x-from.x)*state.heading.x+(to.y-from.y)*state.heading.y > 0;
          let weight = continuing ? 1+1.4*state.headingConfidence : 1;
          if (intent !== 'roaming') {
            const distance = this.goals[intent];
            if (distance[cell] >= 0 && distance[other] >= 0) weight *= Math.exp(.8*(distance[cell]-distance[other]));
          }
          return weight;
        });
        const total = weights.reduce((sum,w) => sum+w,0);
        neighbours.forEach((other,i) => {
          const probability = .35/neighbours.length + .65*weights[i]/total;
          next[other] += prior[cell]*state.moveProbability*this.intentions[intent]*probability;
        });
      }
    }
    for (const cell of this.grid.walkable) next[cell] = (1-AI.uncertaintyFloor)*next[cell] + AI.uncertaintyFloor/this.grid.walkable.length;
    return next;
  }
}
