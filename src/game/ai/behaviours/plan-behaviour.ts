import { RULES } from '../../config/game-config.ts';
import type { Cell, Grid, Vector } from '../../world/grid.ts';
import type { Level } from '../../world/level.ts';
import { actionIntent, type ActionIntent } from '../actions/action-intent.ts';
import type { GuardMemory } from '../guard-memory.ts';
import { chooseTarget, shouldRetarget, type GuardMode } from '../guard.ts';
import type { LookAround } from '../look-around.ts';
import type { Observation } from '../perception.ts';
import type { RoomSearch } from '../room-search.ts';
import { chaseIntent } from './chase-behaviour.ts';
import type { InvestigateBehaviour } from './investigate-behaviour.ts';
import type { PatrolBehaviour } from './patrol-behaviour.ts';
import { searchPlan } from './search-behaviour.ts';

export class BehaviourPlanner {
  private lastRetarget = 0;
  plan(input: { grid: Grid; level: Level; mode: GuardMode; previousMode: GuardMode; guard: Cell; target: Cell; facing: Vector; tick: number; reached: boolean; followingTrail: boolean; look: ReturnType<LookAround['step']>; memory: GuardMemory; observation: Observation; search: RoomSearch; patrol: PatrolBehaviour; investigation: InvestigateBehaviour; searchLookTicks: number; }): { intent: ActionIntent; resetMotion?: boolean; log?: string; } {
    const { grid, level, mode, previousMode, guard, facing, tick, reached, followingTrail, look, memory, observation, search, patrol, investigation, searchLookTicks } = input;
    let target = input.target;
    const result = (activity: string) => ({ intent: actionIntent('behaviour', { target, hold: false }, activity) });
    if (look.hold && mode !== 'chase') return { intent: actionIntent('behaviour', { target: guard, hold: true, facing: look.facing }, look.label!) };
    if (mode === 'suspicious') return { intent: actionIntent('behaviour', { target: guard, hold: true }, 'Suspicious — preparing to check the area') };
    if (mode === 'patrol') { target = patrol.target(level, guard); return result('Moving to next patrol stop'); }
    if (mode === 'chase' && observation.seen !== null) { search.interrupt(); return { intent: chaseIntent(observation)!, resetMotion: true }; }
    if (followingTrail && (mode === 'investigate' || mode === 'search')) { target = investigation.target!; return result('Moving toward suspected location'); }
    if (mode === 'investigate' && investigation.glimpseTarget !== null) { target = investigation.glimpseTarget; return result('Investigating glimpsed movement'); }
    if ((mode === 'search' || mode === 'panic') && memory.suspicion.intrusionConfirmed && !memory.pendingSoundRetarget) {
      return { intent: actionIntent('behaviour', searchPlan(search, memory.belief, guard, facing, mode === 'panic', searchLookTicks), search.intent) };
    }
    if (shouldRetarget(mode, previousMode, reached, tick - this.lastRetarget, memory.pendingSoundRetarget, RULES.retargetEvery)) {
      if (memory.pendingSoundRetarget) search.interrupt();
      target = memory.suspicion.intrusionConfirmed && !memory.pendingSoundRetarget ? search.select(memory.belief, guard) : chooseTarget(grid, memory.belief, guard, memory.visited, tick);
      const log = memory.pendingSoundRetarget ? (target === input.target ? 'Reassessed after evidence: current destination still has the best belief-based utility.' : `Reassessed after evidence: investigating (${grid.point(target).x}, ${grid.point(target).y}).`) : undefined;
      memory.pendingSoundRetarget = false; this.lastRetarget = tick;
      return { ...result('Moving toward suspected location'), log };
    }
    return result('Moving toward suspected location');
  }
}
