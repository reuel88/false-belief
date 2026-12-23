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

export type GameStatus = 'playing' | 'won' | 'caught';
export type GameInput = Readonly<{ move?: Vector; sneak?: boolean; audibleSneaking?: boolean; gradualDetection?: boolean; radioEnabled?: boolean; decoy?: Cell }>;
export type LogEntry = Readonly<{ tick: number; kind: 'intel' | 'state' | 'player'; text: string; guardId?: string }>;
export type Snapshot = GuardSnapshot & Readonly<{
  guards: readonly (GuardSnapshot & { detection: DetectionSnapshot })[];
  radioPending: number;
  tick: number; status: GameStatus; player: Cell; sneaking: boolean;
  throwTargets: readonly Cell[]; hasObjective: boolean; decoys: number;
  steps: readonly StepRipple[]; lastNoise: { cell: Cell; tick: number } | null;
}>;

/** Shared world advances once; each independent agent receives its own perception reports. */
export class Game {
  readonly level: Level;
  private readonly agents: readonly GuardAgent[];
  private readonly detection = new Map<string, VisualDetection>();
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
  private log: LogEntry[] = [{ tick: 0, kind: 'player', text: 'Retrieve the data, then return to the exit.' }];
  constructor(controller: GuardController | readonly GuardController[], level: Level = LEVEL, seed: number = AI.seed) {
    this.level = level; this.player = level.spawn;
    const definitions = level.guards ?? [{ id: 'A', name: 'Guard A', spawn: level.guardSpawn, facing: level.guardFacing, patrol: level.patrol }];
    const controllers = Array.isArray(controller) ? controller : [controller as GuardController];
    if (!definitions.length || new Set(controllers).size !== controllers.length || controllers.length !== definitions.length || new Set(definitions.map(g => g.id)).size !== definitions.length) {
      new Set(controllers).forEach(c => c.dispose());
      throw new Error('Each uniquely identified guard requires its own controller.');
    }
    definitions.forEach(guard => this.detection.set(guard.id, new VisualDetection()));
    this.agents = definitions.map((guard, i) => new GuardAgent(controllers[i], {
      ...level, guardSpawn: guard.spawn, guardFacing: guard.facing, patrol: guard.patrol,
    }, seed + [...guard.id].reduce((hash, ch) => (hash * 31 + ch.charCodeAt(0)) >>> 0, 0) - 65, guard.id, guard.name, guard.trust, guard.reportReliability));
  }
  private addLog(kind: LogEntry['kind'], text: string): void {
    this.log = [{ tick: this.tick, kind, text }, ...this.log].slice(0, 40);
  }
  private describe(cell: Cell): string { const {x,y} = this.level.grid.point(cell); return `(${x}, ${y})`; }
  snapshot(): Snapshot {
    const guards = this.agents.map(agent => ({ ...agent.snapshot(), detection: this.detection.get(agent.id)!.snapshot() }));
    return { ...guards[0], guards, radioPending: this.radio.pending, tick: this.tick, status: this.status, player: this.player,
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
    if (!grid.lineClear(this.player, cell)) return 'A wall blocks the throw.';
    return null;
  }

  step(input: GameInput = {}): Snapshot {
    if (this.disposed || this.status !== 'playing') return this.snapshot();
    this.tick++;
    this.steps = this.steps.filter(step => this.tick - step.tick < STEP_RIPPLE_TICKS);
    this.sneaking = !!input.sneak;
    const { grid } = this.level;
    const sounds: Sound[] = [];

    // Throws happen before movement so the selected tile is validated at the current position.
    if (input.decoy !== undefined) {
      const error = this.canThrow(input.decoy);
      if (error) this.addLog('player', error);
      else {
        this.decoys--;
        sounds.push({ source: input.decoy, kind: 'decoy' });
        this.lastNoise = { cell: input.decoy, tick: this.tick };
        this.addLog('player', `Decoy landed at ${this.describe(input.decoy)}.`);
      }
    }
    if (input.move && (!input.sneak || this.tick % 2 === 0)) {
      const next = grid.move(this.player, input.move);
      if (next !== this.player) {
        this.player = next;
        const range = input.sneak ? (input.audibleSneaking ? RULES.sneakRange : 0) : RULES.footstepRange;
        this.steps.push({ cell: next, tick: this.tick, silent: range === 0, range });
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
    const observations = this.agents.map(agent => {
      const guard = agent.sensorState();
      const raw = perceive(grid, guard.guard, guard.facing, this.player, sounds, agent.random, this.tick,
        { cell: this.level.objective, missing: this.hasObjective, discovered: guard.theftKnown });
      return this.detection.get(agent.id)!.update(grid, guard.guard, raw, this.tick, input.gradualDetection ?? true, guard.intrusionConfirmed);
    });
    const radioEnabled = input.radioEnabled ?? true;
    if (!radioEnabled) { this.radio.clear(); this.agents.forEach(agent => agent.clearRadio()); }
    const delivery = this.radio.take(this.tick);
    this.agents.forEach((agent, i) => agent.step(observations[i], this.tick, delivery,
      (presence, confirmed) => radioEnabled && this.agents.length > 1
        ? this.radio.publish(agent.id, observations[i], this.tick, agent.reportReliability, presence, confirmed) : false));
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
