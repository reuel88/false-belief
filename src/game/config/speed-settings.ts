import { RULES } from './game-config.ts';
import { MOVEMENT } from '../world/movement.ts';

export const SPEED_CONTROLS = {
  playerSpeed: {label:'Player walking speed',min:.25,max:12,step:.1,unit:'tiles/s'},
  sneakSpeed: {label:'Player sneaking speed',min:.125,max:8,step:.05,unit:'tiles/s'},
  patrolSpeed: {label:'Guard patrol speed',min:.125,max:6,step:.05,unit:'tiles/s'},
  turnMultiplier: {label:'Guard turning speed',min:.125,max:3,step:.05,unit:'×'},
} as const;

// Accepted only for older recordings; non-patrol guard travel now follows player walking speed.
const LEGACY_SPEED_CONTROLS = {
  searchSpeed: {label:'Guard investigation / search speed',min:.125,max:10,step:.05,unit:'tiles/s'},
  panicSpeed: {label:'Guard theft panic speed',min:.25,max:12,step:.1,unit:'tiles/s'},
  chaseMultiplier: {label:'Guard chase speed relative to player walking',min:.5,max:2,step:.01,unit:'×'},
} as const;
const ALL_SPEED_CONTROLS = {...SPEED_CONTROLS,...LEGACY_SPEED_CONTROLS};
export type SpeedSettings = Readonly<Record<keyof typeof ALL_SPEED_CONTROLS,number>>;
export const DEFAULT_SPEEDS: SpeedSettings = {
  playerSpeed:MOVEMENT.playerWalkSpeed,
  sneakSpeed:2.5,
  patrolSpeed:1.5,
  searchSpeed:MOVEMENT.walkSpeed/RULES.patrolMoveEvery,
  panicSpeed:MOVEMENT.walkSpeed,
  chaseMultiplier:MOVEMENT.chaseSpeedMultiplier,
  turnMultiplier:1,
};
export function resolveSpeeds(value: Partial<SpeedSettings> = {}, previous: SpeedSettings = DEFAULT_SPEEDS): SpeedSettings {
  const result = {...previous};
  for (const key of Object.keys(ALL_SPEED_CONTROLS) as (keyof SpeedSettings)[]) {
    const n=value[key], {min,max}=ALL_SPEED_CONTROLS[key];
    if (typeof n==='number' && Number.isFinite(n)) result[key]=Math.max(min,Math.min(max,n));
  }
  return result;
}
export function validateSpeeds(value: unknown): void {
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Invalid speed settings.');
  for(const [key,n] of Object.entries(value)) {
    const control=ALL_SPEED_CONTROLS[key as keyof SpeedSettings];
    if(!Object.hasOwn(ALL_SPEED_CONTROLS,key)||!control||typeof n!=='number'||!Number.isFinite(n)||n<control.min||n>control.max)throw new Error(`Invalid speed setting: ${key}.`);
  }
}
