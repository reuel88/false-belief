import type { Vector } from '../game/world/grid.ts';
import { tile } from './board-geometry.ts';

export type BoardView = 'top-down' | 'isometric';
export const ISO_PADDING = { x: 16, y: 72 };

/** Coordinates are in board pixels; simulation coordinates remain unchanged. */
export function projectIsometric(point: Vector, rows: number): Vector {
  return { x: point.x - point.y + rows * tile + ISO_PADDING.x, y: (point.x + point.y) / 2 + ISO_PADDING.y };
}
export function unprojectIsometric(point: Vector, rows: number): Vector {
  const x = point.x - rows * tile - ISO_PADDING.x, y = point.y - ISO_PADDING.y;
  return { x: y + x / 2, y: y - x / 2 };
}
export function isometricBounds(columns: number, rows: number) {
  return { width: (columns + rows) * tile + ISO_PADDING.x * 2, height: (columns + rows) * tile / 2 + ISO_PADDING.y + 24 };
}
export function isometricTransform(rows: number): string {
  return `matrix(1 .5 -1 .5 ${rows * tile + ISO_PADDING.x} ${ISO_PADDING.y})`;
}
export function projectDirection(direction: Vector): Vector {
  return { x: direction.x - direction.y, y: (direction.x + direction.y) / 2 };
}
/** Free movement follows screen directions; legacy grid movement keeps its four map axes. */
export function movementForView(direction: Vector, view: BoardView, freeMovement: boolean): Vector {
  if (view === 'top-down' || !freeMovement) return direction;
  const x = direction.y + direction.x / 2, y = direction.y - direction.x / 2;
  const length = Math.hypot(x, y);
  return length ? { x: x / length, y: y / length } : { x: 0, y: 0 };
}
