import { Game } from '../game/simulation/game.ts';
import { createGuardController } from '../game/ai/guard-machine.ts';
import { levelFromScenario } from './scenario.ts';
import type { Scenario } from './scenario.ts';

export function createScenarioGame(scenario: Scenario, freeMovement=false): Game {
  const level=levelFromScenario(scenario);
  return new Game(level.guards!.map(()=>createGuardController()),level,scenario.seed,freeMovement);
}
