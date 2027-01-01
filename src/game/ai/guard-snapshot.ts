import { RULES } from '../config/game-config.ts';
import type { LogEntry } from '../simulation/snapshot.ts';
import type { Cell, Vector } from '../world/grid.ts';
import type { Level } from '../world/level.ts';
import { positionCell } from '../world/movement.ts';
import type { MoveAction } from './actions/move-action.ts';
import type { Belief } from './belief.ts';
import type { Deception, DeceptionSnapshot } from './deception.ts';
import type { GuardMemory } from './guard-memory.ts';
import type { GuardReaction } from './guard-reaction.ts';
import type { GuardMode } from './guard.ts';
import { type InvestigationTrail } from './investigation-trail.ts';
import type { Personality } from './personality.ts';
import type { PlayerPrediction, PredictionSnapshot } from './player-prediction.ts';
import type { SearchClaim } from './radio.ts';
import type { RoomSearch } from './room-search.ts';

export type RadioActivity = Readonly<{ kind: 'sending' | 'receiving' | 'both'; tick: number; }>;

export type GuardSnapshot = Readonly<{
  investigationTrail?: InvestigationTrail;
  deception: DeceptionSnapshot;
  prediction: PredictionSnapshot;
  personality: Personality;
  activity: string; looking: boolean;
  environmentActivity: string | null; noticedOutages: readonly Readonly<{ name: string; count: number; }>[];
  radioActivity: RadioActivity | null; radioHolding: boolean;
  radioMessage: string; radioTick: number | null; radioClaims: readonly SearchClaim[];
  id: string; name: string; patrol: readonly Cell[];
  intrusionConfirmed: boolean; searchArea: string | null; searchIntent: string;
  presence: number; theftKnown: boolean; lastConfirmed: Cell | null;
  lastObservation: string; reason: string; path: readonly Cell[];
  guard: Cell; position: Vector; facing: Vector; mode: GuardMode; target: Cell;
  belief: Belief; visible: ReadonlySet<Cell>; reaction: GuardReaction | null;
  log: readonly LogEntry[];
}>;


export function buildGuardSnapshot(input: { memory: GuardMemory; motion: MoveAction; roomSearch: RoomSearch; deception: Deception; playerPrediction: PlayerPrediction; trail?: InvestigationTrail; personality: Personality; activity: string; looking: boolean; environmentActivity: string | null; tick: number; visualContact: boolean; id: string; name: string; level: Level; mode: GuardMode; }): GuardSnapshot {
  const { memory, motion, roomSearch, deception, playerPrediction, trail, personality, activity, looking, environmentActivity, tick, visualContact, id, name, level, mode } = input;
  const path = [motion.guard];
  while (path.length <= level.grid.size && path.at(-1) !== motion.target) {
    const next = level.grid.nextStep(path.at(-1)!, motion.target);
    if (next === path.at(-1)) break;
    path.push(next);
  }
  return {
    deception: deception.snapshot(tick),
    investigationTrail: trail ? { ...trail, cells: [...trail.cells] } : undefined,
    prediction: playerPrediction.snapshot(tick),
    personality: personality,
    activity: activity, looking: looking,
    environmentActivity: environmentActivity, noticedOutages: [...memory.noticedOutages.values()].map(o => ({ ...o })),
    radioActivity: memory.radioActivity ? { ...memory.radioActivity } : null, radioHolding: tick < memory.radioPauseUntil && !(motion.freeMovement && visualContact),
    radioMessage: memory.radioMessage, radioTick: memory.radioTick, radioClaims: [...memory.claims.values()].sort((a, b) => a.sourceId.localeCompare(b.sourceId)).map(c => ({ ...c })),
    id: id, name: name, patrol: [...level.patrol],
    intrusionConfirmed: memory.suspicion.intrusionConfirmed, searchArea: roomSearch.area, searchIntent: roomSearch.intent,
    presence: memory.suspicion.presence, theftKnown: memory.suspicion.theftKnown,
    lastConfirmed: memory.lastConfirmed, lastObservation: memory.lastObservation, path,
    reason: mode === 'panic' ? 'Theft confirmed: urgent belief-guided sweep; sounds can redirect the search' : mode === 'patrol' ? 'Routine patrol waypoint' : mode === 'chase' ? 'Pursuing confirmed visual observation' : roomSearch.area ? `Sweeping ${roomSearch.area}; prioritizing unseen tiles` : 'Local belief mass / travel cost, penalizing recent visits',
    guard: motion.freeMovement ? positionCell(level.grid, motion.position) : motion.guard, position: { ...motion.position }, facing: { ...motion.facing },
    mode: mode, target: motion.target, belief: memory.belief.slice(),
    visible: level.grid.visibleFrom(motion.guard, motion.facing, RULES.visionRange),
    reaction: memory.reaction ? { ...memory.reaction } : null,
    log: memory.log.map(entry => ({ ...entry })),
  };
}
