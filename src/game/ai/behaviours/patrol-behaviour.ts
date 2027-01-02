import type { Cell, Vector } from '../../world/grid.ts';
import type { Level } from '../../world/level.ts';
import { guardTiming } from '../guard-policy.ts';
import type { LookAround } from '../look-around.ts';
export class PatrolBehaviour {
  index = 0;
  edit(level: Level): void { this.index = Math.min(this.index, Math.max(0, level.patrol.length - 1)); }
  stop(level: Level, guard: Cell, facing: Vector, look: LookAround, id: string, pauseTicks: number): void {
    if (guard !== level.patrol[this.index]) return;
    const stop = level.patrolSettings?.[this.index];
    const activity=level.personRoutine?.[this.index]?.activity;
    const label=activity&&({work:'Working at desk','watch-tv':'Watching TV',drink:'Getting a drink',snack:'Making a snack',clean:'Cleaning',wait:'Taking a break'})[activity];
    look.start(stop?.behavior === 'face' ? label??'Watching chosen patrol direction' : 'Looking around at patrol stop', stop?.behavior === 'face' ? stop.facing! : facing, stop?.waitTicks ?? pauseTicks + guardTiming.stagger(id), stop?.behavior === 'face');
  }
  target(level: Level, guard: Cell): Cell {
    if (guard === level.patrol[this.index]) this.index = (this.index + 1) % Math.max(1, level.patrol.length);
    return level.patrol[this.index] ?? guard;
  }
}
