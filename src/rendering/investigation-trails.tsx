import {WORLD_SCALE,metresToPixels} from '../game/config/world-scale.ts';
import type { Grid, Vector } from '../game/world/grid.ts';
import type { GuardSnapshot } from '../game/ai/guard-agent.ts';

export function InvestigationTrails({grid,guards,project,layer='all'}:{layer?:'all'|'footsteps'|'silhouettes';grid:Grid;guards:readonly GuardSnapshot[];project:(p:Vector)=>Vector}) {
  return <g pointerEvents="none" aria-label="Suspected escape trails">{guards.filter(g=>g.investigationTrail&&(g.mode==='investigate'||g.mode==='search')).map(guard=>{
    const trail=guard.investigationTrail!;
    const center=(cell:number)=>{const p=grid.point(cell);return project({x:p.x+.5,y:p.y+.5});};
    const origin=center(trail.origin);
    return <g key={guard.id} role="img" aria-label={`Guard ${guard.id}: suspected player location and possible escape footsteps`} fill="#b9a4ef">
      <title>Guard {guard.id}'s hypothesis, not your actual footsteps.</title>
      {layer!=='silhouettes'&&trail.cells.slice(1).map((cell,i)=>{
        const a=center(trail.cells[i]),b=center(cell),angle=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
        return <g key={i} opacity={.65-.45*i/Math.max(1,trail.cells.length-2)}>{[.3,.7].map((t,j)=><ellipse key={j} cx={a.x+(b.x-a.x)*t} cy={a.y+(b.y-a.y)*t} rx="4" ry="2" transform={`rotate(${angle} ${a.x+(b.x-a.x)*t} ${a.y+(b.y-a.y)*t}) translate(0 ${j===0?-3:3})`}/>)}</g>;
      })}
      {layer!=='footsteps'&&<><g transform={`translate(${origin.x} ${origin.y}) scale(${metresToPixels(WORLD_SCALE.standingHeight)/27})`} opacity=".65" stroke="#dfd2ff" strokeWidth="1">
        <circle cy="-23" r="4"/>
        <path d="M -4 -17 Q -8 -15 -8 -7 L -5 -7 L -4 0 L -1 0 L 0 -7 L 1 0 L 4 0 L 5 -7 L 8 -7 Q 8 -15 4 -17 Z"/>
      </g>
      <text x={origin.x} y={origin.y-metresToPixels(WORLD_SCALE.standingHeight)-6} textAnchor="middle" fill="#dfd2ff" stroke="#111719" strokeWidth="3" paintOrder="stroke" fontSize="10">{guard.id}{trail.role==='watch-exit'?' · watching exit':''}</text></>}
    </g>;
  })}</g>;
}
