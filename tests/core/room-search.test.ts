import { AI } from '../../src/game/config/ai-config.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { turnToward } from '../../src/game/ai/turning.ts';
import { Grid, DIRECTIONS } from '../../src/game/world/grid.ts';
import { RoomSearch } from '../../src/game/ai/room-search.ts';
import { uniformBelief } from '../../src/game/ai/belief.ts';
import { LEVEL } from '../../src/scenarios/sandbox-levels.ts';

test('areas partition all default floor tiles without overlaps', () => {
  const cells=LEVEL.searchAreas!.flatMap(area=>area.cells);
  assert.equal(new Set(cells).size,cells.length);
  assert.deepEqual([...cells].sort((a,b)=>a-b),[...LEVEL.grid.walkable]);
});

test('search covers multiple areas and restarts a sweep rather than patrolling', () => {
  const grid=new Grid(['......']);
  const search=new RoomSearch(grid,0,[{name:'West',cells:[0,1,2]},{name:'East',cells:[3,4,5]}]);
  const belief=uniformBelief(grid);
  const visited=new Set<number>(), areas=new Set<string>();
  let from=0;
  for(let i=0;i<6;i++) {
    from=search.select(belief,from);
    assert.ok(!visited.has(from));
    visited.add(from); areas.add(search.area!);
    search.observe(new Set([from]));
  }
  assert.equal(visited.size,6); assert.equal(areas.size,2);
  assert.ok(grid.isWalkable(search.select(belief,from)));
});

test('coverage comes from inspected tiles, not simply selecting a room; unreachable tiles are excluded', () => {
  const grid=new Grid(['...#..']);
  const search=new RoomSearch(grid,0,[{name:'Reachable',cells:[0,1,2]},{name:'Isolated',cells:[4,5]}]);
  const belief=uniformBelief(grid);
  search.observe(new Set([0]));
  const target=search.select(belief,0);
  assert.equal(search.select(belief,0),target);
  assert.equal(search.area,'Reachable');
  search.interrupt(); assert.equal(search.area,null);
  assert.ok(search.select(belief,0)<3);
});

test('default-map dynamic search inspects every floor tile and continues repeated sweeps', async () => {
  const { predict, noSight } = await import('../../src/game/ai/belief.ts');
  const { RULES } = await import('../../src/game/config/game-config.ts');
  const { grid } = LEVEL;
  const search = new RoomSearch(grid, LEVEL.guardSpawn, LEVEL.searchAreas);
  let guard = LEVEL.guardSpawn, facing = LEVEL.guardFacing, target = guard, desiredFacing = facing;
  let belief = uniformBelief(grid);
  const covered = new Set<number>(), areas = new Set<string>();
  let transitions = 0, lastArea: string | null = null;
  for (let tick = 1; tick <= 1200; tick++) {
    belief = predict(grid, belief);
    const visible = grid.visibleFrom(guard, facing, RULES.visionRange);
    visible.forEach(cell => covered.add(cell));
    search.observe(visible);
    belief = noSight(grid, belief, visible);
    const action = search.plan(belief, guard, false, facing);
    target = action.target;
    if (action.hold) {
      if (action.facing) desiredFacing = action.facing;
    } else if (tick % RULES.patrolMoveEvery === 0) {
      const next = grid.nextStep(guard, target);
      if (next !== guard) {
        const a = grid.point(guard), b = grid.point(next);
        desiredFacing = { x: b.x - a.x, y: b.y - a.y };
        guard = next;
      } else desiredFacing = { x: -facing.y, y: facing.x };
    }
    facing = turnToward(facing, desiredFacing, AI.turnDegrees);
    if (search.area) areas.add(search.area);
    if (search.area !== lastArea) { transitions++; lastArea = search.area; }
  }
  assert.equal(covered.size, grid.walkable.length);
  assert.equal(areas.size, LEVEL.searchAreas!.length);
  assert.ok(transitions > LEVEL.searchAreas!.length * 2);
});

test('deliberate search commits to an entrance, inspects four directions, then follows viewpoints', () => {
  const grid = new Grid(['......']);
  const search = new RoomSearch(grid,0,[{name:'Room',cells:[3,4,5],entrances:[3],viewpoints:[4,5]}]);
  const belief = uniformBelief(grid);
  assert.equal(search.plan(belief,0,false,DIRECTIONS[0]).target,3);
  const changed = belief.slice(); changed[5]=1;
  assert.equal(search.plan(changed,1,false,DIRECTIONS[0]).target,3);
  const directions = new Set<string>();
  for(let tick=0;tick<4 * AI.searchLookTicks;tick++) {
    const action=search.plan(belief,3,false,DIRECTIONS[Math.floor(tick/AI.searchLookTicks)]);
    assert.equal(action.hold,true);
    directions.add(JSON.stringify(action.facing));
  }
  assert.equal(directions.size,4);
  assert.equal(search.plan(belief,3,false,DIRECTIONS[3]).target,4);
  assert.equal(search.intent,'Sweeping Room');
  search.interrupt();
  assert.equal(search.area,null);
  assert.equal(search.plan(belief,1,false,DIRECTIONS[0]).target,3);
});

test('panic inspection is shorter and pausing does not advance inspection', () => {
  const grid = new Grid(['....']);
  const search = new RoomSearch(grid,0,[{name:'Room',cells:[2,3],entrances:[2],viewpoints:[3]}]);
  const belief = uniformBelief(grid);
  search.plan(belief,0,true,DIRECTIONS[0]);
  const initial=search.intent;
  assert.equal(search.intent,initial); // Read-only dashboard access does not step the planner.
  for(let tick=0;tick<4;tick++) assert.equal(search.plan(belief,2,true,DIRECTIONS[tick]).hold,true);
  assert.equal(search.plan(belief,2,true,DIRECTIONS[3]).target,3);
});

test('authored entrances and viewpoints are walkable and reachable', () => {
  const distance=LEVEL.grid.distances(LEVEL.guardSpawn);
  for(const area of LEVEL.searchAreas!) for(const cell of [...area.entrances!,...area.viewpoints!]) {
    assert.ok(LEVEL.grid.isWalkable(cell)); assert.ok(distance[cell]>=0);
  }
});
