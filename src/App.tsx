import type { ReactNode } from 'react';
import type { Mission } from './campaign/missions.ts';
import { challengeComplete } from './campaign/progress.ts';
import type { RunSummary } from './campaign/progress.ts';
import { AI } from './game/config.ts';
import { PERSONALITIES } from './game/personality.ts';
import type { PersonalityId } from './game/personality.ts';
import { SneakControl } from './game/sneakControl.ts';
import type { SneakMode } from './game/sneakControl.ts';
import { audibleTiles, STEP_RIPPLE_TICKS } from './game/stepRipple.ts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Game } from './game/game.ts';
import type { GuardSnapshot } from './game/guardAgent.ts';
import type { Level } from './game/level.ts';
import type { GameInput } from './game/game.ts';
import type { Snapshot } from './game/game.ts';
import { createGuardController } from './game/guardMachine.ts';
import { topCells } from './game/belief.ts';
import { PERSONALITY_LEVEL as LEVEL, RULES } from './game/level.ts';
import type { Cell, Vector } from './game/grid.ts';

const keys: Record<string, Vector> = {
  w: { x: 0, y: -1 }, arrowup: { x: 0, y: -1 },
  d: { x: 1, y: 0 }, arrowright: { x: 1, y: 0 },
  s: { x: 0, y: 1 }, arrowdown: { x: 0, y: 1 },
  a: { x: -1, y: 0 }, arrowleft: { x: -1, y: 0 },
};
const makeGame = (level: Level, seed: number, personalities: Record<string,PersonalityId>) => new Game(level.guards!.map(() => createGuardController()), {...level,guards:level.guards!.map(guard => ({...guard,personality:personalities[guard.id]}))}, seed);
const tile = 32;
const centerFor = (grid: Level['grid']) => (cell: Cell) => { const { x, y } = grid.point(cell); return { x: (x + 0.5) * tile, y: (y + 0.5) * tile }; };
const coordFor = (grid: Level['grid']) => (cell: Cell) => { const { x, y } = grid.point(cell); return `${x}, ${y}`; };
const percent = (value: number) => `${(value * 100).toFixed(2)}%`;
const modeDescriptions = {
  panic: 'Theft discovered. Frantically sweeping likely escape locations.',
  patrol: 'Following a routine. Calm guards move slowly between their look-around stops; suspicion restores normal speed.',
  investigate: 'Moving toward a likely source of sound.',
  search: 'Checking likely locations; confirmed intrusions trigger room-by-room sweeps.',
  chase: 'Direct visual contact at the last observation.',
} as const;

function GuardMarker({ state, selected, grid }: { state: GuardSnapshot; selected: boolean; grid: Level['grid'] }) {
  const center = centerFor(grid);
  const guard = center(state.guard);
  const rotation = Math.atan2(state.facing.y, state.facing.x) * 180 / Math.PI;
  const uncertainReaction = state.reaction?.kind === 'sound' || state.reaction?.kind === 'glimpse' || state.reaction?.kind === 'environment';
  const reactionLabel = state.reaction?.kind === 'environment' ? 'Guard discovered an environmental clue' : state.reaction?.kind === 'glimpse' ? 'Guard glimpsed movement' : state.reaction?.kind === 'sound' ? 'Guard heard a sound' : state.reaction?.kind === 'sight' ? 'Guard spotted you' : 'Guard discovered the theft';
  return <g aria-label={state.name}>
    {selected && <circle cx={guard.x} cy={guard.y} r="17" fill="none" stroke="#ffe0a0" strokeWidth="1" />}
        <g transform={`translate(${guard.x} ${guard.y}) rotate(${rotation})`}>
          <circle r="15" fill="#ed7977" fillOpacity=".12" /><path d="M 12 0 L -9 -10 L -9 10 Z" fill="#ed7977" stroke="#ffd0cc" strokeWidth="1.3" />
        </g>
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

export function Board({ level = LEVEL, state, aiming, heatmap, showVision, overlays, onThrow, children, label }: { children?: ReactNode; label?: string; level?: Level; state: Snapshot; aiming: boolean; heatmap: boolean; showVision: boolean; overlays: Record<string, boolean>; onThrow: (cell: Cell) => void }) {
  const { grid } = level;
  const center = centerFor(grid), coord = coordFor(grid);
  const player = center(state.player);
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
    <svg className="board" viewBox={`0 0 ${grid.width * tile} ${grid.height * tile}`} aria-label={label ?? "Stealth level. Green circle is player, red triangle is guard. Press Q to aim, then click a highlighted tile to throw a decoy."}>
      <defs>
        <pattern id="floor" width={tile} height={tile} patternUnits="userSpaceOnUse">
          <rect width={tile} height={tile} fill="#172126" />
          <path d={`M ${tile} 0 H 0 V ${tile}`} fill="none" stroke="#27343a" strokeWidth="0.8" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#floor)" />
      {grid.walkable.map(cell => {
        const { x, y } = grid.point(cell);
        const relative = Math.max(0, (state.belief[cell] - baseline) / Math.max(maximum - baseline, 1e-10));
        return <rect key={cell} className={`floor-tile${(aiming && state.throwTargets.includes(cell)) ? ' throw-target' : ''}`} x={x * tile + 1} y={y * tile + 1} width={tile - 2} height={tile - 2}
          fill="#f59d52" fillOpacity={heatmap ? 0.65 * Math.pow(relative, 0.85) : 0}
          stroke={(aiming && state.throwTargets.includes(cell)) ? "#52e0aa" : "none"} strokeOpacity=".4" onClick={() => onThrow(cell)}><title>{(aiming && state.throwTargets.includes(cell)) ? "Click to throw a distraction here (uses 1 decoy)" : (aiming ? "Cannot throw here" : "Press Q to aim a distraction")} · Tile ({x}, {y}) · Belief {percent(state.belief[cell])}</title></rect>;
      })}
      {showVision && <g pointerEvents="none">{state.guards.flatMap(agent => Array.from(agent.visible).map(cell => {
        const { x, y } = grid.point(cell);
        return <rect key={`${agent.id}-${cell}`} x={x * tile + 1} y={y * tile + 1} width={tile - 2} height={tile - 2} fill={agent.intrusionConfirmed ? "#b51927" : "#e86665"} fillOpacity={agent.intrusionConfirmed ? .5 : .14} stroke="#ed7977" strokeOpacity=".3" strokeWidth=".6" />;
      }))}</g>}
      {showVision && state.guards.map(agent => {
        const detection = agent.detection;
        const origin = center(detection.origin);
        if (agent.intrusionConfirmed || !detection.radius) return null;
        return <g key={agent.id} pointerEvents="none">
          <defs><clipPath id={`detect-${agent.id}`}>{detection.visible.map(cell => { const p = grid.point(cell); return <rect key={cell} x={p.x * tile} y={p.y * tile} width={tile} height={tile} />; })}</clipPath></defs>
          <circle cx={origin.x} cy={origin.y} r={detection.radius * tile} clipPath={`url(#detect-${agent.id})`} fill="#b51927" fillOpacity=".4" stroke="#ff5262" strokeWidth="1.5" />
        </g>;
      })}
      <g pointerEvents="none">{[...state.darkCells].map(cell => { const p=grid.point(cell); return <rect key={cell} x={p.x*tile} y={p.y*tile} width={tile} height={tile} fill="#03070d" fillOpacity=".55" />; })}</g>
      {Array.from(grid.walls).map(cell => { const { x, y } = grid.point(cell); return <rect key={cell} x={x * tile} y={y * tile} width={tile} height={tile} fill="#35454b" stroke="#44565b" strokeWidth=".7" />; })}
      <g pointerEvents="none">{state.fixtures.map(f => {
        const p=center(f.position), origin=center(f.cell);
        return <g key={f.id} role="img" aria-label={`${f.name}: ${f.kind === 'door' ? (f.changed ? 'open' : 'closed') : f.kind === 'light' ? (f.changed ? 'off' : 'on') : (f.changed ? 'moved' : 'in place')}`}>
          <title>{f.name} · {f.kind === 'door' ? (f.changed ? 'Open doorway' : 'Closed: blocks sight and movement') : f.changed ? 'Changed: guards can discover this clue' : 'Undisturbed'} · Stand nearby and press E</title>
          {f.kind === 'door' ? <>
            <rect x={p.x-13} y={p.y-13} width="26" height="26" fill="none" stroke="#d5ae7b" strokeWidth="2" strokeDasharray={f.changed ? '3 3' : undefined} />
            {!f.changed && <><rect x={p.x-12} y={p.y-12} width="24" height="24" fill="#79583a" stroke="#eccb98" /><circle cx={p.x+6} cy={p.y} r="2" fill="#f9d48c" /></>}
            {f.changed && <path d={`M ${p.x-12} ${p.y-12} l -6 -6 v 24 l 6 6`} fill="#79583a" stroke="#d5ae7b" />}
          </> : f.kind === 'light' ? <><circle cx={p.x} cy={p.y} r="7" fill={f.changed ? '#172126' : '#f9d48c'} stroke="#f9d48c" strokeWidth="1.5" /><path d={`M ${p.x-4} ${p.y+10} h 8`} stroke="#f9d48c" strokeWidth="2" />{f.changed && <path d={`M ${p.x-6} ${p.y+6} l 12 -12`} stroke="#a7bac8" strokeWidth="2" />}</> : <>
            {f.changed && <rect x={origin.x-8} y={origin.y-6} width="16" height="12" fill="none" stroke="#d5ae7b" strokeDasharray="3 2" />}
            <rect x={p.x-8} y={p.y-6} width="16" height="12" rx="2" fill="#745434" stroke="#d5ae7b" strokeWidth="1.5" /><path d={`M ${p.x-3} ${p.y-7} v -3 h 6 v 3`} fill="none" stroke="#d5ae7b" />
          </>}
        </g>;
      })}</g>
      <g pointerEvents="none">
        {overlays.patrol && <polyline points={state.patrol.map(c => { const p = center(c); return `${p.x},${p.y}`; }).join(' ')} fill="none" stroke="#93a9ba" strokeDasharray="2 5" />}
        {overlays.path && <polyline points={state.path.map(c => { const p = center(c); return `${p.x},${p.y}`; }).join(' ')} fill="none" stroke="#ffbd7a" strokeDasharray="5 4" />}
        {overlays.lastSeen && state.lastConfirmed !== null && <circle cx={center(state.lastConfirmed).x} cy={center(state.lastConfirmed).y} r="13" fill="none" stroke="#52e0aa" strokeDasharray="4 3" />}
        <rect x={exit.x - 12} y={exit.y - 12} width="24" height="24" rx="3" fill={state.hasObjective ? '#52e0aa' : '#78949b'} fillOpacity=".17" stroke={state.hasObjective ? '#52e0aa' : '#78949b'} strokeWidth="2" strokeDasharray="4 2" />
        <path d={`M ${exit.x - 5} ${exit.y} h 10 m-4 -4 l4 4 -4 4`} fill="none" stroke={state.hasObjective ? '#52e0aa' : '#78949b'} strokeWidth="2" />
        {!state.hasObjective && <g transform={`translate(${goal.x} ${goal.y})`}><rect x="-10" y="-10" width="20" height="20" rx="2" fill="#79b9f7" transform="rotate(45)" /><rect x="-5" y="-5" width="10" height="10" fill="#25394b" /></g>}
        {overlays.destination && !(overlays.investigationGhosts && state.mode === 'investigate') && <g opacity=".75"><circle cx={target.x} cy={target.y} r="10" stroke="#ffbd7a" strokeDasharray="3 3" strokeWidth="1.5" fill="none" /><path d={`M ${target.x - 4} ${target.y} h 8 M ${target.x} ${target.y - 4} v 8`} stroke="#ffbd7a" strokeWidth="1.3" /></g>}
        {overlays.sounds && [...state.steps.map(step => ({...step,id:`step-${step.tick}`})), ...state.decoyRipples.map(ripple=>({...ripple,silent:false,id:ripple.id}))].map(step => {
          const origin = center(step.cell);
          const progress = (state.tick - step.tick + 1) / STEP_RIPPLE_TICKS;
          const radius = step.silent ? 8 + progress * 6 : progress * step.range * tile;
          const clipId = `sound-reach-${step.id}`;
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
            {!device.spent && <text x={point.x} y={point.y-10} textAnchor="middle" fill="#f9d48c" stroke="#111719" strokeWidth="3" paintOrder="stroke" fontSize="11">{remaining}</text>}
          </g>;
        })}
        {[...investigations].map(([cell, ids]) => {
          const point = center(cell), label = `${ids.join('/')} investigating`;
          const labelX = Math.max(62, Math.min(grid.width * tile - 62, point.x));
          const labelY = point.y < 30 ? point.y + 25 : point.y - 20;
          return <g key={cell} className="investigation-ghost" role="img" aria-label={`${label} at tile (${coord(cell)})`}>
            <title>{label}: intended destination, not a confirmed player location.</title>
            <circle cx={point.x} cy={point.y} r="14" fill="#b9b3f5" fillOpacity=".08" />
            <circle cx={point.x} cy={point.y} r="9" fill="#b9b3f5" fillOpacity=".22" stroke="#d4cffc" strokeOpacity=".8" strokeWidth="1.5" strokeDasharray="3 2" />
            <circle cx={point.x} cy={point.y} r="2.5" fill="#d4cffc" fillOpacity=".55" />
            <text x={labelX} y={labelY} textAnchor="middle" fill="#d4cffc" stroke="#111719" strokeWidth="3" paintOrder="stroke" fontSize="10" fontWeight="600">{label}</text>
          </g>;
        })}
        <circle cx={player.x} cy={player.y} r="14" fill="#52e0aa" fillOpacity=".1" />
        <circle cx={player.x} cy={player.y} r="9" fill="#52e0aa" stroke="#d1fff1" strokeWidth="1.5" />
        <circle cx={player.x} cy={player.y} r="2.5" fill="#173e34" />
        {state.guards.map(agent => <GuardMarker grid={grid} key={agent.id} state={agent} selected={agent.id === state.id} />)}
      </g>
      {children}
    </svg>
  );
}

export function App({ level = LEVEL, seed = AI.seed, onStart, onInput, onTick, mission, summary, onNextMission, onMissions, onReview }: {
  level?: Level; seed?: number; onStart?: (level:Level,seed:number)=>void; onInput?: (input:GameInput)=>void;
  onTick?: (snapshot:Snapshot,input:GameInput)=>void; mission?:Mission; summary?:RunSummary|null;
  onNextMission?:()=>void; onMissions?:()=>void; onReview?:()=>void;
}) {
  const { grid } = level;
  const coord = coordFor(grid);
  const [game, setGame] = useState<Game | null>(null);
  const [snapshot, setState] = useState<Snapshot | null>(null);
  const [selectedGuard, setSelectedGuard] = useState('A');
  const selected = snapshot?.guards.find(guard => guard.id === selectedGuard) ?? snapshot?.guards[0];
  const state = snapshot && selected ? { ...snapshot, ...selected, log: snapshot.log.filter(entry => !entry.guardId || entry.guardId === selected.id) } : null;
  const [personalities, setPersonalities] = useState(() => Object.fromEntries(level.guards!.map(g=>[g.id,g.personality ?? 'balanced'])) as Record<string,PersonalityId>);
  const [generation, setGeneration] = useState(0);
  const [overlays, setOverlays] = useState<Record<string, boolean>>({ patrol: false, path: false, destination: true, investigationGhosts: true, lastSeen: true, sounds: true });
  const [paused, setPaused] = useState(false);
  const [heatmap, setHeatmap] = useState(false);
  const [showVision, setShowVision] = useState(true);
  const [deceptionEnabled, setDeceptionEnabled] = useState(true);
  const [decoyDelay, setDecoyDelay] = useState(0);
  const [playerPrediction, setPlayerPrediction] = useState(true);
  const [radioEnabled, setRadioEnabled] = useState(true);
  const [gradualDetection, setGradualDetection] = useState(true);
  const sneakControl = useRef(new SneakControl());
  const [sneakMode, setSneakMode] = useState<SneakMode>('toggle');
  const [sneaking, setSneaking] = useState(false);
  const [soundThroughWalls, setSoundThroughWalls] = useState(true);
  const [soundRanges, setSoundRanges] = useState({footstepRange: RULES.footstepRange as number, sneakRange: RULES.sneakRange as number, decoyRange: RULES.decoyRange as number});
  const [aiming, setAiming] = useState(false);
  const [message, setMessage] = useState('Press Q to aim a distraction. Lure the guard away, then sneak past.');
  const pressed = useRef(new Set<string>());
  const pendingDecoy = useRef<Cell | undefined>(undefined);
  const pendingInteraction = useRef<string | undefined>(undefined);
  const queueInteraction = useCallback((id: string) => {
    if (pendingInteraction.current !== undefined) return;
    pendingInteraction.current = id; setMessage('Interaction queued for the next step.');
  }, []);
  const manualStep = useCallback(() => {
    if (!game) return;
    const move = Array.from(pressed.current).reverse().map(key => keys[key]).find(Boolean);
    const decoy = pendingDecoy.current;
    const interact = pendingInteraction.current; pendingInteraction.current = undefined;
    pendingDecoy.current = undefined;
    const input: GameInput = { deceptionEnabled, decoyDelay, playerPrediction, soundThroughWalls, ...soundRanges, ...(move ? {move} : {}), sneak: sneakControl.current.active, audibleSneaking: true, gradualDetection, radioEnabled, ...(decoy !== undefined ? {decoy} : {}), ...(interact ? {interact} : {}) };
    const active = game.snapshot().status === 'playing';
    if (active) onInput?.(input);
    const next = game.step(input);
    setState(next);
    if (active) onTick?.(next,input);
  }, [game, gradualDetection, radioEnabled, soundThroughWalls, soundRanges, playerPrediction, deceptionEnabled, decoyDelay, onInput, onTick]);
  const restart = useCallback(() => {
    setGeneration(value => value + 1);
    pressed.current.clear();
    pendingInteraction.current = undefined;
    sneakControl.current.reset(); setSneaking(false);
    pendingDecoy.current = undefined;
    setPaused(false);
    setAiming(false);
    setMessage('Press Q to aim a distraction. Lure the guard away, then sneak past.');
  }, []);
  useEffect(() => {
    const next = makeGame(level, seed, personalities);
    onStart?.(next.level, seed);
    setGame(next); setState(next.snapshot());
    return () => next.dispose();
  }, [generation, personalities, level, seed, onStart]);
  useEffect(() => {
    if (paused || state?.status !== 'playing') return;
    const timer = window.setInterval(manualStep, RULES.tickMs / (aiming ? RULES.aimTimeScale : 1));
    return () => window.clearInterval(timer);
  }, [manualStep, paused, aiming, state?.status]);
  useEffect(() => {
    function down(event: KeyboardEvent) {
      const key = event.key.toLowerCase();
      if (event.target instanceof HTMLElement && event.target.closest('input, select, textarea, [contenteditable="true"]')) return;
      if (key === 'shift') {
        if (event.metaKey || event.ctrlKey || event.altKey || state?.status !== 'playing' ||
          (event.target instanceof HTMLElement && event.target.closest('input, select, textarea, [contenteditable="true"]'))) return;
        event.preventDefault();
        sneakControl.current.down(event.code || 'Shift', event.repeat);
        setSneaking(sneakControl.current.active);
        return;
      }
      if (keys[key]) { event.preventDefault(); pressed.current.add(key); }
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (key === 'p') setPaused(value => !value);
      if (key === 'n' && paused) manualStep();
      if (key === 'r') restart();
      if (key === 'e' && state?.status === 'playing') {
        if (state.interactions[0]) queueInteraction(state.interactions[0].id);
        else setMessage('Stand on or beside a lamp, supply case, or door to interact.');
      }
      if (key === 'escape') setAiming(false);
      if (key === 'q' && state?.status === 'playing' && state.decoys > 0 && pendingDecoy.current === undefined) setAiming(value => !value);
    }
    function up(event: KeyboardEvent) {
      pressed.current.delete(event.key.toLowerCase());
      if (event.key.toLowerCase() === 'shift') {
        sneakControl.current.up(event.code || 'Shift');
        setSneaking(sneakControl.current.active);
      }
    }
    function blur() { pressed.current.clear(); sneakControl.current.blur(); setSneaking(sneakControl.current.active); setPaused(true); setAiming(false); }
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, [paused, manualStep, restart, state?.status, state?.decoys, state?.interactions, queueInteraction]);
  const throwDecoy = (cell: Cell) => {
    if (!aiming) return;
    if (pendingDecoy.current !== undefined) { setMessage('A throw is already queued for the next tick.'); return; }
    if (!game) return;
    const error = game.canThrow(cell);
    if (error) { setMessage(error); return; }
    pendingDecoy.current = cell;
    setAiming(false);
    setMessage(paused ? `Decoy queued at (${coord(cell)}). Advance one tick.` : `Decoy queued at (${coord(cell)}).`);
  };
  if (!state) return <main className="shell">Loading simulation…</main>;
  const top = topCells(grid, state.belief);
  const probability = state.belief.reduce((sum, p) => sum + p, 0);
  const ended = state.status !== 'playing';
  return (
    <main className="shell">
      <header className="hero">
        <div><div className="eyebrow"><span className="signal" /> STEALTH / PROBABILITY LAB <span className="version">1.0</span></div><h1>{mission?.title ?? 'False Belief'}<span>.</span></h1><p>Manipulate what the guard believes, not what it knows.</p></div>
        <div className="header-actions"><button onClick={() => setPaused(v => !v)} disabled={ended}>{paused ? 'Resume' : 'Pause'} <kbd>P</kbd></button><button onClick={manualStep} disabled={!paused || ended}>Step <kbd>N</kbd></button><button onClick={restart}>Restart <kbd>R</kbd></button></div>
      </header>
      {mission && <details className="in-game-briefing"><summary>Mission briefing · {mission.focus}</summary><p>{mission.briefing}</p><p>{mission.hint}</p><p>Optional challenge: {mission.challengeLabel}.</p></details>}
      <div className="layout">
        <section className="game-panel">
          <div className="panel-bar"><div className="mission"><span className="label">MISSION</span><strong>{state.hasObjective ? '02 · Return to extraction' : '01 · Retrieve the data'}</strong></div><div className="inventory"><span className="label">DECOYS</span><div className="decoys">{Array.from({ length: RULES.initialDecoys }, (_, i) => <span key={i} className={i < state.decoys ? 'available' : ''} />)} <strong>{state.decoys}</strong></div></div></div>
          <div className="board-wrap"><Board level={level} state={state} aiming={aiming && !ended && state.decoys > 0} heatmap={heatmap} showVision={showVision} overlays={overlays} onThrow={throwDecoy} />
            {ended && <div className="end-overlay"><div className={`end-dialog ${state.status}`}><span className="eyebrow">MISSION {state.status === 'won' ? 'COMPLETE' : 'FAILED'}</span><h2>{state.status === 'won' ? 'Extraction successful.' : 'You were caught.'}</h2><p>{state.status === 'won' ? 'The data is secure. You made it back to extraction.' : 'Break line of sight, sneak, or send the guard after a decoy.'}</p>{mission && summary && <div className="mission-debrief"><p>{summary.ticks} ticks · {summary.sneakSteps} quiet steps · {summary.decoysUsed} distractions used</p><p>{summary.confirmed ? 'An intruder was confirmed.' : 'No guard confirmed an intruder.'}</p>{state.status === 'won' && <p>{challengeComplete(mission,summary) ? 'Optional challenge earned.' : 'Mission complete. Optional challenge remains available.'}</p>}</div>}<div className="debrief-actions">{state.status==='won'&&onNextMission&&<button className="primary" onClick={onNextMission}>Next mission</button>}<button onClick={restart}>{state.status==='won'?'Play again':'Try again'} <kbd>R</kbd></button>{onMissions&&<button onClick={onMissions}>Mission select</button>}{onReview&&<button onClick={onReview}>Review this run</button>}</div></div></div>}
          </div>
          <div className="throw-guide"><button aria-pressed={aiming && !ended} disabled={ended || state.decoys === 0} onClick={() => { if (pendingDecoy.current === undefined) setAiming(value => !value); }}>{aiming && !ended ? 'Cancel aim' : 'Aim distraction'} <kbd>Q</kbd></button><span>{aiming && !ended ? (paused ? 'PAUSED · Click a green outlined tile to queue a throw. Esc cancels.' : `AIMING · ${RULES.aimTimeScale * 100}% speed. Click a green outlined tile to throw. Esc cancels.`) : `Aim to slow time and choose a landing tile. ${decoyDelay ? `Next throw sounds after ${decoyDelay} ticks.` : 'Next throw sounds immediately.'}`}</span></div>
          <div className="throw-guide" aria-label="Nearby environmental interactions">
            <span><kbd>E</kbd> Interact · {state.interactions.length ? 'Nearby:' : 'Stand beside a lamp, supply case, or door.'}</span>
            {state.interactions.map((item,i) => <button key={item.id} disabled={ended} onClick={() => queueInteraction(item.id)}>{item.label}{i === 0 && <> <kbd>E</kbd></>}</button>)}
          </div>
          <div className="legend">{aiming && !ended && <span><i className="throw-symbol" /> Can throw here</span>}<span><i className="player-symbol" /> You</span><span><i className="guard-symbol" /> Guard</span><span><i className="goal-symbol" /> Data</span><span><i className="exit-symbol" /> Exit</span><span><i className="vision-symbol" /> Vision · red wave = identifying · solid dark red = confirmed</span><span>Brown squares: doors · E to open / close</span><span>Gold ripple: footsteps · faint dashed ripple: silent step</span><span>Guard: ? heard / clue · ! spotted · !! theft discovered</span><span><i className="target-symbol" /> Guard target</span><span><i className="ghost-symbol" /> Ghost: investigation destination</span></div>
          <div className="controls"><div><span className="label">MOVE</span><span><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> or arrows</span></div><div><span className="label">SNEAK</span><span>{sneakMode === 'toggle' ? 'Tap' : 'Hold'} <kbd>Shift</kbd> · half speed · {soundRanges.sneakRange > 0 ? `${soundRanges.sneakRange}-tile sound` : 'silent'}</span></div><div><span className="label">DISTRACT</span><span><kbd>Q</kbd> to aim, then click · {RULES.throwRange} tile range</span></div></div>
          <div className="message" role="status"><strong>{(ended ? state.sneaking : sneaking) ? (soundRanges.sneakRange > 0 ? `SNEAKING · Footsteps carry ${soundRanges.sneakRange} tiles` : "SNEAKING · Silent footsteps") : `WALKING · Footsteps carry ${soundRanges.footstepRange} tiles`}</strong> · {paused && !ended ? 'PAUSED · Hold a direction and press N to advance. ' : aiming && !ended ? `AIMING · ${RULES.aimTimeScale * 100}% speed. Click to throw or Esc to cancel. ` : ''}{message}</div>
        </section>
        <aside className="debug-panel" aria-label="Bayesian guard debug information">
          <div className="section-title"><h2>Guard {state.id} intelligence</h2><span className="live-dot">{ended ? 'ENDED' : paused ? 'PAUSED' : aiming ? `AIMING · ${RULES.aimTimeScale * 100}%` : 'LIVE'}</span></div>
          <div className="debug-section"><label className="label" htmlFor="guard-select">INSPECT GUARD</label>
            <select id="guard-select" value={selectedGuard} onChange={event => setSelectedGuard(event.target.value)}>
              {state.guards.map(guard => <option key={guard.id} value={guard.id}>{guard.name} · {guard.mode}</option>)}
            </select>
            <p>Heatmap, route, target, search details and log describe this guard. Vision shows both guards. Each guard keeps its own beliefs; enabled radios share delayed reports.</p>
            <label className="label" htmlFor="personality-select">PERSONALITY</label>
            <select id="personality-select" value={personalities[state.id]} onChange={event => {
              setPersonalities(previous => ({...previous,[state.id]:event.target.value as PersonalityId})); restart();
            }}>
              {Object.values(PERSONALITIES).map(profile => <option key={profile.id} value={profile.id}>{profile.name}</option>)}
            </select>
            <p>Changing a personality restarts the mission. Choices are kept on restart.</p>
            <p>{state.personality.description}</p>
            <p><strong>Belief assumptions:</strong> starting suspicion {Math.round(state.personality.beliefs.initialPresence * 100)}%; assumed missed sight {Math.round(state.personality.beliefs.missedDetection * 100)}%; repeat outage explanation: {state.personality.beliefs.outageExplanation}.</p>
            <p><strong>Action policy:</strong> investigate at {Math.round(state.personality.policy.investigateThreshold * 100)}% suspicion; radio at {Math.round(state.personality.policy.radioThreshold * 100)}%; patrol stops {state.personality.policy.patrolPauseTicks} ticks. Confirmed intruders always trigger pursuit.</p>
            <div className="label">ENVIRONMENT</div>
            <p>Press E beside lamps, supply cases, or doors. Dark tiles conceal you beyond two tiles. Guards inspect and restore disabled lamps; repeated noticed outages raise suspicion. Closed doors block sight and movement. Guards stop to open them and close behind themselves until an intruder is confirmed. Supply cases do not block movement.</p>
            <p>Noticed outages: {state.noticedOutages.length ? state.noticedOutages.map(o => `${o.name}: ${o.count}`).join(' · ') : 'None'}</p>
            <p>Changed lights/cases: {state.fixtures.filter(f => f.kind !== 'door' && f.changed).length} · Open doors: {state.fixtures.filter(f => f.kind === 'door' && f.changed).length}</p>
            <label className="sound-range"><span>Next distraction delay: {decoyDelay === 0 ? 'Immediate' : `${decoyDelay} ticks`}</span><input aria-label="Distraction delay" type="range" min="0" max="12" step="1" value={decoyDelay} onChange={event=>setDecoyDelay(Number(event.target.value))} /></label>
            <p>Throw a timed distraction, then leave before it sounds. Gold squares count down; grey squares are spent devices. Guards can recognise spent devices within two visible tiles. Timers use simulation ticks and stop while paused.</p>
            <div className="label">GAMEPLAY EXPERIMENT</div>
            <label className="toggle vision"><input type="checkbox" checked={radioEnabled} onChange={e => setRadioEnabled(e.target.checked)} /> Guard radio communication</label>
            <p>This guard calls “Possible intruder” at {Math.round(state.personality.policy.radioThreshold * 100)}% suspicion, then calls again on confirmation. Ordinary noises stay local. Calls stop the sender and receiver for {AI.radioPauseTicks} ticks (about {(AI.radioPauseTicks * RULES.tickMs / 1000).toFixed(1)} seconds at normal speed). Reports arrive after {AI.radioDelayTicks} ticks. Trusted sightings alert teammates, but only direct sight starts a chase. Turning radio off clears queued messages and room claims on the next tick; learned information remains.</p>
            <p aria-live="polite">{state.radioMessage}{state.radioTick !== null ? ` · received tick ${state.radioTick}` : ''}</p>
            <p>Reports in transit: {state.radioPending} · Default trust {Math.round(state.personality.beliefs.radioTrust * 100)}% × report reliability 90%</p>
            <p>Teammate search claims: {state.radioClaims.length ? state.radioClaims.map(c => `${c.sourceId}: ${c.area}`).join(' · ') : 'None'}</p>
            <label className="toggle vision"><input type="checkbox" checked={gradualDetection} onChange={e => setGradualDetection(e.target.checked)} /> Gradual visual detection</label>
            <p>{gradualDetection ? 'Dark red wave: identification progress. Break sight before it reaches you. A glimpse raises suspicion; personality determines whether to investigate. Confirmed guards keep dark red vision and identify you instantly on sight.' : 'Instant visual identification.'} Changing this applies next tick and resets unconfirmed detection waves; confirmed guards stay alert.</p>
            <label className="label" htmlFor="sneak-mode">SNEAK CONTROL</label>
            <select id="sneak-mode" value={sneakMode} onChange={event => {
              const mode = event.target.value as SneakMode;
              sneakControl.current.setMode(mode); setSneakMode(mode); setSneaking(false);
            }}>
              <option value="toggle">Toggle — tap Shift on / off</option>
              <option value="hold">Hold — sneak while Shift is held</option>
            </select>
            <p>{sneakMode === 'toggle' ? 'Tap Shift to start sneaking; tap again to walk.' : 'Hold Shift to sneak; release it to walk.'} Switching modes or restarting returns you to walking. Your control choice is kept on restart.</p>
            <label className="toggle vision"><input type="checkbox" checked={soundThroughWalls} onChange={e => setSoundThroughWalls(e.target.checked)} /> Sound passes through walls</label>
            <p>{soundThroughWalls ? 'Sound expands in a circle through walls and doors.' : 'Sound follows floor paths around walls, so nearby rooms can be harder to hear.'} Applies to footsteps and distractions. Changes apply to new sounds and are kept on restart.</p>
            {([['footstepRange','Walking sound'],['sneakRange','Sneaking sound'],['decoyRange','Distraction sound']] as const).map(([key,label]) => <label className="sound-range" key={key}>
              <span>{label}: {key === 'sneakRange' && soundRanges[key] === 0 ? 'Silent (0 tiles)' : `${soundRanges[key]} tiles`}</span>
              <input aria-label={`${label} distance`} type="range" min={key === 'sneakRange' ? 0 : 1} max="15" step="1" value={soundRanges[key]} onChange={event => setSoundRanges(previous => ({...previous,[key]:Number(event.target.value)}))} />
            </label>)}
            <p>{soundRanges.sneakRange > 0 ? `Sneaking makes quiet footsteps within ${soundRanges.sneakRange} tiles.` : 'Sneaking is silent. Its small dashed ripple is visual feedback only.'} Set sneaking sound to 0 for silence. Applies to your next step; kept on restart.</p>
          </div>
          <div className="debug-section"><div className="label">BEHAVIOUR / XSTATE</div><div className={`mode ${state.mode}`}><span />{state.mode}</div><p>{state.activity}</p><p>{modeDescriptions[state.mode]}</p><div className="state-flow">{(['patrol', 'investigate', 'search', 'chase', 'panic'] as const).map(mode => <span key={mode} className={mode === state.mode ? 'active' : ''}>{mode}</span>)}</div></div>
          <div className="debug-section">
            <div className="label">CONFLICTING EVIDENCE</div>
            <label className="toggle vision"><input type="checkbox" checked={deceptionEnabled} onChange={event=>setDeceptionEnabled(event.target.checked)} /> Compare clues and recognise diversions</label>
            <p>{state.deception.enabled ? state.deception.explanation : 'Original sound interpretation active.'}</p>
            {state.deception.enabled && <>
              <p>Discovered devices: {state.deception.discoveredDecoys} · Clang influence: {Math.round(state.deception.clangCredibility*100)}%</p>
              <div className="events" aria-label="Sound evidence history">{state.deception.leads.length ? state.deception.leads.map(lead=><p key={lead.id}>Tick {lead.tick} · ({coord(lead.cell)}) · {lead.status.replaceAll('-',' ')}</p>) : <p>No recent clangs heard.</p>}</div>
            </>}
            <p>Nearby disturbed objects can support a noise. Empty checks weaken repeated false leads. Finding a device reduces trust in later clangs for a while; sight and footsteps retain their normal influence. Switching clears this guard memory next tick, not confirmed alerts. Settings stay on restart.</p>
          </div>
          <div className="debug-section">
            <div className="label">PLAYER BEHAVIOUR PREDICTION</div>
            <label className="toggle vision"><input type="checkbox" checked={playerPrediction} onChange={event => setPlayerPrediction(event.target.checked)} /> Predict player movement and intent</label>
            <p>Learn from consecutive confirmed sightings, then anticipate movement after losing sight. Turning this off restores uniform movement prediction. Switching clears learned patterns on the next tick; current location beliefs remain.</p>
            {state.prediction.enabled ? <>
              <div className="candidates">{([['roaming','Roaming / hiding'],['objective','Heading for data'],['escape','Heading for exit']] as const).map(([intent,label]) => <div key={intent}><span>{label}</span><span>{percent(state.prediction.intentions[intent])}</span><div className="mini-track"><div style={{width:`${state.prediction.intentions[intent]*100}%`}} /></div></div>)}</div>
              <p>Observed transitions: {state.prediction.observedTransitions} · Estimated chance of moving per tick: {Math.round(state.prediction.moveProbability*100)}%</p>
              <p>{state.prediction.heading ? `Recent direction: ${state.prediction.heading.x > 0 ? 'east' : state.prediction.heading.x < 0 ? 'west' : state.prediction.heading.y > 0 ? 'south' : 'north'} · confidence ${Math.round(state.prediction.headingConfidence*100)}%` : 'No recent observed direction'}</p>
              <p>{state.prediction.theftKnown ? 'Known theft raises the escape hypothesis.' : 'No known theft: intent comes from observed movement.'} These are estimates, not the player’s actual plan. Sounds change location beliefs but do not teach movement habits.</p>
            </> : <p>Uniform movement model active. No movement habits are being learned.</p>}
          </div>
          <div className="debug-section"><div className="section-title"><span className="label">BAYESIAN BELIEF MAP</span><label className="toggle"><input type="checkbox" checked={heatmap} onChange={e => setHeatmap(e.target.checked)} /> Heatmap</label></div><div className="gradient" /><div className="range-labels"><span>Less likely</span><span>Most likely</span></div><p>Relative intensity highlights tiles above the uniform prior. Belief is conditioned on an intruder being somewhere on the map.</p><div className="metrics"><div><span className="label">PEAK CELL</span><strong>{percent(top[0]?.probability ?? 0)}</strong></div><div><span className="label">TOTAL MASS</span><strong>{percent(probability)}</strong></div></div><div className="candidates">{top.map(({ cell, probability }, i) => <div key={cell}><span>{i + 1}. Tile ({coord(cell)})</span><span>{percent(probability)}</span><div className="mini-track"><div style={{ width: `${probability / (top[0]?.probability || 1) * 100}%` }} /></div></div>)}</div><label className="toggle vision"><input type="checkbox" checked={showVision} onChange={e => setShowVision(e.target.checked)} /> Show guard field of view</label></div>
          <div className="debug-section">
            {Object.entries({ patrol: 'Patrol route', path: 'Planned path', destination: 'Destination', investigationGhosts: 'Investigation ghosts', lastSeen: 'Last confirmed location', sounds: 'Sound events' }).map(([key, label]) => <label className="toggle vision" key={key}><input type="checkbox" checked={overlays[key]} onChange={e => setOverlays(old => ({ ...old, [key]: e.target.checked }))} />{label}</label>)}
            <p>{state.intrusionConfirmed ? "INTRUSION CONFIRMED · No return to patrol" : "No confirmed intrusion"}</p><p>Search area: {state.searchArea ?? "Following current evidence"}</p><p>{state.searchArea ? state.searchIntent : "Following current evidence"}</p>
            <p>Intruder suspicion: <strong>{percent(state.presence)}</strong></p><p>{state.theftKnown ? "THEFT CONFIRMED · Emergency search active" : "Theft not discovered"}</p>
            <p>Guard: ({coord(state.guard)}) · Target: ({coord(state.target)})</p>
            <p>Last confirmed: {state.lastConfirmed === null ? 'None' : coord(state.lastConfirmed)}</p>
            <p>Investigation ghosts show each guard’s intended destination, not your actual position. Shared destinations use a combined A/B label.</p><p>Decision: {state.reason}</p><p>Observation: {state.lastObservation}</p>
            <p>Entropy: {(-state.belief.reduce((sum, p) => sum + (p > 0 ? p * Math.log2(p) : 0), 0)).toFixed(2)} bits</p>
            <p>Log: green = player/world information; intel = guard observations.</p>
          </div>
          <div className="debug-section evidence"><div className="section-title"><span className="label">EVIDENCE LOG</span><span className="mono">TICK {state.tick}</span></div><div className="events" aria-label="Recent simulation events">{state.log.map((event, i) => <div className="event" key={`${event.tick}-${i}-${event.text}`}><span className={`event-dot ${event.kind}`} /><span className="event-tick">{String(event.tick).padStart(3, '0')}</span><span>{event.text}</span></div>)}</div></div>
        </aside>
      </div>
      <footer><span>DEVELOPMENT VIEW · seeded simulation · {RULES.tickMs} ms / tick</span><span>React · TypeScript · XState · Discrete Bayesian filter</span></footer>
    </main>
  );
}
