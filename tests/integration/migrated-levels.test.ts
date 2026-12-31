import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS } from '../../src/campaign/missions.ts';
import { DEFAULT_SCENARIO, levelFromScenario, parseScenario } from '../../src/scenarios/scenario.ts';
import { Environment } from '../../src/game/world/environment.ts';

for(const scenario of [DEFAULT_SCENARIO,...MISSIONS.map(m=>m.scenario)])test(`${scenario.name}: migrated boundaries enclose connected floors and preserve door links`,()=>{
  const imported=parseScenario(JSON.parse(JSON.stringify(scenario)));
  assert.equal(imported.schemaVersion,2);
  assert.ok(imported.rows.every(row=>/^\.+$/.test(row)));
  const level=levelFromScenario(imported),grid=level.grid;
  const environment=new Environment(grid,level.fixtures??[]);
  assert.ok(environment);
  const reached=grid.distances(level.spawn);
  assert.ok(grid.walkable.every(c=>reached[c]>=0));
  assert.equal(new Set(level.searchAreas!.flatMap(a=>a.cells)).size,grid.walkable.length);
  for(const f of imported.fixtures)if(f.kind==='door') {
    assert.ok(f.edgeId);
    const edge=grid.boundaries.find(e=>e.id===f.edgeId)!;
    assert.equal(edge.kind,'door');
    const before=edge.axis==='x'?grid.cell(edge.x-1,edge.y):grid.cell(edge.x,edge.y-1);
    const after=grid.cell(edge.x,edge.y);
    assert.ok(grid.isWalkable(before)&&grid.isWalkable(after));
    assert.equal(grid.edgeBetween(before,after)?.id,f.edgeId);
  }
  for(let x=0;x<grid.width;x++)for(const y of [0,grid.height])
    assert.ok(grid.boundaries.some(e=>e.axis==='y'&&e.x===x&&e.y===y&&e.kind==='wall'));
  for(let y=0;y<grid.height;y++)for(const x of [0,grid.width])
    assert.ok(grid.boundaries.some(e=>e.axis==='x'&&e.x===x&&e.y===y&&e.kind==='wall'));
});
