import { investigationTrail, type InvestigationTrail } from './investigation-trail.ts';
import { DEFAULT_SPEEDS } from '../config/speed-settings.ts';
import type { SpeedSettings } from '../config/speed-settings.ts';
import { cellCenter, positionCell, distance, moveBody } from '../world/movement.ts';
import { Deception } from './deception.ts';
import type { DeceptionSnapshot } from './deception.ts';
import { PlayerPrediction } from './player-prediction.ts';
import type { PredictionSnapshot } from './player-prediction.ts';
import { PERSONALITIES } from './personality.ts';
import type { Personality, PersonalityId } from './personality.ts';
import type { GuardEnvironmentActions } from '../world/environment.ts';
import { evidenceRoot } from './radio.ts';
import type { RadioDelivery, SearchClaim } from './radio.ts';
import { turnToward } from './turning.ts';
import { LookAround } from './look-around.ts';
import { RoomSearch } from './room-search.ts';
import { guardReaction } from './guard-reaction.ts';
import type { GuardReaction } from './guard-reaction.ts';
import { initialSuspicion, predictSuspicion, updateSuspicion } from './suspicion.ts';
import { AI } from '../config/ai-config.ts';
import { hear, noSight, predict, sight, uniformBelief, updateBelief } from './belief.ts';
import type { Belief } from './belief.ts';
import { chooseTarget, shouldRetarget } from './guard.ts';
import type { GuardController, GuardMode } from './guard.ts';
import type { Cell, Vector } from '../world/grid.ts';
import { RULES } from '../config/game-config.ts';
import type { Level } from '../world/level.ts';
import { seededRandom } from './perception.ts';
import type { Observation } from './perception.ts';
import type { LogEntry } from '../simulation/snapshot.ts';

export type RadioActivity = Readonly<{ kind: 'sending' | 'receiving' | 'both'; tick: number }>;

export type GuardSnapshot = Readonly<{
  investigationTrail?: InvestigationTrail;
  deception: DeceptionSnapshot;
  prediction: PredictionSnapshot;
  personality: Personality;
  activity: string; looking: boolean;
  environmentActivity: string | null; noticedOutages: readonly Readonly<{ name: string; count: number }>[];
  radioActivity: RadioActivity | null; radioHolding: boolean;
  radioMessage: string; radioTick: number | null; radioClaims: readonly SearchClaim[];
  id: string; name: string; patrol: readonly Cell[];
  intrusionConfirmed: boolean; searchArea: string | null; searchIntent: string;
  presence: number; theftKnown: boolean; lastConfirmed: Cell | null;
  lastObservation: string; reason: string; path: readonly Cell[];
  guard: Cell; position: Vector; facing: Vector; mode: GuardMode; target: Cell;
  belief: Belief; visible: ReadonlySet<Cell>; reaction: GuardReaction | null;
  log: readonly LogEntry[];
}>;

/** Independent AI state. Receives only observations, never hidden player coordinates. */
export class GuardAgent {
  private readonly controller: GuardController;
  readonly random: () => number;
  private level: Level;
  private readonly roomSearch: RoomSearch;
  private readonly deception: Deception;
  private readonly playerPrediction: PlayerPrediction;
  private suspiciousUntil = 0;
  private trail: InvestigationTrail | undefined;
  private trailIndex = 0;
  private readonly clearedSpots = new Set<Cell>();
  private readonly knownOpenDoors = new Set<string>();
  private readonly checkedDoorways = new Set<string>();
  private suspicion = initialSuspicion();
  private lastConfirmed: Cell | null = null;
  private lastVisualTick = -Infinity;
  private readonly lightTasks = new Map<string, {cell: Cell; name: string; evidenceId: string; progress: number; occurrences: number}>();
  private readonly noticedOutages = new Map<string, {name: string; count: number}>();
  private crossingDoor: {id: string; cell: Cell; entry: Cell} | null = null;
  private closeTask: {id: string; cell: Cell; progress: number} | null = null;
  private doorTask: {id: string; progress: number} | null = null;
  private environmentActivity: string | null = null;
  private readonly environmentalEvidence = new Set<string>();
  private readonly received = new Map<string, number>();
  private readonly claims = new Map<string, SearchClaim>();
  private radioActivity: RadioActivity | null = null;
  private radioPauseUntil = 0;
  private visualContact = false;
  private nextRadioPause = 0;
  private radioMessage = 'No radio reports received';
  private radioTick: number | null = null;
  private readonly trust: Readonly<Record<string, number>>;
  readonly personality: Personality;
  private readonly replacedBulbs = new Set<string>();
  readonly reportReliability: number;
  private lastObservation = 'No observations yet';
  private tick = 0;
  private guard: Cell;
  private position: Vector;
  private freeMovement=false;
  private motionTarget:Cell|null=null;
  private motionSpeed=0;
  private speeds:SpeedSettings=DEFAULT_SPEEDS;
  private pursuitPosition:Vector|null=null;
  private glimpseTarget:Cell|null=null;
  private urgentTurning=false;
  private facing: Vector;
  private desiredFacing: Vector;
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
  constructor(controller: GuardController, level: Level, seed: number, id: string, name: string, trust: Readonly<Record<string, number>> = {}, reliability: number = AI.radioReliability, personality: PersonalityId = 'balanced') {
    this.personality = PERSONALITIES[personality];
    this.suspicion = initialSuspicion(this.personality.beliefs);
    this.trust = { ...trust }; this.reportReliability = Math.max(0, Math.min(1, reliability));
    this.controller = controller; this.level = level; this.id = id; this.name = name;
    this.deception = new Deception(level.grid);
    this.playerPrediction = new PlayerPrediction(level.grid,level.objective,level.exit);
    this.roomSearch = new RoomSearch(level.grid, level.guardSpawn, level.searchAreas);
    this.random = seededRandom(seed);
    this.guard = level.guardSpawn; this.position=cellCenter(level.grid,this.guard); this.facing = level.guardFacing; this.desiredFacing = level.guardFacing;
    this.target = level.patrol[0] ?? level.guardSpawn;
    this.belief = uniformBelief(level.grid);
  }
  editTimeline(edit: NonNullable<import('../simulation/timeline-edit.ts').TimelineEdit['guards']>[number], objective: Cell, exit: Cell): void {
    this.level = {...this.level, objective, exit,
      ...(edit.patrol ? {patrol:[...edit.patrol],patrolSettings:edit.patrolSettings} : {})};
    this.playerPrediction.setGoals(objective,exit);
    if(edit.cell!==undefined) {
      this.guard=edit.cell;this.position=cellCenter(this.level.grid,edit.cell);this.motionTarget=null;this.motionSpeed=0;this.doorTask=null;this.closeTask=null;this.crossingDoor=null;this.roomSearch.interrupt();
    }
    if(edit.facing) {this.facing={...edit.facing};this.desiredFacing={...edit.facing};}
    if(edit.patrol) {this.patrolIndex=Math.min(this.patrolIndex,edit.patrol.length-1);if(this.controller.mode==='patrol')this.target=edit.patrol[this.patrolIndex];}
    if(edit.cell!==undefined||edit.facing||edit.patrol){this.lookAround.cancel();this.looking=false;this.activity='Timeline edit applied';}
  }
  private addLog(kind: LogEntry['kind'], text: string): void {
    this.log = [{ tick: this.tick, kind, text, guardId: this.id }, ...this.log].slice(0, 40);
  }
  private describe(cell: Cell): string {
    const { x, y } = this.level.grid.point(cell); return `(${x}, ${y})`;
  }
  sensorState(): Readonly<{ guard: Cell; position:Vector; facing: Vector; theftKnown: boolean; intrusionConfirmed: boolean }> {
    return { guard: this.freeMovement?positionCell(this.level.grid,this.position):this.guard, position:{...this.position}, facing: { ...this.facing }, theftKnown: this.suspicion.theftKnown, intrusionConfirmed: this.suspicion.intrusionConfirmed };
  }
  snapshot(): GuardSnapshot {
    const path = [this.guard];
    while (path.length <= this.level.grid.size && path.at(-1) !== this.target) {
      const next = this.level.grid.nextStep(path.at(-1)!, this.target);
      if (next === path.at(-1)) break;
      path.push(next);
    }
    return {
      deception: this.deception.snapshot(this.tick),
      investigationTrail: this.trail ? {...this.trail,cells:[...this.trail.cells]} : undefined,
      prediction: this.playerPrediction.snapshot(this.tick),
      personality: this.personality,
      activity: this.activity, looking: this.looking,
      environmentActivity: this.environmentActivity, noticedOutages: [...this.noticedOutages.values()].map(o => ({...o})),
      radioActivity: this.radioActivity ? { ...this.radioActivity } : null, radioHolding: this.tick < this.radioPauseUntil && !(this.freeMovement && this.visualContact),
      radioMessage: this.radioMessage, radioTick: this.radioTick, radioClaims: [...this.claims.values()].sort((a,b) => a.sourceId.localeCompare(b.sourceId)).map(c => ({ ...c })),
      id: this.id, name: this.name, patrol: [...this.level.patrol],
      intrusionConfirmed: this.suspicion.intrusionConfirmed, searchArea: this.roomSearch.area, searchIntent: this.roomSearch.intent,
      presence: this.suspicion.presence, theftKnown: this.suspicion.theftKnown,
      lastConfirmed: this.lastConfirmed, lastObservation: this.lastObservation, path,
      reason: this.controller.mode === 'panic' ? 'Theft confirmed: urgent belief-guided sweep; sounds can redirect the search' : this.controller.mode === 'patrol' ? 'Routine patrol waypoint' : this.controller.mode === 'chase' ? 'Pursuing confirmed visual observation' : this.roomSearch.area ? `Sweeping ${this.roomSearch.area}; prioritizing unseen tiles` : 'Local belief mass / travel cost, penalizing recent visits',
      guard: this.freeMovement?positionCell(this.level.grid,this.position):this.guard, position:{...this.position}, facing: { ...this.facing },
      mode: this.controller.mode, target: this.target, belief: this.belief.slice(),
      visible: this.level.grid.visibleFrom(this.guard, this.facing, RULES.visionRange),
      reaction: this.reaction ? { ...this.reaction } : null,
      log: this.log.map(entry => ({ ...entry })),
    };
  }

  setSpeeds(speeds:SpeedSettings):void {
    const previous=this.movementSpeed();this.speeds=speeds;
    if(this.motionSpeed>0)this.motionSpeed*=this.movementSpeed()/previous;
  }
  private movementSpeed():number {
    const mode=this.controller.mode;
    return mode === 'patrol' ? this.speeds.patrolSpeed : this.speeds.playerSpeed;
  }
  setFreeMovement(enabled:boolean):void {
    if(enabled===this.freeMovement)return;
    if(!enabled)this.guard=positionCell(this.level.grid,this.position);
    this.position=cellCenter(this.level.grid,this.guard);this.motionTarget=null;this.motionSpeed=0;this.freeMovement=enabled;
  }
  private crossDoor(next:Cell,doorState?:GuardEnvironmentActions['doorState']):void {
    if(this.suspicion.intrusionConfirmed||!doorState)return;
    if(this.crossingDoor&&this.guard===this.crossingDoor.cell){if(next!==this.crossingDoor.entry)this.closeTask={id:this.crossingDoor.id,cell:this.crossingDoor.cell,progress:0};this.crossingDoor=null;}
    const entering=doorState(next,this.guard);if(entering?.open&&entering.edge){this.closeTask={id:entering.id,cell:next,progress:0};return;}if(entering?.open)this.crossingDoor={id:entering.id,cell:next,entry:this.guard};
  }
  /** Confirmed visual contact is a movement reflex; inference and radio timers still use AI ticks. */
  trackConfirmedSight(observation: Observation): void {
    if (!this.freeMovement || !this.suspicion.intrusionConfirmed || observation.seen === null || !observation.seenPosition) return;
    const previousMode = this.controller.mode;
    this.visualContact = true;
    this.controller.evaluate({seesPlayer:true, intrusionConfirmed:true, heardNoise:false, reachedTarget:false, evidenceExpired:false});
    this.guard = positionCell(this.level.grid, this.position);
    this.motionTarget = null;
    this.target = observation.seen;
    this.pursuitPosition = {...observation.seenPosition};
    this.lastConfirmed = observation.seen;
    this.lastVisualTick = this.tick;
    this.lastEvidence = this.tick;
    this.lastObservation = `Visual contact at ${this.describe(observation.seen)}`;
    this.belief = sight(this.level.grid, observation.seen);
    this.reaction = guardReaction(this.reaction, observation.evidence, this.tick);
    this.pendingSoundRetarget = false;
    this.glimpseTarget = null;
    this.lookAround.cancel(); this.roomSearch.interrupt(); this.looking = false;
    this.closeTask = null; this.crossingDoor = null; this.doorTask = null;
    this.environmentActivity = null;
    this.urgentTurning = true;
    this.motionSpeed = this.speeds.playerSpeed;
    this.activity = this.tick < this.radioPauseUntil ? 'Pursuing visible player while radioing' : 'Pursuing visible player';
    this.facePursuit();
    if (previousMode !== 'chase') this.addLog('intel', `Guard reacquired visual contact at ${this.describe(observation.seen)}.`);
  }
  private facePursuit(): void {
    if (!this.pursuitPosition) return;
    const dx = this.pursuitPosition.x-this.position.x, dy = this.pursuitPosition.y-this.position.y;
    const length = Math.hypot(dx,dy);
    if (length > 1e-8) this.desiredFacing = {x:dx/length,y:dy/length};
  }
  advanceMotion(seconds:number,blocked:ReadonlySet<Cell>,doorState:GuardEnvironmentActions['doorState']):void {
    if(!this.freeMovement)return;
    this.facing=turnToward(this.facing,this.desiredFacing,(this.urgentTurning?AI.urgentTurnDegrees:AI.turnDegrees)*seconds*1000/RULES.tickMs*this.speeds.turnMultiplier);
    let budget=this.motionSpeed*seconds;
    if (budget > 0 && this.controller.mode === 'chase' && this.pursuitPosition) {
      const delta = {x:this.pursuitPosition.x-this.position.x,y:this.pursuitPosition.y-this.position.y};
      const length = Math.hypot(delta.x,delta.y);
      // Only take a straight pursuit route when the whole body fits, including wall corners.
      const reachable = moveBody(this.level.grid,this.position,delta,blocked);
      if (distance(reachable,this.pursuitPosition)<1e-7) {
        const scale = length > 0 ? Math.min(1,budget/length) : 0;
        this.position = moveBody(this.level.grid,this.position,{x:delta.x*scale,y:delta.y*scale},blocked);
        this.guard = positionCell(this.level.grid,this.position); this.motionTarget = null;
        return;
      }
    }
    while(budget>1e-8){
      const next=this.motionTarget??this.level.grid.nextStep(this.guard,this.target,new Set([...blocked].filter(c=>c>=0&&!doorState?.(c))));
      const pursuing=this.guard===this.target&&this.controller.mode==='chase'&&this.pursuitPosition;
      const goal=pursuing||cellCenter(this.level.grid,next);
      if((next===this.guard&&distance(this.position,goal)<1e-8)||blocked.has(next))break;
      this.motionTarget=next;const length=distance(this.position,goal),travel=Math.min(budget,length);
      if(length<1e-8){this.guard=next;this.motionTarget=null;break;}
      const moved=moveBody(this.level.grid,this.position,{x:(goal.x-this.position.x)*travel/length,y:(goal.y-this.position.y)*travel/length},blocked);
      const actual=distance(this.position,moved);this.position=moved;budget-=travel;
      if(actual<1e-8)break;
      if(distance(this.position,goal)<1e-7){this.crossDoor(next,doorState);this.guard=next;this.position=goal;this.motionTarget=null;if((this.guard===this.target&&!this.pursuitPosition)||this.closeTask){this.motionSpeed=0;break;}}
    }
  }
  clearRadio(): void { this.radioActivity = null; this.radioPauseUntil = 0; this.nextRadioPause = 0; this.claims.clear(); this.roomSearch.setClaims([]); }
  private trustFor(id: string): number { return Math.max(0, Math.min(1, this.trust[id] ?? this.personality.beliefs.radioTrust)); }
  step(observation: Observation, tick: number, delivery: RadioDelivery = { reports: [], claims: [] }, sending: boolean | ((presence: number, confirmed: boolean) => boolean) = false, environment?: GuardEnvironmentActions, predictionEnabled = false, deceptionEnabled = false): void {
    this.tick = tick;
    this.visualContact = observation.seen !== null;
    this.pursuitPosition=observation.seen!==null?observation.seenPosition??null:null;
    this.deception.configure(deceptionEnabled);
    this.deception.observe(observation,tick);
    this.playerPrediction.configure(predictionEnabled);
    this.playerPrediction.advance();
    this.environmentActivity = null;
    const { grid } = this.level;
    const previousMode = this.controller.mode;
    const glimpse = observation.evidence.find(e => e.type === 'glimpse');
    const clue = observation.evidence.find(e => e.type === 'environment');
    for (const evidence of observation.evidence) if (evidence.type === 'environment' && evidence.kind === 'disabled-light' && evidence.fixtureId) {
      if (this.lightTasks.get(evidence.fixtureId)?.evidenceId !== evidence.id) this.lightTasks.set(evidence.fixtureId,{cell:evidence.cell,name:evidence.name,evidenceId:evidence.id,progress:0,occurrences:evidence.occurrences ?? 1});
      this.noticedOutages.set(evidence.fixtureId,{name:evidence.name,count:evidence.occurrences ?? 1});
    }
    const repeated = observation.evidence.find(e => e.type === 'environment' && (e.occurrences ?? 0) > 1);
    if (!this.suspicion.intrusionConfirmed && repeated?.type === 'environment') {
      if (tick >= this.suspiciousUntil) this.addLog('intel','Repeated disturbance noticed — staying suspicious after inspection.');
      this.suspiciousUntil = tick + AI.suspiciousQuietTicks;
    } else if (tick < this.suspiciousUntil && (observation.heard || glimpse || clue)) {
      this.suspiciousUntil = tick + AI.suspiciousQuietTicks;
    }
    // Bayesian prediction -> correction. Ground truth enters only via perception.
    this.belief = this.playerPrediction.predict(this.belief,tick);
    for (const [root, at] of this.received) if (tick-at > AI.radioMaxAge) this.received.delete(root);
    for (const evidence of observation.evidence) this.received.set(evidenceRoot(this.id,evidence),tick);
    for (const claim of delivery.claims) {
      if (claim.sourceId === this.id || this.trustFor(claim.sourceId) < .5) continue;
      const previous = this.claims.get(claim.sourceId);
      if (!previous || previous.sentAt <= claim.sentAt) this.claims.set(claim.sourceId,{...claim});
    }
    for (const [id, claim] of this.claims) if (claim.expiresAt <= tick || (claim.area === null && claim.origin === undefined)) this.claims.delete(id);
    // Lower guard ID wins a simultaneous claim; otherwise respect an occupied room.
    this.roomSearch.setClaims([...this.claims.values()].filter(c => c.area!==null && (c.area !== this.roomSearch.area || c.sourceId < this.id)).map(c => c.area!));
    let reported = false, corrected = false;
    for (const report of [...delivery.reports].sort((a,b) => (b.reliability*this.trustFor(b.sourceId))-(a.reliability*this.trustFor(a.sourceId)) || a.sourceId.localeCompare(b.sourceId))) {
      if (report.sourceId === this.id || this.received.has(report.id) || this.environmentalEvidence.has(report.id) || tick-report.observedAt > AI.radioMaxAge) continue;
      this.received.set(report.id,tick);
      if (report.kind !== 'theft' && (observation.seen !== null || report.observedAt <= this.lastVisualTick)) continue;
      const weight = report.reliability * this.trustFor(report.sourceId);
      if (weight <= 0) continue;
      if (report.historical) this.environmentalEvidence.add(report.id);
      this.radioTick = tick;
      this.radioMessage = `${report.sourceId}: ${report.kind === 'suspicion' ? 'Possible intruder' : report.kind === 'sight' ? 'Intruder confirmed' : report.kind === 'theft' ? 'Theft confirmed' : report.kind} report from tick ${report.observedAt} · ${Math.round(weight*100)}% confidence`;
      this.addLog('intel', `Radio ${this.radioMessage} [${report.id}]`);
      if ((report.kind === 'sight' || report.kind === 'theft') && weight >= AI.radioConfirmThreshold) {
        this.suspicion = { presence: 1, intrusionConfirmed: true, theftKnown: this.suspicion.theftKnown || report.kind === 'theft' };
      } else if (!this.suspicion.intrusionConfirmed) {
        this.suspicion = { ...this.suspicion, presence: Math.max(this.suspicion.presence, weight*.65) };
      }
      // At most one spatial correction per batch; direct sight and newer local sightings win.
      // A convex mixture avoids multiplying another guard's correlated posterior into ours.
      if (!corrected && !report.nonSpatial && report.kind !== 'theft' && observation.seen === null && report.observedAt > this.lastVisualTick) {
        let estimate = uniformBelief(grid);
        estimate.fill(0);
        for (const cell of report.cells) if (grid.isWalkable(cell)) estimate[cell] += 1/report.cells.length;
        for (let age=0; age<tick-report.observedAt+(report.historical ? 6 : 0); age++) estimate = predict(grid,estimate);
        const locationWeight = report.historical ? weight*AI.environmentLocationWeight : weight;
        this.belief = this.belief.map((p,c) => (1-locationWeight)*p + locationWeight*estimate[c]);
        corrected = true;
      }
      reported = true;
    }
    if (reported) { this.lastEvidence = tick; this.pendingSoundRetarget = true; }
    if (observation.seen !== null) this.pendingSoundRetarget = false;
    else if (observation.heard || glimpse || clue) this.pendingSoundRetarget = true;
    this.reaction = guardReaction(this.reaction, observation.evidence, this.tick);
    this.suspicion = predictSuspicion(this.suspicion, this.personality.beliefs);
    // Historical clues are corrected first; live sight and empty views take precedence.
    for (const evidence of [...observation.evidence].sort((a,b) => Number(b.type === 'environment')-Number(a.type === 'environment'))) {
      if (evidence.type === 'environment') {
        if (this.environmentalEvidence.has(evidence.id)) continue;
        this.environmentalEvidence.add(evidence.id);
      }
      const credibility = evidence.type==='sound' && evidence.category==='clang' ? this.deception.weight(tick,evidence.eventId) : 1;
      const assumptions = credibility===1 ? this.personality.beliefs : {...this.personality.beliefs,evidenceStrength:this.personality.beliefs.evidenceStrength*credibility};
      this.suspicion = updateSuspicion(this.suspicion, evidence, this.belief, assumptions);
      switch (evidence.type) {
        case 'environment': {
          // A disturbed landmark is a historical clue, never a live position fix.
          if(evidence.kind==='spent-decoy') {
            this.addLog('intel','Found a spent distraction device. Treating later clangs more cautiously.');
            break;
          }
          const region = new Set([evidence.cell,...grid.neighbours[evidence.cell]]);
          const estimate = uniformBelief(grid);
          for (const cell of grid.walkable) estimate[cell] = region.has(cell) ? 1/region.size : 0;
          let spread = estimate;
          for (let i=0;i<6;i++) spread = predict(grid,spread);
          this.belief = this.belief.map((p,c) => (1-AI.environmentLocationWeight)*p + AI.environmentLocationWeight*spread[c]);
          this.lastEvidence = tick;
          this.addLog('intel', `Discovered ${evidence.kind === 'disabled-light' ? 'disabled light' : evidence.kind === 'opened-door' ? 'unexpectedly open door' : 'moved object'}: ${evidence.name} at ${this.describe(evidence.cell)}. Historical trace.${(evidence.occurrences ?? 1) > 1 ? ` ${evidence.occurrences} noticed outages — ${this.personality.beliefs.outageExplanation === 'fault' ? 'possible faulty bulb' : 'possible sabotage'}.` : ''} [${evidence.id}]`);
          break;
        }
        case 'glimpse': this.belief = updateBelief(grid, this.belief, cell => evidence.cells.includes(cell) ? AI.glimpseLocationLikelihood : AI.glimpseBackgroundLikelihood); this.lastEvidence = tick; this.addLog('intel', 'Glimpsed movement — identity unconfirmed.'); break;
        case 'theft': this.addLog('intel', 'Data missing! Theft confirmed. Starting emergency search.'); break;
        case 'sight': this.belief = sight(grid, evidence.cell); break;
        case 'sound': {
          const correction=hear(grid,this.belief,evidence.source,evidence.category==='clang'?'decoy':'footstep',this.personality.beliefs.hearingSpreadScale,evidence.throughWalls);
          this.belief=this.belief.map((p,c)=>(1-credibility)*p+credibility*correction[c]);
          break;
        }
        case 'empty': if (this.suspicion.intrusionConfirmed) this.roomSearch.observe(evidence.cells); this.belief = noSight(grid, this.belief, evidence.cells, this.personality.beliefs.missedDetection); break;
      }
    }
    this.playerPrediction.observe(observation,tick,this.suspicion.theftKnown);
    const receiving = delivery.reports.some(report => report.sourceId !== this.id && tick-report.observedAt <= AI.radioMaxAge);
    const sent = typeof sending === 'function' ? sending(this.suspicion.presence, this.suspicion.intrusionConfirmed) : sending;
    if (sent || receiving) {
      this.radioActivity = { kind: sent && receiving ? 'both' : sent ? 'sending' : 'receiving', tick };
      // Do not extend a call indefinitely when footsteps or several teammates generate traffic.
      if (tick >= this.nextRadioPause) {
        this.radioPauseUntil = tick + AI.radioPauseTicks;
        this.nextRadioPause = tick + AI.radioPauseCooldown;
      }
    }
    if (this.radioActivity && tick-this.radioActivity.tick >= AI.radioIndicatorTicks) this.radioActivity = null;
    const radioHolding = tick < this.radioPauseUntil && !(this.freeMovement && this.visualContact);
    if (observation.seen !== null) {
      this.lastConfirmed = observation.seen;
      this.lastVisualTick = tick;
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
    if (clue && observation.seen === null) this.lastObservation = `Found ${clue.kind === 'disabled-light' ? 'a disabled light' : clue.kind === 'opened-door' ? 'an unexpectedly open door' : clue.kind === 'spent-decoy' ? 'a spent distraction device' : 'a moved object'}: ${clue.name}`;
    if (observation.acquiring) this.lastObservation = 'Unidentified movement in view — trying to identify it';
    if (previousMode === 'chase' && observation.seen === null) this.addLog('intel', 'Visual contact lost. Predicting possible escape routes.');

    if (this.suspicion.intrusionConfirmed) this.glimpseTarget = null;
    else if (glimpse) {
      // A visual lead deserves a check even below the personality's sound-investigation threshold.
      // Select only from the reported coarse area, never the hidden player's exact position.
      const distances = grid.distances(this.guard);
      const candidates = glimpse.cells.filter(cell => grid.isWalkable(cell) && distances[cell] >= 0);
      candidates.sort((a,b) => this.belief[b]-this.belief[a] || distances[a]-distances[b] || a-b);
      if (candidates.length) {
        this.glimpseTarget = candidates[0];
        this.target = this.glimpseTarget;
        this.motionTarget = null;
        this.pendingSoundRetarget = false;
        this.closeTask = null; this.crossingDoor = null;
        this.roomSearch.interrupt();
        this.addLog('intel', `Checking glimpsed movement near ${this.describe(this.target)}.`);
      }
    }

    for(const f of this.level.fixtures??[])if(f.kind==='door' && observation.visible.has(f.cell)) {
      if(environment?.doorState?.(f.cell,undefined,f.id)?.open)this.knownOpenDoors.add(f.id);
      else this.knownOpenDoors.delete(f.id);
    }
    const actOnSuspicion = this.suspicion.intrusionConfirmed || this.suspicion.presence >= this.personality.policy.investigateThreshold;
    if (!actOnSuspicion && this.glimpseTarget === null) this.pendingSoundRetarget = false;
    let reached = this.guard === this.target;
    const freshEvidence = !!glimpse || (actOnSuspicion && (!!clue || reported || observation.heard !== null)) || observation.seen !== null || observation.acquiring || observation.evidence.some(e => e.type === 'theft');
    if (freshEvidence) { this.lookAround.cancel(); this.trail = undefined; this.trailIndex = 0; this.checkedDoorways.clear();
      const clues=[...(clue?[clue.cell]:[]),...delivery.reports.flatMap(r=>r.cells),...(glimpse?.cells??[]),...(observation.heard?[observation.heard.source]:[]),...(observation.seen!==null?[observation.seen]:[])];
      for(const cell of this.clearedSpots)if(clues.some(c=>{const a=grid.point(c),b=grid.point(cell);return Math.hypot(a.x-b.x,a.y-b.y)<=2;}))this.clearedSpots.delete(cell);
    }
    else if (!this.lookAround.active) {
      const stagger = [...this.id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % AI.pauseStaggerTicks;
      if ((previousMode === 'patrol') && this.guard === this.level.patrol[this.patrolIndex]) {
        const stop = this.level.patrolSettings?.[this.patrolIndex];
        this.lookAround.start(stop?.behavior === 'face' ? 'Watching chosen patrol direction' : 'Looking around at patrol stop',
          stop?.behavior === 'face' ? stop.facing! : this.facing,
          stop?.waitTicks ?? this.personality.policy.patrolPauseTicks + stagger, stop?.behavior === 'face');
      } else if (previousMode === 'suspicious' || ((previousMode === 'investigate' || (previousMode === 'search' && this.trail)) && reached)) {
        const cover = this.trailIndex>0 && this.trail?.lookAt!==undefined ? grid.point(this.trail.lookAt) : undefined;
        const here=grid.point(this.guard);
        this.lookAround.start(this.trail?.role==='watch-exit' ? 'Watching the exit for the other guard' : cover ? 'Checking behind cover' : this.glimpseTarget !== null ? 'Inspecting the glimpsed area' : 'Inspecting the suspected sound location', cover ? {x:cover.x-here.x,y:cover.y-here.y} : this.facing, previousMode === 'suspicious' ? AI.suspiciousInspectionTicks : Math.max(2,Math.round((this.personality.policy.investigationPauseTicks + stagger)*(this.suspicion.intrusionConfirmed?.5:1))), !!cover);
      } else if (previousMode === 'chase') {
        this.lookAround.start('Lost contact — checking escape directions', this.facing, this.suspicion.theftKnown ? AI.panicLookTicks * 2 : AI.lostSightPauseTicks + stagger);
      }
    }
    let look = this.lookAround.step(this.facing);
    if(this.trail && this.trailIndex>0 && reached && !look.hold && !freshEvidence){
      for(const cell of this.trail.cells)this.clearedSpots.add(cell);
      if(this.trail.lookAt!==undefined)this.clearedSpots.add(this.trail.lookAt);
    }
    if ((previousMode === 'suspicious' || this.suspicion.intrusionConfirmed) && this.glimpseTarget !== null && reached && !look.hold && !glimpse && !observation.acquiring) this.glimpseTarget = null;
    if (this.trail && reached && !look.hold && !freshEvidence && this.trailIndex < this.trail.cells.length-1) {
      this.trailIndex = this.trail.cells.length-1;
      this.target = this.trail.cells[this.trailIndex];
      this.glimpseTarget = null;
      this.motionTarget = null;
      reached = false;
      const a=grid.point(this.guard),b=grid.point(this.trail.cells[1]);
      this.lookAround.start('Checking the escape direction',{x:b.x-a.x,y:b.y-a.y},this.suspicion.intrusionConfirmed?1:2,true);
      look=this.lookAround.step(this.facing);
    }
    const followingTrail = !!this.trail && (!reached || look.hold);
    const mode = this.controller.evaluate({
      suspicious: this.tick<this.suspiciousUntil,
      inspectionComplete: previousMode === 'suspicious' && !look.hold,
      theftKnown: this.suspicion.theftKnown,
      intrusionConfirmed: this.suspicion.intrusionConfirmed, reported: reported && actOnSuspicion,
      seesPlayer: observation.seen !== null,
      heardNoise: observation.heard !== null && actOnSuspicion,
      glimpsed: !!glimpse || (!!clue && actOnSuspicion),
      reachedTarget: reached && !look.hold,
      evidenceExpired: !followingTrail && this.glimpseTarget === null && this.tick - this.lastEvidence > RULES.evidenceTimeout && this.suspicion.presence < AI.calmThreshold,
    });
    if (mode !== previousMode) {
      if (mode === 'suspicious') {
        this.target = this.guard;
        this.motionTarget = null;
        this.suspiciousUntil = this.tick + AI.suspiciousQuietTicks;
      }
      if (previousMode === 'suspicious' && mode === 'patrol') {
        this.suspiciousUntil = 0;
        this.addLog('intel', 'No intruder found during inspection — returning to patrol.');
      }
      this.addLog('state', `Guard: ${previousMode} → ${mode}.`);
      if (previousMode === 'investigate' && mode === 'search') this.addLog('intel', 'Investigated the suspected area; no visual confirmation.');
    }

    let inspection: ReturnType<RoomSearch['plan']> | undefined;
    if (look.hold && mode !== 'chase') {
      inspection = { target: this.guard, hold: true, facing: look.facing };
    } else if (mode === 'suspicious') {
      inspection = { target: this.guard, hold: true };
    } else if (mode === 'patrol') {
      if (this.guard === this.level.patrol[this.patrolIndex]) this.patrolIndex = (this.patrolIndex + 1) % this.level.patrol.length;
      this.target = this.level.patrol[this.patrolIndex] ?? this.guard;
    } else if (mode === 'chase' && observation.seen !== null) {
      this.target = observation.seen;
      if (this.freeMovement) {
        this.guard = positionCell(grid,this.position);
        this.motionTarget = null;
      }
      this.roomSearch.interrupt();
    } else if (followingTrail && (mode === 'investigate' || mode === 'search')) {
      this.target = this.trail!.cells[this.trailIndex];
    } else if (mode === 'investigate' && this.glimpseTarget !== null) {
      this.target = this.glimpseTarget;
    } else if ((mode === 'search' || mode === 'panic') && this.suspicion.intrusionConfirmed && !this.pendingSoundRetarget) {
      inspection = this.roomSearch.plan(this.belief, this.guard, mode === 'panic', this.facing, Math.max(2,Math.round(this.personality.policy.searchLookTicks*.5)));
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

    if (mode !== 'investigate' && mode !== 'search') this.trail = undefined;
    else if (!this.trail || (mode === 'search' && reached && !look.hold) || (this.trail.role!=='watch-exit' && delivery.claims.some(c=>c.sourceId.localeCompare(this.id)<0&&c.origin===this.trail?.origin))) {
      const origin = this.trail && delivery.claims.some(c=>c.origin===this.trail?.origin&&c.sourceId.localeCompare(this.id)<0) ? this.trail.origin : mode === 'search' && previousMode === 'chase' ? (this.lastConfirmed ?? this.target) : this.target;
      const nearbyClaims=[...this.claims.values()].filter(c=>c.sourceId!==this.id&&c.expiresAt>this.tick&&c.origin!==undefined&&(()=>{const a=grid.point(c.origin!),b=grid.point(origin);return Math.hypot(a.x-b.x,a.y-b.y)<=6;})());
      const watchExit=nearbyClaims.some(c=>c.sourceId.localeCompare(this.id)<0);
      this.trail = investigationTrail(grid, origin, this.belief, this.facing, environment?.furniture, {fixtures:this.level.fixtures,areas:this.level.searchAreas,observer:this.guard,visited:this.visited,tick:this.tick,cleared:this.clearedSpots,openDoors:this.knownOpenDoors,watchExit,reserved:new Set(nearbyClaims.flatMap(c=>c.destination===undefined?[]:[c.destination]))});
      this.trailIndex = 0;
      this.target = origin;
    }

    if (this.suspicion.intrusionConfirmed) { this.closeTask = null; this.crossingDoor = null; }
    if (this.closeTask && !environment?.doorState?.(this.closeTask.cell,undefined,this.closeTask.id)?.open) this.closeTask = null;
    const canMaintain = this.glimpseTarget === null && !this.closeTask && environment && observation.seen === null && !observation.heard && !observation.acquiring && !glimpse && !radioHolding;
    if (canMaintain && this.lightTasks.size) {
      const distance = grid.distances(this.guard);
      const task = [...this.lightTasks.entries()].filter(([,t]) => distance[t.cell] >= 0).sort((a,b) => distance[a[1].cell]-distance[b[1].cell] || a[0].localeCompare(b[0]))[0];
      if (task) {
        this.trail = undefined;
        const [id, light] = task;
        const policy = this.personality.policy;
        const replace = policy.replaceBulbAfter !== null && light.occurrences >= policy.replaceBulbAfter && !this.replacedBulbs.has(id);
        const maintenanceCell=environment.lightTarget?.(id,replace)??light.cell;
        this.lookAround.cancel(); this.roomSearch.interrupt();
        const near = [maintenanceCell,...grid.neighbours[maintenanceCell]].filter(c => distance[c] >= 0).sort((a,b) => distance[a]-distance[b]);
        this.target = near[0];
        inspection = undefined;
        if (this.guard === this.target) {
          light.progress++;
          const a=grid.point(this.guard), b=grid.point(maintenanceCell), length=Math.hypot(b.x-a.x,b.y-a.y);
          inspection = {target:this.guard,hold:true,facing:length ? {x:(b.x-a.x)/length,y:(b.y-a.y)/length} : this.facing};
          const duration = policy.lightInspectionTicks + (replace ? policy.bulbReplacementTicks : 0);
          this.environmentActivity = replace && light.progress >= policy.lightInspectionTicks ? 'Replacing bulb…' : light.progress < duration ? 'Checking light…' : 'Restoring light…';
          if (light.progress >= duration) {
            if (replace && environment.replaceBulb) { environment.replaceBulb(id,this.guard); this.replacedBulbs.add(id); }
            else environment.restoreLight(id,this.guard);
            this.lightTasks.delete(id);
          }
        } else {
          light.progress = 0;
          this.environmentActivity = 'Going to check light…';
        }
      }
    } else if (!canMaintain) {
      for (const task of this.lightTasks.values()) task.progress = 0;
    }

    if (observation.acquiring && observation.seen === null) inspection = { target: this.guard, hold: true };
    this.looking = !!inspection?.hold;
    this.activity = observation.acquiring ? 'Focusing on unidentified movement' : look.hold ? look.label! : mode === 'suspicious' ? 'Suspicious — preparing to check the area' : this.glimpseTarget !== null ? 'Investigating glimpsed movement' : inspection ? this.roomSearch.intent : mode === 'patrol' ? 'Moving to next patrol stop' : mode === 'chase' ? 'Pursuing visible player' : 'Moving toward suspected location';
    if (radioHolding) {
      this.activity = this.radioActivity?.kind === 'sending' ? 'Standing still — sending radio report' : this.radioActivity?.kind === 'both' ? 'Standing still — exchanging radio reports' : 'Standing still — receiving radio report';
    }
    else if (this.tick < this.radioPauseUntil && this.freeMovement && this.visualContact) this.activity = 'Pursuing visible player while radioing';
    const nextDoor = !this.closeTask && !inspection?.hold && !radioHolding ? environment?.doorAt(grid.nextStep(this.guard,this.target,environment?.furniture),this.guard) : undefined;
    if (nextDoor) {
      if (this.doorTask?.id !== nextDoor.id) this.doorTask = {id:nextDoor.id,progress:0};
      this.doorTask.progress++;
      this.environmentActivity = 'Opening door…';
      const a=grid.point(this.guard),b=grid.point(grid.nextStep(this.guard,this.target,environment?.furniture));
      inspection = {target:this.guard,hold:true,facing:{x:b.x-a.x,y:b.y-a.y}};
      if (this.doorTask.progress >= AI.doorOpenTicks) { environment!.openDoor(nextDoor.id,this.guard); this.doorTask = null; }
    } else this.doorTask = null;
    if(!inspection?.hold && this.trail && mode!=='chase' && !radioHolding){
      const next=grid.nextStep(this.guard,this.target,environment?.furniture),door=environment?.doorState?.(next,this.guard);
      if(door?.open&&!this.checkedDoorways.has(door.id)){
        this.checkedDoorways.add(door.id);
        const a=grid.point(this.guard),b=grid.point(next);
        this.lookAround.start('Checking through the doorway',{x:b.x-a.x,y:b.y-a.y},this.suspicion.intrusionConfirmed?1:2,true);
        const peek=this.lookAround.step(this.facing);
        inspection={target:this.guard,hold:peek.hold,facing:peek.facing};
        this.activity='Checking through the doorway';
      }
    }
    if (this.closeTask && environment?.closeDoor && !radioHolding) {
      const door = this.closeTask;
      inspection = {target:this.guard,hold:true};
      const from = grid.point(this.guard), to = grid.point(door.cell), length = Math.hypot(to.x-from.x,to.y-from.y);
      if (length) inspection.facing = {x:(to.x-from.x)/length,y:(to.y-from.y)/length};
      if (environment.doorOccupied?.(door.cell,door.id)) {
        door.progress = 0;
        this.environmentActivity = 'Waiting for doorway…';
      } else {
        door.progress++;
        this.environmentActivity = 'Closing door…';
        // Keep the task until a later tick observes closure: another actor may enter this tick.
        if (door.progress >= AI.doorCloseTicks) environment.closeDoor(door.id,this.guard);
      }
    }
    if (this.environmentActivity) this.activity = this.environmentActivity;
    this.looking = !!inspection?.hold;
    const calmPatrol = mode === 'patrol' && !this.suspicion.intrusionConfirmed && this.suspicion.presence < AI.calmThreshold && !this.environmentActivity;
    if (calmPatrol && !inspection?.hold && !radioHolding) this.activity = 'Calm patrol — moving slowly between stops';
    this.motionSpeed=0;this.urgentTurning=mode==='chase'||mode==='panic';
    const moveEvery = calmPatrol ? RULES.calmPatrolMoveEvery : RULES.patrolMoveEvery;
    // Radio calls hold position only without direct visual contact.
    if (radioHolding) {
      // Keep position; hearing can still turn attention below.
    } else if (inspection?.hold) {
      if (inspection.facing) this.desiredFacing = inspection.facing;
    } else if (this.freeMovement || (mode === 'panic' && this.tick % AI.panicMoveEvery === 0) || (mode === 'chase' && previousMode === 'chase') || this.tick % moveEvery === 0) {
      const next = this.freeMovement ? (this.motionTarget??grid.nextStep(this.guard,this.target,environment?.furniture)) : grid.nextStep(this.guard, this.target,environment?.furniture);
      if (next !== this.guard) {
        const a = grid.point(this.guard), b = grid.point(next);
        this.desiredFacing = { x: b.x - a.x, y: b.y - a.y };
        if (!this.freeMovement && !this.suspicion.intrusionConfirmed && environment?.doorState && environment.closeDoor) {
          if (this.crossingDoor && this.guard === this.crossingDoor.cell) {
            if (next !== this.crossingDoor.entry) this.closeTask = {id:this.crossingDoor.id,cell:this.crossingDoor.cell,progress:0};
            this.crossingDoor = null;
          }
          const entering = environment.doorState(next,this.guard);
          if(entering?.open&&entering.edge)this.closeTask={id:entering.id,cell:next,progress:0};
          else if (entering?.open) this.crossingDoor = {id:entering.id,cell:next,entry:this.guard};
        }
        if(this.freeMovement){this.motionTarget=next;this.motionSpeed=this.movementSpeed();}else{this.guard=next;this.position=cellCenter(grid,next);}
      } else if(this.freeMovement&&mode==='chase'&&this.pursuitPosition){
        this.motionSpeed=this.speeds.playerSpeed;
        const dx=this.pursuitPosition.x-this.position.x,dy=this.pursuitPosition.y-this.position.y,length=Math.hypot(dx,dy);
        if(length)this.desiredFacing={x:dx/length,y:dy/length};
      } else if (mode === 'search' || mode === 'panic' || mode === 'investigate') {
        this.desiredFacing = { x: -this.facing.y, y: this.facing.x };
      }
    }
    // A heard location controls attention, not the belief-selected destination.
    // Apply after movement so the travel direction cannot overwrite this reaction.
    if (observation.seen === null && observation.heard) {
      const from = grid.point(this.guard), source = grid.point(observation.heard.source);
      const dx = source.x - from.x, dy = source.y - from.y;
      const length = Math.hypot(dx, dy);
      if (length > 0) this.desiredFacing = { x: dx / length, y: dy / length };
    }
    if(this.freeMovement && observation.seen !== null)this.facePursuit();
    if(!this.freeMovement)this.facing = turnToward(this.facing, this.desiredFacing, mode === 'chase' || mode === 'panic' ? AI.urgentTurnDegrees : AI.turnDegrees);
    this.visited.set(this.guard, this.tick);
  }
  dispose(): void { this.controller.dispose(); }
}
