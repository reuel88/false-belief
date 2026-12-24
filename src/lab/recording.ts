import { validateTimelineEdit } from '../game/timelineEdit.ts';
import type { TimelineEdit } from '../game/timelineEdit.ts';
import { Game } from '../game/game.ts';
import type { GameInput, Snapshot } from '../game/game.ts';
import { RULES } from '../game/level.ts';
import { createGuardController } from '../game/guardMachine.ts';
import { levelFromScenario, parseScenario } from './scenario.ts';
import type { Scenario } from './scenario.ts';

export const MAX_RECORDING_TICKS=1000;
export type Recording = {schemaVersion:1; engineVersion:'0.9'|'1.0'|'1.1'; scenario:Scenario; inputs:GameInput[]; edits?:{tick:number;patch:TimelineEdit;label:string}[]};
export function parseRecording(value: unknown): Recording {
  if(!value || typeof value!=='object')throw new Error('Invalid recording.');
  const r=value as Recording;
  if(r.schemaVersion!==1 || !['0.9','1.0','1.1'].includes(r.engineVersion))throw new Error('This recording needs a compatible simulation version (0.9, 1.0 or 1.1).');
  const scenario=parseScenario(r.scenario), grid=levelFromScenario(scenario).grid;
  if(!Array.isArray(r.inputs)||r.inputs.length>MAX_RECORDING_TICKS)throw new Error(`Recordings support up to ${MAX_RECORDING_TICKS} ticks.`);
  const booleans=['deceptionEnabled','playerPrediction','soundThroughWalls','sneak','audibleSneaking','gradualDetection','radioEnabled'];
  for(const input of r.inputs) {
    if(!input || typeof input!=='object' || Array.isArray(input))throw new Error('Invalid tick input.');
    for(const [key,v] of Object.entries(input)) {
      if(booleans.includes(key)){if(typeof v!=='boolean')throw new Error(`Invalid ${key}.`);}
      else if(['footstepRange','sneakRange','decoyRange','decoyDelay'].includes(key)){if(!Number.isInteger(v)||Number(v)<(key==='sneakRange'||key==='decoyDelay'?0:1)||Number(v)>(key==='decoyDelay'?12:15))throw new Error(`Invalid ${key}.`);}
      else if(key==='move'){if(!v || typeof v!=='object' || !('x' in v) || !('y' in v) || !Number.isInteger(v.x)||!Number.isInteger(v.y)||Math.abs(Number(v.x))+Math.abs(Number(v.y))>1)throw new Error('Movement must be one orthogonal step.');}
      else if(key==='decoy'){if(!Number.isInteger(v)||!grid.isWalkable(Number(v)))throw new Error('Invalid distraction tile.');}
      else if(key==='interact'){if(typeof v!=='string'||!scenario.fixtures.some(f=>f.id===v))throw new Error('Unknown interaction.');}
      else throw new Error(`Unknown input: ${key}.`);
    }
  }
  if(r.edits!==undefined){
    if(r.engineVersion!=='1.1'||!Array.isArray(r.edits)||r.edits.length>1000)throw new Error('Timeline edits need recording version 1.1 and at most 1000 edits.');
    let previous=-1;
    for(const edit of r.edits){
      if(!edit||!Number.isInteger(edit.tick)||edit.tick<previous||edit.tick<0||edit.tick>r.inputs.length||typeof edit.label!=='string'||edit.label.length>120)throw new Error('Invalid timeline edit marker.');
      validateTimelineEdit(edit.patch,levelFromScenario(scenario));previous=edit.tick;
    }
  }
  return structuredClone({...r,scenario});
}
export function createScenarioGame(scenario: Scenario): Game {
  const level=levelFromScenario(scenario);
  return new Game(level.guards!.map(()=>createGuardController()),level,scenario.seed);
}
/** Forward playback reuses actors; seeking backward rebuilds the deterministic initial state. */
export class ReplaySession {
  private game: Game;
  private cursor=0;
  private readonly recording: Recording;
  constructor(recording:Recording) {this.recording=parseRecording(recording);this.game=createScenarioGame(this.recording.scenario);this.applyEdits();}
  get level(){return this.game.level;}
  /** Keep live actors when the editor appends waiting time to an otherwise identical take. */
  extend(next:Recording):boolean {
    if(next.inputs.length!==this.recording.inputs.length+1 || JSON.stringify(next.scenario)!==JSON.stringify(this.recording.scenario) || JSON.stringify(next.edits)!==JSON.stringify(this.recording.edits) || JSON.stringify(next.inputs.slice(0,-1))!==JSON.stringify(this.recording.inputs))return false;
    const checked=parseRecording(next);this.recording.inputs.push(checked.inputs.at(-1)!);return true;
  }
  private applyEdits():void {for(const edit of this.recording.edits??[])if(edit.tick===this.cursor)this.game.applyTimelineEdit(edit.patch);}
  seek(cursor:number):Snapshot {
    if(!Number.isInteger(cursor)||cursor<0||cursor>this.recording.inputs.length)throw new Error('Invalid replay position.');
    if(cursor<this.cursor){this.game.dispose();this.game=createScenarioGame(this.recording.scenario);this.cursor=0;this.applyEdits();}
    let state=this.game.snapshot();
    while(this.cursor<cursor && state.status==='playing'){
      this.game.step(this.recording.inputs[this.cursor++]);this.applyEdits();state=this.game.snapshot();
    }
    return state;
  }
  dispose():void {this.game.dispose();}
}
export function replayAt(recording: Recording, cursor: number): Snapshot {
  const replay=new ReplaySession(recording);
  try{return replay.seek(cursor);}finally{replay.dispose();}
}
export type ExperimentVariant='recorded'|'prediction-off'|'balanced-guards';
export type ExperimentResult={variant:ExperimentVariant;seed:number;status:Snapshot['status'];ticks:number;firstConfirmation:number|null;alertedGuards:number;radioReports:number;decoysUsed:number};
/** Same commands and seed for each variant; differing outcomes do not imply an optimal player policy. */
export async function runExperiments(recording: Recording, seeds: number[], signal?: AbortSignal, progress?: (done:number,total:number)=>void): Promise<ExperimentResult[]> {
  const tape=parseRecording(recording);
  if(!seeds.length||seeds.length>4||seeds.some(s=>!Number.isInteger(s)||s<0||s>0xffffffff))throw new Error('Choose 1–4 valid seeds.');
  if(tape.inputs.length*seeds.length*3>12000)throw new Error('Experiment exceeds the 12000-tick budget.');
  const results:ExperimentResult[]=[], total=seeds.length*3;
  for(const seed of seeds)for(const variant of ['recorded','prediction-off','balanced-guards'] as const) {
    const scenario=structuredClone(tape.scenario);scenario.seed=seed;
    if(variant==='balanced-guards')scenario.guards=scenario.guards.map(g=>({...g,personality:'balanced'}));
    const game=createScenarioGame(scenario);let firstConfirmation:number|null=null;
    const reports=new Set<string>();
    try {
      for(const edit of tape.edits??[])if(edit.tick===0)game.applyTimelineEdit(edit.patch);
      let state=game.snapshot();
      for(let i=0;i<tape.inputs.length && state.status==='playing';i++) {
        if(signal?.aborted)throw new Error('Experiment cancelled.');
        state=game.step({...tape.inputs[i],...(variant==='prediction-off'?{playerPrediction:false}:{})});
        for(const edit of tape.edits??[])if(edit.tick===i+1)game.applyTimelineEdit(edit.patch);
        state=game.snapshot();
        if(firstConfirmation===null&&state.guards.some(g=>g.intrusionConfirmed))firstConfirmation=state.tick;
        state.guards.forEach(g=>{if(g.radioActivity?.kind==='sending'||g.radioActivity?.kind==='both')reports.add(`${g.id}:${g.radioActivity.tick}`);});
        if(i%10===0)await new Promise<void>(resolve=>setTimeout(resolve,0));
      }
      results.push({variant,seed,status:state.status,ticks:state.tick,firstConfirmation,alertedGuards:state.guards.filter(g=>g.intrusionConfirmed).length,radioReports:reports.size,decoysUsed:RULES.initialDecoys-state.decoys});
    } finally {game.dispose();}
    if(signal?.aborted)throw new Error('Experiment cancelled.');
    progress?.(results.length,total);
  }
  return results;
}
