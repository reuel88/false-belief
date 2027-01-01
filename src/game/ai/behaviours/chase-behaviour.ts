import type { ActionIntent } from '../actions/action-intent.ts';
import type { Observation } from '../perception.ts';
export function chaseIntent(observation: Observation, radioActive = false): ActionIntent | undefined {
  return observation.seen === null ? undefined : { source: 'behaviour', kind: 'move', target: observation.seen, activity: radioActive ? 'Pursuing visible player while radioing' : 'Pursuing visible player' };
}
