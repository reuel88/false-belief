import { AI } from '../config/ai-config.ts';
import { RULES } from '../config/game-config.ts';
import type { SpeedSettings } from '../config/speed-settings.ts';
import type { LogEntry } from '../simulation/snapshot.ts';
import type { Fixture, GuardEnvironmentActions } from '../world/environment.ts';
import type { Cell, Vector } from '../world/grid.ts';
import type { Level } from '../world/level.ts';
import { cellCenter, positionCell } from '../world/movement.ts';
import { actionIntent, applyWorldEffects, selectAction, type Inspection } from './actions/action-intent.ts';
import { DoorAction } from './actions/door-action.ts';
import { MoveAction } from './actions/move-action.ts';
import { InvestigateBehaviour } from './behaviours/investigate-behaviour.ts';
import { MaintenanceBehaviour } from './behaviours/maintenance-behaviour.ts';
import { PatrolBehaviour } from './behaviours/patrol-behaviour.ts';
import { BehaviourPlanner } from './behaviours/plan-behaviour.ts';
import { sight } from './belief.ts';
import { searchAssignment } from './coordination/search-claims.ts';
import { Deception } from './deception.ts';
import { GuardMemory } from './guard-memory.ts';
import { DEFAULT_GUARD_FEATURES, type GuardFeatures } from './guard-policy.ts';
import { guardReaction } from './guard-reaction.ts';
import type { GuardSnapshot } from './guard-snapshot.ts';
import { buildGuardSnapshot } from './guard-snapshot.ts';
import type { GuardController } from './guard.ts';
import { investigationTrail, reachableInvestigationCell } from './investigation-trail.ts';
import { LookAround } from './look-around.ts';
import type { Observation } from './perception.ts';
import { seededRandom } from './perception.ts';
import type { Personality, PersonalityId } from './personality.ts';
import { PERSONALITIES } from './personality.ts';
import { PlayerPrediction } from './player-prediction.ts';
import type { RadioDelivery } from './radio.ts';
import { RoomSearch } from './room-search.ts';

export type { GuardSnapshot, RadioActivity } from './guard-snapshot.ts';
/** Independent AI state. Receives only observations, never hidden player coordinates. */
export class GuardAgent {
  private readonly investigation = new InvestigateBehaviour();
  private readonly patrol = new PatrolBehaviour();
  private features: GuardFeatures = { ...DEFAULT_GUARD_FEATURES };
  private readonly motion: MoveAction;
  private readonly doors = new DoorAction();
  private readonly maintenance = new MaintenanceBehaviour();
  private readonly memory: GuardMemory;
  private readonly controller: GuardController;
  readonly random: () => number;
  private level: Level;
  private readonly roomSearch: RoomSearch;
  private readonly deception: Deception;
  private readonly playerPrediction: PlayerPrediction;
  private environmentActivity: string | null = null;
  private visualContact = false;
  private readonly trust: Readonly<Record<string, number>>;
  readonly personality: Personality;
  readonly reportReliability: number;
  private tick = 0;
  private readonly lookAround = new LookAround();
  private activity = 'Following patrol route';
  private looking = false;
  private readonly planner = new BehaviourPlanner();
  readonly id: string;
  name: string;
  constructor(controller: GuardController, level: Level, seed: number, id: string, name: string, trust: Readonly<Record<string, number>> = {}, reliability: number = AI.radioReliability, personality: PersonalityId = 'balanced') {
    this.personality = PERSONALITIES[personality];
    this.memory = new GuardMemory(level.grid, this.personality);
    this.trust = { ...trust }; this.reportReliability = Math.max(0, Math.min(1, reliability));
    this.controller = controller; this.level = level; this.id = id; this.name = name;
    this.deception = new Deception(level.grid);
    this.playerPrediction = new PlayerPrediction(level.grid, level.objective, level.exit);
    this.roomSearch = new RoomSearch(level.grid, level.guardSpawn, level.searchAreas);
    this.random = seededRandom(seed);
    this.motion = new MoveAction(level);
    this.motion.guard = level.guardSpawn; this.motion.position = cellCenter(level.grid, this.motion.guard); this.motion.facing = level.guardFacing; this.motion.desiredFacing = level.guardFacing;
    this.motion.target = level.patrol[0] ?? level.guardSpawn;

  }
  editTimeline(edit: NonNullable<import('../simulation/timeline-edit.ts').TimelineEdit['guards']>[number], objective: Cell, exit: Cell, fixtures?: readonly Fixture[]): void {
    this.level = {
...this.level, objective, exit, ...(fixtures ? { fixtures } : {}),
      ...(edit.patrol ? { patrol: [...edit.patrol], patrolSettings: edit.patrolSettings } : {})
};
    this.playerPrediction.setGoals(objective, exit);
    if (edit.cell !== undefined) {
      this.motion.guard = edit.cell; this.motion.position = cellCenter(this.level.grid, edit.cell); this.motion.motionTarget = null; this.motion.motionSpeed = 0; this.doors.cancel(); this.roomSearch.interrupt();
    }
    if (edit.facing) { this.motion.facing = { ...edit.facing }; this.motion.desiredFacing = { ...edit.facing }; }
    if (edit.patrol) { this.patrol.index = Math.min(this.patrol.index, edit.patrol.length - 1); if (this.controller.mode === 'patrol') this.motion.target = edit.patrol[this.patrol.index]; }
    if (edit.cell !== undefined || edit.facing || edit.patrol || fixtures) { this.cancelTransientWork(); this.memory.invalidateSpatial(); this.roomSearch.reset(this.motion.guard); if (fixtures) this.maintenance.reset(); this.motion.target = this.controller.mode === 'patrol' ? (this.level.patrol[this.patrol.index] ?? this.motion.guard) : this.motion.guard; this.activity = 'Timeline edit applied'; }
  }
  adoptKnowledge(cell:Cell,tick:number){
    this.memory.suspicion={...this.memory.suspicion,presence:1,intrusionConfirmed:true};
    this.memory.lastConfirmed=cell;this.memory.lastEvidence=tick;this.memory.belief=sight(this.level.grid,cell);
    this.motion.target=cell;
    this.controller.evaluate({seesPlayer:false,intrusionConfirmed:true,reported:true,heardNoise:false,reachedTarget:false,evidenceExpired:false});
  }
  configureRoutine(routine:Level['personRoutine'],appearance:Level['personAppearance'],name=this.name){this.name=name;this.level={...this.level,personRoutine:routine,personAppearance:appearance};}
  configureBehaviours(features: Partial<GuardFeatures>): void {
    this.features = { ...this.features, ...features };
    if (!this.features.maintenance) {
      this.maintenance.reset();
      if (this.environmentActivity) {
        this.motion.cancel();
        this.environmentActivity = null;
        this.looking = false;
        this.activity = 'Reassessing the area';
      }
    }
    if (!this.features.investigationTrails) {
      this.investigation.cancel();
      this.lookAround.cancel();
      this.motion.cancel();
      this.looking = false;
      this.activity = 'Reassessing the area';
    }
    if (!this.features.coordination) {
      this.memory.claims.clear();
      this.roomSearch.setClaims([]);
      if (this.investigation.trail?.role === 'watch-exit') {
        this.investigation.cancel();
        this.lookAround.cancel();
        this.motion.cancel();
        this.looking = false;
        this.activity = 'Reassessing the area';
      }
    }
  }
  private cancelTransientWork(): void {
    this.investigation.cancel(); this.lookAround.cancel(); this.motion.cancel(); this.doors.cancel(); this.maintenance.cancel(); this.roomSearch.interrupt(); this.looking = false; this.environmentActivity = null;
  }
  private addLog(kind: LogEntry['kind'], text: string): void {
    this.memory.log = [{ tick: this.tick, kind, text, guardId: this.id }, ...this.memory.log].slice(0, 40);
  }
  private describe(cell: Cell): string {
    const { x, y } = this.level.grid.point(cell); return `(${x}, ${y})`;
  }
  sensorState(): Readonly<{ guard: Cell; position: Vector; facing: Vector; theftKnown: boolean; intrusionConfirmed: boolean; }> {
    return { guard: this.motion.freeMovement ? positionCell(this.level.grid, this.motion.position) : this.motion.guard, position: { ...this.motion.position }, facing: { ...this.motion.facing }, theftKnown: this.memory.suspicion.theftKnown, intrusionConfirmed: this.memory.suspicion.intrusionConfirmed };
  }
  snapshot(visible?: ReadonlySet<Cell>): GuardSnapshot {
    return buildGuardSnapshot({ visible, memory: this.memory, motion: this.motion, roomSearch: this.roomSearch, deception: this.deception, playerPrediction: this.playerPrediction, trail: this.investigation.trail, personality: this.personality, activity: this.activity, looking: this.looking, environmentActivity: this.environmentActivity, tick: this.tick, visualContact: this.visualContact, id: this.id, name: this.name, level: this.level, mode: this.controller.mode });
  }

  setSpeeds(speeds: SpeedSettings): void { this.motion.setSpeeds(speeds, this.controller.mode); }
  setFreeMovement(enabled: boolean): void { this.motion.setFreeMovement(enabled); }
  /** Confirmed visual contact is a movement reflex; inference and radio timers still use AI ticks. */
  trackConfirmedSight(observation: Observation): void {
    if (!this.motion.freeMovement || !this.memory.suspicion.intrusionConfirmed || observation.seen === null || !observation.seenPosition) return;
    const previousMode = this.controller.mode;
    this.visualContact = true;
    this.controller.evaluate({ seesPlayer: true, intrusionConfirmed: true, heardNoise: false, reachedTarget: false, evidenceExpired: false });
    this.motion.guard = positionCell(this.level.grid, this.motion.position);
    this.motion.motionTarget = null;
    this.motion.target = observation.seen;
    this.motion.pursuitPosition = { ...observation.seenPosition };
    this.memory.lastConfirmed = observation.seen;
    this.memory.lastVisualTick = this.tick;
    this.memory.lastEvidence = this.tick;
    this.memory.lastObservation = `Visual contact at ${this.describe(observation.seen)}`;
    this.memory.belief = sight(this.level.grid, observation.seen);
    this.memory.reaction = guardReaction(this.memory.reaction, observation.evidence, this.tick);
    this.memory.pendingSoundRetarget = false;
    this.investigation.glimpseTarget = null;
    this.investigation.cancel(); this.lookAround.cancel(); this.roomSearch.interrupt(); this.looking = false;
    this.doors.cancel();
    this.environmentActivity = null;
    this.motion.urgentTurning = true;
    this.motion.motionSpeed = this.motion.speeds.playerSpeed;
    this.activity = this.tick < this.memory.radioPauseUntil ? 'Pursuing visible player while radioing' : 'Pursuing visible player';
    this.motion.facePursuit();
    if (previousMode !== 'chase') this.addLog('intel', `Guard reacquired visual contact at ${this.describe(observation.seen)}.`);
  }
  advanceMotion(seconds: number, blocked: ReadonlySet<Cell>, doorState: GuardEnvironmentActions['doorState']): void {
    this.motion.advanceMotion(seconds, blocked, doorState, this.controller.mode, this.memory.suspicion.intrusionConfirmed, this.doors);
  }
  clearRadio(): void { this.memory.radioActivity = null; this.memory.radioPauseUntil = 0; this.memory.nextRadioPause = 0; this.memory.claims.clear(); this.roomSearch.setClaims([]); }
  private trustFor(id: string): number { return Math.max(0, Math.min(1, this.trust[id] ?? this.personality.beliefs.radioTrust)); }
  step(observation: Observation, tick: number, delivery: RadioDelivery = { reports: [], claims: [] }, sending: boolean | ((presence: number, confirmed: boolean) => boolean) = false, environment?: GuardEnvironmentActions, predictionEnabled = false, deceptionEnabled = false, listening = false): void {
    if (!this.features.coordination) delivery = { ...delivery, claims: [] };
    this.tick = tick;
    this.visualContact = observation.seen !== null;
    this.motion.pursuitPosition = observation.seen !== null ? observation.seenPosition ?? null : null;
    this.deception.configure(deceptionEnabled);
    this.deception.observe(observation, tick);
    this.playerPrediction.configure(predictionEnabled);
    this.playerPrediction.advance();
    this.environmentActivity = null;
    const { grid } = this.level;
    const previousMode = this.controller.mode;
    const glimpse = observation.evidence.find(e => e.type === 'glimpse');
    const clue = observation.evidence.find(e => e.type === 'environment');
    if (this.features.maintenance) this.maintenance.observe(observation);
    for (const e of observation.evidence) if (e.type === 'environment' && e.kind === 'disabled-light' && e.fixtureId) this.memory.noticedOutages.set(e.fixtureId, { name: e.name, count: e.occurrences ?? 1 });
    const { reported, radioHolding } = this.memory.update(observation, delivery, sending, {
      grid, id: this.id, tick, previousMode, personality: this.personality, freeMovement: this.motion.freeMovement, visualContact: this.visualContact,
      trustFor: id => this.trustFor(id), roomSearch: this.roomSearch, playerPrediction: this.playerPrediction, deception: this.deception,
      addLog: (kind, text) => this.addLog(kind, text), describe: cell => this.describe(cell),
    });
    if (this.memory.suspicion.intrusionConfirmed) this.investigation.glimpseTarget = null;
    else if (glimpse) {
      // A visual lead deserves a check even below the personality's sound-investigation threshold.
      // Select only from the reported coarse area, never the hidden player's exact position.
      const distances = grid.distances(this.motion.guard);
      const candidates = glimpse.cells.filter(cell => grid.isWalkable(cell) && distances[cell] >= 0);
      candidates.sort((a, b) => this.memory.belief[b] - this.memory.belief[a] || distances[a] - distances[b] || a - b);
      if (candidates.length) {
        this.investigation.glimpseTarget = candidates[0];
        this.motion.target = this.investigation.glimpseTarget;
        this.motion.motionTarget = null;
        this.memory.pendingSoundRetarget = false;
        this.doors.closeTask = null; this.doors.crossingDoor = null;
        this.roomSearch.interrupt();
        this.addLog('intel', `Checking glimpsed movement near ${this.describe(this.motion.target)}.`);
      }
    }

    for (const f of this.level.fixtures ?? []) if (f.kind === 'door' && observation.visible.has(f.cell)) {
      if (environment?.doorState?.(f.cell, undefined, f.id)?.open) this.memory.knownOpenDoors.add(f.id);
      else this.memory.knownOpenDoors.delete(f.id);
    }
    const actOnSuspicion = this.memory.suspicion.intrusionConfirmed || this.memory.suspicion.presence >= this.personality.policy.investigateThreshold;
    if (!actOnSuspicion && this.investigation.glimpseTarget === null) this.memory.pendingSoundRetarget = false;
    let reached = this.motion.guard === this.motion.target;
    const freshEvidence = !!glimpse || (actOnSuspicion && (!!clue || reported || observation.heard !== null)) || observation.seen !== null || observation.acquiring || observation.evidence.some(e => e.type === 'theft');
    if (freshEvidence) {
      this.lookAround.cancel(); this.investigation.cancel(true); this.doors.checkedDoorways.clear();
      const clues = [...(clue ? [clue.cell] : []), ...delivery.reports.flatMap(r => r.cells), ...(glimpse?.cells ?? []), ...(observation.heard ? [observation.heard.source] : []), ...(observation.seen !== null ? [observation.seen] : [])];
      this.memory.reopen(grid, clues);
    }
    else if (!this.lookAround.active) {
      const stagger = [...this.id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % AI.pauseStaggerTicks;
      if (previousMode === 'patrol') this.patrol.stop(this.level, this.motion.guard, this.motion.facing, this.lookAround, this.id, this.personality.policy.patrolPauseTicks);
      else if (previousMode === 'suspicious' || ((previousMode === 'investigate' || (previousMode === 'search' && this.investigation.trail)) && reached)) {
        this.investigation.inspect({ grid, guard: this.motion.guard, facing: this.motion.facing, mode: previousMode, reached, confirmed: this.memory.suspicion.intrusionConfirmed, id: this.id, pauseTicks: this.personality.policy.investigationPauseTicks }, this.lookAround);
      } else if (previousMode === 'chase') {
        this.lookAround.start('Lost contact — checking escape directions', this.motion.facing, this.memory.suspicion.theftKnown ? AI.panicLookTicks * 2 : AI.lostSightPauseTicks + stagger);
      }
    }
    const progress = this.investigation.advance(grid, this.motion.guard, this.motion.facing, reached, !!freshEvidence, this.memory.suspicion.intrusionConfirmed, this.lookAround);
    const { look, following: followingTrail } = progress;
    reached = progress.reached;
    for (const cell of progress.completed) this.memory.clearedSpots.add(cell);
    if (progress.nextTarget !== undefined) { this.motion.target = progress.nextTarget; this.motion.motionTarget = null; }
    if ((previousMode === 'suspicious' || this.memory.suspicion.intrusionConfirmed) && reached && !look.hold && !glimpse && !observation.acquiring) this.investigation.glimpseTarget = null;
    const mode = this.controller.evaluate({
      suspicious: this.tick < this.memory.suspiciousUntil,
      inspectionComplete: previousMode === 'suspicious' && !look.hold,
      theftKnown: this.memory.suspicion.theftKnown,
      intrusionConfirmed: this.memory.suspicion.intrusionConfirmed, reported: reported && actOnSuspicion,
      seesPlayer: observation.seen !== null,
      heardNoise: observation.heard !== null && actOnSuspicion,
      glimpsed: !!glimpse || (!!clue && actOnSuspicion),
      reachedTarget: reached && !look.hold,
      evidenceExpired: !followingTrail && this.investigation.glimpseTarget === null && this.tick - this.memory.lastEvidence > RULES.evidenceTimeout && this.memory.suspicion.presence < AI.calmThreshold,
    });
    if (mode !== previousMode) {
      if (mode === 'suspicious') {
        this.motion.target = this.motion.guard;
        this.motion.motionTarget = null;
        this.memory.suspiciousUntil = this.tick + AI.suspiciousQuietTicks;
      }
      if (previousMode === 'suspicious' && mode === 'patrol') {
        this.memory.suspiciousUntil = 0;
        this.addLog('intel', 'No intruder found during inspection — returning to patrol.');
      }
      this.addLog('state', `Guard: ${previousMode} → ${mode}.`);
      if (previousMode === 'investigate' && mode === 'search') this.addLog('intel', 'Investigated the suspected area; no visual confirmation.');
    }

    const decision = this.planner.plan({ grid, level: this.level, mode, previousMode, guard: this.motion.guard, target: this.motion.target, facing: this.motion.facing, tick, reached, followingTrail, look, memory: this.memory, observation, search: this.roomSearch, patrol: this.patrol, investigation: this.investigation, searchLookTicks: this.personality.policy.searchLookTicks });
    if (decision.log) this.addLog('intel', decision.log);
    if (decision.resetMotion && this.motion.freeMovement) { this.motion.guard = positionCell(grid, this.motion.position); this.motion.motionTarget = null; }
    if (decision.intent.kind === 'move') this.motion.target = decision.intent.target;
    let inspection: Inspection | undefined = decision.intent.kind === 'move' ? undefined : { target: decision.intent.target, hold: true, facing: decision.intent.facing };
    if(mode==='investigate'||mode==='search')this.motion.target=reachableInvestigationCell(grid,this.motion.target,this.motion.guard,environment?.furniture??new Set());
    if (!this.features.investigationTrails || (mode !== 'investigate' && mode !== 'search')) this.investigation.cancel();
    else if (!this.investigation.trail || this.investigation.trail.cells.some(c=>environment?.furniture?.has(c)||!grid.isWalkable(c)) || (mode === 'search' && reached && !look.hold) || (this.investigation.trail.role !== 'watch-exit' && delivery.claims.some(c => c.sourceId.localeCompare(this.id) < 0 && c.origin === this.investigation.trail?.origin))) {
      const origin = this.investigation.trail && delivery.claims.some(c => c.origin === this.investigation.trail?.origin && c.sourceId.localeCompare(this.id) < 0) ? this.investigation.trail.origin : mode === 'search' && previousMode === 'chase' ? (this.memory.lastConfirmed ?? this.motion.target) : this.motion.target;
      const assignment = searchAssignment(grid, this.id, origin, this.tick, this.features.coordination ? this.memory.claims.values() : []);
      this.investigation.start(investigationTrail(grid, origin, this.memory.belief, this.motion.facing, environment?.furniture, { fixtures: this.level.fixtures, areas: this.level.searchAreas, observer: this.motion.guard, visited: this.memory.visited, tick: this.tick, cleared: this.memory.clearedSpots, openDoors: this.memory.knownOpenDoors, ...assignment }));
      this.motion.target = this.investigation.trail!.origin;
      this.motion.motionTarget = null;
    }

    if (this.memory.suspicion.intrusionConfirmed) { this.doors.closeTask = null; this.doors.crossingDoor = null; }
    if (this.doors.closeTask && !environment?.doorState?.(this.doors.closeTask.cell, undefined, this.doors.closeTask.id)?.open) this.doors.closeTask = null;
    const canMaintain = this.investigation.glimpseTarget === null && !this.doors.closeTask && environment && observation.seen === null && !observation.heard && !observation.acquiring && !glimpse && !radioHolding;
    const maintenanceIntent = (previousMode==='patrol'&&!listening&&canMaintain&&!this.memory.suspicion.intrusionConfirmed ? environment?.routineLighting?.(this.motion.guard,this.motion.position,this.level.patrol[this.patrol.index]??this.motion.target):undefined) ?? this.maintenance.plan(grid, this.motion.guard, this.personality.policy, environment, !!canMaintain && this.features.maintenance);
    if (maintenanceIntent) { this.investigation.cancel(); this.lookAround.cancel(); this.roomSearch.interrupt(); this.motion.target = maintenanceIntent.target; inspection = maintenanceIntent.kind === 'move' ? undefined : { target: maintenanceIntent.target, hold: true, facing: maintenanceIntent.facing }; this.environmentActivity = maintenanceIntent.activity; }

    if (observation.acquiring && observation.seen === null) inspection = { target: this.motion.guard, hold: true };
    this.looking = !!inspection?.hold;
    this.activity = decision.intent.activity;
    const witnessHolding = listening && observation.seen === null;
    if (witnessHolding) this.activity = 'Listening to civilian';
    if (radioHolding) {
      this.activity = this.memory.radioActivity?.kind === 'sending' ? 'Standing still — sending radio report' : this.memory.radioActivity?.kind === 'both' ? 'Standing still — exchanging radio reports' : 'Standing still — receiving radio report';
    }
    else if (this.tick < this.memory.radioPauseUntil && this.motion.freeMovement && this.visualContact) this.activity = 'Pursuing visible player while radioing';
    const doorIntent = this.doors.plan({ grid, guard: this.motion.guard, target: this.motion.target, facing: this.motion.facing, confirmed: this.memory.suspicion.intrusionConfirmed, mode, hasTrail: !!this.investigation.trail, lookAround: this.lookAround, environment, radioHolding, inspection });
    if (this.environmentActivity) this.activity = this.environmentActivity;
    this.looking = !!inspection?.hold;
    const calmPatrol = mode === 'patrol' && !this.memory.suspicion.intrusionConfirmed && this.memory.suspicion.presence < AI.calmThreshold && !this.environmentActivity;
    if (calmPatrol && !inspection?.hold && !radioHolding) this.activity = 'Calm patrol — moving slowly between stops';
    const chosen = selectAction([
      actionIntent('behaviour', inspection ?? { target: this.motion.target, hold: false }, this.activity),
      maintenanceIntent,
      doorIntent,
      witnessHolding ? {source: 'witness', kind: 'hold', target:this.motion.guard, activity:'Listening to civilian'} : undefined,
      observation.acquiring && observation.seen === null ? { source: 'acquiring', kind: 'hold', target: this.motion.guard, activity: 'Focusing on unidentified movement' } : undefined,
      radioHolding ? { source: 'radio', kind: 'hold', target: this.motion.guard, activity: this.activity } : undefined,
    ]);
    applyWorldEffects(chosen, environment);
    if (chosen.source === 'door') this.environmentActivity = chosen.activity;
    if (chosen.kind === 'move') this.motion.target = chosen.target;
    this.activity = chosen.activity;
    inspection = chosen.kind === 'move' ? undefined : { target: chosen.target, hold: true, facing: chosen.facing };
    this.looking = !!inspection;
    this.motion.execute(chosen, { mode, previousMode, tick, calmPatrol, radioHolding, environment, observation, confirmed: this.memory.suspicion.intrusionConfirmed, doors: this.doors });
    this.memory.visited.set(this.motion.guard, this.tick);
  }
  dispose(): void { this.controller.dispose(); }
}
