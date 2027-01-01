import { AI } from '../config/ai-config.ts';
/** Optional providers can be removed without changing movement or broad state transitions. */
export type GuardFeatures = { maintenance: boolean; investigationTrails: boolean; coordination: boolean; };
export const DEFAULT_GUARD_FEATURES: Readonly<GuardFeatures> = { maintenance: true, investigationTrails: true, coordination: true };
export const guardTiming = {
  stagger: (id: string) => [...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % AI.pauseStaggerTicks,
  inspection: (ticks: number, confirmed: boolean) => Math.max(2, Math.round(ticks * (confirmed ? .5 : 1))),
  orient: (confirmed: boolean) => confirmed ? 1 : 2,
};
