import { HEIGHTS } from '../game/world/elevation.ts';
import { seesPoint } from '../game/world/movement.ts';
import { coverBlockers } from '../game/world/cover.ts';
import { BoundaryPiece } from './boundary-piece.tsx';
import { InteractionPrompt } from './interaction-prompt.tsx';
import { useFollowCamera } from './use-follow-camera.ts';
import { IsometricPieces } from './isometric-pieces.tsx';
import { isometricBounds, isometricTransform, projectIsometric } from './isometric-projection.ts';
import type { BoardView } from './isometric-projection.ts';
import type { Vector } from '../game/world/grid.ts';
import { playerLight } from './player-light.ts';
import { useId, type ReactNode } from 'react';
import type { Level } from '../game/world/level.ts';
import type { Cell } from '../game/world/grid.ts';
import type { Snapshot } from '../game/simulation/snapshot.ts';
import { lightCoverage, fixturePoint as worldFixturePoint } from '../game/world/environment.ts';
import { audibleTiles, STEP_RIPPLE_TICKS } from '../game/world/sound.ts';
import { visionShape } from './vision-shape.ts';
import { RULES } from '../game/config/game-config.ts';
import { GuardMarker } from './guard-marker.tsx';
import { tile, centerFor, coordFor } from './board-geometry.ts';
const percent = (value: number) => `${(value * 100).toFixed(2)}%`;

export function GameBoard({ level, state, aiming, heatmap, showVision, overlays, onThrow, children, label, view = 'top-down', playerFacing = {x:0,y:1}, zoom = 1, cameraResetKey, onZoomChange, interactionId }: { interactionId?: string; zoom?: number; cameraResetKey?: unknown; onZoomChange?: (zoom: number) => void; view?: BoardView; playerFacing?: Vector; children?: ReactNode; label?: string; level: Level; state: Snapshot; aiming: boolean; heatmap: boolean; showVision: boolean; overlays: Record<string, boolean>; onThrow: (cell: Cell) => void }) {
  const { grid } = level;
  const isometric = view === 'isometric';
  const bounds = isometric ? isometricBounds(grid.width, grid.height) : {width:grid.width*tile,height:grid.height*tile};
  const lightingId = useId().replace(/:/g, "");
  const floorId = `${lightingId}-floor`;
  const center = centerFor(grid), coord = coordFor(grid);
  const exposure = playerLight(state.playerIllumination??state.illumination[state.player]);
  const player = {x:state.playerPosition.x*tile,y:state.playerPosition.y*tile};
  const standingBlockers=coverBlockers(state.closedDoors,state.fixtures,false),crouchingBlockers=coverBlockers(state.closedDoors,state.fixtures,true);
  const coverHidden=state.sneaking&&state.guards.some(g=>seesPoint(grid,g.position,g.facing,state.playerPosition,RULES.visionRange,standingBlockers))&&!state.guards.some(g=>seesPoint(grid,g.position,g.facing,state.playerPosition,RULES.recognitionRange,crouchingBlockers));
  const focus = isometric ? projectIsometric(player, grid.height) : player;
  const camera = useFollowCamera({bounds,target:{x:focus.x,y:focus.y-(isometric?14:0)},zoom,locked:aiming,resetKey:cameraResetKey ?? level,onZoomChange});
  const interaction = !aiming && state.status==='playing' ? state.interactions.find(item=>item.id===interactionId) : undefined;
  const fixture = interaction && state.fixtures.find(item=>item.id===interaction.id);
  const fixtureWorld = fixture ? worldFixturePoint(grid,fixture) : null;
  const fixturePoint = fixtureWorld ? {x:fixtureWorld.x*tile,y:fixtureWorld.y*tile} : null;
  const promptPoint = fixturePoint ? (isometric ? projectIsometric(fixturePoint,grid.height) : fixturePoint) : null;
  const investigations = new Map<Cell, string[]>();
  if (overlays.investigationGhosts) for (const guard of state.guards) {
    if (guard.mode !== 'investigate') continue;
    investigations.set(guard.target, [...(investigations.get(guard.target) ?? []), guard.id]);
  }
  const target = center(state.target), goal = center(level.objective), exit = center(level.exit);
  const maximum = Math.max(...state.belief, 1e-10);
  const baseline = 1 / grid.walkable.length;
  const noise = state.lastNoise && state.tick - state.lastNoise.tick < STEP_RIPPLE_TICKS ? center(state.lastNoise.cell) : null;
  return (
    <>
    <svg ref={camera} style={{aspectRatio:`${bounds.width} / ${bounds.height}`}} className={`board${isometric ? " board-isometric" : ""}`} viewBox={`0 0 ${bounds.width} ${bounds.height}`} aria-label={label ?? (isometric ? "Isometric stealth level. Mint or monochrome character is player; uniformed characters are guards. Press Q to aim, then click a highlighted diamond to throw a decoy." : "Stealth level. Outlined circle is player, red triangle is guard. Press Q to aim, then click a highlighted tile to throw a decoy.")}>
      <g transform={isometric ? isometricTransform(grid.height) : undefined}>
      <defs>
        <pattern id={floorId} width={tile} height={tile} patternUnits="userSpaceOnUse">
          <rect width={tile} height={tile} fill={isometric ? '#192329' : '#0c1318'} />
          {isometric && <g shapeRendering="crispEdges"><path d="M 1 1 H 31 V 15 H 1 Z M 1 17 H 31 V 31 H 1 Z" fill="#202b30"/><path d="M 3 3 H 29 M 3 19 H 29 M 10 15 V 17 M 23 31 V 32" stroke="#334047" strokeWidth="1"/><path d="M 6 8 H 13 M 21 23 H 26" stroke="#172126" strokeWidth="1"/></g>}
          <path d={`M ${tile} 0 H 0 V ${tile}`} fill="none" stroke="#1b282e" strokeWidth="0.8" />
        </pattern>
      </defs>
      <rect width={grid.width*tile} height={grid.height*tile} fill={`url(#${floorId})`} />
      <g pointerEvents="none" aria-label="Floor lighting">
        {state.fixtures.map((light,index)=>{
          if(light.kind!=='light'||light.changed)return null;
          const p=center(light.cell), id=`${lightingId}-lamp-${index}`;
          const coverageLight={...light,radius:light.radius+.5+Math.SQRT1_2};
          const floorCoverage=lightCoverage(grid,coverageLight,state.closedDoors,state.fixtures);
          const floorCells=new Set(floorCoverage);
          const elevatedCoverage=lightCoverage(grid,coverageLight,state.closedDoors,state.fixtures,state.sneaking?HEIGHTS.crouching:HEIGHTS.standing).filter(cell=>!floorCells.has(cell));
          return <g key={light.id} aria-label={`${light.name} illuminated floor`}>
            <defs>
              <radialGradient id={id}>
                <stop offset="0" stopColor="#ffe5aa" stopOpacity=".42" />
                <stop offset="1" stopColor="#ffe5aa" stopOpacity="0" />
              </radialGradient>
              <radialGradient id={`${id}-elevated`}>
                <stop offset="0" stopColor="#ffe5aa" stopOpacity=".22" />
                <stop offset="1" stopColor="#ffe5aa" stopOpacity="0" />
              </radialGradient>
              <clipPath id={`${id}-elevated-coverage`}>
                {elevatedCoverage.map(cell=>{const point=grid.point(cell);return <rect key={cell} x={point.x*tile} y={point.y*tile} width={tile} height={tile}/>;})}
              </clipPath>
              <clipPath id={`${id}-coverage`}>
                {floorCoverage.map(cell=>{
                  const point=grid.point(cell);
                  return <rect key={cell} x={point.x*tile} y={point.y*tile} width={tile} height={tile} />;
                })}
              </clipPath>
            </defs>
            <circle aria-label="Light reaching player height above floor shadows" cx={p.x} cy={p.y} r={(light.radius+.5)*tile} fill={`url(#${id}-elevated)`} clipPath={`url(#${id}-elevated-coverage)`}/>
            <circle cx={p.x} cy={p.y} r={(light.radius+.5)*tile} fill={`url(#${id})`} clipPath={`url(#${id}-coverage)`} />
          </g>;
        })}
      </g>
      {grid.walkable.map(cell => {
        const { x, y } = grid.point(cell);
        const relative = Math.max(0, (state.belief[cell] - baseline) / Math.max(maximum - baseline, 1e-10));
        return <rect key={cell} className={`floor-tile${(aiming && state.throwTargets.includes(cell)) ? ' throw-target' : ''}`} x={x * tile + 1} y={y * tile + 1} width={tile - 2} height={tile - 2}
          fill="#f59d52" fillOpacity={heatmap ? 0.65 * Math.pow(relative, 0.85) : 0}
          stroke={(aiming && state.throwTargets.includes(cell)) ? "#52e0aa" : "none"} strokeOpacity=".4" onClick={() => onThrow(cell)}><title>{`${(aiming && state.throwTargets.includes(cell)) ? "Click to throw a distraction here (uses 1 decoy)" : (aiming ? "Cannot throw here" : "Press Q to aim a distraction")} · Tile (${x}, ${y}) · Light ${Math.round(state.illumination[cell]*100)}% · Belief ${percent(state.belief[cell])}`}</title></rect>;
      })}
      {showVision && state.longRangeRecognition && <g pointerEvents="none" aria-label="Long-range light recognition cones">
        {state.guards.map(agent=><polygon key={agent.id} points={visionShape(grid,agent.position,agent.facing,RULES.recognitionRange,coverBlockers(state.closedDoors,state.fixtures,false),RULES.recognitionAngle)} fill="#ed7977" fillOpacity=".05" stroke="#ed7977" strokeOpacity=".4" strokeDasharray="3 4" strokeWidth=".8"><title>Long-range recognition: instant identification at 20% illumination or brighter</title></polygon>)}
      </g>}
      {showVision && (state.freeMovement||state.fixtures.some(f=>f.kind==='furniture')) && state.guards.map(agent=>{
        const shape=visionShape(grid,agent.position,agent.facing,RULES.visionRange,coverBlockers(state.closedDoors,state.fixtures,false));
        const crouchShape=visionShape(grid,agent.position,agent.facing,RULES.visionRange,coverBlockers(state.closedDoors,state.fixtures,true));
        return <g key={agent.id} pointerEvents="none">
          <defs>
            <mask id={`${lightingId}-cover-${agent.id}`} maskUnits="userSpaceOnUse" x="0" y="0" width={grid.width*tile} height={grid.height*tile}><polygon points={shape} fill="white"/><polygon points={crouchShape} fill="black"/></mask>
            <clipPath id={`${lightingId}-cone-${agent.id}`}><polygon points={shape}/></clipPath>
          </defs>
          <g>
            <g mask={`url(#${lightingId}-cover-${agent.id})`}><title>Low cover: crouch to hide from this guard</title>{Array.from({length:24},(_,i)=><circle key={i} cx={agent.position.x*tile} cy={agent.position.y*tile} r={(i+1)*12} fill="none" stroke="#f7cf87" strokeWidth="2" opacity=".7"/>)}</g>
            <polygon points={shape} fill={agent.intrusionConfirmed?'#b51927':'#e86665'} fillOpacity={agent.intrusionConfirmed?.5:.14} stroke="#ed7977" strokeOpacity=".3" strokeWidth=".6"/>
            {!agent.intrusionConfirmed&&agent.detection.radius>0&&<circle cx={agent.position.x*tile} cy={agent.position.y*tile} r={agent.detection.radius*tile} clipPath={`url(#${lightingId}-cone-${agent.id})`} fill="#b51927" fillOpacity=".4" stroke="#ff5262" strokeWidth="1.5"/>}
          </g>
        </g>;
      })}
      {showVision && !state.freeMovement && !state.fixtures.some(f=>f.kind==='furniture') && <g pointerEvents="none">{state.guards.flatMap(agent => Array.from(agent.visible).map(cell => {
        const { x, y } = grid.point(cell);
        return <rect key={`${agent.id}-${cell}`} x={x * tile + 1} y={y * tile + 1} width={tile - 2} height={tile - 2} fill={agent.intrusionConfirmed ? "#b51927" : "#e86665"} fillOpacity={agent.intrusionConfirmed ? .5 : .14} stroke="#ed7977" strokeOpacity=".3" strokeWidth=".6" />;
      }))}</g>}
      {showVision && !state.freeMovement && state.guards.map(agent => {
        const detection = agent.detection;
        const origin = center(detection.origin);
        if (agent.intrusionConfirmed || !detection.radius) return null;
        return <g key={agent.id} pointerEvents="none">
          <defs><clipPath id={`${lightingId}-detect-${agent.id}`}>{detection.visible.map(cell => { const p = grid.point(cell); return <rect key={cell} x={p.x * tile} y={p.y * tile} width={tile} height={tile} />; })}</clipPath></defs>
          <circle cx={origin.x} cy={origin.y} r={detection.radius * tile} clipPath={`url(#${lightingId}-detect-${agent.id})`} fill="#b51927" fillOpacity=".4" stroke="#ff5262" strokeWidth="1.5" />
        </g>;
      })}
      {!isometric && Array.from(grid.walls).map(cell => { const { x, y } = grid.point(cell); return <rect key={cell} x={x * tile} y={y * tile} width={tile} height={tile} fill="#35454b" stroke="#44565b" strokeWidth=".7" />; })}
      {!isometric && grid.boundaries.map(edge=>{const door=state.fixtures.find(f=>f.kind==='door'&&f.edgeId===edge.id);return <BoundaryPiece key={edge.id} edge={edge} project={p=>({x:p.x*tile,y:p.y*tile})} open={door?.changed} selected={!!door&&door.id===interactionId} isometric={false}/>;})}
      {!isometric && <g pointerEvents="none">{state.fixtures.map(f => {
        if(f.kind==='door'&&f.edgeId)return null;
        const world=worldFixturePoint(grid,f), p={x:world.x*tile,y:world.y*tile}, origin=center(f.cell);
        return <g key={f.id} role="img" aria-label={`${f.name}: ${f.kind === 'door' ? (f.changed ? 'open' : 'closed') : (f.kind === 'light'||f.kind==='switch') ? (f.changed ? 'off' : 'on') : (f.changed ? 'moved' : 'in place')}`}>
          <title>{`${f.name} · ${f.kind === 'door' ? (f.changed ? 'Open doorway' : 'Closed: blocks sight and movement') : f.changed ? 'Changed: guards can discover this clue' : 'Undisturbed'} · Stand nearby and press E`}</title>
          {f.kind==='furniture'?<g><rect x={p.x-15} y={p.y-15} width="30" height="30" fill={f.cover==='tall'?'#655449':'#ad9272'} stroke="#d4b791"/><text x={p.x} y={p.y+4} textAnchor="middle" fontSize="10">{f.cover==='tall'?'Tall':f.cover==='low'?'Low':'Chair'}</text></g>:f.kind === 'switch' ? <>
            <rect x={p.x-7} y={p.y-10} width="14" height="20" rx="2" fill="#25343a" stroke="#dce7e3" strokeWidth="1.5" />
            <rect x={p.x-3} y={p.y+(f.changed?1:-7)} width="6" height="6" rx="1" fill={f.changed?'#819398':'#f9d48c'} />
          </> : f.kind === 'door' ? <>
            <rect x={p.x-13} y={p.y-13} width="26" height="26" fill="none" stroke="#d5ae7b" strokeWidth="2" strokeDasharray={f.changed ? '3 3' : undefined} />
            {!f.changed && <><rect x={p.x-12} y={p.y-12} width="24" height="24" fill="#79583a" stroke="#eccb98" /><circle cx={p.x+6} cy={p.y} r="2" fill="#f9d48c" /></>}
            {f.changed && <path d={`M ${p.x-12} ${p.y-12} l -6 -6 v 24 l 6 6`} fill="#79583a" stroke="#d5ae7b" />}
          </> : f.kind === 'light' ? <><circle cx={p.x} cy={p.y} r="7" fill={f.changed ? '#0c1318' : '#f9d48c'} stroke="#f9d48c" strokeWidth="1.5" /><path d={f.mounting==='ceiling'?`M ${p.x-10} ${p.y} h 20 M ${p.x} ${p.y-10} v 20`:`M ${p.x-4} ${p.y+10} h 8`} stroke="#f9d48c" strokeWidth="2" />{f.changed && <path d={`M ${p.x-6} ${p.y+6} l 12 -12`} stroke="#a7bac8" strokeWidth="2" />}</> : <>
            {f.changed && <rect x={origin.x-8} y={origin.y-6} width="16" height="12" fill="none" stroke="#d5ae7b" strokeDasharray="3 2" />}
            <rect x={p.x-8} y={p.y-6} width="16" height="12" rx="2" fill="#745434" stroke="#d5ae7b" strokeWidth="1.5" /><path d={`M ${p.x-3} ${p.y-7} v -3 h 6 v 3`} fill="none" stroke="#d5ae7b" />
          </>}
        </g>;
      })}</g>}
      <g pointerEvents="none">
        {overlays.patrol && <polyline points={state.patrol.map(c => { const p = center(c); return `${p.x},${p.y}`; }).join(' ')} fill="none" stroke="#93a9ba" strokeDasharray="2 5" />}
        {overlays.path && <polyline points={state.path.map(c => { const p = center(c); return `${p.x},${p.y}`; }).join(' ')} fill="none" stroke="#ffbd7a" strokeDasharray="5 4" />}
        {overlays.lastSeen && state.lastConfirmed !== null && <circle cx={center(state.lastConfirmed).x} cy={center(state.lastConfirmed).y} r="13" fill="none" stroke="#52e0aa" strokeDasharray="4 3" />}
        <rect x={exit.x - 12} y={exit.y - 12} width="24" height="24" rx="3" fill={state.hasObjective ? '#52e0aa' : '#78949b'} fillOpacity=".17" stroke={state.hasObjective ? '#52e0aa' : '#78949b'} strokeWidth="2" strokeDasharray="4 2" />
        <path d={`M ${exit.x - 5} ${exit.y} h 10 m-4 -4 l4 4 -4 4`} fill="none" stroke={state.hasObjective ? '#52e0aa' : '#78949b'} strokeWidth="2" />
        {!state.hasObjective && <g transform={`translate(${goal.x} ${goal.y})`}><rect x="-10" y="-10" width="20" height="20" rx="2" fill="#79b9f7" transform="rotate(45)" /><rect x="-5" y="-5" width="10" height="10" fill="#25394b" /></g>}
        {overlays.destination && !(overlays.investigationGhosts && state.mode === 'investigate') && <g opacity=".75"><circle cx={target.x} cy={target.y} r="10" stroke="#ffbd7a" strokeDasharray="3 3" strokeWidth="1.5" fill="none" /><path d={`M ${target.x - 4} ${target.y} h 8 M ${target.x} ${target.y - 4} v 8`} stroke="#ffbd7a" strokeWidth="1.3" /></g>}
        {overlays.sounds && [...state.steps.map(step => ({...step,id:`step-${step.elapsedMs??step.tick}`})), ...state.decoyRipples.map(ripple=>({...ripple,silent:false,id:ripple.id}))].map(step => {
          const origin = 'position' in step&&step.position?{x:step.position.x*tile,y:step.position.y*tile}:center(step.cell);
          const progress = 'elapsedMs' in step&&step.elapsedMs!==undefined?Math.min(1,(state.elapsedMs-step.elapsedMs+40)/(STEP_RIPPLE_TICKS*RULES.tickMs)):(state.tick-step.tick+1)/STEP_RIPPLE_TICKS;
          const radius = step.silent ? 8 + progress * 6 : progress * step.range * tile;
          const clipId = `${lightingId}-sound-reach-${step.id}`;
          return <g key={step.id}>
            <defs><clipPath id={clipId}>{audibleTiles(grid, step.cell, step.range).map(cell => {
              const p = grid.point(cell);
              return <rect key={cell} x={p.x * tile} y={p.y * tile} width={tile} height={tile} />;
            })}</clipPath></defs>
            <circle cx={origin.x} cy={origin.y} r={radius} fill="none" stroke={step.silent ? '#b3d9cc' : '#f9d48c'}
              strokeWidth={step.silent ? 1 : 2} strokeOpacity={(step.silent ? .28 : .65) * (1 - progress * .8)}
              strokeDasharray={step.silent ? '2 3' : undefined} clipPath={step.throughWalls ? undefined : `url(#${clipId})`} />
          </g>;
        })}
        {overlays.sounds && noise && <g><circle cx={noise.x} cy={noise.y} r="4" fill="#f9d48c" /></g>}
        {state.decoyDevices.map(device => {
          const point=center(device.cell), remaining=Math.max(0,device.triggerAt-state.tick);
          return <g key={device.id} pointerEvents="none" role="img" aria-label={device.spent ? `Spent distraction at ${coord(device.cell)}` : `Armed distraction at ${coord(device.cell)}, ${remaining} ticks remaining`}>
            <title>{device.spent ? 'Spent device: guards can recognise it within two visible tiles' : `Delayed distraction: sounds in ${remaining} ticks`}</title>
            <rect x={point.x-5} y={point.y-5} width="10" height="10" rx="2" fill={device.spent ? '#697b81' : '#f9d48c'} stroke="#101719" strokeWidth="1.5" />
            {!isometric && !device.spent && <text x={point.x} y={point.y-10} textAnchor="middle" fill="#f9d48c" stroke="#111719" strokeWidth="3" paintOrder="stroke" fontSize="11">{remaining}</text>}
          </g>;
        })}
        {[...investigations].map(([cell, ids]) => {
          const point = center(cell), label = `${ids.join('/')} investigating`;
          const labelX = Math.max(62, Math.min(grid.width * tile - 62, point.x));
          const labelY = point.y < 30 ? point.y + 25 : point.y - 20;
          return <g key={cell} className="investigation-ghost" role="img" aria-label={`${label} at tile (${coord(cell)})`}>
            <title>{`${label}: intended destination, not a confirmed player location.`}</title>
            <circle cx={point.x} cy={point.y} r="14" fill="#b9b3f5" fillOpacity=".08" />
            <circle cx={point.x} cy={point.y} r="9" fill="#b9b3f5" fillOpacity=".22" stroke="#d4cffc" strokeOpacity=".8" strokeWidth="1.5" strokeDasharray="3 2" />
            <circle cx={point.x} cy={point.y} r="2.5" fill="#d4cffc" fillOpacity=".55" />
            {!isometric && <text x={labelX} y={labelY} textAnchor="middle" fill="#d4cffc" stroke="#111719" strokeWidth="3" paintOrder="stroke" fontSize="10" fontWeight="600">{label}</text>}
          </g>;
        })}
        {!isometric && <g className="player-marker" role="img" aria-label={`Player: ${exposure.label}, ${Math.round(exposure.brightness*100)}% illumination`}>
          <title>{`${exposure.label} · ${Math.round(exposure.brightness*100)}% illumination. Darkness slows identification; it does not make you invisible.`}</title>
          <circle cx={player.x} cy={player.y} r="14" fill={exposure.body} fillOpacity={exposure.exposed?.1:0} />
          <circle cx={player.x} cy={player.y} r={state.sneaking?6:9} fill={exposure.body} stroke={exposure.outline} strokeWidth="1.5" />
          <circle cx={player.x} cy={player.y} r="2.5" fill={exposure.centre} />
        </g>}
        {!isometric && state.guards.map(agent => <GuardMarker grid={grid} key={agent.id} state={agent} selected={agent.id === state.id} />)}
      </g>
      {coverHidden&&<text x={player.x} y={player.y-22} textAnchor="middle" fill="#f7cf87" stroke="#111719" strokeWidth="3" paintOrder="stroke" fontSize="9">Concealed by cover</text>}
      {interaction && fixturePoint && !isometric && <rect pointerEvents="none" x={fixturePoint.x-15} y={fixturePoint.y-15} width="30" height="30" rx="3" fill="#9bf4cf" fillOpacity=".12" stroke="#9bf4cf" strokeWidth="2"/>}
      {children}
      </g>
      {isometric && <IsometricPieces level={level} state={state} playerFacing={playerFacing} investigations={investigations} interactionId={interaction?.id}/>}
    </svg>
    {interaction && promptPoint && <InteractionPrompt svg={camera} point={{x:promptPoint.x,y:promptPoint.y-(isometric?30:16)}} label={interaction.label}/>}
    </>
  );
}

