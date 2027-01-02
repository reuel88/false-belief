import { AI } from '../config/ai-config.ts';
import type { LogEntry } from '../simulation/snapshot.ts';
import type { Cell, Grid } from '../world/grid.ts';
import type { Belief } from './belief.ts';
import { hear, noSight, predict, sight, uniformBelief, updateBelief } from './belief.ts';
import type { Deception } from './deception.ts';
import { guardReaction, type GuardReaction } from './guard-reaction.ts';
import type { RadioActivity } from './guard-snapshot.ts';
import type { GuardMode } from './guard.ts';
import type { Observation } from './perception.ts';
import type { Personality } from './personality.ts';
import type { PlayerPrediction } from './player-prediction.ts';
import type { RadioDelivery, SearchClaim } from './radio.ts';
import { evidenceRoot } from './radio.ts';
import type { RoomSearch } from './room-search.ts';
import { initialSuspicion, predictSuspicion, updateSuspicion } from './suspicion.ts';

export type EvidenceContext = {
  grid: Grid; id: string; tick: number; previousMode: GuardMode; personality: Personality;
  freeMovement: boolean; visualContact: boolean; trustFor: (id: string) => number;
  roomSearch: RoomSearch; playerPrediction: PlayerPrediction; deception: Deception;
  addLog: (kind: LogEntry['kind'], text: string) => void; describe: (cell: Cell) => string;
};

/** Only observations and delivered reports update knowledge; never hidden player state. */
export class GuardMemory {
  suspiciousUntil = 0;
  readonly clearedSpots = new Set<Cell>();
  readonly knownOpenDoors = new Set<string>();
  suspicion = initialSuspicion();
  lastConfirmed: Cell | null = null;
  lastVisualTick = -Infinity;
  readonly noticedOutages = new Map<string, { name: string; count: number; }>();
  readonly environmentalEvidence = new Set<string>();
  readonly received = new Map<string, number>();
  readonly claims = new Map<string, SearchClaim>();
  radioActivity: RadioActivity | null = null;
  radioPauseUntil = 0;
  nextRadioPause = 0;
  radioMessage = 'No radio reports received';
  radioTick: number | null = null;
  lastObservation = 'No observations yet';
  lastEvidence = -Infinity;
  pendingSoundRetarget = false;
  reaction: GuardReaction | null = null;
  readonly visited = new Map<Cell, number>();
  log: LogEntry[] = [];
  belief: Belief;
  constructor(grid: Grid, personality: Personality) {
    this.belief = uniformBelief(grid); this.suspicion = initialSuspicion(personality.beliefs);
  }
  invalidateSpatial(): void { this.clearedSpots.clear(); this.knownOpenDoors.clear(); this.visited.clear(); }
  reopen(grid: Grid, clues: readonly Cell[]): void {
    for (const cell of this.clearedSpots) if (clues.some(c => { const a = grid.point(c), b = grid.point(cell); return Math.hypot(a.x - b.x, a.y - b.y) <= 2; })) this.clearedSpots.delete(cell);
  }
  update(observation: Observation, delivery: RadioDelivery, sending: boolean | ((presence: number, confirmed: boolean) => boolean), context: EvidenceContext) {
    const { grid, id, tick, previousMode, personality, freeMovement, visualContact, trustFor, roomSearch, playerPrediction, deception, addLog, describe } = context;
    const glimpse = observation.evidence.find(e => e.type === 'glimpse');
    const clue = observation.evidence.find(e => e.type === 'environment');
    const repeated = observation.evidence.find(e => e.type === 'environment' && (e.occurrences ?? 0) > 1);
    if (!this.suspicion.intrusionConfirmed && repeated?.type === 'environment') {
      if (tick >= this.suspiciousUntil) addLog('intel', 'Repeated disturbance noticed — staying suspicious after inspection.');
      this.suspiciousUntil = tick + AI.suspiciousQuietTicks;
    } else if (tick < this.suspiciousUntil && (observation.heard || glimpse || clue)) {
      this.suspiciousUntil = tick + AI.suspiciousQuietTicks;
    }
    // Bayesian prediction -> correction. Ground truth enters only via perception.
    this.belief = playerPrediction.predict(this.belief, tick);
    for (const [root, at] of this.received) if (tick - at > AI.radioMaxAge) this.received.delete(root);
    for (const evidence of observation.evidence) this.received.set(evidenceRoot(id, evidence), tick);
    for (const claim of delivery.claims) {
      if (claim.sourceId === id || trustFor(claim.sourceId) < .5) continue;
      const previous = this.claims.get(claim.sourceId);
      if (!previous || previous.sentAt <= claim.sentAt) this.claims.set(claim.sourceId, { ...claim });
    }
    for (const [id, claim] of this.claims) if (claim.expiresAt <= tick || (claim.area === null && claim.origin === undefined)) this.claims.delete(id);
    // Lower guard ID wins a simultaneous claim; otherwise respect an occupied room.
    roomSearch.setClaims([...this.claims.values()].filter(c => c.area !== null && (c.area !== roomSearch.area || c.sourceId < id)).map(c => c.area!));
    let reported = false, corrected = false;
    for (const report of [...delivery.reports].sort((a, b) => (b.reliability * trustFor(b.sourceId)) - (a.reliability * trustFor(a.sourceId)) || a.sourceId.localeCompare(b.sourceId))) {
      if (report.sourceId === id || this.received.has(report.id) || this.environmentalEvidence.has(report.id) || (!report.witness && tick - report.observedAt > AI.radioMaxAge)) continue;
      this.received.set(report.id, tick);
      if (report.kind !== 'theft' && (observation.seen !== null || report.observedAt <= this.lastVisualTick)) continue;
      const weight = report.witness ? report.reliability : report.reliability * trustFor(report.sourceId);
      if (weight <= 0) continue;
      if (report.historical) this.environmentalEvidence.add(report.id);
      this.radioTick = tick;
      this.radioMessage = `${report.sourceId}: ${report.kind === 'suspicion' ? 'Possible intruder' : report.kind === 'sight' ? 'Intruder confirmed' : report.kind === 'theft' ? 'Theft confirmed' : report.kind} report from tick ${report.observedAt} · ${Math.round(weight * 100)}% confidence`;
      addLog('intel', `${report.channel==='witness'?'Witness':'Radio'} ${this.radioMessage} [${report.id}]`);
      if ((report.kind === 'sight' || report.kind === 'theft') && weight >= AI.radioConfirmThreshold) {
        this.suspicion = { presence: 1, intrusionConfirmed: true, theftKnown: this.suspicion.theftKnown || report.kind === 'theft' };
      } else if (!this.suspicion.intrusionConfirmed) {
        this.suspicion = { ...this.suspicion, presence: Math.max(this.suspicion.presence, weight * .65) };
      }
      // At most one spatial correction per batch; direct sight and newer local sightings win.
      // A convex mixture avoids multiplying another guard's correlated posterior into ours.
      if (!corrected && !report.nonSpatial && report.kind !== 'theft' && observation.seen === null && report.observedAt > this.lastVisualTick) {
        let estimate = uniformBelief(grid);
        estimate.fill(0);
        for (const cell of report.cells) if (grid.isWalkable(cell)) estimate[cell] += 1 / report.cells.length;
        if(report.witness&&report.direction){
          // Only project the witnessed heading one legal step; never sample hidden movement.
          const projected=new Float64Array(grid.size);
          for(const cell of report.cells)if(grid.isWalkable(cell)){
            const p=grid.point(cell),next=grid.neighbours[cell].find(n=>{const q=grid.point(n);return (q.x-p.x)*report.direction!.x+(q.y-p.y)*report.direction!.y>.7;});
            projected[next??cell]+=estimate[cell];
          }
          estimate=estimate.map((p,c)=>.7*p+.3*projected[c]);
        }
        for (let age = 0; age < (report.witness ? Math.min(20,tick - report.observedAt) : tick - report.observedAt) + (report.historical ? 6 : 0); age++) estimate = predict(grid, estimate);
        const locationWeight = report.historical ? weight * AI.environmentLocationWeight : weight;
        this.belief = this.belief.map((p, c) => (1 - locationWeight) * p + locationWeight * estimate[c]);
        corrected = true;
      }
      reported = true;
    }
    if (reported) { this.lastEvidence = tick; this.pendingSoundRetarget = true; }
    if (observation.seen !== null) this.pendingSoundRetarget = false;
    else if (observation.heard || glimpse || clue) this.pendingSoundRetarget = true;
    this.reaction = guardReaction(this.reaction, observation.evidence, tick);
    this.suspicion = predictSuspicion(this.suspicion, personality.beliefs);
    // Historical clues are corrected first; live sight and empty views take precedence.
    for (const evidence of [...observation.evidence].sort((a, b) => Number(b.type === 'environment') - Number(a.type === 'environment'))) {
      if (evidence.type === 'environment') {
        if (this.environmentalEvidence.has(evidence.id)) continue;
        this.environmentalEvidence.add(evidence.id);
      }
      const credibility = evidence.type === 'sound' && evidence.category === 'clang' ? deception.weight(tick, evidence.eventId) : 1;
      const assumptions = credibility === 1 ? personality.beliefs : { ...personality.beliefs, evidenceStrength: personality.beliefs.evidenceStrength * credibility };
      this.suspicion = updateSuspicion(this.suspicion, evidence, this.belief, assumptions);
      switch (evidence.type) {
        case 'environment': {
          // A disturbed landmark is a historical clue, never a live position fix.
          if (evidence.kind === 'spent-decoy') {
            addLog('intel', 'Found a spent distraction device. Treating later clangs more cautiously.');
            break;
          }
          const region = new Set([evidence.cell, ...grid.neighbours[evidence.cell]]);
          const estimate = uniformBelief(grid);
          for (const cell of grid.walkable) estimate[cell] = region.has(cell) ? 1 / region.size : 0;
          let spread = estimate;
          for (let i = 0; i < 6; i++) spread = predict(grid, spread);
          this.belief = this.belief.map((p, c) => (1 - AI.environmentLocationWeight) * p + AI.environmentLocationWeight * spread[c]);
          this.lastEvidence = tick;
          addLog('intel', `Discovered ${evidence.kind === 'disabled-light' ? 'disabled light' : evidence.kind === 'opened-door' ? 'unexpectedly open door' : 'moved object'}: ${evidence.name} at ${describe(evidence.cell)}. Historical trace.${(evidence.occurrences ?? 1) > 1 ? ` ${evidence.occurrences} noticed outages — ${personality.beliefs.outageExplanation === 'fault' ? 'possible faulty bulb' : 'possible sabotage'}.` : ''} [${evidence.id}]`);
          break;
        }
        case 'glimpse': this.belief = updateBelief(grid, this.belief, cell => evidence.cells.includes(cell) ? AI.glimpseLocationLikelihood : AI.glimpseBackgroundLikelihood); this.lastEvidence = tick; addLog('intel', 'Glimpsed movement — identity unconfirmed.'); break;
        case 'theft': addLog('intel', 'Data missing! Theft confirmed. Starting emergency search.'); break;
        case 'sight': this.belief = sight(grid, evidence.cell); break;
        case 'sound': {
          const correction = hear(grid, this.belief, evidence.source, evidence.category === 'clang' ? 'decoy' : 'footstep', personality.beliefs.hearingSpreadScale, evidence.throughWalls);
          this.belief = this.belief.map((p, c) => (1 - credibility) * p + credibility * correction[c]);
          break;
        }
        case 'empty': if (this.suspicion.intrusionConfirmed) roomSearch.observe(evidence.cells); this.belief = noSight(grid, this.belief, evidence.cells, personality.beliefs.missedDetection); break;
      }
    }
    playerPrediction.observe(observation, tick, this.suspicion.theftKnown);
    const receiving = delivery.reports.some(report => report.channel!=='witness' && report.sourceId !== id && (report.witness || tick - report.observedAt <= AI.radioMaxAge));
    const sent = typeof sending === 'function' ? sending(this.suspicion.presence, this.suspicion.intrusionConfirmed) : sending;
    if (sent || receiving) {
      this.radioActivity = { kind: sent && receiving ? 'both' : sent ? 'sending' : 'receiving', tick };
      // Do not extend a call indefinitely when footsteps or several teammates generate traffic.
      if (tick >= this.nextRadioPause) {
        this.radioPauseUntil = tick + AI.radioPauseTicks;
        this.nextRadioPause = tick + AI.radioPauseCooldown;
      }
    }
    if (this.radioActivity && tick - this.radioActivity.tick >= AI.radioIndicatorTicks) this.radioActivity = null;
    const radioHolding = tick < this.radioPauseUntil && !(freeMovement && visualContact);
    if (observation.seen !== null) {
      this.lastConfirmed = observation.seen;
      this.lastVisualTick = tick;
      this.lastObservation = `Visual contact at ${describe(observation.seen)}`;

      this.lastEvidence = tick;
      if (previousMode !== 'chase') addLog('intel', `Guard made visual contact at ${describe(observation.seen)}.`);
    } else {
      this.lastObservation = `Inspected ${observation.visible.size} empty visible tiles`;
      if (observation.heard) {
        const { source, kind } = observation.heard;
        this.lastObservation = `Heard ${kind === 'door' ? 'a door' : kind === 'decoy' ? 'clang' : 'footsteps'} at ${describe(source)}`;

        this.lastEvidence = tick;
        if (kind === 'decoy' || previousMode === 'patrol' || tick % 5 === 0) {
          addLog('intel', `Guard heard ${kind === 'door' ? 'a door' : kind === 'decoy' ? 'a clang' : 'footsteps'} near ${describe(source)}.`);
        }
      }

    }
    if (clue && observation.seen === null) this.lastObservation = `Found ${clue.kind === 'disabled-light' ? 'a disabled light' : clue.kind === 'opened-door' ? 'an unexpectedly open door' : clue.kind === 'spent-decoy' ? 'a spent distraction device' : 'a moved object'}: ${clue.name}`;
    if (observation.acquiring) this.lastObservation = 'Unidentified movement in view — trying to identify it';
    if (previousMode === 'chase' && observation.seen === null) addLog('intel', 'Visual contact lost. Predicting possible escape routes.');

    return { reported, radioHolding };
  }
}
