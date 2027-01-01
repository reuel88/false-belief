import { AI } from '../../config/ai-config.ts';
import { RULES } from '../../config/game-config.ts';
import { DEFAULT_SPEEDS, type SpeedSettings } from '../../config/speed-settings.ts';
import type { GuardEnvironmentActions } from '../../world/environment.ts';
import type { Cell, Vector } from '../../world/grid.ts';
import type { Level } from '../../world/level.ts';
import { cellCenter, distance, moveBody, positionCell } from '../../world/movement.ts';
import type { GuardMode } from '../guard.ts';
import type { Observation } from '../perception.ts';
import { turnToward } from '../turning.ts';
import type { ActionIntent } from './action-intent.ts';
import type { DoorAction } from './door-action.ts';

/** Executes the selected action for both continuous and grid movement. */
export class MoveAction {
  guard: Cell;
  position: Vector;
  freeMovement = false;
  motionTarget: Cell | null = null;
  motionSpeed = 0;
  speeds: SpeedSettings = DEFAULT_SPEEDS;
  pursuitPosition: Vector | null = null;
  urgentTurning = false;
  facing: Vector;
  desiredFacing: Vector;
  target: Cell;
  private readonly level: Level;
  constructor(level: Level) { this.level = level; this.guard = level.guardSpawn; this.position = cellCenter(level.grid, this.guard); this.facing = { ...level.guardFacing }; this.desiredFacing = { ...this.facing }; this.target = level.patrol[0] ?? this.guard; }
  cancel(): void { this.motionTarget = null; this.motionSpeed = 0; this.pursuitPosition = null; }
  setSpeeds(speeds: SpeedSettings, mode: GuardMode): void {
    const previous = this.movementSpeed(mode); this.speeds = speeds;
    if (this.motionSpeed > 0) this.motionSpeed *= this.movementSpeed(mode) / previous;
  }
  movementSpeed(mode: GuardMode): number {
    return mode === 'patrol' ? this.speeds.patrolSpeed : this.speeds.playerSpeed;
  }
  setFreeMovement(enabled: boolean): void {
    if (enabled === this.freeMovement) return;
    if (!enabled) this.guard = positionCell(this.level.grid, this.position);
    this.position = cellCenter(this.level.grid, this.guard); this.motionTarget = null; this.motionSpeed = 0; this.freeMovement = enabled;
  }
  facePursuit(): void {
    if (!this.pursuitPosition) return;
    const dx = this.pursuitPosition.x - this.position.x, dy = this.pursuitPosition.y - this.position.y;
    const length = Math.hypot(dx, dy);
    if (length > 1e-8) this.desiredFacing = { x: dx / length, y: dy / length };
  }
  advanceMotion(seconds: number, blocked: ReadonlySet<Cell>, doorState: GuardEnvironmentActions['doorState'], mode: GuardMode, confirmed: boolean, doors: DoorAction): void {
    if (!this.freeMovement) return;
    this.facing = turnToward(this.facing, this.desiredFacing, (this.urgentTurning ? AI.urgentTurnDegrees : AI.turnDegrees) * seconds * 1000 / RULES.tickMs * this.speeds.turnMultiplier);
    let budget = this.motionSpeed * seconds;
    if (budget > 0 && mode === 'chase' && this.pursuitPosition) {
      const delta = { x: this.pursuitPosition.x - this.position.x, y: this.pursuitPosition.y - this.position.y };
      const length = Math.hypot(delta.x, delta.y);
      // Only take a straight pursuit route when the whole body fits, including wall corners.
      const reachable = moveBody(this.level.grid, this.position, delta, blocked);
      if (distance(reachable, this.pursuitPosition) < 1e-7) {
        const scale = length > 0 ? Math.min(1, budget / length) : 0;
        this.position = moveBody(this.level.grid, this.position, { x: delta.x * scale, y: delta.y * scale }, blocked);
        this.guard = positionCell(this.level.grid, this.position); this.motionTarget = null;
        return;
      }
    }
    while (budget > 1e-8) {
      const next = this.motionTarget ?? this.level.grid.nextStep(this.guard, this.target, new Set([...blocked].filter(c => c >= 0 && !doorState?.(c))));
      const pursuing = this.guard === this.target && mode === 'chase' && this.pursuitPosition;
      const goal = pursuing || cellCenter(this.level.grid, next);
      if ((next === this.guard && distance(this.position, goal) < 1e-8) || blocked.has(next)) break;
      this.motionTarget = next; const length = distance(this.position, goal), travel = Math.min(budget, length);
      if (length < 1e-8) { this.guard = next; this.motionTarget = null; break; }
      const moved = moveBody(this.level.grid, this.position, { x: (goal.x - this.position.x) * travel / length, y: (goal.y - this.position.y) * travel / length }, blocked);
      const actual = distance(this.position, moved); this.position = moved; budget -= travel;
      if (actual < 1e-8) break;
      if (distance(this.position, goal) < 1e-7) { doors.cross(this.guard, next, confirmed, doorState); this.guard = next; this.position = goal; this.motionTarget = null; if ((this.guard === this.target && !this.pursuitPosition) || doors.closeTask) { this.motionSpeed = 0; break; } }
    }
  }
  execute(chosen: ActionIntent, context: { mode: GuardMode; previousMode: GuardMode; tick: number; calmPatrol: boolean; radioHolding: boolean; environment?: GuardEnvironmentActions; observation: Observation; confirmed: boolean; doors: DoorAction; }): void {
    const { mode, previousMode, tick, calmPatrol, radioHolding, environment, observation, confirmed, doors } = context;
    const grid = this.level.grid;
    const inspection = chosen.kind === 'move' ? undefined : { hold: true, facing: chosen.facing };
    this.motionSpeed = 0; this.urgentTurning = mode === 'chase' || mode === 'panic';
    const moveEvery = calmPatrol ? RULES.calmPatrolMoveEvery : RULES.patrolMoveEvery;
    // Radio calls hold position only without direct visual contact.
    if (radioHolding) {
      // Keep position; hearing can still turn attention below.
    } else if (inspection?.hold) {
      if (inspection.facing) this.desiredFacing = inspection.facing;
    } else if (this.freeMovement || (mode === 'panic' && tick % AI.panicMoveEvery === 0) || (mode === 'chase' && previousMode === 'chase') || tick % moveEvery === 0) {
      const next = this.freeMovement ? (this.motionTarget ?? grid.nextStep(this.guard, this.target, environment?.furniture)) : grid.nextStep(this.guard, this.target, environment?.furniture);
      if (next !== this.guard) {
        const a = grid.point(this.guard), b = grid.point(next);
        this.desiredFacing = { x: b.x - a.x, y: b.y - a.y };
        if (!this.freeMovement && !confirmed && environment?.doorState && environment.closeDoor) {
          doors.cross(this.guard, next, false, environment.doorState);
        }
        if (this.freeMovement) { this.motionTarget = next; this.motionSpeed = this.movementSpeed(mode); } else { this.guard = next; this.position = cellCenter(grid, next); }
      } else if (this.freeMovement && mode === 'chase' && this.pursuitPosition) {
        this.motionSpeed = this.speeds.playerSpeed;
        const dx = this.pursuitPosition.x - this.position.x, dy = this.pursuitPosition.y - this.position.y, length = Math.hypot(dx, dy);
        if (length) this.desiredFacing = { x: dx / length, y: dy / length };
      } else if (mode === 'search' || mode === 'panic' || mode === 'investigate') {
        this.desiredFacing = { x: -this.facing.y, y: this.facing.x };
      }
    }
    // A heard location controls attention, not the belief-selected destination.
    // Apply after movement so the travel direction cannot overwrite this reaction.
    if (observation.seen === null && observation.heard) {
      const from = grid.point(this.guard), source = grid.point(observation.heard.source);
      const dx = source.x - from.x, dy = source.y - from.y;
      const length = Math.hypot(dx, dy);
      if (length > 0) this.desiredFacing = { x: dx / length, y: dy / length };
    }
    if (this.freeMovement && observation.seen !== null) this.facePursuit();
    if (!this.freeMovement) this.facing = turnToward(this.facing, this.desiredFacing, mode === 'chase' || mode === 'panic' ? AI.urgentTurnDegrees : AI.turnDegrees);
  }
}
