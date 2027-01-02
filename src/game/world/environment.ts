import {doorDuration,canOperateDoor} from './door-definition.ts';
import {advanceDoorMotion,requestDoorMotion,doorIsPassable,type DoorMotion} from './door-motion.ts';
import type {SearchArea} from '../ai/room-search.ts';
import { fixtureCells } from './fixture-footprint.ts';
import { HEIGHTS, furnitureOccludes } from './elevation.ts';
import { closestEdgePoint, distanceToEdge, edgeMidpoint } from './edge-geometry.ts';
import { cellCenter, lineClearPoints, MOVEMENT } from './movement.ts';
import { AI } from '../config/ai-config.ts';
import type { Cell, Grid, Vector } from './grid.ts';

export type Fixture = Readonly<{
  id: string; name: string; cell: Cell;
} & ({ kind: 'light'; radius: number; mounting?: 'ceiling' | 'lamp' } | { kind: 'case'; movedCell: Cell } | { kind: 'door'; edgeId?: string } | { kind:'furniture'; cover:'none'|'low'|'tall'; rotation?:0|90|180|270; style:'chair'|'counter'|'desk'|'cabinet'|'car' } | { kind: 'switch'; lightIds: readonly string[] })>;
export type FixtureState = Fixture & Readonly<{ changed: boolean; revision: number; position: Cell; changedBy: string | null; doorMotion?:DoorMotion }>;
export type EnvironmentalClue = Readonly<{ id: string; cell: Cell; kind: 'disabled-light' | 'moved-object' | 'opened-door' | 'spent-decoy'; name: string; fixtureId: string; occurrences?: number; soundId?: string }>;
export type GuardEnvironmentActions = Readonly<{
  routineLighting?: (cell:Cell,position:Vector,destination:Cell)=>import('../ai/actions/action-intent.ts').ActionIntent|undefined;
  furniture?:ReadonlySet<Cell>;
  doorAt: (cell: Cell, from?: Cell) => Readonly<{ id: string; name: string }> | undefined;
  doorState?: (cell: Cell, from?: Cell, id?: string) => Readonly<{id: string; open: boolean; edge?: boolean}> | undefined;
  doorOccupied?: (cell: Cell, id?: string) => boolean;
  closeDoor?: (id: string, from: Cell) => void;
  replaceBulb?: (id: string, from: Cell) => void;
  lightTarget?: (id:string, replace:boolean) => Cell;
  restoreLight: (id: string, from: Cell) => void;
  openDoor: (id: string, from: Cell) => void;
}>;
export const INTERACTION_RADIUS = 1.5;
export type Interaction = Readonly<{ id: string; label: string; distance: number }>;

type SwitchMount = {edge: import('./edge-geometry.ts').Boundary; point:Vector; reach:Vector; distance:number; score:number};
const switchMounts = new WeakMap<Grid, Map<Cell, SwitchMount | undefined>>();

/** Switch cells identify the room side; nearby solid edges provide the mounting surface. */
export function switchMount(grid:Grid,fixture:FixtureState) {
  if(fixture.kind!=='switch')return undefined;
  let mounts=switchMounts.get(grid);
  if(!mounts){mounts=new Map();switchMounts.set(grid,mounts);}
  if(mounts.has(fixture.position))return mounts.get(fixture.position);
  const centre=cellCenter(grid,fixture.position);
  const mount = grid.boundaries.filter(e=>e.kind==='wall').map(edge=>{
    const point=edgeMidpoint(edge),distance=Math.hypot(point.x-centre.x,point.y-centre.y);
    const besideDoor=grid.boundaries.some(d=>d.kind==='door'&&d.axis===edge.axis&&(edge.axis==='x'?d.x===edge.x&&(edge.y===d.y-1||edge.y===d.y+(d.length??1)):d.y===edge.y&&(edge.x===d.x-1||edge.x===d.x+(d.length??1))));
    const side=edge.axis==='x'?Math.sign(centre.x-point.x):Math.sign(centre.y-point.y);
    const reach={x:point.x+(edge.axis==='x'?side*.08:0),y:point.y+(edge.axis==='y'?side*.08:0)};
    return {edge,point,reach,distance,score:distance-(besideDoor?.6:0)};
  }).filter(m=>m.distance<=1.6&&lineClearPoints(grid,centre,m.reach,new Set())).sort((a,b)=>a.score-b.score)[0];
  mounts.set(fixture.position,mount);
  return mount;
}

export function fixturePoint(grid:Grid,fixture:FixtureState):Vector {
  const mount=switchMount(grid,fixture);if(mount)return mount.reach;
  const edge=fixture.kind==='door'&&fixture.edgeId?grid.boundaries.find(e=>e.id===fixture.edgeId):undefined;
  return edge?edgeMidpoint(edge):cellCenter(grid,fixture.position);
}

/** Shared tile coverage for lamp rendering and darkness rules. */
export function lightCoverage(grid: Grid, light: Extract<Fixture, {kind: 'light'}>, blocked: ReadonlySet<Cell>, fixtures:readonly FixtureState[]=[], targetHeight:number=HEIGHTS.floor): Cell[] {
  const origin = grid.point(light.cell);
  const sight=new Set(blocked);for(const f of fixtures)if(f.kind==='furniture')for(const cell of fixtureCells(f,grid.width,f.position))sight.delete(cell);
  return grid.walkable.filter(cell => {
    const p = grid.point(cell);
    return Math.hypot(p.x-origin.x,p.y-origin.y) <= light.radius && grid.lineClear(light.cell,cell,sight)&&!furnitureOccludes(grid,cellCenter(grid,light.cell),cellCenter(grid,cell),light.mounting==='ceiling'?HEIGHTS.ceiling:HEIGHTS.lamp,targetHeight,fixtures);
  });
}

/** Persistent physical state. Guard discovery is tracked separately from player actions. */
export class Environment {
  private fixtures: FixtureState[];
  // Fixture identity detects edits; the physical signature keeps visual-only
  // door animation from invalidating cached illumination height layers.
  private lightingFixtures?: readonly FixtureState[];
  private doorOpenTimes=new Map<string,number>();
  private lightingSignature='';
  private lighting = new Map<number, readonly number[]>();
  private disturbanceHistory = new Map<string, {tick: number; count: number}>();
  private discovered = new Map<string, Set<string>>();
  private readonly grid: Grid;
  private lightingRooms:readonly SearchArea[]=[];
  private people:readonly {id:string;cell:Cell}[]=[];
  configureRooms(rooms:readonly SearchArea[]=[]){this.lightingRooms=rooms;}
  observeOccupancy(people:readonly {id:string;cell:Cell}[]){this.people=people;}
  roomLightingRequest(actor:string,cell:Cell,destination:Cell):{id:string;off:boolean}|undefined {
    const room=this.lightingRooms.find(r=>r.cells.includes(cell));
    if(!room||!room.lighting||room.lighting==='manual')return;
    const leaving=!room.cells.includes(destination);
    const remaining=this.people.filter(p=>p.id!==actor&&room.cells.includes(p.cell));
    const off=room.lighting==='occupied'&&leaving&&remaining.length===0;
    // A departing resident should not turn an empty room on first.
    if(leaving&&!off)return;
    const light=this.fixtures.find(f=>f.kind==='light'&&room.cells.includes(f.cell)&&f.changed!==off);
    return light?{id:light.id,off}:undefined;
  }
  operateRoomLight(id:string,from:Cell,actor:string,off:boolean,destination:Cell):string|null {
    const request=this.roomLightingRequest(actor,from,destination);
    if(!request||request.id!==id||request.off!==off)return null;
    const target=this.lightTarget(id);
    if(from!==target&&!this.grid.neighbours[from].includes(target))return null;
    const control=this.controller(id);
    this.setLights(control?.kind==='switch'?control.lightIds:[id],off,`routine:${actor}`);
    return `${actor} turned lights ${off?'off before leaving':'on'} in the room.`;
  }
  constructor(grid: Grid, fixtures: readonly Fixture[] = []) {
    this.grid = grid;
    if (new Set(fixtures.map(f => f.id)).size !== fixtures.length || fixtures.some(f => !grid.isWalkable(f.cell) || (f.kind === 'case' && !grid.isWalkable(f.movedCell)))) throw new Error('Environmental fixtures need unique IDs and valid floor positions.');
    const doorEdges=fixtures.filter(f=>f.kind==='door'&&f.edgeId).map(f=>f.kind==='door'?f.edgeId:undefined);
    if(new Set(doorEdges).size!==doorEdges.length||doorEdges.some(id=>!grid.boundaries.some(e=>e.id===id&&e.kind==='door'))||grid.boundaries.some(e=>e.kind==='door'&&!doorEdges.includes(e.id)))throw new Error('Every boundary door needs exactly one matching fixture.');
    if(fixtures.some(f=>f.kind==='door'&&f.edgeId&&Math.abs(distanceToEdge(cellCenter(grid,f.cell),grid.boundaries.find(e=>e.id===f.edgeId)!)-.5)>1e-9))throw new Error('Boundary door fixture cells must touch their edge.');
    this.fixtures = fixtures.map(f => ({...f, changed: false, revision: 0, position: f.cell, changedBy: null,...(f.kind==='door'&&f.edgeId&&doorDuration(grid.boundaries.find(e=>e.id===f.edgeId)?.door)>0?{doorMotion:{phase:'closed' as const,progress:0}}:{})}));
  }
  reconcile(definitions:readonly Fixture[]):void {
    this.doorOpenTimes.clear();
    const checked=new Environment(this.grid,definitions);
    this.fixtures=checked.fixtures.map(f=>{
      const old=this.fixtures.find(o=>o.id===f.id&&o.kind===f.kind);
      return old?{...f,changed:old.changed,revision:old.revision+1,changedBy:old.changedBy,...(f.doorMotion?{doorMotion:old.doorMotion??{phase:old.changed?'open' as const:'closed' as const,progress:old.changed?1:0}}:{}),
        ...(f.kind==='case'&&old.changed?{cell:f.movedCell,movedCell:f.cell}:{}),position:f.cell}:f;
    });
  }
  relocate(id:string,position:Cell): void {
    const f=this.fixtures.find(item=>item.id===id);if(!f)throw new Error('Unknown fixture');
    if(f.kind==='door'&&f.edgeId)throw new Error('Boundary doors must be moved with their edge.');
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
  snapshot(): readonly FixtureState[] { return this.fixtures.map(f => ({...f,...(f.doorMotion?{doorMotion:{...f.doorMotion}}:{}),...(f.kind==='switch'?{changed:this.switchOff(f)}:{})})); }
  interactions(player: Cell, position: Vector = cellCenter(this.grid, player)): readonly Interaction[] {
    const closed = this.closedDoors();
    return this.snapshot().flatMap(f => {
      if(f.kind==='furniture')return [];
      if(f.kind==='light' && (f.mounting==='ceiling'||this.controller(f.id)))return [];
      const edge=f.kind==='door'&&f.edgeId?this.grid.boundaries.find(e=>e.id===f.edgeId):undefined;
      const target=edge?closestEdgePoint(position,edge):fixturePoint(this.grid,f),distance=Math.hypot(target.x-position.x,target.y-position.y);
      if(distance>INTERACTION_RADIUS+1e-9)return [];
      const blocked=new Set(closed);
      // The door being operated is the destination; other closed doors still block reach.
      if(f.kind==='door')blocked.delete(f.edgeId?this.grid.edgeToken(f.edgeId):f.cell);
      const reach=edge?{x:target.x+(position.x-target.x)*1e-6,y:target.y+(position.y-target.y)*1e-6}:target;
      if(!lineClearPoints(this.grid,position,reach,blocked,'physical'))return [];
      const label=f.kind==='door'?(!canOperateDoor(edge?.door,'player',!f.changed)?'Locked door':`${f.changed?'Close':'Open'} door`):(f.kind==='light'||f.kind==='switch')?`Light ${f.changed?'on':'off'}`:`${f.changed?'Put back':'Move'} case`;
      return [{id:f.id,label,distance}];
    }).sort((a,b)=>a.distance-b.distance || a.id.localeCompare(b.id));
  }
  interact(id: string, player: Cell, occupied: ReadonlySet<Cell> = new Set([player]), position: Vector = cellCenter(this.grid, player), positions?:readonly Vector[]): string | null {
    if (!this.interactions(player,position).some(i => i.id === id)) return null;
    const fixture = this.fixtures.find(f => f.id === id)!;
    if(fixture.kind==='door'&&!canOperateDoor(this.grid.boundaries.find(e=>e.id===fixture.edgeId)?.door,'player',!fixture.changed))return 'Locked door — residents only.';
    if(fixture.kind==='switch'){const off=!this.switchOff(fixture);this.setLights(fixture.lightIds,off,'player');return `${fixture.name}: lights switched ${off?'off':'on'}.`;}
    if (fixture.kind === 'door' && fixture.changed && this.doorOccupied(fixture,occupied,positions)) return 'Cannot close an occupied doorway.';
    if(fixture.kind==='door'&&fixture.doorMotion)return this.operateDoor(fixture,!fixture.changed,'player');
    const changed = !fixture.changed;
    this.fixtures = this.fixtures.map(f => f.id === id ? {...f,changed,changedBy:'player',revision:f.revision+1,position:f.kind === 'case' && changed ? f.movedCell : f.cell} : f);
    return `${fixture.name}: ${fixture.kind === 'door' ? (changed ? 'door opened' : 'door closed') : fixture.kind === 'light' ? (changed ? 'light switched off' : 'light restored') : (changed ? 'case moved' : 'case put back')}.`;
  }
  closedDoors(): ReadonlySet<Cell> { return new Set(this.fixtures.filter(f => (f.kind === 'door' && !doorIsPassable(f.doorMotion,f.changed))||f.kind==='furniture').flatMap(f => f.kind==='door'&&f.edgeId?[this.grid.edgeToken(f.edgeId)]:fixtureCells(f,this.grid.width))); }
  private matchingDoor(cell:Cell,from?:Cell,id?:string) {
    return this.fixtures.find(f=>f.kind==='door' && (id?f.id===id:f.edgeId?from!==undefined?this.grid.edgeBetween(from,cell)?.id===f.edgeId:this.edgeAdjacent(f.edgeId,cell):f.cell===cell));
  }
  private edgeAdjacent(id:string,cell:Cell):boolean {
    const edge=this.grid.boundaries.find(e=>e.id===id);if(!edge||!this.grid.isWalkable(cell))return false;
    return distanceToEdge(cellCenter(this.grid,cell),edge)<=.5+1e-9;
  }
  doorOccupied(fixture:FixtureState,occupied:ReadonlySet<Cell>,positions?:readonly Vector[]):boolean {
    const edge=fixture.kind==='door'&&fixture.edgeId?this.grid.boundaries.find(e=>e.id===fixture.edgeId):undefined;
    if(!edge)return occupied.has(fixture.cell);
    return positions?positions.some(p=>distanceToEdge(p,edge)<MOVEMENT.radius+.02):[...occupied].some(c=>this.edgeAdjacent(edge.id,c));
  }
  isDoorOccupied(cell:Cell,id:string|undefined,occupied:ReadonlySet<Cell>,positions:readonly Vector[]):boolean {
    const door=this.matchingDoor(cell,undefined,id);return !!door&&this.doorOccupied(door,occupied,positions);
  }
  doorAt(cell: Cell,from?:Cell): Readonly<{ id: string; name: string }> | undefined {
    const door=this.matchingDoor(cell,from);return door&&!doorIsPassable(door.doorMotion,door.changed)?{id:door.id,name:door.name}:undefined;
  }
  doorState(cell: Cell,from?:Cell,id?:string): Readonly<{id:string;open:boolean;edge?:boolean}> | undefined {
    const door=this.matchingDoor(cell,from,id);
    return door&&{id:door.id,open:doorIsPassable(door.doorMotion,door.changed),edge:door.kind==='door'&&!!door.edgeId};
  }
  guardAction(id: string, from: Cell, guardId: string, kind: 'restore-light' | 'replace-bulb' | 'open-door' | 'close-door', occupied: ReadonlySet<Cell> = new Set([from]), positions?:readonly Vector[]): string | null {
    const fixture = this.fixtures.find(f => f.id === id);
    if(!fixture)return null;
    const target=kind==='restore-light'?this.lightTarget(id):fixture.cell;
    if(fixture.kind==='door'&&fixture.edgeId){if(!this.edgeAdjacent(fixture.edgeId,from))return null;}
    else if(from!==target&&!this.grid.neighbours[from].includes(target))return null;
    if (kind === 'restore-light' || kind === 'replace-bulb' ? fixture.kind !== 'light' || !fixture.changed : fixture.kind !== 'door' || (kind === 'open-door' ? fixture.changed : !fixture.changed || this.doorOccupied(fixture,occupied,positions))) return null;
    if(fixture.kind==='door'&&fixture.doorMotion)return this.operateDoor(fixture,kind==='open-door',guardId);
    if(kind==='restore-light'){const control=this.controller(id);if(control?.kind==='switch'){this.setLights(control.lightIds,false,guardId);return `Guard ${guardId} restored ${fixture.name} using ${control.name}.`;}}
    this.fixtures = this.fixtures.map(f => f.id === id ? {...f,changed:kind === 'open-door',changedBy:guardId,revision:f.revision+1} : f);
    return `Guard ${guardId} ${kind === 'replace-bulb' ? 'replaced the bulb in' : kind === 'restore-light' ? 'restored' : kind === 'open-door' ? 'opened' : 'closed'} ${fixture.name}.`;
  }
  private operateDoor(fixture:FixtureState,open:boolean,by:string):string {
    this.fixtures=this.fixtures.map(f=>f.id===fixture.id?{...f,changed:open,changedBy:by,revision:f.revision+1,doorMotion:requestDoorMotion(fixture.doorMotion!,open)}:f);
    return `${fixture.name}: door ${open?'opening':'closing'}.`;
  }
  /** Called once per simulation frame, with all occupants before movement. */
  advanceDoors(seconds:number,occupied:ReadonlySet<Cell>,positions?:readonly Vector[]):string[] {
    const messages:string[]=[];let updated=false;
    if(!Number.isFinite(seconds)||seconds<=0)return messages;
    const next=this.fixtures.map(f=>{
      if(f.kind!=='door'||!f.edgeId)return f;
      const definition=this.grid.boundaries.find(e=>e.id===f.edgeId)?.door;
      const delay=definition?.autoCloseSeconds??0;
      const occupiedDoor=this.doorOccupied(f,occupied,positions);
      if(delay>0&&f.changed&&doorIsPassable(f.doorMotion,f.changed)&&!occupiedDoor){
        const elapsed=(this.doorOpenTimes.get(f.id)??0)+seconds;
        this.doorOpenTimes.set(f.id,elapsed);
        if(elapsed+1e-9>=delay){
          this.doorOpenTimes.delete(f.id);updated=true;
          messages.push(`${f.name}: door closing automatically.`);
          return {...f,changed:false,changedBy:'automatic',revision:f.revision+1,...(f.doorMotion?{doorMotion:requestDoorMotion(f.doorMotion,false)}:{})};
        }
      }else this.doorOpenTimes.delete(f.id);
      if(!f.doorMotion)return f;
      const duration=doorDuration(this.grid.boundaries.find(e=>e.id===f.edgeId)?.door);
      const motion=advanceDoorMotion(f.doorMotion,seconds,duration,this.doorOccupied(f,occupied,positions));
      if(motion===f.doorMotion)return f;
      updated=true;
      if(motion.phase==='obstructed')messages.push(`${f.name}: doorway obstructed; reopened safely.`);
      return {...f,doorMotion:motion,changed:motion.phase==='obstructed'?true:f.changed};
    });
    if(updated)this.fixtures=next;
    return messages;
  }
  illumination(targetHeight:number=HEIGHTS.floor): readonly number[] {
    if (this.lightingFixtures !== this.fixtures) {
      const signature=JSON.stringify(this.fixtures.map(f=>f.kind==='door'?[f.id,doorIsPassable(f.doorMotion,f.changed)]:f));
      if(signature!==this.lightingSignature)this.lighting.clear();
      this.lightingSignature=signature;
      this.lightingFixtures = this.fixtures;
    }
    const cached = this.lighting.get(targetHeight);
    if (cached) return cached;
    const brightness = Array<number>(this.grid.size).fill(0), blocked = this.closedDoors();
    for (const light of this.fixtures) if(light.kind==='light'&&!light.changed) {
      const origin=this.grid.point(light.cell);
      for(const cell of lightCoverage(this.grid,light,blocked,this.fixtures,targetHeight)) {
        const p=this.grid.point(cell);
        const strength=Math.max(0,1-Math.hypot(p.x-origin.x,p.y-origin.y)/(light.radius+.5));
        brightness[cell]=Math.min(1,brightness[cell]+strength);
      }
    }
    // Stabilize exact exposure boundaries against floating-point falloff error.
    const result = Object.freeze(brightness.map(value=>Math.round(value*1e12)/1e12));
    // Bound storage even if callers request arbitrary heights.
    if (this.lighting.size >= 8) this.lighting.clear();
    this.lighting.set(targetHeight, result);
    return result;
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
      if (f.kind==='light'&&f.changedBy?.startsWith('routine:')) continue;
      if(f.kind==='light'&&this.lightingRooms.some(r=>r.lighting==='occupied'&&r.cells.includes(f.cell)&&!this.people.some(p=>r.cells.includes(p.cell))))continue;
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
