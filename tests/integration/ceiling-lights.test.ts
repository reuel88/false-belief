import test from 'node:test';
import assert from 'node:assert/strict';
import { createEdgeTestLevel } from '../../src/scenarios/edge-test-level.ts';
import { Environment } from '../../src/game/world/environment.ts';
import { parseScenario, scenarioFromLevel } from '../../src/scenarios/scenario.ts';

test('ceiling light groups round trip and toggle only through their room switch',()=>{
 const level=createEdgeTestLevel(),env=new Environment(level.grid,level.fixtures);
 const scenario=parseScenario(JSON.parse(JSON.stringify(scenarioFromLevel(level))));
 assert.equal(scenario.fixtures.filter(f=>f.kind==='light'&&f.mounting==='ceiling').length,4);
 const control=env.snapshot().find(f=>f.id==='left-switch')!;
 assert.ok(!env.interactions(control.cell).some(i=>i.id==='left-light'));
 env.interact('left-switch',control.cell);
 for(const id of ['left-light','left-light-2'])assert.equal(env.snapshot().find(f=>f.id===id)?.changed,true);
 assert.equal(env.snapshot().find(f=>f.id==='right-light')?.changed,false);
 env.interact('left-switch',control.cell);
 assert.equal(env.snapshot().find(f=>f.id==='left-light-2')?.changed,false);
});
