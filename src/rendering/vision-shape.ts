import type { Grid, Cell, Vector } from '../game/world/grid.ts';
import { AI } from '../game/config/ai-config.ts';
import { lineClearPoints } from '../game/world/movement.ts';
import { tile } from './board-geometry.ts';

/** Sample the cone against the same solid geometry used by continuous perception. */
export function visionShape(grid: Grid, origin: Vector, facing: Vector, range: number, blocked: ReadonlySet<Cell>, degrees:number=AI.visionAngle): string {
  const heading = Math.atan2(facing.y, facing.x), angle = degrees * Math.PI / 180;
  const points = [origin];
  for (let ray = 0; ray <= 60; ray++) {
    const direction = heading - angle / 2 + angle * ray / 60;
    const point = (radius: number) => ({ x: origin.x + Math.cos(direction) * radius, y: origin.y + Math.sin(direction) * radius });
    let near = 0, far = range;
    if (lineClearPoints(grid, origin, point(range), blocked)) near = range;
    else for (let i = 0; i < 11; i++) {
      const middle = (near + far) / 2;
      if (lineClearPoints(grid, origin, point(middle), blocked)) near = middle;
      else far = middle;
    }
    points.push(point(near));
  }
  return points.map(p => `${p.x * tile},${p.y * tile}`).join(' ');
}
