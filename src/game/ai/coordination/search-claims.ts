import type { Cell, Grid } from '../../world/grid.ts';
import type { SearchClaim } from '../radio.ts';
export function searchAssignment(grid: Grid, id: string, origin: Cell, tick: number, claims: Iterable<SearchClaim>) {
  const nearby = [...claims].filter(c => c.sourceId !== id && c.expiresAt > tick && c.origin !== undefined && (() => { const a = grid.point(c.origin!), b = grid.point(origin); return Math.hypot(a.x - b.x, a.y - b.y) <= 6; })());
  return { watchExit: nearby.some(c => c.sourceId.localeCompare(id) < 0), reserved: new Set(nearby.flatMap(c => c.destination === undefined ? [] : [c.destination])) };
}
