import { BALANCED_BELIEFS } from './personality.ts';
import type { BeliefAssumptions } from './personality.ts';
import { AI } from '../config/ai-config.ts';
import type { Belief } from './belief.ts';
import type { Evidence } from './perception.ts';

export type Suspicion = Readonly<{ presence: number; intrusionConfirmed: boolean; theftKnown: boolean }>;
export const initialSuspicion = (assumptions: BeliefAssumptions = BALANCED_BELIEFS): Suspicion => ({ presence: assumptions.initialPresence, intrusionConfirmed: false, theftKnown: false });

/** Binary Bayes, separate from the conditional location distribution. */
export function updateSuspicion(state: Suspicion, evidence: Evidence, location: Belief, assumptions: BeliefAssumptions = BALANCED_BELIEFS): Suspicion {
  if (evidence.type === 'theft') return { presence: 1, intrusionConfirmed: true, theftKnown: true };
  if (evidence.type === 'sight') return { ...state, presence: 1, intrusionConfirmed: true };
  if (state.intrusionConfirmed) return state;
  const repeatedOutage = evidence.type === 'environment' && evidence.kind === 'disabled-light' && (evidence.occurrences ?? 1) > 1;
  const likelihood = repeatedOutage ? AI.repeatedOutageLikelihood : evidence.type === 'environment' ? AI.environmentPresenceLikelihood : evidence.type === 'glimpse' ? AI.glimpsePresenceLikelihood : evidence.type === 'sound'
    ? (evidence.category === 'footstep' ? AI.footstepPresenceLikelihood : AI.clangPresenceLikelihood)
    : 1 - [...evidence.cells].reduce((sum, cell) => sum + location[cell], 0) * (1 - assumptions.missedDetection);
  const absentLikelihood = repeatedOutage ? AI.repeatedOutageAmbientLikelihood : evidence.type === 'environment' ? AI.ambientEnvironmentLikelihood : evidence.type === 'glimpse' ? AI.ambientGlimpseLikelihood : evidence.type === 'sound'
    ? (evidence.category === 'footstep' ? AI.ambientFootstepLikelihood : AI.ambientClangLikelihood) : 1;
  const outageBias = repeatedOutage ? (assumptions.outageExplanation === 'fault' ? .7 : assumptions.outageExplanation === 'sabotage' ? 1.3 : 1) : 1;
  const strength = assumptions.evidenceStrength * outageBias;
  const weight = state.presence * Math.pow(Math.max(0, likelihood), strength);
  const total = weight + (1 - state.presence) * Math.pow(absentLikelihood, strength);
  return { ...state, presence: total > 0 ? weight / total : state.presence };
}

/** Open-world approximation: an unseen intruder can enter or leave between ticks. */
export function predictSuspicion(state: Suspicion, assumptions: BeliefAssumptions = BALANCED_BELIEFS): Suspicion {
  return state.intrusionConfirmed ? state : { ...state, presence: assumptions.initialPresence + (state.presence - assumptions.initialPresence) * assumptions.presenceRetention };
}
