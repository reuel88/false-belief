import { AI } from '../../config/ai-config.ts';
import type { Cell, Grid, Vector } from '../../world/grid.ts';
import { guardTiming } from '../guard-policy.ts';
import type { GuardMode } from '../guard.ts';
import type { InvestigationTrail } from '../investigation-trail.ts';
import type { LookAround } from '../look-around.ts';
import { destinationInspection } from './watch-exit-behaviour.ts';

export type InvestigationPhase = 'idle' | 'approach-clue' | 'inspect-clue' | 'face-route' | 'follow-route' | 'check-destination' | 'complete';
export class InvestigateBehaviour {
  private currentTrail: InvestigationTrail | undefined;
  phase: InvestigationPhase = 'idle';
  glimpseTarget: Cell | null = null;
  get trail(): InvestigationTrail | undefined { return this.currentTrail; }
  get atEndpoint(): boolean { return ['face-route', 'follow-route', 'check-destination', 'complete'].includes(this.phase); }
  get target(): Cell | undefined { return this.atEndpoint ? this.currentTrail?.cells.at(-1) : this.currentTrail?.origin; }
  start(trail: InvestigationTrail): void { this.currentTrail = trail; this.phase = 'approach-clue'; }
  cancel(keepGlimpse = false): void { this.currentTrail = undefined; this.phase = 'idle'; if (!keepGlimpse) this.glimpseTarget = null; }
  inspect(input: { grid: Grid; guard: Cell; facing: Vector; mode: GuardMode; reached: boolean; confirmed: boolean; id: string; pauseTicks: number; }, look: LookAround): void {
    const { grid, guard, facing, mode, reached, confirmed, id, pauseTicks } = input;
    if (look.active || !(mode === 'suspicious' || ((mode === 'investigate' || (mode === 'search' && this.trail)) && reached))) return;
    const inspection = destinationInspection(grid, this.trail, this.atEndpoint, guard, facing, this.glimpseTarget !== null);
    if (this.trail) this.phase = this.atEndpoint ? 'check-destination' : 'inspect-clue';
    look.start(inspection.label, inspection.facing, mode === 'suspicious' ? AI.suspiciousInspectionTicks : guardTiming.inspection(pauseTicks + guardTiming.stagger(id), confirmed), inspection.fixed);
  }
  advance(grid: Grid, guard: Cell, facing: Vector, reached: boolean, fresh: boolean, confirmed: boolean, lookAround: LookAround) {
    let look = lookAround.step(facing);
    let completed: readonly Cell[] = [];
    if (this.phase === 'face-route' && !look.hold) this.phase = 'follow-route';
    if (this.trail && this.atEndpoint && reached && !look.hold && !fresh) {
      completed = [...this.trail.cells, ...(this.trail.lookAt === undefined ? [] : [this.trail.lookAt])]; this.phase = 'complete';
    }
    let nextTarget: Cell | undefined;
    if (this.trail && !this.atEndpoint && reached && !look.hold && !fresh && this.trail.cells.length > 1) {
      this.phase = 'face-route'; nextTarget = this.trail.cells.at(-1)!; this.glimpseTarget = null; reached = false;
      const a = grid.point(guard), b = grid.point(this.trail.cells[1]);
      lookAround.start('Checking the escape direction', { x: b.x - a.x, y: b.y - a.y }, guardTiming.orient(confirmed), true);
      look = lookAround.step(facing);
    }
    return { look, reached, nextTarget, completed, following: !!this.trail && (!reached || look.hold) };
  }
}
