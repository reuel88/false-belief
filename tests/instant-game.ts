import { LEVEL } from '../src/scenarios/sandbox-levels.ts';
import type { Level } from '../src/game/world/level.ts';
import type { GuardController } from '../src/game/ai/guard.ts';
import { AI } from '../src/game/config/ai-config.ts';
import { Game as BaseGame } from '../src/game/simulation/game.ts';
import type { GameInput } from '../src/game/simulation/snapshot.ts';

/** Existing regression scenarios exercise the toggle-off compatibility mode. */
export class Game extends BaseGame {
  constructor(controller:GuardController|readonly GuardController[],level:Level=LEVEL,seed:number=AI.seed){super(controller,level,seed);}
  override step(input: GameInput = {}) { return super.step({ gradualDetection: false, radioEnabled: false, ...input }); }
}
