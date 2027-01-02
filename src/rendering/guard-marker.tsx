import {WORLD_SCALE,metresToPixels} from '../game/config/world-scale.ts';
import { PixelCharacter } from './pixel-character.tsx';
import { projectDirection, projectIsometric } from './isometric-projection.ts';
import type { GuardSnapshot } from '../game/ai/guard-agent.ts';
import type { Level } from '../game/world/level.ts';
import { tile } from './board-geometry.ts';

export function GuardMarker({ state, selected, grid, isometric = false }: { isometric?: boolean; state: GuardSnapshot; selected: boolean; grid: Level['grid'] }) {
  const world = {x:state.position.x*tile,y:state.position.y*tile};
  const feet = isometric ? projectIsometric(world, grid.height) : world;
  const guard = isometric ? {x:feet.x,y:feet.y-metresToPixels(WORLD_SCALE.standingHeight)+20} : feet;
  const rotation = Math.atan2(state.facing.y, state.facing.x) * 180 / Math.PI;
  const uncertainReaction = state.reaction?.kind === 'sound' || state.reaction?.kind === 'glimpse' || state.reaction?.kind === 'environment';
  const reactionLabel = state.reaction?.kind === 'environment' ? 'Guard discovered an environmental clue' : state.reaction?.kind === 'glimpse' ? 'Guard glimpsed movement' : state.reaction?.kind === 'sound' ? 'Guard heard a sound' : state.reaction?.kind === 'sight' ? 'Guard spotted you' : 'Guard discovered the theft';
  return <g aria-label={state.name}>
    {selected && <circle cx={guard.x} cy={guard.y} r="17" fill="none" stroke="#ffe0a0" strokeWidth="1" />}
        {isometric ? <PixelCharacter position={feet} facing={projectDirection(state.facing)} colour={state.intrusionConfirmed ? "#d96861" : (state.appearance==='resident'?'#d7a1e8':state.appearance==='worker'?'#79bce7':'#cc965a')} guard={!state.appearance||state.appearance==='uniform'} step={Math.floor((state.position.x+state.position.y)*8)} /> : <g transform={`translate(${guard.x} ${guard.y}) rotate(${rotation})`}>
          <circle r="15" fill="#ed7977" fillOpacity=".12" /><path d="M 12 0 L -9 -10 L -9 10 Z" fill="#ed7977" stroke="#ffd0cc" strokeWidth="1.3" />
        </g>}
    {state.mode==='suspicious'&&<g role="img" aria-label="Suspicious guard"><circle cx={guard.x} cy={guard.y} r="19" fill="none" stroke="#f9d48c" strokeWidth="2" strokeDasharray="3 3"/><text x={guard.x} y={guard.y+32} textAnchor="middle" fill="#f9d48c" stroke="#111719" strokeWidth="3" paintOrder="stroke" fontSize="10">Suspicious</text></g>}
    {state.looking && !state.reaction && !state.radioActivity && !state.environmentActivity && <text x={guard.x} y={guard.y - 23} textAnchor="middle" fill="#f9d48c" fontSize="11">Looking…</text>}
    {state.radioActivity && (state.radioHolding || !state.environmentActivity) && <g role="img" aria-label={state.radioActivity.kind === 'sending' ? 'Guard sending radio report' : state.radioActivity.kind === 'receiving' ? 'Guard receiving radio report' : 'Guard sending and receiving radio reports'}>
      <rect x={guard.x - 42} y={Math.max(2, guard.y - 64)} width="84" height="18" rx="4" fill="#111719" stroke="#79b9f7" />
      <text x={guard.x} y={Math.max(15, guard.y - 51)} textAnchor="middle" fill="#79b9f7" fontSize="10" fontWeight="700">{state.radioActivity.kind === 'sending' ? '↑ Sending…' : state.radioActivity.kind === 'receiving' ? '↓ Receiving…' : '↕ Radioing…'}</text>
    </g>}
    {state.environmentActivity && <g role="img" aria-label={`Guard ${state.environmentActivity}`}><rect x={guard.x-66} y={Math.max(2,guard.y-64)} width="132" height="18" rx="4" fill="#111719" stroke="#f9d48c" /><text x={guard.x} y={Math.max(15,guard.y-51)} textAnchor="middle" fill="#f9d48c" fontSize="10">{state.environmentActivity}</text></g>}
    <text x={guard.x + 13} y={guard.y + 18} fill="#fff" fontSize="11" fontWeight="700">{state.id}</text>
        {state.reaction && <g transform={`translate(${guard.x} ${Math.max(16, guard.y - 29)})`} role="img"
          aria-label={reactionLabel}>
          <title>{reactionLabel}</title>
          <path d="M -12 -13 H 12 Q 16 -13 16 -9 V 8 Q 16 12 12 12 H 4 L 0 17 L -4 12 H -12 Q -16 12 -16 8 V -9 Q -16 -13 -12 -13 Z"
            fill="#111719" stroke={uncertainReaction ? '#f9d48c' : '#ff765e'} strokeWidth="1.5" />
          <text textAnchor="middle" y="6" fontSize="20" fontWeight="800" fill={uncertainReaction ? '#f9d48c' : '#ff765e'}>
            {uncertainReaction ? '?' : state.reaction.kind === 'sight' ? '!' : '!!'}
          </text>
        </g>}
  </g>;
}

