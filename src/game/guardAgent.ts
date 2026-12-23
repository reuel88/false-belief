import { LookAround } from './lookAround.ts';
import { RoomSearch } from './roomSearch.ts';
import { guardReaction } from './guardReaction.ts';
import type { GuardReaction } from './guardReaction.ts';
import { initialSuspicion, predictSuspicion, updateSuspicion } from './suspicion.ts';
import { AI } from './config.ts';
import { hear, noSight, predict, sight, uniformBelief, updateBelief } from './belief.ts';
import type { Belief } from './belief.ts';
import { chooseTarget, shouldRetarget } from './guard.ts';
import type { GuardController, GuardMode } from './guard.ts';
import type { Cell, Vector } from './grid.ts';
import { RULES } from './level.ts';
import type { Level } from './level.ts';
import { seededRandom } from './perception.ts';
import type { Observation } from './perception.ts';
import type { LogEntry } from './game.ts';

export type GuardSnapshot = Readonly<{
  activity: string; looking: boolean;
  id: string; name: string; patrol: readonly Cell[];
  intrusionConfirmed: boolean; searchArea: string | null; searchIntent: string;
  presence: number; theftKnown: boolean; lastConfirmed: Cell | null;
  lastObservation: string; reason: string; path: readonly Cell[];
  guard: Cell; facing: Vector; mode: GuardMode; target: Cell;
  belief: Belief; visible: ReadonlySet<Cell>; reaction: GuardReaction | null;
  log: readonly LogEntry[];
}>;

/** Independent AI state. Receives only observations, never hidden player coordinates. */
export class GuardAgent {
  private readonly controller: GuardController;
  readonly random: () => number;
  private readonly level: Level;
  private readonly roomSearch: RoomSearch;
  private suspicion = initialSuspicion();
  private lastConfirmed: Cell | null = null;
  private lastObservation = 'No observations yet';
  private tick = 0;
  private guard: Cell;
  private facing: Vector;
  private target: Cell;
  private belief: Belief;
  private readonly lookAround = new LookAround();
  private activity = 'Following patrol route';
  private looking = false;
  private patrolIndex = 0;
  private lastEvidence = -Infinity;
  private lastRetarget = 0;
  private pendingSoundRetarget = false;
  private reaction: GuardReaction | null = null;
  private readonly visited = new Map<Cell, number>();
  private log: LogEntry[] = [];
  readonly id: string;
  readonly name: string;
  constructor(controller: GuardController, level: Level, seed: number, id: string, name: string) {
    this.controller = controller; this.level = level; this.id = id; this.name = name;
    this.roomSearch = new RoomSearch(level.grid, level.guardSpawn, level.searchAreas);
    this.random = seededRandom(seed);
    this.guard = level.guardSpawn; this.facing = level.guardFacing;
    this.target = level.patrol[0] ?? level.guardSpawn;
    this.belief = uniformBelief(level.grid);
  }
  private addLog(kind: LogEntry['kind'], text: string): void {
    this.log = [{ tick: this.tick, kind, text, guardId: this.id }, ...this.log].slice(0, 40);
  }
  private describe(cell: Cell): string {
    const { x, y } = this.level.grid.point(cell); return `(${x}, ${y})`;
  }
  sensorState(): Readonly<{ guard: Cell; facing: Vector; theftKnown: boolean; intrusionConfirmed: boolean }> {
    return { guard: this.guard, facing: { ...this.facing }, theftKnown: this.suspicion.theftKnown, intrusionConfirmed: this.suspicion.intrusionConfirmed };
  }
  snapshot(): GuardSnapshot {
    const path = [this.guard];
    while (path.length <= this.level.grid.size && path.at(-1) !== this.target) {
      const next = this.level.grid.nextStep(path.at(-1)!, this.target);
      if (next === path.at(-1)) break;
      path.push(next);
    }
    return {
      activity: this.activity, looking: this.looking,
      id: this.id, name: this.name, patrol: [...this.level.patrol],
      intrusionConfirmed: this.suspicion.intrusionConfirmed, searchArea: this.roomSearch.area, searchIntent: this.roomSearch.intent,
      presence: this.suspicion.presence, theftKnown: this.suspicion.theftKnown,
      lastConfirmed: this.lastConfirmed, lastObservation: this.lastObservation, path,
      reason: this.controller.mode === 'panic' ? 'Theft confirmed: urgent belief-guided sweep; sounds can redirect the search' : this.controller.mode === 'patrol' ? 'Routine patrol waypoint' : this.controller.mode === 'chase' ? 'Pursuing confirmed visual observation' : this.roomSearch.area ? `Sweeping ${this.roomSearch.area}; prioritizing unseen tiles` : 'Local belief mass / travel cost, penalizing recent visits',
      guard: this.guard, facing: { ...this.facing },
      mode: this.controller.mode, target: this.target, belief: this.belief.slice(),
      visible: this.level.grid.visibleFrom(this.guard, this.facing, RULES.visionRange),
      reaction: this.reaction ? { ...this.reaction } : null,
      log: this.log.map(entry => ({ ...entry })),
    };
  }

  step(observation: Observation, tick: number): void {
    this.tick = tick;
    const { grid } = this.level;
    const previousMode = this.controller.mode;
    const glimpse = observation.evidence.find(e => e.type === 'glimpse');
    // Bayesian prediction -> correction. Ground truth enters only via perception.
    this.belief = predict(grid, this.belief);
    if (observation.seen !== null) this.pendingSoundRetarget = false;
    else if (observation.heard || glimpse) this.pendingSoundRetarget = true;
    this.reaction = guardReaction(this.reaction, observation.evidence, this.tick);
    this.suspicion = predictSuspicion(this.suspicion);
    for (const evidence of observation.evidence) {
      this.suspicion = updateSuspicion(this.suspicion, evidence, this.belief);
      switch (evidence.type) {
        case 'glimpse': this.belief = updateBelief(grid, this.belief, cell => evidence.cells.includes(cell) ? AI.glimpseLocationLikelihood : AI.glimpseBackgroundLikelihood); this.lastEvidence = tick; this.addLog('intel', 'Glimpsed movement — investigating, identity unconfirmed.'); break;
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
    if (observation.acquiring) this.lastObservation = 'Unidentified movement in view — trying to identify it';
    if (previousMode === 'chase' && observation.seen === null) this.addLog('intel', 'Visual contact lost. Predicting possible escape routes.');

    const reached = this.guard === this.target;
    const freshEvidence = observation.seen !== null || observation.heard !== null || observation.acquiring || observation.evidence.some(e => e.type === 'theft');
    if (freshEvidence) this.lookAround.cancel();
    else if (!this.lookAround.active) {
      const stagger = [...this.id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % AI.pauseStaggerTicks;
      if (previousMode === 'patrol' && this.guard === this.level.patrol[this.patrolIndex]) {
        this.lookAround.start('Looking around at patrol stop', this.facing, AI.patrolPauseTicks + stagger);
      } else if (previousMode === 'investigate' && reached) {
        this.lookAround.start('Inspecting the suspected sound location', this.facing, AI.investigationPauseTicks + stagger);
      } else if (previousMode === 'chase') {
        this.lookAround.start('Lost contact — checking escape directions', this.facing, this.suspicion.theftKnown ? AI.panicLookTicks * 2 : AI.lostSightPauseTicks + stagger);
      }
    }
    const look = this.lookAround.step();
    const mode = this.controller.evaluate({
      theftKnown: this.suspicion.theftKnown,
      seesPlayer: observation.seen !== null,
      heardNoise: observation.heard !== null,
      glimpsed: !!glimpse,
      reachedTarget: reached && !look.hold,
      evidenceExpired: this.tick - this.lastEvidence > RULES.evidenceTimeout && this.suspicion.presence < AI.calmThreshold,
    });
    if (mode !== previousMode) {
      this.addLog('state', `Guard: ${previousMode} → ${mode}.`);
      if (previousMode === 'investigate' && mode === 'search') this.addLog('intel', 'Investigated the suspected area; no visual confirmation.');
    }

    let inspection: ReturnType<RoomSearch['plan']> | undefined;
    if (look.hold && mode !== 'chase') {
      inspection = { target: this.guard, hold: true, facing: look.facing };
    } else if (mode === 'patrol') {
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
          ? 'Reassessed after evidence: current destination still has the best belief-based utility.'
          : `Reassessed after evidence: investigating ${this.describe(this.target)}.`);
        this.pendingSoundRetarget = false;
      }
      this.lastRetarget = this.tick;
    }

    if (observation.acquiring && observation.seen === null) inspection = { target: this.guard, hold: true };
    this.looking = !!inspection?.hold;
    this.activity = observation.acquiring ? 'Focusing on unidentified movement' : look.hold ? look.label! : inspection ? this.roomSearch.intent : mode === 'patrol' ? 'Moving to next patrol stop' : mode === 'chase' ? 'Pursuing visible player' : 'Moving toward suspected location';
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
  }
  dispose(): void { this.controller.dispose(); }
}
