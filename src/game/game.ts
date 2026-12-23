import { RoomSearch } from './roomSearch.ts';
import { guardReaction } from './guardReaction.ts';
import type { GuardReaction } from './guardReaction.ts';
import { STEP_RIPPLE_TICKS } from './stepRipple.ts';
import type { StepRipple } from './stepRipple.ts';
import { initialSuspicion, predictSuspicion, updateSuspicion } from './suspicion.ts';
import { AI } from './config.ts';
import { hear, noSight, predict, sight, uniformBelief } from './belief.ts';
import type { Belief } from './belief.ts';
import { chooseTarget, shouldRetarget } from './guard.ts';
import type { GuardController, GuardMode } from './guard.ts';
import type { Cell, Vector } from './grid.ts';
import { LEVEL, RULES } from './level.ts';
import type { Level } from './level.ts';
import { perceive, seededRandom } from './perception.ts';
import type { Sound } from './perception.ts';

export type GameStatus = 'playing' | 'won' | 'caught';
export type GameInput = Readonly<{ move?: Vector; sneak?: boolean; audibleSneaking?: boolean; decoy?: Cell }>;
export type LogEntry = Readonly<{ tick: number; kind: 'intel' | 'state' | 'player'; text: string }>;
export type Snapshot = Readonly<{
  intrusionConfirmed: boolean;
  searchArea: string | null;
  searchIntent: string;
  presence: number;
  theftKnown: boolean;
  sneaking: boolean;
  throwTargets: readonly Cell[];
  lastConfirmed: Cell | null;
  lastObservation: string;
  reason: string;
  path: readonly Cell[];
  tick: number;
  status: GameStatus;
  player: Cell;
  guard: Cell;
  facing: Vector;
  mode: GuardMode;
  target: Cell;
  belief: Belief;
  visible: ReadonlySet<Cell>;
  hasObjective: boolean;
  decoys: number;
  reaction: GuardReaction | null;
  steps: readonly StepRipple[];
  lastNoise: { cell: Cell; tick: number } | null;
  log: readonly LogEntry[];
}>;

/** Fixed-tick simulation. React reads snapshots; the guard controller owns the XState actor. */
export class Game {
  readonly level: Level;
  private readonly controller: GuardController;
  private readonly random: () => number;
  private readonly roomSearch: RoomSearch;
  private suspicion = initialSuspicion();
  private sneaking = false;
  private lastConfirmed: Cell | null = null;
  private lastObservation = 'No observations yet';
  private tick = 0;
  private status: GameStatus = 'playing';
  private player: Cell;
  private guard: Cell;
  private facing: Vector;
  private target: Cell;
  private belief: Belief;
  private hasObjective = false;
  private decoys: number = RULES.initialDecoys;
  private patrolIndex = 0;
  private lastEvidence = -Infinity;
  private lastRetarget = 0;
  private pendingSoundRetarget = false;
  private reaction: GuardReaction | null = null;
  private steps: StepRipple[] = [];
  private lastNoise: Snapshot['lastNoise'] = null;
  private readonly visited = new Map<Cell, number>();
  private log: LogEntry[] = [{ tick: 0, kind: 'player', text: 'Retrieve the data, then return to the exit.' }];

  constructor(controller: GuardController, level: Level = LEVEL, seed: number = AI.seed) {
    this.controller = controller;
    this.level = level;
    this.roomSearch = new RoomSearch(level.grid, level.guardSpawn, level.searchAreas);
    this.random = seededRandom(seed);
    this.player = level.spawn;
    this.guard = level.guardSpawn;
    this.facing = level.guardFacing;
    this.target = level.patrol[0] ?? level.guardSpawn;
    this.belief = uniformBelief(level.grid);
  }

  private addLog(kind: LogEntry['kind'], text: string): void {
    this.log = [{ tick: this.tick, kind, text }, ...this.log].slice(0, 40);
  }

  private describe(cell: Cell): string {
    const { x, y } = this.level.grid.point(cell);
    return `(${x}, ${y})`;
  }

  snapshot(): Snapshot {
    const path = [this.guard];
    while (path.length <= this.level.grid.size && path.at(-1) !== this.target) {
      const next = this.level.grid.nextStep(path.at(-1)!, this.target);
      if (next === path.at(-1)) break;
      path.push(next);
    }
    return {
      intrusionConfirmed: this.suspicion.intrusionConfirmed, searchArea: this.roomSearch.area, searchIntent: this.roomSearch.intent,
      presence: this.suspicion.presence, theftKnown: this.suspicion.theftKnown, sneaking: this.sneaking,
      throwTargets: this.level.grid.walkable.filter(cell => this.canThrow(cell) === null),
      lastConfirmed: this.lastConfirmed, lastObservation: this.lastObservation, path,
      reason: this.controller.mode === 'panic' ? 'Theft confirmed: urgent belief-guided sweep; sounds can redirect the search' : this.controller.mode === 'patrol' ? 'Routine patrol waypoint' : this.controller.mode === 'chase' ? 'Pursuing confirmed visual observation' : this.roomSearch.area ? `Sweeping ${this.roomSearch.area}; prioritizing unseen tiles` : 'Local belief mass / travel cost, penalizing recent visits',
      tick: this.tick, status: this.status, player: this.player, guard: this.guard, facing: this.facing,
      mode: this.controller.mode, target: this.target, belief: this.belief.slice(),
      visible: this.level.grid.visibleFrom(this.guard, this.facing, RULES.visionRange),
      reaction: this.reaction ? { ...this.reaction } : null,
      steps: this.steps.map(step => ({ ...step })),
      hasObjective: this.hasObjective, decoys: this.decoys, lastNoise: this.lastNoise, log: [...this.log],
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
    if (this.status !== 'playing') return this.snapshot();
    this.tick++;
    this.steps = this.steps.filter(step => this.tick - step.tick < STEP_RIPPLE_TICKS);
    this.sneaking = !!input.sneak;
    const { grid } = this.level;
    const sounds: Sound[] = [];
    const previousMode = this.controller.mode;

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
    if (this.player === this.guard) {
      this.status = 'caught';
      this.addLog('player', 'You ran into the guard.');
      return this.snapshot();
    }
    if (this.player === this.level.objective && !this.hasObjective) {
      this.hasObjective = true;
      this.addLog('player', 'Data acquired. Return to extraction.');
    }

    // Bayesian prediction -> correction. Ground truth enters only via perception.
    this.belief = predict(grid, this.belief);
    const observation = perceive(grid, this.guard, this.facing, this.player, sounds, this.random, this.tick, { cell: this.level.objective, missing: this.hasObjective, discovered: this.suspicion.theftKnown });
    if (observation.seen !== null) this.pendingSoundRetarget = false;
    else if (observation.heard) this.pendingSoundRetarget = true;
    this.reaction = guardReaction(this.reaction, observation.evidence, this.tick);
    this.suspicion = predictSuspicion(this.suspicion);
    for (const evidence of observation.evidence) {
      this.suspicion = updateSuspicion(this.suspicion, evidence, this.belief);
      switch (evidence.type) {
        case 'theft': this.addLog('intel', 'Data missing! Theft confirmed. Starting emergency search.'); break;
        case 'sight': this.belief = sight(grid, evidence.cell); break;
        case 'sound': this.belief = hear(grid, this.belief, evidence.source, evidence.category === 'clang' ? 'decoy' : 'footstep'); break;
        case 'empty': if (this.suspicion.intrusionConfirmed) this.roomSearch.observe(evidence.cells); this.belief = noSight(grid, this.belief, evidence.cells); break;
      }
    }
    if (observation.seen !== null) {
      this.lastConfirmed = observation.seen;
      this.lastObservation = `Visual contact at ${this.describe(observation.seen)}`;

      this.lastEvidence = this.tick;
      if (previousMode !== 'chase') this.addLog('intel', `Guard made visual contact at ${this.describe(observation.seen)}.`);
    } else {
      this.lastObservation = `Inspected ${observation.visible.size} empty visible tiles`;
      if (observation.heard) {
        const { source, kind } = observation.heard;
        this.lastObservation = `Heard ${kind === 'decoy' ? 'clang' : 'footsteps'} at ${this.describe(source)}`;

        this.lastEvidence = this.tick;
        if (kind === 'decoy' || previousMode === 'patrol' || this.tick % 5 === 0) {
          this.addLog('intel', `Guard heard ${kind === 'decoy' ? 'a clang' : 'footsteps'} near ${this.describe(source)}.`);
        }
      }

    }
    if (previousMode === 'chase' && observation.seen === null) this.addLog('intel', 'Visual contact lost. Predicting possible escape routes.');

    const reached = this.guard === this.target;
    const mode = this.controller.evaluate({
      theftKnown: this.suspicion.theftKnown,
      seesPlayer: observation.seen !== null,
      heardNoise: observation.heard !== null,
      reachedTarget: reached,
      evidenceExpired: this.tick - this.lastEvidence > RULES.evidenceTimeout && this.suspicion.presence < AI.calmThreshold,
    });
    if (mode !== previousMode) {
      this.addLog('state', `Guard: ${previousMode} → ${mode}.`);
      if (previousMode === 'investigate' && mode === 'search') this.addLog('intel', 'Investigated the suspected area; no visual confirmation.');
    }

    let inspection: ReturnType<RoomSearch['plan']> | undefined;
    if (mode === 'patrol') {
      if (this.guard === this.level.patrol[this.patrolIndex]) this.patrolIndex = (this.patrolIndex + 1) % this.level.patrol.length;
      this.target = this.level.patrol[this.patrolIndex] ?? this.guard;
    } else if (mode === 'chase' && observation.seen !== null) {
      this.target = observation.seen;
      this.roomSearch.interrupt();
    } else if ((mode === 'search' || mode === 'panic') && this.suspicion.intrusionConfirmed && !this.pendingSoundRetarget) {
      inspection = this.roomSearch.plan(this.belief, this.guard, mode === 'panic');
      this.target = inspection.target;
    } else if (shouldRetarget(mode, previousMode, reached, this.tick - this.lastRetarget, this.pendingSoundRetarget, RULES.retargetEvery)) {
      const previousTarget = this.target;
      if (this.pendingSoundRetarget) this.roomSearch.interrupt();
      this.target = this.suspicion.intrusionConfirmed && !this.pendingSoundRetarget
        ? this.roomSearch.select(this.belief, this.guard)
        : chooseTarget(grid, this.belief, this.guard, this.visited, this.tick);
      if (this.pendingSoundRetarget) {
        this.addLog('intel', this.target === previousTarget
          ? 'Reassessed after sound: current destination still has the best belief-based utility.'
          : `Reassessed after sound: investigating ${this.describe(this.target)}.`);
        this.pendingSoundRetarget = false;
      }
      this.lastRetarget = this.tick;
    }

    // Patrol/investigation are slower; pursuit is one tile per tick.
    if (inspection?.hold) {
      if (inspection.facing) this.facing = inspection.facing;
    } else if ((mode === 'panic' && this.tick % AI.panicMoveEvery === 0) || (mode === 'chase' && previousMode === 'chase') || this.tick % RULES.patrolMoveEvery === 0) {
      const next = grid.nextStep(this.guard, this.target);
      if (next !== this.guard) {
        const a = grid.point(this.guard), b = grid.point(next);
        this.facing = { x: b.x - a.x, y: b.y - a.y };
        this.guard = next;
      } else if (mode === 'search' || mode === 'panic' || mode === 'investigate') {
        this.facing = { x: -this.facing.y, y: this.facing.x };
      }
    }
    // A heard location controls attention, not the belief-selected destination.
    // Apply after movement so the travel direction cannot overwrite this reaction.
    if (observation.seen === null && observation.heard) {
      const from = grid.point(this.guard), source = grid.point(observation.heard.source);
      const dx = source.x - from.x, dy = source.y - from.y;
      const length = Math.hypot(dx, dy);
      if (length > 0) this.facing = { x: dx / length, y: dy / length };
    }
    this.visited.set(this.guard, this.tick);
    if (this.guard === this.player) {
      this.status = 'caught';
      this.addLog('player', 'The guard caught you.');
    } else if (this.hasObjective && this.player === this.level.exit) {
      this.status = 'won';
      this.addLog('player', 'Extraction successful.');
    }
    return this.snapshot();
  }

  dispose(): void { this.controller.dispose(); }
}
