import { segmentHitsEdge } from './edge-geometry.ts';
import type { Boundary } from './edge-geometry.ts';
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

  readonly boundaries: readonly Boundary[];

  constructor(rows: readonly string[], boundaries: readonly Boundary[] = []) {
    if (!rows.length || !rows[0].length || rows.some(row => row.length !== rows[0].length)) {
      throw new Error('Map must be a nonempty rectangle.');
    }
    this.width = rows[0].length;
    this.height = rows.length;
    this.size = this.width * this.height;
    const ids=new Set<string>(),edges=new Set<string>();
    for(const edge of boundaries){
      const key=`${edge.axis}:${edge.x}:${edge.y}`;
      if(!edge.id||ids.has(edge.id)||edges.has(key)||!['wall','door'].includes(edge.kind)||!['x','y'].includes(edge.axis)||!Number.isInteger(edge.x)||!Number.isInteger(edge.y)||edge.x<0||edge.y<0||edge.x>this.width-(edge.axis==='y'?1:0)||edge.y>this.height-(edge.axis==='x'?1:0))throw new Error('Invalid or duplicate tile boundary.');
      ids.add(edge.id);edges.add(key);
    }
    this.boundaries=boundaries.map(edge=>({...edge}));
    const walls = new Set<Cell>();
    rows.forEach((row, y) => [...row].forEach((tile, x) => {
      if (tile === '#') walls.add(this.cell(x, y));
    }));
    this.walls = walls;
    this.walkable = Array.from({ length: this.size }, (_, i) => i).filter(i => !walls.has(i));
    this.neighbours = Array.from({ length: this.size }, (_, i) => {
      if (!this.isWalkable(i)) return [];
      const { x, y } = this.point(i);
      return DIRECTIONS.map(d => this.cell(x + d.x, y + d.y)).filter(c => this.isWalkable(c)&&this.edgeBetween(i,c)?.kind!=='wall');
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

  /** Negative blocker tokens represent closed boundary doors without occupying either floor cell. */
  edgeToken(id:string):number { const index=this.boundaries.findIndex(edge=>edge.id===id);return index<0?-1:-2-index; }
  edgeBetween(from:Cell,to:Cell):Boundary|undefined {
    const a=this.point(from),b=this.point(to);
    if(Math.abs(a.x-b.x)+Math.abs(a.y-b.y)!==1)return undefined;
    const axis=a.x===b.x?'y':'x',x=Math.max(a.x,b.x),y=Math.max(a.y,b.y);
    return this.boundaries.find(edge=>edge.axis===axis&&edge.x===x&&edge.y===y);
  }
  edgeBlocked(edge:Boundary,blocked:ReadonlySet<Cell>):boolean {return edge.kind==='wall'||blocked.has(this.edgeToken(edge.id));}
  edgeLineClear(a:Vector,b:Vector,blocked:ReadonlySet<Cell>=new Set()):boolean {
    return !this.boundaries.some(edge=>this.edgeBlocked(edge,blocked)&&segmentHitsEdge(a,b,edge));
  }
  move(cell: Cell, direction: Vector, blocked:ReadonlySet<Cell>=new Set()): Cell {
    if (Math.abs(direction.x) + Math.abs(direction.y) !== 1) return cell;
    const { x, y } = this.point(cell);
    const next = this.cell(x + direction.x, y + direction.y);
    const edge=this.edgeBetween(cell,next);
    return this.isWalkable(next)&&(!edge||!this.edgeBlocked(edge,blocked)) ? next : cell;
  }

  /** BFS: each edge is one walkable tile, including doors. */
  distances(origin: Cell, blocked:ReadonlySet<Cell>=new Set()): Int32Array {
    const result = new Int32Array(this.size).fill(-1);
    if (!this.isWalkable(origin)||blocked.has(origin)) return result;
    const queue = [origin];
    result[origin] = 0;
    for (let head = 0; head < queue.length; head++) {
      const cell = queue[head];
      for (const next of this.neighbours[cell]) {
        if (result[next] !== -1||blocked.has(next)) continue;
        result[next] = result[cell] + 1;
        queue.push(next);
      }
    }
    return result;
  }

  nextStep(from: Cell, destination: Cell, blocked:ReadonlySet<Cell>=new Set()): Cell {
    if (from === destination || !this.isWalkable(from)) return from;
    const distance = this.distances(destination,blocked);
    if (distance[from] <= 0) return from;
    return this.neighbours[from].find(next => distance[next] === distance[from] - 1) ?? from;
  }

  /** Grid ray from centre to centre. No seeing diagonally through wall corners. */
  lineClear(from: Cell, to: Cell, blocked: ReadonlySet<Cell> = new Set()): boolean {
    const clear = (cell: Cell) => this.isWalkable(cell) && !blocked.has(cell);
    if (!clear(from) || !clear(to)) return false;
    const a = this.point(from), b = this.point(to);
    if(!this.edgeLineClear({x:a.x+.5,y:a.y+.5},{x:b.x+.5,y:b.y+.5},blocked))return false;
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
