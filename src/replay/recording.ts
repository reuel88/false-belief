import {compilePeople,peopleFromLevel,validatePeople} from '../game/people/person-definition.ts';
import { validateSpeeds } from '../game/config/speed-settings.ts';
import { validateTimelineEdit } from '../game/simulation/timeline-edit.ts';
import type { TimelineEdit } from '../game/simulation/timeline-edit.ts';
import type { GameInput } from '../game/simulation/snapshot.ts';
import { levelFromScenario, parseScenario, serializeScenario } from '../scenarios/scenario.ts';
import type { Scenario } from '../scenarios/scenario.ts';

export const MAX_RECORDING_TICKS=1000;
export type Recording = {schemaVersion:1|2; engineVersion:'0.9'|'1.0'|'1.1'|'1.2'|'1.3'|'1.4'|'1.5'|'1.6'; initialFreeMovement?:boolean; scenario:Scenario; inputs:GameInput[]; edits?:{tick:number;patch:TimelineEdit;label:string}[]};
export const recordingLimit=(recording:Recording)=>['1.3','1.4','1.5','1.6'].includes(recording.engineVersion)?11000:MAX_RECORDING_TICKS;
export function parseRecording(value: unknown): Recording {
  if(!value || typeof value!=='object')throw new Error('Invalid recording.');
  const r=structuredClone(value) as Recording;
  for(const edit of Array.isArray(r.edits)?r.edits:[]){
    const entities=edit.patch?.entities as (NonNullable<TimelineEdit['entities']>&{people?:unknown})|undefined;
    if(entities?.people!==undefined){validatePeople(entities.people);edit.patch.entities={fixtures:entities.fixtures,...compilePeople(entities.people)};}
  }
  const legacySpeedUnits = r.engineVersion === '1.2';
  if (legacySpeedUnits) r.engineVersion = '1.3';
  if(![1,2].includes(r.schemaVersion) || !['0.9','1.0','1.1','1.3','1.4','1.5','1.6'].includes(r.engineVersion))throw new Error('This recording needs a compatible simulation version (0.9, 1.0, 1.1, 1.2, 1.3, 1.4 or 1.5).');
  if(r.initialFreeMovement!==undefined&&(!['1.3','1.4','1.5','1.6'].includes(r.engineVersion)||typeof r.initialFreeMovement!=='boolean'))throw new Error('Invalid initial movement mode.');
  const scenario=parseScenario(r.scenario);
  // Mechanical timing did not exist before 1.5. Preserve old take outcomes.
  if(!['1.5','1.6'].includes(r.engineVersion)&&scenario.boundaries)scenario.boundaries=scenario.boundaries.map(e=>e.kind==='door'&&e.door?{...e,door:{...e.door,durationSeconds:0}}:e);
  if(r.engineVersion!=='1.6'&&scenario.boundaries)scenario.boundaries=scenario.boundaries.map(e=>e.door?{...e,door:{...e.door,soundRange:0}}:e);
  const grid=levelFromScenario(scenario).grid;
  if(!Array.isArray(r.inputs)||r.inputs.length>recordingLimit(r))throw new Error(`Recordings support up to ${recordingLimit(r)} frames.`);
  if(scenario.schemaVersion===2&&r.schemaVersion!==2)throw new Error('Boundary recordings require recording version 2.');
  const booleans=[...(['1.3','1.4','1.5','1.6'].includes(r.engineVersion)?['freeMovement','longRangeRecognition']:[]),'civiliansEnabled','deceptionEnabled','playerPrediction','soundThroughWalls','sneak','audibleSneaking','gradualDetection','radioEnabled'];
  let freeMovement=r.initialFreeMovement??false;
  for(const input of r.inputs) {
    if(!input || typeof input!=='object' || Array.isArray(input))throw new Error('Invalid tick input.');
    if(input.freeMovement!==undefined)freeMovement=input.freeMovement;
    for(const [key,v] of Object.entries(input)) {
      if(booleans.includes(key)){if(typeof v!=='boolean')throw new Error(`Invalid ${key}.`);}
      else if(['footstepRange','sneakRange','decoyRange','decoyDelay'].includes(key)){if(!Number.isInteger(v)||Number(v)<(key==='sneakRange'||key==='decoyDelay'?0:1)||Number(v)>(key==='decoyDelay'?12:15))throw new Error(`Invalid ${key}.`);}
      else if(key==='darknessDetectionSpeed'&&['1.3','1.4','1.5','1.6'].includes(r.engineVersion)){if(typeof v!=='number'||!Number.isFinite(v)||v<5||v>100)throw new Error('Invalid darkness detection speed.');}
      else if(key==='detectionFillSpeed'&&['1.3','1.4','1.5','1.6'].includes(r.engineVersion)){if(typeof v!=='number'||!Number.isFinite(v)||v<.25||v>4)throw new Error('Invalid cone fill speed.');}
      else if(key==='speeds'&&['1.3','1.4','1.5','1.6'].includes(r.engineVersion)){validateSpeeds(v);}
      else if(key==='move'){
        if(!v || typeof v!=='object' || !('x' in v) || !('y' in v) || typeof v.x!=='number' || typeof v.y!=='number' || !Number.isFinite(v.x) || !Number.isFinite(v.y))throw new Error('Movement must contain finite numeric directions.');
        const continuous=['1.3','1.4','1.5','1.6'].includes(r.engineVersion)&&freeMovement;
        if(continuous ? Math.max(Math.abs(v.x),Math.abs(v.y))>1 : !Number.isInteger(v.x)||!Number.isInteger(v.y)||Math.abs(v.x)+Math.abs(v.y)>1)throw new Error('Movement must be bounded by one; fractional and diagonal directions require free movement.');
      }
      else if(key==='decoy'){if(!Number.isInteger(v)||!grid.isWalkable(Number(v)))throw new Error('Invalid distraction tile.');}
      else if(key==='interact'){if(typeof v!=='string'||!scenario.fixtures.some(f=>f.id===v)&&!r.edits?.some(e=>e.patch?.entities?.fixtures?.some(f=>f.id===v)))throw new Error('Unknown interaction.');}
      else throw new Error(`Unknown input: ${key}.`);
    }
  }
  if(r.edits!==undefined){
    if(!['1.1','1.3','1.4','1.5','1.6'].includes(r.engineVersion)||!Array.isArray(r.edits)||r.edits.length>1000)throw new Error('Timeline edits need recording version 1.1, 1.3, 1.4 or 1.5 and at most 1000 edits.');
    let previous=-1;let editLevel=levelFromScenario(scenario);
    for(const edit of r.edits){
      if(!edit||!Number.isInteger(edit.tick)||edit.tick<previous||edit.tick<0||edit.tick>r.inputs.length||typeof edit.label!=='string'||edit.label.length>120)throw new Error('Invalid timeline edit marker.');
      if(edit.patch?.entities&&!['1.4','1.5','1.6'].includes(r.engineVersion))throw new Error('Entity edits require recording version 1.4 or newer.');
      validateTimelineEdit(edit.patch,editLevel);if(edit.patch.entities)editLevel={...editLevel,...edit.patch.entities};previous=edit.tick;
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

export function serializeRecording(recording:Recording){
 const checked=parseRecording(recording);
 return {...checked,schemaVersion:2,scenario:serializeScenario(checked.scenario),edits:checked.edits?.map(edit=>edit.patch.entities?{...edit,patch:{...edit.patch,entities:{fixtures:edit.patch.entities.fixtures,people:peopleFromLevel(edit.patch.entities)}}}:edit)};
}
