import test from 'node:test';
import assert from 'node:assert/strict';
import { PERSONALITIES } from '../../src/game/ai/personality.ts';
import { DEFAULT_SCENARIO, parseScenario } from '../../src/scenarios/scenario.ts';
import { createScenarioGame } from '../../src/scenarios/create-scenario-game.ts';

test('legacy personality settings load but cannot change live or replay guard behaviour', () => {
  for (const personality of Object.values(PERSONALITIES)) {
    const legacy = structuredClone(DEFAULT_SCENARIO);
    legacy.guards = legacy.guards.map(guard => ({...guard,personality:personality.id}));
    const game = createScenarioGame(parseScenario(legacy));
    const standard = createScenarioGame(DEFAULT_SCENARIO);
    try {
      assert.ok(game.snapshot().guards.every(guard => guard.personality.id === 'balanced'));
      for (let tick=0;tick<60;tick++) {
        const actual=game.step(), expected=standard.step();
        assert.deepEqual(actual.guards,expected.guards,`${personality.id}: tick ${tick}`);
        assert.equal(actual.status,expected.status);
      }
    } finally { game.dispose(); standard.dispose(); }
  }
});
