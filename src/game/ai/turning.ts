import type { Vector } from '../world/grid.ts';

function angleBetween(from: Vector, to: Vector): number {
  const delta = Math.atan2(to.y, to.x) - Math.atan2(from.y, from.x);
  const wrapped = Math.atan2(Math.sin(delta), Math.cos(delta));
  // Make an exact about-face deterministic: down → left → up.
  return Math.abs(Math.abs(wrapped) - Math.PI) < 1e-9 ? Math.PI : wrapped;
}

export function facingMatches(from: Vector, to: Vector): boolean {
  return Math.abs(angleBetween(from, to)) < 1e-9;
}

/** Limit the actual sensing direction, independently of movement and intended facing. */
export function turnToward(from: Vector, to: Vector, maxDegrees: number): Vector {
  const length = Math.hypot(to.x, to.y);
  if (!length) return { ...from };
  const delta = angleBetween(from, to), limit = maxDegrees * Math.PI / 180;
  if (Math.abs(delta) <= limit + 1e-9) return { x: to.x / length, y: to.y / length };
  const angle = Math.atan2(from.y, from.x) + Math.sign(delta) * limit;
  return { x: Math.cos(angle), y: Math.sin(angle) };
}
