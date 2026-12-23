import { SneakControl } from './game/sneakControl.ts';
import type { SneakMode } from './game/sneakControl.ts';
import { audibleTiles, STEP_RIPPLE_TICKS } from './game/stepRipple.ts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Game } from './game/game.ts';
import type { GuardSnapshot } from './game/guardAgent.ts';
import type { Snapshot } from './game/game.ts';
import { createGuardController } from './game/guardMachine.ts';
import { topCells } from './game/belief.ts';
import { MULTI_GUARD_LEVEL as LEVEL, RULES } from './game/level.ts';
import type { Cell, Vector } from './game/grid.ts';

const keys: Record<string, Vector> = {
  w: { x: 0, y: -1 }, arrowup: { x: 0, y: -1 },
  d: { x: 1, y: 0 }, arrowright: { x: 1, y: 0 },
  s: { x: 0, y: 1 }, arrowdown: { x: 0, y: 1 },
  a: { x: -1, y: 0 }, arrowleft: { x: -1, y: 0 },
};
const makeGame = () => new Game(LEVEL.guards!.map(() => createGuardController()), LEVEL);
const tile = 32;
const { grid } = LEVEL;
const center = (cell: Cell) => { const { x, y } = grid.point(cell); return { x: (x + 0.5) * tile, y: (y + 0.5) * tile }; };
const coord = (cell: Cell) => { const { x, y } = grid.point(cell); return `${x}, ${y}`; };
const percent = (value: number) => `${(value * 100).toFixed(2)}%`;
const modeDescriptions = {
  panic: 'Theft discovered. Frantically sweeping likely escape locations.',
  patrol: 'Following a routine. No recent positive evidence.',
  investigate: 'Moving toward a likely source of sound.',
  search: 'Checking likely locations; confirmed intrusions trigger room-by-room sweeps.',
  chase: 'Direct visual contact at the last observation.',
} as const;

function GuardMarker({ state, selected }: { state: GuardSnapshot; selected: boolean }) {
  const guard = center(state.guard);
  const rotation = Math.atan2(state.facing.y, state.facing.x) * 180 / Math.PI;
  return <g aria-label={state.name}>
    {selected && <circle cx={guard.x} cy={guard.y} r="17" fill="none" stroke="#ffe0a0" strokeWidth="1" />}
        <g transform={`translate(${guard.x} ${guard.y}) rotate(${rotation})`}>
          <circle r="15" fill="#ed7977" fillOpacity=".12" /><path d="M 12 0 L -9 -10 L -9 10 Z" fill="#ed7977" stroke="#ffd0cc" strokeWidth="1.3" />
        </g>
    {state.looking && !state.reaction && !state.radioActivity && <text x={guard.x} y={guard.y - 23} textAnchor="middle" fill="#f9d48c" fontSize="11">Looking…</text>}
    {state.radioActivity && <g role="img" aria-label={state.radioActivity.kind === 'sending' ? 'Guard sending radio report' : state.radioActivity.kind === 'receiving' ? 'Guard receiving radio report' : 'Guard sending and receiving radio reports'}>
      <rect x={guard.x - 42} y={Math.max(2, guard.y - 64)} width="84" height="18" rx="4" fill="#111719" stroke="#79b9f7" />
      <text x={guard.x} y={Math.max(15, guard.y - 51)} textAnchor="middle" fill="#79b9f7" fontSize="10" fontWeight="700">{state.radioActivity.kind === 'sending' ? '↑ Sending…' : state.radioActivity.kind === 'receiving' ? '↓ Receiving…' : '↕ Radioing…'}</text>
    </g>}
    <text x={guard.x + 13} y={guard.y + 18} fill="#fff" fontSize="11" fontWeight="700">{state.id}</text>
        {state.reaction && <g transform={`translate(${guard.x} ${Math.max(16, guard.y - 29)})`} role="img"
          aria-label={(state.reaction.kind === 'sound' || state.reaction.kind === 'glimpse') ? (state.reaction.kind === 'glimpse' ? 'Guard glimpsed movement' : 'Guard heard a sound') : state.reaction.kind === 'sight' ? 'Guard spotted you' : 'Guard discovered the theft'}>
          <title>{(state.reaction.kind === 'sound' || state.reaction.kind === 'glimpse') ? (state.reaction.kind === 'glimpse' ? 'Unidentified movement' : 'Heard something') : state.reaction.kind === 'sight' ? 'Player spotted' : 'Data missing! Emergency search'}</title>
          <path d="M -12 -13 H 12 Q 16 -13 16 -9 V 8 Q 16 12 12 12 H 4 L 0 17 L -4 12 H -12 Q -16 12 -16 8 V -9 Q -16 -13 -12 -13 Z"
            fill="#111719" stroke={(state.reaction.kind === 'sound' || state.reaction.kind === 'glimpse') ? '#f9d48c' : '#ff765e'} strokeWidth="1.5" />
          <text textAnchor="middle" y="6" fontSize="20" fontWeight="800" fill={(state.reaction.kind === 'sound' || state.reaction.kind === 'glimpse') ? '#f9d48c' : '#ff765e'}>
            {(state.reaction.kind === 'sound' || state.reaction.kind === 'glimpse') ? '?' : state.reaction.kind === 'sight' ? '!' : '!!'}
          </text>
        </g>}
  </g>;
}

function Board({ state, aiming, heatmap, showVision, overlays, onThrow }: { state: Snapshot; aiming: boolean; heatmap: boolean; showVision: boolean; overlays: Record<string, boolean>; onThrow: (cell: Cell) => void }) {
  const player = center(state.player);
  const target = center(state.target), goal = center(LEVEL.objective), exit = center(LEVEL.exit);
  const maximum = Math.max(...state.belief, 1e-10);
  const baseline = 1 / grid.walkable.length;
  const noise = state.lastNoise && state.tick - state.lastNoise.tick < 7 ? center(state.lastNoise.cell) : null;
  return (
    <svg className="board" viewBox={`0 0 ${grid.width * tile} ${grid.height * tile}`} aria-label="Stealth level. Green circle is player, red triangle is guard. Press Q to aim, then click a highlighted tile to throw a decoy.">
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
      {Array.from(grid.walls).map(cell => { const { x, y } = grid.point(cell); return <rect key={cell} x={x * tile} y={y * tile} width={tile} height={tile} fill="#35454b" stroke="#44565b" strokeWidth=".7" />; })}
      <g pointerEvents="none">
        {overlays.patrol && <polyline points={state.patrol.map(c => { const p = center(c); return `${p.x},${p.y}`; }).join(' ')} fill="none" stroke="#93a9ba" strokeDasharray="2 5" />}
        {overlays.path && <polyline points={state.path.map(c => { const p = center(c); return `${p.x},${p.y}`; }).join(' ')} fill="none" stroke="#ffbd7a" strokeDasharray="5 4" />}
        {overlays.lastSeen && state.lastConfirmed !== null && <circle cx={center(state.lastConfirmed).x} cy={center(state.lastConfirmed).y} r="13" fill="none" stroke="#52e0aa" strokeDasharray="4 3" />}
        <rect x={exit.x - 12} y={exit.y - 12} width="24" height="24" rx="3" fill={state.hasObjective ? '#52e0aa' : '#78949b'} fillOpacity=".17" stroke={state.hasObjective ? '#52e0aa' : '#78949b'} strokeWidth="2" strokeDasharray="4 2" />
        <path d={`M ${exit.x - 5} ${exit.y} h 10 m-4 -4 l4 4 -4 4`} fill="none" stroke={state.hasObjective ? '#52e0aa' : '#78949b'} strokeWidth="2" />
        {!state.hasObjective && <g transform={`translate(${goal.x} ${goal.y})`}><rect x="-10" y="-10" width="20" height="20" rx="2" fill="#79b9f7" transform="rotate(45)" /><rect x="-5" y="-5" width="10" height="10" fill="#25394b" /></g>}
        {overlays.destination && <g opacity=".75"><circle cx={target.x} cy={target.y} r="10" stroke="#ffbd7a" strokeDasharray="3 3" strokeWidth="1.5" fill="none" /><path d={`M ${target.x - 4} ${target.y} h 8 M ${target.x} ${target.y - 4} v 8`} stroke="#ffbd7a" strokeWidth="1.3" /></g>}
        {overlays.sounds && state.steps.map(step => {
          const origin = center(step.cell);
          const progress = (state.tick - step.tick + 1) / STEP_RIPPLE_TICKS;
          const radius = step.silent ? 8 + progress * 6 : progress * step.range * tile;
          const clipId = `step-reach-${step.tick}`;
          return <g key={step.tick}>
            <defs><clipPath id={clipId}>{audibleTiles(grid, step.cell, step.range).map(cell => {
              const p = grid.point(cell);
              return <rect key={cell} x={p.x * tile} y={p.y * tile} width={tile} height={tile} />;
            })}</clipPath></defs>
            <circle cx={origin.x} cy={origin.y} r={radius} fill="none" stroke={step.silent ? '#b3d9cc' : '#f9d48c'}
              strokeWidth={step.silent ? 1 : 2} strokeOpacity={(step.silent ? .28 : .65) * (1 - progress * .8)}
              strokeDasharray={step.silent ? '2 3' : undefined} clipPath={`url(#${clipId})`} />
          </g>;
        })}
        {overlays.sounds && noise && <g><circle cx={noise.x} cy={noise.y} r={9 + (state.tick - state.lastNoise!.tick) * 5} fill="none" stroke="#f9d48c" strokeWidth="1.5" strokeOpacity=".65" /><circle cx={noise.x} cy={noise.y} r="4" fill="#f9d48c" /></g>}
        <circle cx={player.x} cy={player.y} r="14" fill="#52e0aa" fillOpacity=".1" />
        <circle cx={player.x} cy={player.y} r="9" fill="#52e0aa" stroke="#d1fff1" strokeWidth="1.5" />
        <circle cx={player.x} cy={player.y} r="2.5" fill="#173e34" />
        {state.guards.map(agent => <GuardMarker key={agent.id} state={agent} selected={agent.id === state.id} />)}
      </g>
    </svg>
  );
}

export function App() {
  const [game, setGame] = useState<Game | null>(null);
  const [snapshot, setState] = useState<Snapshot | null>(null);
  const [selectedGuard, setSelectedGuard] = useState('A');
  const selected = snapshot?.guards.find(guard => guard.id === selectedGuard) ?? snapshot?.guards[0];
  const state = snapshot && selected ? { ...snapshot, ...selected, log: snapshot.log.filter(entry => !entry.guardId || entry.guardId === selected.id) } : null;
  const [generation, setGeneration] = useState(0);
  const [overlays, setOverlays] = useState<Record<string, boolean>>({ patrol: false, path: false, destination: true, lastSeen: true, sounds: true });
  const [paused, setPaused] = useState(false);
  const [heatmap, setHeatmap] = useState(false);
  const [showVision, setShowVision] = useState(true);
  const [radioEnabled, setRadioEnabled] = useState(true);
  const [gradualDetection, setGradualDetection] = useState(true);
  const sneakControl = useRef(new SneakControl());
  const [sneakMode, setSneakMode] = useState<SneakMode>('toggle');
  const [sneaking, setSneaking] = useState(false);
  const [audibleSneaking, setAudibleSneaking] = useState(true);
  const [aiming, setAiming] = useState(false);
  const [message, setMessage] = useState('Press Q to aim a distraction. Lure the guard away, then sneak past.');
  const pressed = useRef(new Set<string>());
  const pendingDecoy = useRef<Cell | undefined>(undefined);
  const manualStep = useCallback(() => {
    if (!game) return;
    const move = Array.from(pressed.current).reverse().map(key => keys[key]).find(Boolean);
    const decoy = pendingDecoy.current;
    pendingDecoy.current = undefined;
    setState(game.step({ move, sneak: sneakControl.current.active, audibleSneaking, gradualDetection, radioEnabled, decoy }));
  }, [game, audibleSneaking, gradualDetection, radioEnabled]);
  const restart = useCallback(() => {
    setGeneration(value => value + 1);
    pressed.current.clear();
    sneakControl.current.reset(); setSneaking(false);
    pendingDecoy.current = undefined;
    setPaused(false);
    setAiming(false);
    setMessage('Press Q to aim a distraction. Lure the guard away, then sneak past.');
  }, []);
  useEffect(() => {
    const next = makeGame();
    setGame(next); setState(next.snapshot());
    return () => next.dispose();
  }, [generation]);
  useEffect(() => {
    if (paused || state?.status !== 'playing') return;
    const timer = window.setInterval(manualStep, RULES.tickMs / (aiming ? RULES.aimTimeScale : 1));
    return () => window.clearInterval(timer);
  }, [manualStep, paused, aiming, state?.status]);
  useEffect(() => {
    function down(event: KeyboardEvent) {
      const key = event.key.toLowerCase();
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
  }, [paused, manualStep, restart, state?.status, state?.decoys]);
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
        <div><div className="eyebrow"><span className="signal" /> STEALTH / PROBABILITY LAB <span className="version">0.4</span></div><h1>False Belief<span>.</span></h1><p>Manipulate what the guard believes, not what it knows.</p></div>
        <div className="header-actions"><button onClick={() => setPaused(v => !v)} disabled={ended}>{paused ? 'Resume' : 'Pause'} <kbd>P</kbd></button><button onClick={manualStep} disabled={!paused || ended}>Step <kbd>N</kbd></button><button onClick={restart}>Restart <kbd>R</kbd></button></div>
      </header>
      <div className="layout">
        <section className="game-panel">
          <div className="panel-bar"><div className="mission"><span className="label">MISSION</span><strong>{state.hasObjective ? '02 · Return to extraction' : '01 · Retrieve the data'}</strong></div><div className="inventory"><span className="label">DECOYS</span><div className="decoys">{Array.from({ length: RULES.initialDecoys }, (_, i) => <span key={i} className={i < state.decoys ? 'available' : ''} />)} <strong>{state.decoys}</strong></div></div></div>
          <div className="board-wrap"><Board state={state} aiming={aiming && !ended && state.decoys > 0} heatmap={heatmap} showVision={showVision} overlays={overlays} onThrow={throwDecoy} />
            {ended && <div className="end-overlay"><div className={`end-dialog ${state.status}`}><span className="eyebrow">MISSION {state.status === 'won' ? 'COMPLETE' : 'FAILED'}</span><h2>{state.status === 'won' ? 'Extraction successful.' : 'You were caught.'}</h2><p>{state.status === 'won' ? 'The guard never needed to know the truth.' : 'Break line of sight, sneak, or send the guard after a decoy.'}</p><button className="primary" onClick={restart}>Play again <kbd>R</kbd></button></div></div>}
          </div>
          <div className="throw-guide"><button aria-pressed={aiming && !ended} disabled={ended || state.decoys === 0} onClick={() => { if (pendingDecoy.current === undefined) setAiming(value => !value); }}>{aiming && !ended ? 'Cancel aim' : 'Aim distraction'} <kbd>Q</kbd></button><span>{aiming && !ended ? (paused ? 'PAUSED · Click a green outlined tile to queue a throw. Esc cancels.' : `AIMING · ${RULES.aimTimeScale * 100}% speed. Click a green outlined tile to throw. Esc cancels.`) : 'Aim to slow time and choose a landing tile. Each throw uses one decoy.'}</span></div>
          <div className="legend">{aiming && !ended && <span><i className="throw-symbol" /> Can throw here</span>}<span><i className="player-symbol" /> You</span><span><i className="guard-symbol" /> Guard</span><span><i className="goal-symbol" /> Data</span><span><i className="exit-symbol" /> Exit</span><span><i className="vision-symbol" /> Vision · red wave = identifying · solid dark red = confirmed</span><span>Gold ripple: footsteps · faint dashed ripple: silent step</span><span>Guard: ? heard · ! spotted · !! theft discovered</span><span><i className="target-symbol" /> Guard target</span></div>
          <div className="controls"><div><span className="label">MOVE</span><span><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> or arrows</span></div><div><span className="label">SNEAK</span><span>{sneakMode === 'toggle' ? 'Tap' : 'Hold'} <kbd>Shift</kbd> · half speed · {audibleSneaking ? `${RULES.sneakRange}-tile sound` : 'silent'}</span></div><div><span className="label">DISTRACT</span><span><kbd>Q</kbd> to aim, then click · {RULES.throwRange} tile range</span></div></div>
          <div className="message" role="status"><strong>{(ended ? state.sneaking : sneaking) ? (audibleSneaking ? `SNEAKING · Footsteps carry ${RULES.sneakRange} tiles` : "SNEAKING · Silent footsteps") : "WALKING · Footsteps carry 7 tiles"}</strong> · {paused && !ended ? 'PAUSED · Hold a direction and press N to advance. ' : aiming && !ended ? `AIMING · ${RULES.aimTimeScale * 100}% speed. Click to throw or Esc to cancel. ` : ''}{message}</div>
        </section>
        <aside className="debug-panel" aria-label="Bayesian guard debug information">
          <div className="section-title"><h2>Guard {state.id} intelligence</h2><span className="live-dot">{ended ? 'ENDED' : paused ? 'PAUSED' : aiming ? `AIMING · ${RULES.aimTimeScale * 100}%` : 'LIVE'}</span></div>
          <div className="debug-section"><label className="label" htmlFor="guard-select">INSPECT GUARD</label>
            <select id="guard-select" value={selectedGuard} onChange={event => setSelectedGuard(event.target.value)}>
              {state.guards.map(guard => <option key={guard.id} value={guard.id}>{guard.name} · {guard.mode}</option>)}
            </select>
            <p>Heatmap, route, target, search details and log describe this guard. Vision shows both guards. Each guard keeps its own beliefs; enabled radios share delayed reports.</p>
            <div className="label">GAMEPLAY EXPERIMENT</div>
            <label className="toggle vision"><input type="checkbox" checked={radioEnabled} onChange={e => setRadioEnabled(e.target.checked)} /> Guard radio communication</label>
            <p>Guards call “Possible intruder” at 80% suspicion, then call again on confirmation. Ordinary noises stay local. Calls briefly stop the sender and receiver. Reports arrive after 3 ticks. Trusted sightings alert teammates, but only direct sight starts a chase. Turning radio off clears queued messages and room claims on the next tick; learned information remains.</p>
            <p aria-live="polite">{state.radioMessage}{state.radioTick !== null ? ` · received tick ${state.radioTick}` : ''}</p>
            <p>Reports in transit: {state.radioPending} · Default trust 85% × report reliability 90%</p>
            <p>Teammate search claims: {state.radioClaims.length ? state.radioClaims.map(c => `${c.sourceId}: ${c.area}`).join(' · ') : 'None'}</p>
            <label className="toggle vision"><input type="checkbox" checked={gradualDetection} onChange={e => setGradualDetection(e.target.checked)} /> Gradual visual detection</label>
            <p>{gradualDetection ? 'Dark red wave: identification progress. Break sight before it reaches you. A glimpse causes investigation. Confirmed guards keep dark red vision and identify you instantly on sight.' : 'Instant visual identification.'} Changing this applies next tick and resets unconfirmed detection waves; confirmed guards stay alert.</p>
            <label className="label" htmlFor="sneak-mode">SNEAK CONTROL</label>
            <select id="sneak-mode" value={sneakMode} onChange={event => {
              const mode = event.target.value as SneakMode;
              sneakControl.current.setMode(mode); setSneakMode(mode); setSneaking(false);
            }}>
              <option value="toggle">Toggle — tap Shift on / off</option>
              <option value="hold">Hold — sneak while Shift is held</option>
            </select>
            <p>{sneakMode === 'toggle' ? 'Tap Shift to start sneaking; tap again to walk.' : 'Hold Shift to sneak; release it to walk.'} Switching modes or restarting returns you to walking. Your control choice is kept on restart.</p>
            <label className="toggle vision"><input type="checkbox" checked={audibleSneaking} onChange={e => setAudibleSneaking(e.target.checked)} /> Audible sneaking ({RULES.sneakRange} tiles)</label>
            <p>{audibleSneaking ? 'Sneaking makes quiet footsteps the guard can hear within 3 tiles around walls.' : 'Sneaking is silent. Its small dashed ripple is visual feedback only.'} Applies to your next step; kept on restart.</p>
          </div>
          <div className="debug-section"><div className="label">BEHAVIOUR / XSTATE</div><div className={`mode ${state.mode}`}><span />{state.mode}</div><p>{state.activity}</p><p>{modeDescriptions[state.mode]}</p><div className="state-flow">{(['patrol', 'investigate', 'search', 'chase', 'panic'] as const).map(mode => <span key={mode} className={mode === state.mode ? 'active' : ''}>{mode}</span>)}</div></div>
          <div className="debug-section"><div className="section-title"><span className="label">BAYESIAN BELIEF MAP</span><label className="toggle"><input type="checkbox" checked={heatmap} onChange={e => setHeatmap(e.target.checked)} /> Heatmap</label></div><div className="gradient" /><div className="range-labels"><span>Less likely</span><span>Most likely</span></div><p>Relative intensity highlights tiles above the uniform prior. Belief is conditioned on an intruder being somewhere on the map.</p><div className="metrics"><div><span className="label">PEAK CELL</span><strong>{percent(top[0]?.probability ?? 0)}</strong></div><div><span className="label">TOTAL MASS</span><strong>{percent(probability)}</strong></div></div><div className="candidates">{top.map(({ cell, probability }, i) => <div key={cell}><span>{i + 1}. Tile ({coord(cell)})</span><span>{percent(probability)}</span><div className="mini-track"><div style={{ width: `${probability / (top[0]?.probability || 1) * 100}%` }} /></div></div>)}</div><label className="toggle vision"><input type="checkbox" checked={showVision} onChange={e => setShowVision(e.target.checked)} /> Show guard field of view</label></div>
          <div className="debug-section">
            {Object.entries({ patrol: 'Patrol route', path: 'Planned path', destination: 'Destination', lastSeen: 'Last confirmed location', sounds: 'Sound events' }).map(([key, label]) => <label className="toggle vision" key={key}><input type="checkbox" checked={overlays[key]} onChange={e => setOverlays(old => ({ ...old, [key]: e.target.checked }))} />{label}</label>)}
            <p>{state.intrusionConfirmed ? "INTRUSION CONFIRMED · No return to patrol" : "No confirmed intrusion"}</p><p>Search area: {state.searchArea ?? "Following current evidence"}</p><p>{state.searchArea ? state.searchIntent : "Following current evidence"}</p>
            <p>Intruder suspicion: <strong>{percent(state.presence)}</strong></p><p>{state.theftKnown ? "THEFT CONFIRMED · Emergency search active" : "Theft not discovered"}</p>
            <p>Guard: ({coord(state.guard)}) · Target: ({coord(state.target)})</p>
            <p>Last confirmed: {state.lastConfirmed === null ? 'None' : coord(state.lastConfirmed)}</p>
            <p>Decision: {state.reason}</p><p>Observation: {state.lastObservation}</p>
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
