import { AI } from '../../config/ai-config.ts';
import type { Cell, Vector } from '../../world/grid.ts';
import type { Evidence, Observation } from '../perception.ts';

export type ReportKind = 'sight' | 'glimpse' | 'sound' | 'theft' | 'suspicion';
export type RadioReport = Readonly<{
  id: string; sourceId: string; observedAt: number; deliverAt: number;
  direction?:Vector; witness?:boolean; channel?:'witness'|'radio'; historical?: boolean; nonSpatial?: boolean;
  reliability: number; kind: ReportKind; cells: readonly Cell[];
}>;
export type SearchClaim = Readonly<{ sourceId: string; area: string | null; origin?: Cell; destination?: Cell; sentAt: number; deliverAt: number; expiresAt: number; }>;
export type RadioDelivery = Readonly<{ reports: readonly RadioReport[]; claims: readonly SearchClaim[]; }>;

/** A physical event has the same root across witnesses; radio never creates a new root. */
export function evidenceRoot(sourceId: string, evidence: Evidence): string {
  if (evidence.type === 'environment') return evidence.id;
  if (evidence.type === 'theft') return 'objective:missing';
  if (evidence.type === 'sound') return evidence.eventId ?? `${evidence.tick}:sound:${evidence.category}`;
  if (evidence.type === 'sight') return `${evidence.tick}:sight:${evidence.cell}`;
  return `${sourceId}:${evidence.id}`;
}

/** Delayed, direct broadcasts only. No belief vectors, hidden positions, or relaying. */
export class RadioNetwork {
  private reports: RadioReport[] = [];
  private claims: SearchClaim[] = [];
  private suspected = new Set<string>();
  private confirmed = new Set<string>();
  private theft = new Set<string>();
  private lastClaim = new Map<string, { area: string | null; tick: number; origin?: Cell; destination?: Cell; }>();
  clear(): void { this.reports = []; this.claims = []; this.suspected.clear(); this.confirmed.clear(); this.theft.clear(); this.lastClaim.clear(); }
  removeSource(id:string):void {
    this.reports=this.reports.filter(r=>r.sourceId!==id);this.claims=this.claims.filter(c=>c.sourceId!==id);
    this.suspected.delete(id);this.confirmed.delete(id);this.theft.delete(id);this.lastClaim.delete(id);
  }
  take(tick: number): RadioDelivery {
    const reports = this.reports.filter(r => r.deliverAt <= tick && (r.witness || tick - r.observedAt <= AI.radioMaxAge));
    const claims = this.claims.filter(c => c.deliverAt <= tick && c.expiresAt > tick);
    this.reports = this.reports.filter(r => r.deliverAt > tick);
    this.claims = this.claims.filter(c => c.deliverAt > tick);
    return { reports, claims };
  }
  relayWitness(sourceId:string,report:RadioReport,tick:number):void {this.reports.push({...report,sourceId,channel:'radio',deliverAt:tick+AI.radioDelayTicks});}
  publish(sourceId: string, observation: Observation, tick: number, reliability: number, presence = 0, intrusionConfirmed = false, suspicionThreshold: number = AI.radioSuspicionThreshold): boolean {
    if (presence < AI.calmThreshold) this.suspected.delete(sourceId);
    const theft = observation.evidence.find(e => e.type === 'theft');
    const sight = observation.evidence.find(e => e.type === 'sight');
    const uncertain = observation.evidence.find(e => e.type === 'environment') ?? observation.evidence.find(e => e.type === 'glimpse') ?? observation.evidence.find(e => e.type === 'sound');
    // Only local evidence can originate a call. Received reports never create relay loops.
    const evidence = theft && !this.theft.has(sourceId) ? theft
      : sight && !this.confirmed.has(sourceId) ? sight
        : !intrusionConfirmed && !this.confirmed.has(sourceId) && presence >= suspicionThreshold && !this.suspected.has(sourceId) ? uncertain
          : undefined;
    if (!evidence) return false;
    const kind = evidence.type === 'sight' || evidence.type === 'theft' ? evidence.type : 'suspicion';
    if (kind === 'theft') this.theft.add(sourceId);
    if (kind === 'sight' || kind === 'theft') this.confirmed.add(sourceId);
    else this.suspected.add(sourceId);
    this.reports.push({
      id: evidenceRoot(sourceId, evidence), sourceId, observedAt: evidence.tick,
      deliverAt: tick + AI.radioDelayTicks, reliability, kind, historical: evidence.type === 'environment', ...(evidence.type === 'environment' && evidence.kind === 'spent-decoy' ? { nonSpatial: true } : {}),
      cells: evidence.type === 'glimpse' ? [...evidence.cells] : [evidence.type === 'sound' ? evidence.source : evidence.cell]
    });
    return true;
  }
  claim(sourceId: string, area: string | null, tick: number, origin?: Cell, destination?: Cell): void {
    const previous = this.lastClaim.get(sourceId);
    if (previous?.area === area && previous.origin === origin && previous.destination === destination && tick - previous.tick < AI.radioClaimRefresh) return;
    this.lastClaim.set(sourceId, { area, tick, origin, destination });
    this.claims.push({ sourceId, area, origin, destination, sentAt: tick, deliverAt: tick + AI.radioDelayTicks, expiresAt: tick + AI.radioClaimLifetime });
  }
  get pending(): number { return this.reports.length; }
}
