import { AI } from '../../config/ai-config.ts';
import type { GuardEnvironmentActions } from '../../world/environment.ts';
import type { Cell, Grid, Vector } from '../../world/grid.ts';
import type { GuardMode } from '../guard.ts';
import type { LookAround } from '../look-around.ts';
import { actionIntent, type ActionIntent, type Inspection, type WorldEffect } from './action-intent.ts';
export class DoorAction {
  crossingDoor: { id: string; cell: Cell; entry: Cell; } | null = null;
  closeTask: { id: string; cell: Cell; progress: number; } | null = null;
  private doorTask: { id: string; progress: number; } | null = null;
  readonly checkedDoorways = new Set<string>();
  cancel(): void { this.crossingDoor = null; this.closeTask = null; this.doorTask = null; this.checkedDoorways.clear(); }
  cross(guard: Cell, next: Cell, confirmed: boolean, doorState?: GuardEnvironmentActions['doorState']): void {
    if (confirmed || !doorState) return;
    if (this.crossingDoor && guard === this.crossingDoor.cell) { if (next !== this.crossingDoor.entry) this.closeTask = { id: this.crossingDoor.id, cell: this.crossingDoor.cell, progress: 0 }; this.crossingDoor = null; }
    const entering = doorState(next, guard);
    if (entering?.open && entering.edge) { this.closeTask = { id: entering.id, cell: next, progress: 0 }; return; }
    if (entering?.open) this.crossingDoor = { id: entering.id, cell: next, entry: guard };
  }
  plan(input: { grid: Grid; guard: Cell; target: Cell; facing: Vector; confirmed: boolean; mode: GuardMode; hasTrail: boolean; lookAround: LookAround; environment?: GuardEnvironmentActions; radioHolding: boolean; inspection?: Inspection; }): ActionIntent | undefined {
    const { grid, guard, target, facing, confirmed, mode, hasTrail, lookAround, environment, radioHolding } = input;
    let inspection = input.inspection, activity: string | undefined;
    const effects: WorldEffect[] = [];
    const nextDoor = !this.closeTask && !inspection?.hold && !radioHolding ? environment?.doorAt(grid.nextStep(guard, target, environment?.furniture), guard) : undefined;
    if (nextDoor) {
      if (this.doorTask?.id !== nextDoor.id) this.doorTask = { id: nextDoor.id, progress: 0 };
      this.doorTask.progress++;
      activity = 'Opening door…';
      const a = grid.point(guard), b = grid.point(grid.nextStep(guard, target, environment?.furniture));
      inspection = { target: guard, hold: true, facing: { x: b.x - a.x, y: b.y - a.y } };
      if (this.doorTask.progress >= AI.doorOpenTicks) { effects.push({ kind: 'open-door', id: nextDoor.id, from: guard }); this.doorTask = null; }
    } else this.doorTask = null;
    if (!inspection?.hold && hasTrail && mode !== 'chase' && !radioHolding) {
      const next = grid.nextStep(guard, target, environment?.furniture), door = environment?.doorState?.(next, guard);
      if (door?.open && !this.checkedDoorways.has(door.id)) {
        this.checkedDoorways.add(door.id);
        const a = grid.point(guard), b = grid.point(next);
        lookAround.start('Checking through the doorway', { x: b.x - a.x, y: b.y - a.y }, confirmed ? 1 : 2, true);
        const peek = lookAround.step(facing);
        inspection = { target: guard, hold: peek.hold, facing: peek.facing };
        activity = 'Checking through the doorway';
      }
    }
    if (this.closeTask && environment?.closeDoor && !radioHolding) {
      const door = this.closeTask;
      inspection = { target: guard, hold: true };
      const from = grid.point(guard), to = grid.point(door.cell), length = Math.hypot(to.x - from.x, to.y - from.y);
      if (length) inspection.facing = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
      if (environment.doorOccupied?.(door.cell, door.id)) {
        door.progress = 0;
        activity = 'Waiting for doorway…';
      } else {
        door.progress++;
        activity = 'Closing door…';
        // Keep the task until a later tick observes closure: another actor may enter this tick.
        if (door.progress >= AI.doorCloseTicks) effects.push({ kind: 'close-door', id: door.id, from: guard });
      }
    }
    return activity && inspection ? actionIntent('door', inspection, activity, effects) : undefined;
  }
}
