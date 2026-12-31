import { RULES } from '../game/config/game-config.ts';

/** Shared exposure threshold for player appearance and instant identification. */
export function playerLight(value: number) {
  const brightness=Number.isFinite(value)?Math.max(0,Math.min(1,value)):0;
  const exposed=brightness>=RULES.recognitionBrightness;
  return {
    brightness,
    exposed,
    label:exposed?'Exposed':'In shadow',
    body:exposed?'rgb(82, 224, 170)':'rgb(12, 19, 24)',
    outline:exposed?'rgb(209, 255, 241)':'rgb(255, 255, 255)',
    centre:exposed?'rgb(23, 62, 52)':'rgb(255, 255, 255)',
  };
}
