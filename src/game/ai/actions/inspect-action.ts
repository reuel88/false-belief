import type { Vector } from '../../world/grid.ts';
import { facingMatches } from '../turning.ts';

/** Short, deterministic left/right inspection. Sensors observe each facing next tick. */
export class InspectAction {
  private age = 0;
  private fixed = false;
  private duration = 0;
  private forward: Vector = { x: 1, y: 0 };
  private label: string | null = null;
  get active(): boolean { return this.label !== null; }
  start(label: string, facing: Vector, duration: number, fixed = false): void {
    this.fixed = fixed;
    this.age = 0; this.duration = duration; this.forward = { ...facing }; this.label = label;
  }
  cancel(): void { this.label = null; }
  step(currentFacing: Vector): { hold: boolean; facing?: Vector; label: string | null; } {
    if (!this.label) return { hold: false, label: null };
    if (this.age >= this.duration) { this.cancel(); return { hold: false, label: null }; }
    const phase = Math.min(2, Math.floor(this.age * 3 / this.duration));
    const { x, y } = this.forward;
    const facing = this.fixed ? { x, y } : phase === 0 ? { x: y, y: -x } : phase === 1 ? { x: -y, y: x } : { x, y };
    // Count time spent observing this direction, not time spent turning toward it.
    if (facingMatches(currentFacing, facing)) this.age++;
    return { hold: true, label: this.label, facing };
  }
}
