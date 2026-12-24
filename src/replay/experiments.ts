import { RULES } from '../game/config/game-config.ts';
import type { Snapshot } from '../game/simulation/snapshot.ts';
import { parseRecording } from './recording.ts';
import type { Recording } from './recording.ts';
import { createScenarioGame } from '../scenarios/create-scenario-game.ts';

export type ExperimentVariant='recorded'|'prediction-off'|'balanced-guards';
export type ExperimentResult={variant:ExperimentVariant;seed:number;status:Snapshot['status'];ticks:number;firstConfirmation:number|null;alertedGuards:number;radioReports:number;decoysUsed:number};
/** Same commands and seed for each variant; differing outcomes do not imply an optimal player policy. */
export async function runExperiments(recording: Recording, seeds: number[], signal?: AbortSignal, progress?: (done:number,total:number)=>void): Promise<ExperimentResult[]> {
  const tape=parseRecording(recording);
  if(!seeds.length||seeds.length>4||seeds.some(s=>!Number.isInteger(s)||s<0||s>0xffffffff))throw new Error('Choose 1–4 valid seeds.');
  if(tape.inputs.length*seeds.length*3>(tape.engineVersion==='1.2'?132000:12000))throw new Error('Experiment exceeds the simulation budget.');
  const results:ExperimentResult[]=[], total=seeds.length*3;
  for(const seed of seeds)for(const variant of ['recorded','prediction-off','balanced-guards'] as const) {
    const scenario=structuredClone(tape.scenario);scenario.seed=seed;
    if(variant==='balanced-guards')scenario.guards=scenario.guards.map(g=>({...g,personality:'balanced'}));
    const game=createScenarioGame(scenario,tape.initialFreeMovement??false);let firstConfirmation:number|null=null;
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
        if(i%(tape.engineVersion==='1.2'?110:10)===0)await new Promise<void>(resolve=>setTimeout(resolve,0));
      }
      results.push({variant,seed,status:state.status,ticks:state.tick,firstConfirmation,alertedGuards:state.guards.filter(g=>g.intrusionConfirmed).length,radioReports:reports.size,decoysUsed:RULES.initialDecoys-state.decoys});
    } finally {game.dispose();}
    if(signal?.aborted)throw new Error('Experiment cancelled.');
    progress?.(results.length,total);
  }
  return results;
}
