/** Presentation only: the same tile brightness used by visual detection. */
export function playerLight(value: number) {
  const brightness=Number.isFinite(value)?Math.max(0,Math.min(1,value)):0;
  const blend=(dark:readonly number[],lit:readonly number[])=>`rgb(${dark.map((channel,index)=>Math.round(channel+(lit[index]-channel)*brightness)).join(', ')})`;
  return {
    brightness,
    label:brightness<.15?'In darkness':brightness<.7?'Dimly lit':'In light',
    body:blend([12,19,24],[82,224,170]),
    outline:blend([255,255,255],[209,255,241]),
    centre:blend([255,255,255],[23,62,52]),
  };
}
