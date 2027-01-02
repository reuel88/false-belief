import {WORLD_SCALE,metresToPixels} from '../game/config/world-scale.ts';
import type { Vector } from '../game/world/grid.ts';

/** Original block sprites, drawn upright at a pixel-snapped foot position. */
export function PixelCharacter({ position, facing, colour, shadow = false, guard = false, step = 0, crouched=false }: {
  position: Vector; facing: Vector; colour: string; shadow?: boolean; guard?: boolean; step?: number; crouched?:boolean;
}) {
  const back = facing.y < -Math.abs(facing.x) * .3;
  const side = Math.abs(facing.x) > Math.abs(facing.y) * 1.5;
  const flip = facing.x < 0 ? -1 : 1;
  const body = shadow ? '#171d23' : colour;
  const edge = shadow ? '#e5e9e8' : '#102026';
  const face = shadow ? '#edf0ed' : '#efca98';
  const stride = step % 2 ? 1 : 0;
  return <g transform={`translate(${Math.round(position.x)} ${Math.round(position.y)})`} shapeRendering="crispEdges">
    <rect x="-10" y="-2" width="20" height="4" fill="#080e14" fillOpacity=".5" />
    <g style={{transform:`scale(${flip*metresToPixels(WORLD_SCALE.bodyRadius*2)/12}, ${metresToPixels(crouched?WORLD_SCALE.crouchingHeight:WORLD_SCALE.standingHeight)/(crouched?14:20)})`,transition:"transform 140ms ease-out"}}>
      {crouched?<g aria-label="Crouched pose">
        <path d="M -4 -14 H 4 V -12 H 5 V -7 L 6 -4 V -2 H 4 V 0 H -1 V -2 H -5 V -5 H -6 V -9 H -5 V -12 H -4 Z" fill={edge}/>
        <rect x="-4" y="-12" width="8" height="7" fill={body}/>
        {!back&&<rect x={side?1:-3} y="-10" width={side?3:6} height="3" fill={face}/>}
        {!back&&<rect x={side?3:-2} y="-10" width="1" height="1" fill="#172128"/>}
        {!back&&!side&&<rect x="1" y="-10" width="1" height="1" fill="#172128"/>}
        <path d="M -4 -6 H 4 L 5 -3 H -3 L -5 -4 Z" fill={body}/>
        <path d="M -3 -4 H 4 V -2 H 0 V 0 H -3 V -2 H -5 V -3 Z" fill={shadow?'#a1aaa9':'#3b3432'}/>
        <rect x={stride?1:0} y="-2" width="4" height="2" fill={shadow?'#d5ddda':'#28353c'}/>
        <rect x="-5" y={stride?-2:-1} width="4" height="1" fill={shadow?'#d5ddda':'#28353c'}/>
        <rect x="-4" y="-14" width="8" height="3" fill={guard?'#383449':shadow?'#e5e9e8':'#30584e'}/>
      </g>:<>
      <path d="M -4 -20 H 4 V -18 H 5 V -12 H 6 V -5 H 4 V 0 H 1 V -4 H -1 V 0 H -4 V -5 H -6 V -12 H -5 V -18 H -4 Z" fill={edge}/>
      <rect x="-4" y="-18" width="8" height="7" fill={body}/>
      {!back && <rect x={side ? 1 : -3} y="-16" width={side ? 3 : 6} height="3" fill={face}/>}
      {!back && <rect x={side ? 3 : -2} y="-16" width="1" height="1" fill="#172128"/>}
      {!back && !side && <rect x="1" y="-16" width="1" height="1" fill="#172128"/>}
      <rect x="-4" y="-11" width="8" height="7" fill={body}/>
      <rect x="-3" y="-10" width="2" height="5" fill={shadow ? '#646d73' : '#ffffff'} fillOpacity=".25"/>
      <rect x="-4" y="-5" width="8" height="2" fill={shadow ? '#a1aaa9' : '#3b3432'}/>
      <rect x="-3" y={-3 + stride} width="2" height={3 - stride} fill={shadow ? '#d5ddda' : '#28353c'}/>
      <rect x="1" y={-2 - stride} width="2" height={2 + stride} fill={shadow ? '#d5ddda' : '#28353c'}/>
      <rect x="-5" y="-10" width="1" height="5" fill={body}/><rect x="4" y="-10" width="1" height="5" fill={body}/>
      {guard ? <><rect x="-5" y="-20" width="10" height="3" fill="#383449"/><rect x="2" y="-18" width="4" height="1" fill="#e5b870"/></> : <rect x="-4" y="-20" width="8" height="3" fill={shadow ? '#e5e9e8' : '#30584e'}/>}
      </>}
    </g>
  </g>;
}
