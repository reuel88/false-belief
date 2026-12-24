import type { Evidence } from './perception.ts';

export type GuardReaction = Readonly<{ kind: 'environment' | 'sound' | 'glimpse' | 'sight' | 'theft'; tick: number }>;
export const REACTION_TICKS = 6;

/** Feedback is driven only by reports actually received by the guard. */
export function guardReaction(previous: GuardReaction | null, evidence: readonly Evidence[], tick: number): GuardReaction | null {
  if (evidence.some(report => report.type === 'theft')) return { kind: 'theft', tick };
  // Keep the one-time theft discovery readable even if more reports arrive immediately.
  if (previous?.kind === 'theft' && tick - previous.tick < REACTION_TICKS) return previous;
  if (evidence.some(report => report.type === 'sight')) return { kind: 'sight', tick };
  if (evidence.some(report => report.type === 'environment')) return { kind: 'environment', tick };
  if (evidence.some(report => report.type === 'glimpse')) return { kind: 'glimpse', tick };
  if (evidence.some(report => report.type === 'sound')) return { kind: 'sound', tick };
  return previous && tick - previous.tick < REACTION_TICKS ? previous : null;
}
