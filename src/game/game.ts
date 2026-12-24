import { validateTimelineEdit } from './timelineEdit.ts';
import type { TimelineEdit } from './timelineEdit.ts';
import { DecoyDevices } from './decoyDevices.ts';
import type { DecoyDevice } from './decoyDevices.ts';
import { Environment, visibleInLight } from './environment.ts';
import type { FixtureState, Interaction } from './environment.ts';
import { RadioNetwork } from './radio.ts';
import { VisualDetection } from './visualDetection.ts';
import type { DetectionSnapshot } from './visualDetection.ts';
import { GuardAgent } from './guardAgent.ts';
import type { GuardSnapshot } from './guardAgent.ts';
import type { GuardController } from './guard.ts';
import { AI } from './config.ts';
import { LEVEL } from './level.ts';
import type { Level } from './level.ts';
import type { Cell } from './grid.ts';
import type { Vector } from './grid.ts';
import { RULES } from './level.ts';
import { STEP_RIPPLE_TICKS } from './stepRipple.ts';
import type { StepRipple } from './stepRipple.ts';
import { perceive } from './perception.ts';
import type { Sound } from './perception.ts';

const soundRange = (value: number | undefined, fallback: number, minimum = 1) => value !== undefined && Number.isFinite(value) ? Math.max(minimum, Math.min(15, Math.round(value))) : fallback;

export type GameStatus = 'playing' | 'won' | 'caught';
export type GameInput = Readonly<{ deceptionEnabled?: boolean; decoyDelay?: number; playerPrediction?: boolean; soundThroughWalls?: boolean; footstepRange?: number; sneakRange?: number; decoyRange?: number; move?: Vector; sneak?: boolean; audibleSneaking?: boolean; gradualDetection?: boolean; radioEnabled?: boolean; decoy?: Cell; interact?: string }>;
export type LogEntry = Readonly<{ tick: number; kind: 'intel' | 'state' | 'player'; text: string; guardId?: string }>;
export type Snapshot = GuardSnapshot & Readonly<{
  guards: readonly (GuardSnapshot & { detection: DetectionSnapshot })[];
  fixtures: readonly FixtureState[]; interactions: readonly Interaction[]; darkCells: ReadonlySet<Cell>; closedDoors: ReadonlySet<Cell>;
  decoyRipples: readonly Readonly<{id:string;cell:Cell;tick:number;range:number;throughWalls:boolean}>[];
  decoyDevices: readonly DecoyDevice[];
  radioPending: number;
  tick: number; status: GameStatus; player: Cell; sneaking: boolean;
  throwTargets: readonly Cell[]; hasObjective: boolean; decoys: number;
  steps: readonly StepRipple[]; lastNoise: { cell: Cell; tick: number; range: number; throughWalls: boolean } | null;
}>;

/** Shared world advances once; each independent agent receives its own perception reports. */
export class Game {
  level: Level;
  private readonly agents: readonly GuardAgent[];
  private readonly detection = new Map<string, VisualDetection>();
  private readonly environment: Environment;
  private readonly decoyDevices = new DecoyDevices();
  private readonly radio = new RadioNetwork();
  private tick = 0;
  private status: GameStatus = 'playing';
  private disposed = false;
  private player: Cell;
  private sneaking = false;
  private hasObjective = false;
  private decoys: number = RULES.initialDecoys;
  private steps: StepRipple[] = [];
  private lastNoise: Snapshot['lastNoise'] = null;
  private decoyRipples: Snapshot['decoyRipples'] = [];
  private log: LogEntry[] = [{ tick: 0, kind: 'player', text: 'Retrieve the data, then return to the exit.' }];
  constructor(controller: GuardController | readonly GuardController[], level: Level = LEVEL, seed: number = AI.seed) {
    this.level = level; this.player = level.spawn;
    this.environment = new Environment(level.grid, level.fixtures);
    const definitions = level.guards ?? [{ id: 'A', name: 'Guard A', spawn: level.guardSpawn, facing: level.guardFacing, patrol: level.patrol, patrolSettings: level.patrolSettings }];
    const controllers = Array.isArray(controller) ? controller : [controller as GuardController];
    if (!definitions.length || new Set(controllers).size !== controllers.length || controllers.length !== definitions.length || new Set(definitions.map(g => g.id)).size !== definitions.length) {
      new Set(controllers).forEach(c => c.dispose());
      throw new Error('Each uniquely identified guard requires its own controller.');
    }
    definitions.forEach(guard => this.detection.set(guard.id, new VisualDetection()));
    this.agents = definitions.map((guard, i) => new GuardAgent(controllers[i], {
      ...level, guardSpawn: guard.spawn, guardFacing: guard.facing, patrol: guard.patrol, patrolSettings: guard.patrolSettings,
    }, seed + [...guard.id].reduce((hash, ch) => (hash * 31 + ch.charCodeAt(0)) >>> 0, 0) - 65, guard.id, guard.name, guard.trust, guard.reportReliability, guard.personality));
  }
  applyTimelineEdit(edit:TimelineEdit):void {
    validateTimelineEdit(edit,this.level);
    // Validate fixture relocation on a temporary copy before changing any live state.
    const check=new Environment(this.level.grid,this.environment.snapshot().map(f=>({...f,cell:f.position,...(f.kind==='case'?{movedCell:f.changed?f.cell:f.movedCell}:{})})));
    for(const f of edit.fixtures??[])check.relocate(f.id,f.position);
    for(const f of edit.fixtures??[])this.environment.relocate(f.id,f.position);
    if(edit.player!==undefined)this.player=edit.player;
    this.level={...this.level,objective:edit.objective??this.level.objective,exit:edit.exit??this.level.exit,
      fixtures:this.environment.snapshot().map(f=>({...f})),
      guards:this.level.guards?.map(g=>{const e=edit.guards?.find(e=>e.id===g.id);return e?{...g,...(e.patrol?{patrol:e.patrol,patrolSettings:e.patrolSettings}:{})}:g;})};
    for(const agent of this.agents){
      const e=edit.guards?.find(g=>g.id===agent.id);
      agent.editTimeline(e??{id:agent.id},this.level.objective,this.level.exit);
      if(e?.cell!==undefined||e?.facing||edit.player!==undefined)this.detection.set(agent.id,new VisualDetection());
    }
    this.status='playing';
    this.addLog('player','Timeline edit applied. Continuing this take from the edited moment.');
  }
  private addLog(kind: LogEntry['kind'], text: string): void {
    this.log = [{ tick: this.tick, kind, text }, ...this.log].slice(0, 40);
  }
  private describe(cell: Cell): string { const {x,y} = this.level.grid.point(cell); return `(${x}, ${y})`; }
  snapshot(): Snapshot {
    const darkCells = this.environment.darkCells(), closedDoors = this.environment.closedDoors();
    const guards = this.agents.map(agent => {
      const guard = agent.snapshot();
      return { ...guard, visible: visibleInLight(this.level.grid,guard.guard,guard.facing,RULES.visionRange,darkCells,closedDoors), detection: this.detection.get(agent.id)!.snapshot() };
    });
    return { ...guards[0], guards, decoyRipples:this.decoyRipples.map(r=>({...r})), decoyDevices:this.decoyDevices.snapshot(), fixtures: this.environment.snapshot(), interactions: this.environment.interactions(this.player), darkCells, closedDoors, radioPending: this.radio.pending, tick: this.tick, status: this.status, player: this.player,
      sneaking: this.sneaking, hasObjective: this.hasObjective, decoys: this.decoys,
      throwTargets: this.level.grid.walkable.filter(cell => this.canThrow(cell) === null),
      steps: this.steps.map(step => ({...step})), lastNoise: this.lastNoise ? {...this.lastNoise} : null,
      log: [...this.log, ...guards.flatMap(guard => guard.log)].sort((a,b) => b.tick-a.tick).slice(0,100),
    };
  }
  canThrow(cell: Cell): string | null {
    const { grid } = this.level;
    if (this.status !== 'playing') return 'Restart to throw a decoy.';
    if (!this.decoys) return 'No decoys remaining.';
    if (!grid.isWalkable(cell) || cell === this.player) return 'Choose a different floor tile.';
    const a = grid.point(this.player), b = grid.point(cell);
    if (Math.hypot(a.x - b.x, a.y - b.y) > RULES.throwRange) return `Decoy range is ${RULES.throwRange} tiles.`;
    if (!grid.lineClear(this.player, cell, this.environment.closedDoors())) return 'A wall or closed door blocks the throw.';
    return null;
  }

  step(input: GameInput = {}): Snapshot {
    if (this.disposed || this.status !== 'playing') return this.snapshot();
    this.tick++;
    this.decoyRipples=this.decoyRipples.filter(r=>this.tick-r.tick<STEP_RIPPLE_TICKS);
    this.steps = this.steps.filter(step => this.tick - step.tick < STEP_RIPPLE_TICKS);
    this.sneaking = !!input.sneak;
    const { grid } = this.level;
    const sounds: Sound[] = [];

    if (input.interact !== undefined) {
      const result = this.environment.interact(input.interact,this.player,new Set([this.player,...this.agents.map(agent => agent.sensorState().guard)]));
      this.addLog('player',result ?? 'Move next to that object to interact.');
    }
    // Throws happen before movement so the selected tile is validated at the current position.
    if (input.decoy !== undefined) {
      const error = this.canThrow(input.decoy);
      if (error) this.addLog('player', error);
      else {
        this.decoys--;
        const delay = input.decoyDelay !== undefined && Number.isFinite(input.decoyDelay) ? Math.max(0,Math.min(12,Math.round(input.decoyDelay))) : 0;
        this.decoyDevices.place(input.decoy,this.tick,delay);
        this.addLog('player', `Decoy landed at ${this.describe(input.decoy)}.${delay ? ` Sounds in ${delay} ticks.` : ''}`);
      }
    }
    for(const device of this.decoyDevices.trigger(this.tick)) {
      const range=soundRange(input.decoyRange,RULES.decoyRange);
      sounds.push({source:device.cell,kind:'decoy',range,eventId:`sound:${device.id}`});
      this.lastNoise={cell:device.cell,tick:this.tick,range,throughWalls:input.soundThroughWalls ?? false};
      this.decoyRipples=[...this.decoyRipples,{...this.lastNoise,id:device.id}];
      this.addLog('player',`Distraction sounded at ${this.describe(device.cell)}.`);
    }
    if (input.move && (!input.sneak || this.tick % 2 === 0)) {
      const next = grid.move(this.player, input.move);
      if (next !== this.player && !this.environment.closedDoors().has(next)) {
        this.player = next;
        const range = input.sneak ? (input.audibleSneaking ? soundRange(input.sneakRange, RULES.sneakRange, 0) : 0) : soundRange(input.footstepRange, RULES.footstepRange);
        this.steps.push({ cell: next, tick: this.tick, silent: range === 0, range, throughWalls: input.soundThroughWalls ?? false });
        if (range > 0) sounds.push({ source: this.player, kind: 'footstep', range });
      }
    }
    if (this.agents.some(agent => agent.sensorState().guard === this.player)) {
      this.status = 'caught';
      this.addLog('player', 'You ran into the guard.');
      return this.snapshot();
    }
    if (this.player === this.level.objective && !this.hasObjective) {
      this.hasObjective = true;
      this.addLog('player', 'Data acquired. Return to extraction.');
    }

    // Every observation is sampled before any guard moves, preventing order-dependent sensing.
    const darkCells = this.environment.darkCells(), closedDoors = this.environment.closedDoors();
    const observations = this.agents.map(agent => {
      const guard = agent.sensorState();
      const raw = perceive(grid, guard.guard, guard.facing, this.player, sounds, agent.random, this.tick,
        { cell: this.level.objective, missing: this.hasObjective, discovered: guard.theftKnown }, darkCells, closedDoors, input.soundThroughWalls ?? false);
      const clues = [...this.environment.discover(agent.id,grid.visibleFrom(guard.guard,guard.facing,RULES.visionRange,closedDoors),this.tick), ...(input.deceptionEnabled ? this.decoyDevices.discover(agent.id,grid,guard.guard,raw.visible) : [])];
      const observed = { ...raw, evidence: [...raw.evidence,...clues.map(clue => ({...clue,type:'environment' as const,tick:this.tick,sensor:'guard-vision' as const}))] };
      return this.detection.get(agent.id)!.update(grid, guard.guard, observed, this.tick, input.gradualDetection ?? true, guard.intrusionConfirmed);
    });
    const radioEnabled = input.radioEnabled ?? true;
    if (!radioEnabled) { this.radio.clear(); this.agents.forEach(agent => agent.clearRadio()); }
    const delivery = this.radio.take(this.tick);
    const actions: {id: string; from: Cell; guardId: string; kind: 'restore-light' | 'replace-bulb' | 'open-door' | 'close-door'}[] = [];
    const occupiedBefore = new Set([this.player,...this.agents.map(agent => agent.sensorState().guard)]);
    this.agents.forEach((agent, i) => agent.step(observations[i], this.tick, delivery,
      (presence, confirmed) => radioEnabled && this.agents.length > 1
        ? this.radio.publish(agent.id, observations[i], this.tick, agent.reportReliability, presence, confirmed, agent.personality.policy.radioThreshold) : false,
      {doorAt: cell => this.environment.doorAt(cell),
        doorState: cell => this.environment.doorState(cell),
        doorOccupied: cell => occupiedBefore.has(cell),
        closeDoor: (id,from) => actions.push({id,from,guardId:agent.id,kind:'close-door'}),
        replaceBulb: (id,from) => actions.push({id,from,guardId:agent.id,kind:'replace-bulb'}),
        restoreLight: (id,from) => actions.push({id,from,guardId:agent.id,kind:'restore-light'}),
        openDoor: (id,from) => actions.push({id,from,guardId:agent.id,kind:'open-door'})}, input.playerPrediction ?? false, input.deceptionEnabled ?? false));
    // Commit shared changes only after every guard has sensed and acted this tick.
    const occupiedAfter = new Set([this.player,...this.agents.map(agent => agent.sensorState().guard)]);
    for (const action of actions.sort((a,b) => a.guardId.localeCompare(b.guardId))) {
      const message = this.environment.guardAction(action.id,action.from,action.guardId,action.kind,occupiedAfter);
      if (message) this.addLog('intel',message);
    }
    if (radioEnabled && this.agents.length > 1) {
      for (const agent of this.agents) {
        const state = agent.snapshot();
        this.radio.claim(agent.id, state.intrusionConfirmed && (state.mode === 'search' || state.mode === 'panic') ? state.searchArea : null, this.tick);
      }
    }
    if (this.agents.some(agent => agent.sensorState().guard === this.player)) {
      this.status = 'caught'; this.addLog('player', 'A guard caught you.');
    } else if (this.hasObjective && this.player === this.level.exit) {
      this.status = 'won'; this.addLog('player', 'Extraction successful.');
    }
    return this.snapshot();
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.agents.forEach(agent => agent.dispose());
  }
}
