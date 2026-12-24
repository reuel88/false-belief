import { assign, createActor, setup } from 'xstate';
import type { Assessment, GuardController, GuardMode } from './guard.ts';

type Evaluation = { type: 'EVALUATE'; assessment: Assessment };

/** XState owns behaviour transitions, not probability calculations or game coordinates. */
export const guardMachine = setup({
  types: {} as { events: Evaluation; context: { confirmed: boolean } },
  actions: { confirm: assign({ confirmed: true }) },
  guards: {
    theft: ({ event }) => !!event.assessment.theftKnown,
    sees: ({ event }) => event.assessment.seesPlayer,
    heard: ({ event }) => event.assessment.heardNoise || !!event.assessment.glimpsed || !!event.assessment.reported,
    expired: ({ event, context }) => event.assessment.evidenceExpired && !context.confirmed && !event.assessment.intrusionConfirmed,
    reached: ({ event }) => event.assessment.reachedTarget,
    lostSight: ({ event }) => !event.assessment.seesPlayer,
  },
}).createMachine({
  id: 'guard',
  initial: 'patrol',
  context: { confirmed: false },
  states: {
    panic: { on: { EVALUATE: [
      { guard: 'sees', target: 'chase', actions: 'confirm' },
    ] } },
    patrol: { on: { EVALUATE: [
      { guard: 'sees', target: 'chase', actions: 'confirm' }, { guard: 'theft', target: 'panic' }, { guard: 'heard', target: 'investigate' },
    ] } },
    investigate: { on: { EVALUATE: [
      { guard: 'sees', target: 'chase', actions: 'confirm' }, { guard: 'theft', target: 'panic' }, { guard: 'heard', target: 'investigate' },
      { guard: 'expired', target: 'patrol' }, { guard: 'reached', target: 'search' },
    ] } },
    search: { on: { EVALUATE: [
      { guard: 'sees', target: 'chase', actions: 'confirm' }, { guard: 'theft', target: 'panic' }, { guard: 'heard', target: 'investigate' },
      { guard: 'expired', target: 'patrol' },
    ] } },
    chase: { on: { EVALUATE: [
      { guard: 'sees', target: 'chase', actions: 'confirm' }, { guard: 'theft', target: 'panic' }, { guard: 'heard', target: 'investigate' },
      { guard: 'lostSight', target: 'search' },
    ] } },
  },
});

export function createGuardController(): GuardController {
  const actor = createActor(guardMachine).start();
  return {
    get mode() { return actor.getSnapshot().value as GuardMode; },
    evaluate(assessment) {
      actor.send({ type: 'EVALUATE', assessment });
      return actor.getSnapshot().value as GuardMode;
    },
    dispose() { actor.stop(); },
  };
}
