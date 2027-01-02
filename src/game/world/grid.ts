import {doorProperties,validDoorDefinition} from './door-definition.ts';
import { edgeUnits, segmentHitsEdge } from './edge-geometry.ts';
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
  readonly voids: ReadonlySet<Cell>;
  readonly walkable: readonly Cell[];
  readonly neighbours: readonly (readonly Cell[])[];

  readonly boundaries: readonly Boundary[];
  private readonly boundaryTokens = new Map<string, number>();
  private readonly verticalEdges: (Boundary | undefined)[] = [];
  private readonly horizontalEdges: (Boundary | undefined)[] = [];

  constructor(rows: readonly string[], boundaries: readonly Boundary[] = []) {
    if (!rows.length || !rows[0].length || rows.some(row => row.length !== rows[0].length)) {
      throw new Error('Map must be a nonempty rectangle.');
    }
    this.width = rows[0].length;
    this.height = rows.length;
    this.size = this.width * this.height;
    const ids=new Set<string>(),edges=new Set<string>();
    for(const edge of boundaries){
      const length=edge.length??1;
      if(!Number.isInteger(length)||length<1||length>Math.max(this.width,this.height))throw new Error('Invalid boundary length.');
      const units=edgeUnits(edge);
      const key=`${edge.axis}:${edge.x}:${edge.y}`;
      if(!validDoorDefinition(edge.door)||(edge.kind!=='door'&&edge.door!==undefined)||units.some(e=>edges.has(`${e.axis}:${e.x}:${e.y}`))||!edge.id||ids.has(edge.id)||edges.has(key)||!['wall','door'].includes(edge.kind)||!['x','y'].includes(edge.axis)||!Number.isInteger(edge.x)||!Number.isInteger(edge.y)||edge.x<0||edge.y<0||edge.x>this.width-(edge.axis==='y'?length:0)||edge.y>this.height-(edge.axis==='x'?length:0))throw new Error('Invalid or duplicate tile boundary.');
      ids.add(edge.id);for(const e of units)edges.add(`${e.axis}:${e.x}:${e.y}`);
    }
    this.boundaries=boundaries.map(edge=>({...edge}));
    this.boundaries.forEach((edge,index)=>{
      this.boundaryTokens.set(edge.id,-2-index);
      for(const unit of edgeUnits(edge))(edge.axis==='x'?this.verticalEdges:this.horizontalEdges)[unit.y*(this.width+1)+unit.x]=edge;
    });
    const walls = new Set<Cell>(), voids = new Set<Cell>();
    rows.forEach((row, y) => [...row].forEach((tile, x) => {
      if (tile === '#') walls.add(this.cell(x, y));
      if (tile === ' ') voids.add(this.cell(x, y));
    }));
    this.walls = walls;
    this.voids = voids;
    this.walkable = Array.from({ length: this.size }, (_, i) => i).filter(i => !walls.has(i) && !voids.has(i));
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
    return Number.isInteger(cell) && cell >= 0 && cell < this.size && !this.walls.has(cell) && !this.voids.has(cell);
  }

  /** Negative blocker tokens represent closed boundary doors without occupying either floor cell. */
  edgeToken(id:string):number { return this.boundaryTokens.get(id)??-1; }
  edgeBetween(from:Cell,to:Cell):Boundary|undefined {
    const a=this.point(from),b=this.point(to);
    if(Math.abs(a.x-b.x)+Math.abs(a.y-b.y)!==1)return undefined;
    const axis=a.x===b.x?'y':'x',x=Math.max(a.x,b.x),y=Math.max(a.y,b.y);
    return (axis==='x'?this.verticalEdges:this.horizontalEdges)[y*(this.width+1)+x];
  }
  edgeBlocked(edge:Boundary,blocked:ReadonlySet<Cell>):boolean {return edge.kind==='wall'||blocked.has(this.edgeToken(edge.id));}
  edgeLineClear(a:Vector,b:Vector,blocked:ReadonlySet<Cell>=new Set(),purpose:'physical'|'optical'='optical'):boolean {
    // Visit integer grid lines crossed by the segment, rather than every wall.
    // Keep the exact intersection predicate for tangent and collinear corners.
    for (const axis of ['x','y'] as const) {
      const other=axis==='x'?'y':'x',delta=b[axis]-a[axis];
      const limit=axis==='x'?this.width:this.height;
      for(let line=Math.max(0,Math.ceil(Math.min(a[axis],b[axis])-1e-10));line<=Math.min(limit,Math.floor(Math.max(a[axis],b[axis])+1e-10));line++){
        const parallel=Math.abs(delta)<1e-10;
        const along=parallel?0:a[other]+(b[other]-a[other])*(line-a[axis])/delta;
        const low=parallel?Math.min(a[other],b[other]):along;
        const high=parallel?Math.max(a[other],b[other]):along;
        for(let unit=Math.max(0,Math.floor(low-1e-10));unit<=Math.min((axis==='x'?this.height:this.width)-1,Math.floor(high+1e-10));unit++){
          const edge=axis==='x'?this.verticalEdges[unit*(this.width+1)+line]:this.horizontalEdges[line*(this.width+1)+unit];
          if(edge&&!(purpose==='optical'&&edge.kind==='door'&&doorProperties(edge.door).material==='glass')&&this.edgeBlocked(edge,blocked)&&segmentHitsEdge(a,b,edge))return false;
        }
      }
    }
    return true;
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

  /** Reconstruct a whole route from one BFS, preserving nextStep's tie ordering. */
  path(from: Cell, destination: Cell, blocked: ReadonlySet<Cell> = new Set()): Cell[] {
    const path = [from];
    if (from === destination || !this.isWalkable(from)) return path;
    const distance = this.distances(destination, blocked);
    let cell = from;
    while (distance[cell] > 0) {
      const next = this.neighbours[cell].find(next => distance[next] === distance[cell] - 1);
      if (next === undefined) break;
      path.push(next);
      cell = next;
    }
    return path;
  }

  /** Grid ray from centre to centre. No seeing diagonally through wall corners. */
  lineClear(from: Cell, to: Cell, blocked: ReadonlySet<Cell> = new Set(),purpose:'physical'|'optical'='optical'): boolean {
    const clear = (cell: Cell) => this.isWalkable(cell) && !blocked.has(cell);
    if (!clear(from) || !clear(to)) return false;
    const a = this.point(from), b = this.point(to);
    if(!this.edgeLineClear({x:a.x+.5,y:a.y+.5},{x:b.x+.5,y:b.y+.5},blocked,purpose))return false;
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
