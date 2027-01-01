import test from 'node:test';
import assert from 'node:assert/strict';
import { EDGE_SANDBOX_LEVEL } from '../../src/scenarios/sandbox-levels.ts';
import { Environment, switchMount } from '../../src/game/world/environment.ts';

test('sandbox switches mount on solid walls and remain reachable from their room side',()=>{
 const level=EDGE_SANDBOX_LEVEL,env=new Environment(level.grid,level.fixtures);
 for(const f of env.snapshot().filter(f=>f.kind==='switch')){
  const mount=switchMount(level.grid,f);
  assert.ok(mount, f.id);assert.equal(mount.edge.kind,'wall');
  assert.ok(env.interactions(f.cell).some(i=>i.id===f.id),f.id);
 }
});
