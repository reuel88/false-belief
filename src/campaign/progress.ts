import { RULES } from '../game/config/game-config.ts';
import type { GameInput, Snapshot } from '../game/simulation/snapshot.ts';
import type { Mission } from './missions.ts';
import { MISSIONS } from './missions.ts';

export type RunSummary={ticks:number;outcome:Snapshot['status'];confirmed:boolean;theftKnown:boolean;decoysUsed:number;sneakSteps:number;distractionHeard:boolean;environmentDiscovered:boolean};
export class RunTracker {
  private previousPlayer:number|null=null;
  private summary:RunSummary={ticks:0,outcome:'playing',confirmed:false,theftKnown:false,decoysUsed:0,sneakSteps:0,distractionHeard:false,environmentDiscovered:false};
  constructor(player:number|null=null) {this.previousPlayer=player;}
  observe(state:Snapshot,input?:GameInput):RunSummary {
    if(this.previousPlayer!==null&&state.player!==this.previousPlayer&&input?.sneak)this.summary.sneakSteps++;
    this.previousPlayer=state.player;
    this.summary.ticks=state.tick;this.summary.outcome=state.status;this.summary.decoysUsed=RULES.initialDecoys-state.decoys;
    this.summary.confirmed ||= state.guards.some(g=>g.intrusionConfirmed);
    this.summary.theftKnown ||= state.guards.some(g=>g.theftKnown);
    this.summary.distractionHeard ||= state.guards.some(g=>g.log.some(e=>e.tick===state.tick&&e.text.startsWith('Guard heard a clang')));
    this.summary.environmentDiscovered ||= state.guards.some(g=>g.log.some(e=>e.tick===state.tick&&/^Discovered (disabled light|unexpectedly open door|moved object):/.test(e.text)));
    return {...this.summary};
  }
}
export function challengeComplete(mission:Mission,run:RunSummary):boolean {
  if(run.outcome!=='won')return false;
  switch(mission.challenge){
    case 'unseen':return !run.confirmed;
    case 'escape-search':return run.theftKnown;
    case 'diversion':return run.distractionHeard;
    case 'environment':return run.environmentDiscovered;
  }
}
export type Completion={bestTicks:number;challenge:boolean};
export type CampaignProgress={version:1;completed:Record<string,Completion>};
export const PROGRESS_KEY='false-belief-campaign-v1';
export const emptyProgress=():CampaignProgress=>({version:1,completed:{}});
export function parseProgress(raw:string|null):CampaignProgress {
  if(!raw)return emptyProgress();
  try{
    const value=JSON.parse(raw);if(value?.version!==1||!value.completed||typeof value.completed!=='object')return emptyProgress();
    const completed:Record<string,Completion>={};
    for(const mission of MISSIONS){const entry=value.completed[mission.id];if(entry&&Number.isInteger(entry.bestTicks)&&entry.bestTicks>0&&entry.bestTicks<=1000000&&typeof entry.challenge==='boolean')completed[mission.id]={bestTicks:entry.bestTicks,challenge:entry.challenge};}
    return {version:1,completed};
  }catch{return emptyProgress();}
}
export function isUnlocked(progress:CampaignProgress,index:number):boolean {
  return index>=0&&index<MISSIONS.length&&(index===0||!!progress.completed[MISSIONS[index-1].id]);
}
export function completeMission(progress:CampaignProgress,mission:Mission,run:RunSummary):CampaignProgress {
  const index=MISSIONS.findIndex(m=>m.id===mission.id);
  if(run.outcome!=='won'||!Number.isInteger(run.ticks)||run.ticks<1||!isUnlocked(progress,index))return progress;
  const previous=progress.completed[mission.id];
  return {...progress,completed:{...progress.completed,[mission.id]:{bestTicks:Math.min(previous?.bestTicks??Infinity,run.ticks),challenge:!!previous?.challenge||challengeComplete(mission,run)}}};
}
