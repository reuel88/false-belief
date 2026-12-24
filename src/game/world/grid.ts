import { AI } from '../config/ai-config.ts';
export type Cell = number;
export type Vector = Readonly<{ x: number; y: number }>;
export const DIRECTIONS: readonly Vector[] = [
  { x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 },
];

export class Grid {
  readonly width: number;
  readonly height: number;
  readonly size: number;
  readonly walls: ReadonlySet<Cell>;
  readonly walkable: readonly Cell[];
  readonly neighbours: readonly (readonly Cell[])[];

  constructor(rows: readonly string[]) {
    if (!rows.length || !rows[0].length || rows.some(row => row.length !== rows[0].length)) {
      throw new Error('Map must be a nonempty rectangle.');
    }
    this.width = rows[0].length;
    this.height = rows.length;
    this.size = this.width * this.height;
    const walls = new Set<Cell>();
    rows.forEach((row, y) => [...row].forEach((tile, x) => {
      if (tile === '#') walls.add(this.cell(x, y));
    }));
    this.walls = walls;
    this.walkable = Array.from({ length: this.size }, (_, i) => i).filter(i => !walls.has(i));
    this.neighbours = Array.from({ length: this.size }, (_, i) => {
      if (!this.isWalkable(i)) return [];
      const { x, y } = this.point(i);
      return DIRECTIONS.map(d => this.cell(x + d.x, y + d.y)).filter(c => this.isWalkable(c));
    });
  }

  cell(x: number, y: number): Cell {
    return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < this.width && y < this.height
      ? y * this.width + x : -1;
  }

  point(cell: Cell): Vector { return { x: cell % this.width, y: Math.floor(cell / this.width) }; }

  isWalkable(cell: Cell): boolean {
    return Number.isInteger(cell) && cell >= 0 && cell < this.size && !this.walls.has(cell);
  }

  move(cell: Cell, direction: Vector): Cell {
    if (Math.abs(direction.x) + Math.abs(direction.y) !== 1) return cell;
    const { x, y } = this.point(cell);
    const next = this.cell(x + direction.x, y + direction.y);
    return this.isWalkable(next) ? next : cell;
  }

  /** BFS: each edge is one walkable tile, including doors. */
  distances(origin: Cell): Int32Array {
    const result = new Int32Array(this.size).fill(-1);
    if (!this.isWalkable(origin)) return result;
    const queue = [origin];
    result[origin] = 0;
    for (let head = 0; head < queue.length; head++) {
      const cell = queue[head];
      for (const next of this.neighbours[cell]) {
        if (result[next] !== -1) continue;
        result[next] = result[cell] + 1;
        queue.push(next);
      }
    }
    return result;
  }

  nextStep(from: Cell, destination: Cell): Cell {
    if (from === destination || !this.isWalkable(from)) return from;
    const distance = this.distances(destination);
    if (distance[from] <= 0) return from;
    return this.neighbours[from].find(next => distance[next] === distance[from] - 1) ?? from;
  }

  /** Grid ray from centre to centre. No seeing diagonally through wall corners. */
  lineClear(from: Cell, to: Cell, blocked: ReadonlySet<Cell> = new Set()): boolean {
    const clear = (cell: Cell) => this.isWalkable(cell) && !blocked.has(cell);
    if (!clear(from) || !clear(to)) return false;
    const a = this.point(from), b = this.point(to);
    let x = a.x, y = a.y;
    const dx = Math.abs(b.x - x), dy = Math.abs(b.y - y);
    const sx = Math.sign(b.x - x), sy = Math.sign(b.y - y);
    let ix = 0, iy = 0;
    while (ix < dx || iy < dy) {
      const decision = (1 + 2 * ix) * dy - (1 + 2 * iy) * dx;
      if (decision === 0) {
        if (!clear(this.cell(x + sx, y)) || !clear(this.cell(x, y + sy))) return false;
        x += sx; y += sy; ix++; iy++;
      } else if (decision < 0) { x += sx; ix++; }
      else { y += sy; iy++; }
      if (!clear(this.cell(x, y))) return false;
    }
    return true;
  }

  visibleFrom(origin: Cell, facing: Vector, range: number, blocked: ReadonlySet<Cell> = new Set()): Set<Cell> {
    const a = this.point(origin);
    const cells = new Set<Cell>();
    for (const cell of this.walkable) {
      const b = this.point(cell), dx = b.x - a.x, dy = b.y - a.y;
      const distance = Math.hypot(dx, dy);
      // A 90-degree cone; facing vectors have unit length.
      if (distance <= range && (distance === 0 || (dx * facing.x + dy * facing.y) >= distance * Math.cos(AI.visionAngle * Math.PI / 360) - 1e-9)
        && this.lineClear(origin, cell, blocked)) cells.add(cell);
    }
    return cells;
  }
}
