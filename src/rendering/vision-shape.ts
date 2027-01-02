import type { Grid, Cell, Vector } from '../game/world/grid.ts';
import { AI } from '../game/config/ai-config.ts';
import { lineClearPoints } from '../game/world/movement.ts';
import { tile } from './board-geometry.ts';

// Grid instances are immutable. Weak ownership releases cached geometry with the level.
// Bound each grid's cache: replay and gameplay can continuously change actor positions.
const shapes = new WeakMap<Grid, Map<string,string>>();
const MAX_SHAPES = 256;

/** Sample the cone against the same solid geometry used by continuous perception. */
export function visionShape(grid: Grid, origin: Vector, facing: Vector, range: number, blocked: ReadonlySet<Cell>, degrees:number=AI.visionAngle): string {
  const key=JSON.stringify([origin.x,origin.y,facing.x,facing.y,range,degrees,[...blocked].sort((a,b)=>a-b)]);
  let cache=shapes.get(grid);
  if(!cache){cache=new Map();shapes.set(grid,cache);}
  const cached=cache.get(key);
  if(cached!==undefined)return cached;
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
  const result=points.map(p => `${p.x * tile},${p.y * tile}`).join(' ');
  if(cache.size>=MAX_SHAPES)cache.delete(cache.keys().next().value!);
  cache.set(key,result);
  return result;
}
