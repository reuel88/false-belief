import { AI } from '../config/ai-config.ts';
import type { Cell, Grid, Vector } from '../world/grid.ts';
import { DIRECTIONS } from '../world/grid.ts';
import type { Belief } from './belief.ts';
import { facingMatches } from './turning.ts';

export type SearchArea = Readonly<{ lighting?: 'manual'|'occupied'|'always-on'; name: string; cells: readonly Cell[]; entrances?: readonly Cell[]; viewpoints?: readonly Cell[]; }>;

/** Sequential area coverage; only actual empty visual observations mark tiles checked. */
export class RoomSearch {
  private route: Cell[] = [];
  private avoided = new Set<string>();
  setClaims(areas: readonly string[]): void {
    this.avoided = new Set(areas);
    if (this.active && this.avoided.has(this.active.name) && this.areas.some(a => !this.avoided.has(a.name) && a.cells.some(c => this.reachable.has(c) && !this.checked.has(c)))) this.interrupt();
  }
  private plannedArea: SearchArea | undefined;
  private destination: Cell | null = null;
  private looking = 0;
  private entering = false;
  private description = 'Choosing next search area';
  get intent(): string { return this.description; }
  private checked = new Set<Cell>();
  private active: SearchArea | undefined;
  private reachable: Set<Cell>;
  readonly areas: readonly SearchArea[];
  private readonly grid: Grid;
  constructor(grid: Grid, origin: Cell, areas?: readonly SearchArea[]) {
    this.grid = grid;
    const distances = grid.distances(origin);
    this.reachable = new Set(grid.walkable.filter(cell => distances[cell] >= 0));
    this.areas = areas ?? [{ name: 'Connected floor', cells: [...this.reachable] }];
  }
  get area(): string | null { return this.active?.name ?? null; }
  observe(cells: ReadonlySet<Cell>): void { for (const cell of cells) this.checked.add(cell); }
  reset(origin: Cell): void {
    const distances = this.grid.distances(origin);
    this.reachable = new Set(this.grid.walkable.filter(cell => distances[cell] >= 0));
    this.checked.clear(); this.avoided.clear(); this.interrupt();
  }
  interrupt(): void {
    this.active = undefined; this.plannedArea = undefined; this.destination = null;
    this.route = []; this.looking = 0; this.description = 'Following new evidence';
  }
  /** Called once per simulation tick. Movement and actual perception remain external. */
  plan(belief: Belief, from: Cell, panic: boolean, currentFacing: Vector, searchLookTicks: number = AI.searchLookTicks): { target: Cell; hold: boolean; facing?: Vector; } {
    const dwell = panic ? AI.panicLookTicks : searchLookTicks;
    if (this.destination !== null && from === this.destination) {
      if (this.looking < 4 * dwell) {
        const facing = DIRECTIONS[Math.floor(this.looking / dwell)];
        if (facingMatches(currentFacing, facing)) this.looking++;
        this.description = `Checking ${this.entering ? 'entrance' : 'corners'} in ${this.active?.name}`;
        return { target: from, hold: true, facing };
      }
      this.destination = null; this.looking = 0; this.entering = false;
    }
    if (this.destination === null) {
      const fallback = this.select(belief, from);
      if (this.plannedArea !== this.active) {
        this.plannedArea = this.active;
        this.route = [...(this.active?.viewpoints ?? [])].filter(c => this.reachable.has(c));
        if (this.active && !this.active.cells.includes(from)) {
          const distance = this.grid.distances(from);
          const entrance = [...(this.active.entrances ?? [])].filter(c => distance[c] >= 0)
            .sort((a, b) => distance[a] - distance[b])[0];
          if (entrance !== undefined) { this.route.unshift(entrance); this.entering = true; }
        }
      }
      this.destination = this.route.shift() ?? fallback;
    }
    this.description = `${this.entering ? 'Entering' : 'Sweeping'} ${this.active?.name ?? 'connected floor'}`;
    return { target: this.destination, hold: false };
  }
  select(belief: Belief, from: Cell): Cell {
    const distance = this.grid.distances(from);
    const unchecked = (area: SearchArea) => area.cells.filter(c => this.reachable.has(c) && !this.checked.has(c));
    if (!this.areas.some(area => unchecked(area).length)) {
      this.checked.clear();
      this.active = undefined;
    }
    if (!this.active || !unchecked(this.active).length) {
      const available = this.areas.filter(area => unchecked(area).length);
      const unclaimed = available.filter(area => !this.avoided.has(area.name));
      this.active = (unclaimed.length ? unclaimed : available).map(area => {
        const cells = unchecked(area);
        const mass = cells.reduce((sum, cell) => sum + belief[cell], 0);
        return { area, score: (mass + .001 * cells.length) / (1 + Math.min(...cells.map(c => distance[c]))) };
      }).sort((a, b) => b.score - a.score)[0]?.area;
    }
    if (!this.active) return from;
    return unchecked(this.active).sort((a, b) =>
      (belief[b] + .001) / (1 + distance[b]) - (belief[a] + .001) / (1 + distance[a]))[0] ?? from;
  }
}
