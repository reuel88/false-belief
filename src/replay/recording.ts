import { validateSpeeds } from '../game/config/speed-settings.ts';
import { validateTimelineEdit } from '../game/simulation/timeline-edit.ts';
import type { TimelineEdit } from '../game/simulation/timeline-edit.ts';
import type { GameInput } from '../game/simulation/snapshot.ts';
import { levelFromScenario, parseScenario } from '../scenarios/scenario.ts';
import type { Scenario } from '../scenarios/scenario.ts';

export const MAX_RECORDING_TICKS=1000;
export type Recording = {schemaVersion:1|2; engineVersion:'0.9'|'1.0'|'1.1'|'1.2'|'1.3'; initialFreeMovement?:boolean; scenario:Scenario; inputs:GameInput[]; edits?:{tick:number;patch:TimelineEdit;label:string}[]};
export const recordingLimit=(recording:Recording)=>recording.engineVersion==='1.3'?11000:MAX_RECORDING_TICKS;
export function parseRecording(value: unknown): Recording {
  if(!value || typeof value!=='object')throw new Error('Invalid recording.');
  const r=structuredClone(value) as Recording;
  const legacySpeedUnits = r.engineVersion === '1.2';
  if (legacySpeedUnits) r.engineVersion = '1.3';
  if(![1,2].includes(r.schemaVersion) || !['0.9','1.0','1.1','1.3'].includes(r.engineVersion))throw new Error('This recording needs a compatible simulation version (0.9, 1.0, 1.1, 1.2 or 1.3).');
  if(r.initialFreeMovement!==undefined&&(r.engineVersion!=='1.3'||typeof r.initialFreeMovement!=='boolean'))throw new Error('Invalid initial movement mode.');
  const scenario=parseScenario(r.scenario), grid=levelFromScenario(scenario).grid;
  if(!Array.isArray(r.inputs)||r.inputs.length>recordingLimit(r))throw new Error(`Recordings support up to ${recordingLimit(r)} frames.`);
  if(scenario.schemaVersion===2&&r.schemaVersion!==2)throw new Error('Boundary recordings require recording version 2.');
  const booleans=[...(r.engineVersion==='1.3'?['freeMovement','longRangeRecognition']:[]),'civiliansEnabled','deceptionEnabled','playerPrediction','soundThroughWalls','sneak','audibleSneaking','gradualDetection','radioEnabled'];
  let freeMovement=r.initialFreeMovement??false;
  for(const input of r.inputs) {
    if(!input || typeof input!=='object' || Array.isArray(input))throw new Error('Invalid tick input.');
    if(input.freeMovement!==undefined)freeMovement=input.freeMovement;
    for(const [key,v] of Object.entries(input)) {
      if(booleans.includes(key)){if(typeof v!=='boolean')throw new Error(`Invalid ${key}.`);}
      else if(['footstepRange','sneakRange','decoyRange','decoyDelay'].includes(key)){if(!Number.isInteger(v)||Number(v)<(key==='sneakRange'||key==='decoyDelay'?0:1)||Number(v)>(key==='decoyDelay'?12:15))throw new Error(`Invalid ${key}.`);}
      else if(key==='darknessDetectionSpeed'&&r.engineVersion==='1.3'){if(typeof v!=='number'||!Number.isFinite(v)||v<5||v>100)throw new Error('Invalid darkness detection speed.');}
      else if(key==='detectionFillSpeed'&&r.engineVersion==='1.3'){if(typeof v!=='number'||!Number.isFinite(v)||v<.25||v>4)throw new Error('Invalid cone fill speed.');}
      else if(key==='speeds'&&r.engineVersion==='1.3'){validateSpeeds(v);}
      else if(key==='move'){
        if(!v || typeof v!=='object' || !('x' in v) || !('y' in v) || typeof v.x!=='number' || typeof v.y!=='number' || !Number.isFinite(v.x) || !Number.isFinite(v.y))throw new Error('Movement must contain finite numeric directions.');
        const continuous=r.engineVersion==='1.3'&&freeMovement;
        if(continuous ? Math.max(Math.abs(v.x),Math.abs(v.y))>1 : !Number.isInteger(v.x)||!Number.isInteger(v.y)||Math.abs(v.x)+Math.abs(v.y)>1)throw new Error('Movement must be bounded by one; fractional and diagonal directions require free movement.');
      }
      else if(key==='decoy'){if(!Number.isInteger(v)||!grid.isWalkable(Number(v)))throw new Error('Invalid distraction tile.');}
      else if(key==='interact'){if(typeof v!=='string'||!scenario.fixtures.some(f=>f.id===v))throw new Error('Unknown interaction.');}
      else throw new Error(`Unknown input: ${key}.`);
    }
  }
  if(r.edits!==undefined){
    if(!['1.1','1.3'].includes(r.engineVersion)||!Array.isArray(r.edits)||r.edits.length>1000)throw new Error('Timeline edits need recording version 1.1 or 1.2 and at most 1000 edits.');
    let previous=-1;
    for(const edit of r.edits){
      if(!edit||!Number.isInteger(edit.tick)||edit.tick<previous||edit.tick<0||edit.tick>r.inputs.length||typeof edit.label!=='string'||edit.label.length>120)throw new Error('Invalid timeline edit marker.');
      validateTimelineEdit(edit.patch,levelFromScenario(scenario));previous=edit.tick;
    }
  }
  if (legacySpeedUnits) r.inputs=r.inputs.map(input=>{
    if(!input.speeds)return input;
    const speeds={...input.speeds};
    for(const key of ['playerSpeed','sneakSpeed','patrolSpeed','searchSpeed','panicSpeed'] as const) {
      const speed=speeds[key]; if(speed!==undefined)speeds[key]=speed/2;
    }
    return {...input,speeds};
  });
  return structuredClone({...r,scenario});
}
