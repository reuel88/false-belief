import {WORLD_SCALE,metresToPixels} from '../game/config/world-scale.ts';
import type { CivilianSnapshot } from '../game/civilians/civilian-types.ts';
import type { Vector } from '../game/world/grid.ts';
import { PixelCharacter } from './pixel-character.tsx';
export function CivilianMarker({civilian:c,position,isometric=false}:{civilian:CivilianSnapshot;position:Vector;isometric?:boolean}){
 const colour=c.appearance==='uniform'?'#cc965a':c.role==='janitor'?'#79bce7':'#d7a1e8';
 const symbol=(c.mode==='checking'||c.activity==='Looking toward a sound')?'?':c.mode==='reacting'?'!':c.mode==='seeking-help'?'→ !':c.mode==='reporting'?'! …':c.mode==='sheltering'?'⌂':c.role==='janitor'?'J':'W';
 return <g role="img" aria-label={`${c.name}: ${c.activity}`} pointerEvents="none">
  <title>{c.name} · {c.activity}</title>
  {isometric?<PixelCharacter guard={c.appearance==='uniform'} position={position} facing={c.facing} colour={colour} step={Math.floor(c.position.x*8+c.position.y*13)}/>:<g transform={`translate(${position.x} ${position.y})`}><circle r="8" fill={colour} stroke="#172126" strokeWidth="2"/><path d={`M 0 0 L ${c.facing.x*12} ${c.facing.y*12}`} stroke="white" strokeWidth="2"/></g>}
  <text x={position.x} y={position.y-(isometric?metresToPixels(WORLD_SCALE.standingHeight)+7:17)} textAnchor="middle" fontSize="11" fontWeight="bold" fill={colour} stroke="#101719" strokeWidth="3" paintOrder="stroke">{symbol}</text>
  <text x={position.x} y={position.y+16} textAnchor="middle" fontSize="8" fill={colour} stroke="#101719" strokeWidth="2" paintOrder="stroke">{c.activity}</text>
 </g>;
}
