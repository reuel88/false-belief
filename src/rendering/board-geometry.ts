import {WORLD_SCALE} from '../game/config/world-scale.ts';
import type { Level } from '../game/world/level.ts';
import type { Cell } from '../game/world/grid.ts';
export const tile = WORLD_SCALE.pixelsPerMetre*WORLD_SCALE.metresPerTile;
export const centerFor = (grid: Level['grid']) => (cell: Cell) => { const { x, y } = grid.point(cell); return { x: (x + 0.5) * tile, y: (y + 0.5) * tile }; };
export const coordFor = (grid: Level['grid']) => (cell: Cell) => { const { x, y } = grid.point(cell); return `${x}, ${y}`; };
