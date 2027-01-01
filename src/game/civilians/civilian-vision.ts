import { RULES } from '../config/game-config.ts';
import { AI } from '../config/ai-config.ts';
/** Civilian and guard perception share the same cone dimensions. */
export const CIVILIAN_VISION = { range: RULES.visionRange, angle: AI.visionAngle } as const;
