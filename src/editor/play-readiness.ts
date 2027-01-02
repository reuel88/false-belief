import { Grid } from '../game/world/grid.ts';
import type { Scenario } from '../scenarios/scenario.ts';

export type ReadinessTool = 'room' | 'player' | 'exit' | 'data' | 'edge-door';
export type ReadinessCheck = { id: string; label: string; complete: boolean; hint: string; tool: ReadinessTool };
export type PlayReadiness = { checks: ReadinessCheck[]; disconnectedCells: number[] };

/** Authoring guidance only. parseScenario remains the authority for play/export. */
export function playReadiness(draft: Scenario): PlayReadiness {
  const grid = new Grid(draft.rows, draft.boundaries);
  const remaining = new Set(grid.walkable), components: number[][] = [];
  while (remaining.size) {
    const cells = [remaining.values().next().value!];
    remaining.delete(cells[0]);
    for (let i = 0; i < cells.length; i++) {
      for (const next of grid.neighbours[cells[i]]) {
        if (remaining.delete(next)) cells.push(next);
      }
    }
    components.push(cells);
  }
  // Without a spawn, use the largest floor area as the reference area.
  const reference = components.find(cells => cells.includes(draft.spawn))
    ?? components.reduce<number[]>((largest, cells) => cells.length > largest.length ? cells : largest, []);
  const disconnectedCells = components.filter(cells => cells !== reference).flat();
  return {
    disconnectedCells,
    checks: [
      { id: 'floor', label: 'Build some floor', complete: grid.walkable.length > 0, hint: 'Drag on empty canvas to draw a room.', tool: 'room' },
      { id: 'player', label: 'Place the player start', complete: grid.isWalkable(draft.spawn), hint: 'Click a floor tile where the player should start.', tool: 'player' },
      { id: 'exit', label: 'Place an exit', complete: grid.isWalkable(draft.exit), hint: 'Click a floor tile for the escape point.', tool: 'exit' },
      { id: 'data', label: 'Place the objective', complete: grid.isWalkable(draft.objective) && draft.objective !== draft.spawn, hint: 'Place the data on a floor tile away from the player start.', tool: 'data' },
      { id: 'connections', label: 'Connect the floor areas', complete: components.length === 1, hint: 'Add doors through dividing walls, or draw a corridor between separated rooms. Furniture clearance is checked separately.', tool: 'edge-door' },
    ],
  };
}
