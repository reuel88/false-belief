import {InvestigationTrails} from './investigation-trails.tsx';
import { CarPiece } from './car-piece.tsx';
import { CivilianMarker } from './civilian-marker.tsx';
import { switchMount } from '../game/world/environment.ts';
import { BoundaryPiece } from './boundary-piece.tsx';
import { edgeMidpoint } from '../game/world/edge-geometry.ts';
import type { ReactNode } from 'react';
import type { Level } from '../game/world/level.ts';
import type { Snapshot } from '../game/simulation/snapshot.ts';
import type { FixtureState } from '../game/world/environment.ts';
import type { Vector } from '../game/world/grid.ts';
import { tile } from './board-geometry.ts';
import { projectDirection, projectIsometric } from './isometric-projection.ts';
import { PixelCharacter } from './pixel-character.tsx';
import { GuardMarker } from './guard-marker.tsx';
import { playerLight } from './player-light.ts';

function PixelFixture({ fixture, position, selected = false }: { fixture: FixtureState; position: Vector; selected?: boolean }) {
  const f = fixture, p = position;
  const state = f.kind === 'door' ? (f.changed ? 'open' : 'closed') : f.kind === 'light' || f.kind === 'switch' ? (f.changed ? 'off' : 'on') : (f.changed ? 'moved' : 'in place');
  return <g transform={`translate(${Math.round(p.x)} ${Math.round(p.y)})`} shapeRendering="crispEdges" role="img" aria-label={`${f.name}: ${state}`}>
    {selected && <rect x={f.kind==='door'&&f.changed?-22:-15} y="-30" width={f.kind==='door'&&f.changed?37:30} height="33" fill="#9bf4cf" fillOpacity=".13" stroke="#9bf4cf" strokeWidth="2"/>}
    <title>{`${f.name} · ${state} · Stand nearby and press E`}</title>
    {f.kind==='furniture'&&f.style==='car'?<CarPiece isometric rotation={f.rotation}/>:f.kind==='furniture'&&f.style==='chair'?<g><path d="M -10 -8 V 0 M 0 -3 V 6 M 10 -8 V 0" stroke="#604b38" strokeWidth="3"/><path d="M -11 -9 L 0 -15 L 11 -9 L 0 -3 Z" fill="#ad9272" stroke="#d4b791"/><path d="M -11 -9 V -24 L 0 -30 V -15 Z" fill="#80684f" stroke="#d4b791"/></g>:f.kind==='furniture'?<g><path d={`M -16 0 L 0 8 L 16 0 V ${f.cover==='tall'?-34:-12} L 0 ${f.cover==='tall'?-26:-4} L -16 ${f.cover==='tall'?-34:-12} Z`} fill="#655449" stroke="#bca284"/><path d={`M -16 ${f.cover==='tall'?-34:-12} L 0 ${f.cover==='tall'?-42:-20} L 16 ${f.cover==='tall'?-34:-12} L 0 ${f.cover==='tall'?-26:-4} Z`} fill={f.style==='chair'?'#80684f':'#ad9272'}/></g>:f.kind === 'light' && f.mounting==='ceiling' ? <g aria-label="Ceiling light"><path d="M -8 -17 L 0 -21 L 8 -17 L 0 -13 Z" fill={f.changed?'#34434f':'#ffe9a2'} stroke="#9da9ad"/><path d="M -5 0 L 0 3 L 5 0" stroke="#aabbbd" strokeOpacity=".35" fill="none"/></g> : f.kind === 'light' ? <>
      <rect x="-7" y="-3" width="14" height="3" fill="#282e36"/><rect x="-2" y="-17" width="4" height="14" fill="#8b7c65"/>
      <rect x="-7" y="-25" width="14" height="9" fill="#b3a17b"/><rect x="-5" y="-23" width="10" height="5" fill={f.changed ? '#38414c' : '#ffe9a2'}/>
      <rect x="-8" y="-17" width="16" height="2" fill="#705c49"/>
    </> : f.kind === 'switch' ? <>
      <rect x="-6" y="-15" width="12" height="15" fill="#adb8b9"/><rect x="-4" y="-13" width="8" height="11" fill="#323b45"/>
      <rect x="-2" y={f.changed ? -6 : -11} width="4" height="4" fill={f.changed ? '#6a7983' : '#ffe4a2'}/>
    </> : f.kind === 'door' ? <>
      <path d="M -13 1 V -27 H 13 V 1 H 9 V -23 H -9 V 1 Z" fill="#d3b28a"/>
      {f.changed ? <><path d="M -9 -23 L -19 -18 V 5 L -9 0 Z" fill="#866044"/><path d="M -7 0 H 9" stroke="#d3b28a" strokeDasharray="3 2"/></> : <>
        <rect x="-9" y="-23" width="18" height="23" fill="#79513d"/><rect x="-7" y="-21" width="14" height="8" fill="#9a7050"/>
        <rect x="-7" y="-10" width="14" height="8" fill="#624636"/><rect x="4" y="-12" width="2" height="2" fill="#ffe6a0"/>
      </>}
    </> : <>
      <rect x="-11" y="-14" width="22" height="14" fill="#634835"/><rect x="-11" y="-16" width="22" height="5" fill="#bc9662"/>
      <rect x="-8" y="-10" width="16" height="7" fill="#98734c"/><rect x="-2" y="-12" width="4" height="5" fill="#e1c38a"/>
      <path d="M -3 -16 V -19 H 3 V -16" fill="none" stroke="#e1c38a" strokeWidth="2"/>
    </>}
  </g>;
}

export function IsometricPieces({ level, state, playerFacing, interactionId, investigationGhosts=false }: { investigationGhosts?:boolean; interactionId?: string; level: Level; state: Snapshot; playerFacing: Vector }) {
  const { grid } = level;
  const project = (position: Vector) => projectIsometric({ x: position.x * tile, y: position.y * tile }, grid.height);
  const player = project(state.playerPosition);
  const exposure = playerLight(state.playerIllumination??state.illumination[state.player]);
  const actors = [player, ...state.guards.map(g => project(g.position))];
  const pieces: { key: string; depth: number; node: ReactNode }[] = [];
  for (const cell of grid.walls) {
    const { x, y } = grid.point(cell), top = project({x,y}), right = project({x:x+1,y}), bottom = project({x:x+1,y:y+1}), left = project({x,y:y+1});
    const height = 12;
    const faded = actors.some(p => Math.abs(p.x-bottom.x) < 35 && p.y < bottom.y && p.y > top.y - 12);
    pieces.push({key:`wall-${cell}`,depth:x+y+1,node:<g opacity={faded ? .45 : 1} shapeRendering="crispEdges">
      <path d={`M ${left.x} ${left.y-height} L ${bottom.x} ${bottom.y-height} V ${bottom.y} L ${left.x} ${left.y} Z`} fill="#34434f"/>
      <path d={`M ${bottom.x} ${bottom.y-height} L ${right.x} ${right.y-height} V ${right.y} L ${bottom.x} ${bottom.y} Z`} fill="#27343f"/>
      <path d={`M ${top.x} ${top.y-height} L ${right.x} ${right.y-height} L ${bottom.x} ${bottom.y-height} L ${left.x} ${left.y-height} Z`} fill={(x+y)%2 ? '#60717a' : '#566872'} stroke="#75858a" strokeWidth="1"/>
      <path d={`M ${left.x+3} ${left.y-height+2} L ${bottom.x} ${bottom.y-height+1} L ${right.x-3} ${right.y-height+2}`} fill="none" stroke="#a5aaa0" strokeOpacity=".25"/>
    </g>});
  }
  for(const edge of grid.boundaries){
    const middle=edgeMidpoint(edge),point=project(middle),door=state.fixtures.find(f=>f.kind==='door'&&f.edgeId===edge.id);
    const faded=actors.some(p=>Math.abs(p.x-point.x)<40&&p.y<point.y+18&&p.y>point.y-28);
    pieces.push({key:`edge-${edge.id}`,depth:middle.x+middle.y,node:<BoundaryPiece edge={edge} project={project} open={door?.changed} selected={!!door&&door.id===interactionId} faded={faded}/>});
  }
  for (const fixture of state.fixtures) {
    if(fixture.kind==='door'&&fixture.edgeId)continue;
    const mount=switchMount(grid,fixture);
    if(mount){
      const p=project(mount.point),tilt=mount.edge.axis==='x'?-.5:.5;
      pieces.push({key:`fixture-${fixture.id}`,depth:mount.point.x+mount.point.y+.01,node:<g transform={`translate(${p.x} ${p.y-7}) matrix(1 ${tilt} 0 1 0 0)`}><PixelFixture selected={fixture.id===interactionId} fixture={fixture} position={{x:0,y:0}}/></g>});
      continue;
    }
    const p = grid.point(fixture.position), centre = {x:p.x+.5,y:p.y+.5};
    pieces.push({key:`fixture-${fixture.id}`,depth:centre.x+centre.y+(fixture.kind==='furniture'&&fixture.style==='car'?1:0),node:<PixelFixture selected={fixture.id===interactionId} fixture={fixture} position={project(centre)}/>});
  }
  if(grid.isWalkable(state.player)) pieces.push({key:'player',depth:state.playerPosition.x+state.playerPosition.y,node:<g role="img" aria-label={`Player: ${exposure.label}, ${Math.round(exposure.brightness*100)}% illumination`}>
    <title>{`${exposure.label} · Darkness slows identification; it does not make you invisible.`}</title>
    <PixelCharacter position={player} facing={projectDirection(playerFacing)} colour="#5acb9b" shadow={!exposure.exposed} crouched={state.sneaking} step={Math.floor(state.playerPosition.x*8+state.playerPosition.y*13)}/>
  </g>});
  for (const guard of state.guards) pieces.push({key:`guard-${guard.id}`,depth:guard.position.x+guard.position.y,node:<GuardMarker grid={grid} state={guard} selected={guard.id===state.id} isometric/>});
  for(const c of state.civilians??[])pieces.push({key:c.id,depth:c.position.x+c.position.y,node:<CivilianMarker civilian={{...c,facing:projectDirection(c.facing)}} position={project(c.position)} isometric/>});
  if(investigationGhosts)for(const guard of state.guards){
    const trail=guard.investigationTrail;
    if(!trail||(guard.mode!=='investigate'&&guard.mode!=='search'))continue;
    const p=grid.point(trail.origin);
    pieces.push({key:`ghost-${guard.id}`,depth:p.x+p.y+1-.001,node:<InvestigationTrails grid={grid} guards={[guard]} project={project} layer="silhouettes"/>});
  }
  pieces.sort((a,b)=>a.depth-b.depth);
  return <g pointerEvents="none" aria-label="Pixel-style walls, objects and characters">
    {pieces.map(piece=><g key={piece.key}>{piece.node}</g>)}
    {state.decoyDevices.filter(d=>!d.spent).map(device=>{
      const p=grid.point(device.cell),point=project({x:p.x+.5,y:p.y+.5});
      return <text key={device.id} x={point.x} y={point.y-12} textAnchor="middle" fill="#f9d48c" stroke="#111719" strokeWidth="3" paintOrder="stroke" fontSize="11">{Math.max(0,device.triggerAt-state.tick)}</text>;
    })}
  </g>;
}
