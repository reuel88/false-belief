import { RULES } from './game-config.ts';
import { MOVEMENT } from '../world/movement.ts';

export const SPEED_CONTROLS = {
  playerSpeed: {label:'Walking speed',min:1,max:12,step:.1,unit:'tiles/s'},
  sneakSpeed: {label:'Sneaking speed',min:.25,max:8,step:.05,unit:'tiles/s'},
  patrolSpeed: {label:'Calm patrol speed',min:.25,max:6,step:.05,unit:'tiles/s'},
  searchSpeed: {label:'Investigation / search speed',min:.25,max:10,step:.05,unit:'tiles/s'},
  panicSpeed: {label:'Theft panic speed',min:.5,max:12,step:.1,unit:'tiles/s'},
  chaseMultiplier: {label:'Chase speed relative to walking',min:.5,max:2,step:.01,unit:'×'},
  turnMultiplier: {label:'Guard turning speed',min:.25,max:3,step:.05,unit:'×'},
} as const;
export type SpeedSettings = Readonly<Record<keyof typeof SPEED_CONTROLS,number>>;
export const DEFAULT_SPEEDS: SpeedSettings = {
  playerSpeed:MOVEMENT.playerWalkSpeed,
  sneakSpeed:MOVEMENT.playerWalkSpeed/2,
  patrolSpeed:MOVEMENT.walkSpeed/RULES.calmPatrolMoveEvery,
  searchSpeed:MOVEMENT.walkSpeed/RULES.patrolMoveEvery,
  panicSpeed:MOVEMENT.walkSpeed,
  chaseMultiplier:MOVEMENT.chaseSpeedMultiplier,
  turnMultiplier:1,
};
export function resolveSpeeds(value: Partial<SpeedSettings> = {}, previous: SpeedSettings = DEFAULT_SPEEDS): SpeedSettings {
  const result = {...previous};
  for (const key of Object.keys(SPEED_CONTROLS) as (keyof SpeedSettings)[]) {
    const n=value[key], {min,max}=SPEED_CONTROLS[key];
    if (typeof n==='number' && Number.isFinite(n)) result[key]=Math.max(min,Math.min(max,n));
  }
  return result;
}
export function validateSpeeds(value: unknown): void {
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Invalid speed settings.');
  for(const [key,n] of Object.entries(value)) {
    const control=SPEED_CONTROLS[key as keyof SpeedSettings];
    if(!Object.hasOwn(SPEED_CONTROLS,key)||!control||typeof n!=='number'||!Number.isFinite(n)||n<control.min||n>control.max)throw new Error(`Invalid speed setting: ${key}.`);
  }
}
