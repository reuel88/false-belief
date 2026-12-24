import type { Cell, Grid } from '../world/grid.ts';
import type { Observation } from './perception.ts';

export type LeadStatus = 'unverified' | 'supported' | 'checked-empty' | 'diversion';
export type SoundLead = Readonly<{id: string; cell: Cell; tick: number; status: LeadStatus}>;
export type DeceptionSnapshot = Readonly<{
  enabled: boolean; leads: readonly SoundLead[]; discoveredDecoys: number; clangCredibility: number; explanation: string;
}>;

/** Competing explanations depend on observed evidence, never on a hidden decoy flag. */
export class Deception {
  private readonly grid: Grid;
  private enabled = false;
  private leads: SoundLead[] = [];
  private clues: {id:string;cell:Cell;tick:number}[] = [];
  private discoveries = new Set<string>();
  private discoveredSounds = new Set<string>();
  private lastDiscovery = -Infinity;
  private explanation = 'No competing sound evidence yet.';
  constructor(grid: Grid) { this.grid=grid; }
  configure(enabled: boolean): void {
    if (enabled===this.enabled) return;
    this.enabled=enabled;this.leads=[];this.clues=[];this.discoveries.clear();this.discoveredSounds.clear();this.lastDiscovery=-Infinity;
    this.explanation='No competing sound evidence yet.';
  }
  private near(a: Cell,b: Cell): boolean {
    const distance=this.grid.distances(a)[b];
    return distance>=0 && distance<=3;
  }
  observe(observation: Observation,tick: number): void {
    if (!this.enabled) return;
    this.leads=this.leads.filter(l=>tick-l.tick<=40);
    this.clues=this.clues.filter(c=>tick-c.tick<=20);
    let discoveredNow=false;
    for (const evidence of observation.evidence) if(evidence.type==='environment') {
      if(evidence.kind==='spent-decoy') {
        if(this.discoveries.has(evidence.id))continue;
        this.discoveries.add(evidence.id);this.lastDiscovery=tick;discoveredNow=true;
        if(evidence.soundId)this.discoveredSounds.add(evidence.soundId);
        this.leads=this.leads.map(l=>l.id===evidence.soundId?{...l,status:'diversion'}:l);
        this.explanation='Found a distraction device. Later clangs may be diversions.';
      } else if(!this.clues.some(c=>c.id===evidence.id)) this.clues.push({id:evidence.id,cell:evidence.cell,tick});
    }
    const heard=observation.heard;
    if(heard?.kind==='decoy') {
      const id=heard.eventId ?? `${tick}:sound:clang`;
      if(!this.leads.some(l=>l.id===id)) {
        this.leads.push({id,cell:heard.source,tick,status:this.discoveredSounds.has(id)?'diversion':'unverified'});
        this.explanation='Heard a clang without corroboration. It could be activity or a diversion.';
      }
    }
    for(let i=0;i<this.leads.length;i++) {
      const lead=this.leads[i];
      if(lead.status==='diversion')continue;
      if(observation.seen!==null && tick===lead.tick && !this.near(observation.seen,lead.cell)) {
        this.leads[i]={...lead,status:'diversion'};
        this.explanation='Saw the intruder elsewhere while a clang sounded. Prioritising sight.';
      } else if(lead.status!=='checked-empty' && observation.seen===null && tick>lead.tick && observation.evidence.some(e=>e.type==='empty'&&e.cells.has(lead.cell))) {
        this.leads[i]={...lead,status:'checked-empty'};
        this.explanation='Checked a sound location and found nobody. A diversion or an escape is possible.';
      } else if(lead.status==='unverified' && this.clues.some(c=>Math.abs(c.tick-lead.tick)<=12 && this.near(c.cell,lead.cell))) {
        this.leads[i]={...lead,status:'supported'};
        this.explanation='A noise and a disturbed object point to the same area. Investigating the combined clues.';
      }
    }
    if(discoveredNow)this.explanation='Found a distraction device. Later clangs may be diversions.';
    this.leads=this.leads.slice(-6);
  }
  weight(tick: number, eventId?: string): number {
    if(!this.enabled)return 1;
    const lead=eventId ? this.leads.find(l=>l.id===eventId) : [...this.leads].reverse().find(l=>l.tick===tick);
    if(lead?.status==='diversion')return .15;
    if(lead?.status==='supported')return .95;
    const recentEmpty=this.leads.filter(l=>l.status==='checked-empty'&&tick-l.tick<=24).length;
    const discovered=tick-this.lastDiscovery<=80;
    return discovered ? .3 : recentEmpty>=2 ? .45 : .7;
  }
  snapshot(tick: number): DeceptionSnapshot {
    return {enabled:this.enabled,leads:this.leads.map(l=>({...l})),discoveredDecoys:this.discoveries.size,clangCredibility:this.weight(tick),explanation:this.explanation};
  }
}
