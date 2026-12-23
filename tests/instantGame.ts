import { Game as BaseGame } from '../src/game/game.ts';
import type { GameInput } from '../src/game/game.ts';

/** Existing regression scenarios exercise the toggle-off compatibility mode. */
export class Game extends BaseGame {
  override step(input: GameInput = {}) { return super.step({ gradualDetection: false, radioEnabled: false, ...input }); }
}
