import { AI } from '../config/ai-config.ts';
import type { Cell, Grid, Vector } from './grid.ts';

export type Fixture = Readonly<{
  id: string; name: string; cell: Cell;
} & ({ kind: 'light'; radius: number } | { kind: 'case'; movedCell: Cell } | { kind: 'door' } | { kind: 'switch'; lightIds: readonly string[] })>;
export type FixtureState = Fixture & Readonly<{ changed: boolean; revision: number; position: Cell; changedBy: string | null }>;
export type EnvironmentalClue = Readonly<{ id: string; cell: Cell; kind: 'disabled-light' | 'moved-object' | 'opened-door' | 'spent-decoy'; name: string; fixtureId: string; occurrences?: number; soundId?: string }>;
export type GuardEnvironmentActions = Readonly<{
  doorAt: (cell: Cell) => Readonly<{ id: string; name: string }> | undefined;
  doorState?: (cell: Cell) => Readonly<{id: string; open: boolean}> | undefined;
  doorOccupied?: (cell: Cell) => boolean;
  closeDoor?: (id: string, from: Cell) => void;
  replaceBulb?: (id: string, from: Cell) => void;
  lightTarget?: (id:string, replace:boolean) => Cell;
  restoreLight: (id: string, from: Cell) => void;
  openDoor: (id: string, from: Cell) => void;
}>;
export type Interaction = Readonly<{ id: string; label: string }>;

/** Shared tile coverage for lamp rendering and darkness rules. */
export function lightCoverage(grid: Grid, light: Extract<Fixture, {kind: 'light'}>, blocked: ReadonlySet<Cell>): Cell[] {
  const origin = grid.point(light.cell);
  return grid.walkable.filter(cell => {
    const p = grid.point(cell);
    return Math.hypot(p.x-origin.x,p.y-origin.y) <= light.radius && grid.lineClear(light.cell,cell,blocked);
  });
}

/** Persistent physical state. Guard discovery is tracked separately from player actions. */
export class Environment {
  private fixtures: FixtureState[];
  private disturbanceHistory = new Map<string, {tick: number; count: number}>();
  private discovered = new Map<string, Set<string>>();
  private readonly grid: Grid;
  constructor(grid: Grid, fixtures: readonly Fixture[] = []) {
    this.grid = grid;
    if (new Set(fixtures.map(f => f.id)).size !== fixtures.length || fixtures.some(f => !grid.isWalkable(f.cell) || (f.kind === 'case' && !grid.isWalkable(f.movedCell)))) throw new Error('Environmental fixtures need unique IDs and valid floor positions.');
    this.fixtures = fixtures.map(f => ({...f, changed: false, revision: 0, position: f.cell, changedBy: null}));
  }
  relocate(id:string,position:Cell): void {
    const f=this.fixtures.find(item=>item.id===id);if(!f)throw new Error('Unknown fixture');
    const from=this.grid.point(f.position),to=this.grid.point(position),dx=to.x-from.x,dy=to.y-from.y;
    const translate=(cell:Cell)=>{const p=this.grid.point(cell),x=p.x+dx,y=p.y+dy;if(x<0||x>=this.grid.width||y<0||y>=this.grid.height||!this.grid.isWalkable(this.grid.cell(x,y)))throw new Error('A moved case needs valid floor tiles for both positions.');return this.grid.cell(x,y);};
    let next:FixtureState;
    if(f.kind==='case') {
      const other=f.changed?f.cell:f.movedCell;
      let translated:Cell|undefined;
      try{translated=translate(other);}catch{translated=this.grid.neighbours[position].find(c=>!this.fixtures.some(item=>item.id!==id&&item.position===c));}
      if(translated===undefined)throw new Error('A case needs a free adjacent floor tile.');
      next={...f,position,cell:f.changed?translated:position,movedCell:f.changed?position:translated};
    }else next={...f,cell:position,position};
    this.fixtures=this.fixtures.map(item=>item.id===id?next:item);
  }
  private controller(id:string) { return this.fixtures.find(f=>f.kind==='switch'&&f.lightIds.includes(id)); }
  lightTarget(id:string,replace=false): Cell {
    const lamp=this.fixtures.find(f=>f.id===id)!;
    return !replace?(this.controller(id)?.cell??lamp.cell):lamp.cell;
  }
  private switchOff(f:Extract<FixtureState,{kind:'switch'}>):boolean {
    return !f.lightIds.some(id=>this.fixtures.some(l=>l.id===id&&!l.changed));
  }
  private setLights(ids:readonly string[],off:boolean,by:string) {
    this.fixtures=this.fixtures.map(f=>f.kind==='light'&&ids.includes(f.id)&&f.changed!==off?{...f,changed:off,changedBy:by,revision:f.revision+1}:f);
  }
  snapshot(): readonly FixtureState[] { return this.fixtures.map(f => ({...f,...(f.kind==='switch'?{changed:this.switchOff(f)}:{})})); }
  interactions(player: Cell): readonly Interaction[] {
    const nearby = new Set([player,...this.grid.neighbours[player]]);
    return this.snapshot().filter(f => nearby.has(f.position)&&(f.kind!=='light'||!this.controller(f.id))).map(f => ({id:f.id,label:f.kind === 'door' ? `${f.changed ? 'Close' : 'Open'} ${f.name}` : (f.kind === 'light'||f.kind==='switch') ? `${f.changed ? 'Switch on' : 'Switch off'} ${f.name}` : `${f.changed ? 'Put back' : 'Move'} ${f.name}`}));
  }
  interact(id: string, player: Cell, occupied: ReadonlySet<Cell> = new Set([player])): string | null {
    if (!this.interactions(player).some(i => i.id === id)) return null;
    const fixture = this.fixtures.find(f => f.id === id)!;
    if(fixture.kind==='switch'){const off=!this.switchOff(fixture);this.setLights(fixture.lightIds,off,'player');return `${fixture.name}: lights switched ${off?'off':'on'}.`;}
    if (fixture.kind === 'door' && fixture.changed && occupied.has(fixture.cell)) return 'Cannot close an occupied doorway.';
    const changed = !fixture.changed;
    this.fixtures = this.fixtures.map(f => f.id === id ? {...f,changed,changedBy:'player',revision:f.revision+1,position:f.kind === 'case' && changed ? f.movedCell : f.cell} : f);
    return `${fixture.name}: ${fixture.kind === 'door' ? (changed ? 'door opened' : 'door closed') : fixture.kind === 'light' ? (changed ? 'light switched off' : 'light restored') : (changed ? 'case moved' : 'case put back')}.`;
  }
  closedDoors(): ReadonlySet<Cell> { return new Set(this.fixtures.filter(f => f.kind === 'door' && !f.changed).map(f => f.cell)); }
  doorAt(cell: Cell): Readonly<{ id: string; name: string }> | undefined {
    const door = this.fixtures.find(f => f.kind === 'door' && f.cell === cell && !f.changed);
    return door && { id: door.id, name: door.name };
  }
  doorState(cell: Cell): Readonly<{id: string; open: boolean}> | undefined {
    const door = this.fixtures.find(f => f.kind === 'door' && f.cell === cell);
    return door && {id:door.id,open:door.changed};
  }
  guardAction(id: string, from: Cell, guardId: string, kind: 'restore-light' | 'replace-bulb' | 'open-door' | 'close-door', occupied: ReadonlySet<Cell> = new Set([from])): string | null {
    const fixture = this.fixtures.find(f => f.id === id);
    if(!fixture)return null;
    const target=kind==='restore-light'?this.lightTarget(id):fixture.cell;
    if(from!==target&&!this.grid.neighbours[from].includes(target))return null;
    if (kind === 'restore-light' || kind === 'replace-bulb' ? fixture.kind !== 'light' || !fixture.changed : fixture.kind !== 'door' || (kind === 'open-door' ? fixture.changed : !fixture.changed || occupied.has(fixture.cell))) return null;
    if(kind==='restore-light'){const control=this.controller(id);if(control?.kind==='switch'){this.setLights(control.lightIds,false,guardId);return `Guard ${guardId} restored ${fixture.name} using ${control.name}.`;}}
    this.fixtures = this.fixtures.map(f => f.id === id ? {...f,changed:kind === 'open-door',changedBy:guardId,revision:f.revision+1} : f);
    return `Guard ${guardId} ${kind === 'replace-bulb' ? 'replaced the bulb in' : kind === 'restore-light' ? 'restored' : kind === 'open-door' ? 'opened' : 'closed'} ${fixture.name}.`;
  }
  illumination(): readonly number[] {
    const brightness = Array<number>(this.grid.size).fill(0), blocked = this.closedDoors();
    for (const light of this.fixtures) if(light.kind==='light'&&!light.changed) {
      const origin=this.grid.point(light.cell);
      for(const cell of lightCoverage(this.grid,light,blocked)) {
        const p=this.grid.point(cell);
        const strength=Math.max(0,1-Math.hypot(p.x-origin.x,p.y-origin.y)/(light.radius+.5));
        brightness[cell]=Math.min(1,brightness[cell]+strength);
      }
    }
    // Stabilize exact exposure boundaries against floating-point falloff error.
    return brightness.map(value=>Math.round(value*1e12)/1e12);
  }
  darkCells(): ReadonlySet<Cell> {
    const brightness=this.illumination();
    return new Set(this.grid.walkable.filter(cell=>brightness[cell]<.15));
  }
  discover(guardId: string, visible: ReadonlySet<Cell>, tick = 0): readonly EnvironmentalClue[] {
    const known = this.discovered.get(guardId) ?? new Set<string>();
    this.discovered.set(guardId,known);
    const clues: EnvironmentalClue[] = [];
    for (const f of this.fixtures) {
      const id = `environment:${f.id}:${f.revision}`;
      if (!f.changed || (f.kind === 'door' && f.changedBy !== 'player') || !visible.has(f.position) || known.has(id)) continue;
      known.add(id);
      let occurrences: number | undefined;
      if (f.kind === 'light'||f.kind==='door') {
        const key = `${guardId}:${f.id}`, previous = this.disturbanceHistory.get(key);
        occurrences = previous && tick-previous.tick <= (f.kind==='door'?AI.disturbanceMemoryTicks:AI.lightOutageMemoryTicks) ? previous.count+1 : 1;
        this.disturbanceHistory.set(key,{tick,count:occurrences});
      }
      clues.push({id,fixtureId:f.id,cell:f.position,kind:f.kind === 'light' ? 'disabled-light' : f.kind === 'door' ? 'opened-door' : 'moved-object',name:f.name,occurrences});
    }
    return clues;
  }
}

/** Illumination changes acquisition speed, never the geometric field of view. */
export function visibleInLight(grid: Grid, origin: Cell, facing: Vector, range: number, _dark: ReadonlySet<Cell>, blocked: ReadonlySet<Cell> = new Set()): Set<Cell> {
  return grid.visibleFrom(origin,facing,range,blocked);
}
