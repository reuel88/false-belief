import type { GuardEnvironmentActions } from '../../world/environment.ts';
import type { Cell, Vector } from '../../world/grid.ts';

export type ActionSource = 'witness' | 'behaviour' | 'maintenance' | 'acquiring' | 'door' | 'radio';
export type WorldEffect = { kind: 'open-door' | 'close-door' | 'restore-light' | 'replace-bulb'; id: string; from: Cell; };
export type ActionIntent = Readonly<{
  source: ActionSource; target: Cell; activity: string; effects?: readonly WorldEffect[];
} & ({ kind: 'move'; } | { kind: 'inspect'; facing?: Vector; } | { kind: 'hold'; facing?: Vector; })>;
export type Inspection = { target: Cell; hold: boolean; facing?: Vector; };

// One explicit precedence table; call order does not decide which action wins.
const priority: Record<ActionSource, number> = { witness: 50, behaviour: 0, maintenance: 10, acquiring: 20, door: 30, radio: 40 };
export function selectAction(intents: readonly (ActionIntent | undefined)[]): ActionIntent {
  const available = intents.filter((i): i is ActionIntent => i !== undefined);
  if (!available.length) throw new Error('A guard must propose a base action');
  return available.reduce((best, next) => priority[next.source] > priority[best.source] ? next : best);
}
export function actionIntent(source: ActionSource, plan: Inspection, activity: string, effects?: readonly WorldEffect[]): ActionIntent {
  return plan.hold ? { source, kind: 'inspect', target: plan.target, facing: plan.facing, activity, effects } : { source, kind: 'move', target: plan.target, activity, effects };
}
export function applyWorldEffects(intent: ActionIntent, environment?: GuardEnvironmentActions): void {
  for (const effect of intent.effects ?? []) switch (effect.kind) {
    case 'open-door': environment?.openDoor(effect.id, effect.from); break;
    case 'close-door': environment?.closeDoor?.(effect.id, effect.from); break;
    case 'restore-light': environment?.restoreLight(effect.id, effect.from); break;
    case 'replace-bulb': environment?.replaceBulb?.(effect.id, effect.from); break;
  }
}
