import { Grid } from '../game/world/grid.ts';
import { Game } from '../game/simulation/game.ts';
import { createGuardController } from '../game/ai/guard-machine.ts';
import type { Scenario } from '../scenarios/scenario.ts';

/** Unplaced draft actors are preview-only placeholders, never written into the level. */
export function draftPreview(draft: Scenario) {
  const grid = new Grid(draft.rows, draft.boundaries), first = draft.guards[0];
  const level = {grid, spawn:draft.spawn, exit:draft.exit, objective:draft.objective, guards:draft.guards, civilians:draft.civilians, fixtures:draft.fixtures, guardSpawn:first?.spawn??draft.spawn, guardFacing:first?.facing??{x:1,y:0}, patrol:first?.patrol??[], searchAreas:draft.searchAreas};
  const fallback = grid.walkable[0] ?? 0;
  const previewGrid = grid.walkable.length ? grid : new Grid(draft.rows.map((row,y)=>y===0?'.'+row.slice(1):row),draft.boundaries);
  const placed = (cell:number) => grid.isWalkable(cell) ? cell : fallback;
  const guards = draft.guards.map(g=>({...g,spawn:placed(g.spawn),patrol:g.patrol.map(placed)}));
  const game = new Game(guards.map(()=>createGuardController()), {...level,grid:previewGrid,spawn:placed(draft.spawn),objective:placed(draft.objective),exit:placed(draft.exit),guards},draft.seed);
  try {
    const state=game.snapshot();
    return {level,state:{...state,player:draft.spawn,playerPosition:{x:draft.spawn<0?-1:state.playerPosition.x,y:draft.spawn<0?-1:state.playerPosition.y},guards:state.guards.filter(g=>grid.isWalkable(draft.guards.find(d=>d.id===g.id)!.spawn)),patrol:(draft.guards[0]?.patrol??[]).filter(c=>grid.isWalkable(c)),interactions:[]}};
  } finally {game.dispose();}
}
