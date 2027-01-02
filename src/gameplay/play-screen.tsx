import { interactionTarget } from './controls/interaction-target.ts';
import { useLayoutEffect } from 'react';
import { clampZoom, DEFAULT_CAMERA_ZOOM } from '../rendering/follow-camera.ts';
import { movementForView } from '../rendering/isometric-projection.ts';
import type { BoardView } from '../rendering/isometric-projection.ts';
import { playerLight } from '../rendering/player-light.ts';
import { DEFAULT_SPEEDS, SPEED_CONTROLS } from '../game/config/speed-settings.ts';
import type { SpeedSettings } from '../game/config/speed-settings.ts';
import { SpeedControl } from './controls/speed-control.tsx';
import { GameBoard } from '../rendering/game-board.tsx';
import { coordFor } from '../rendering/board-geometry.ts';
import type { Mission } from '../campaign/missions.ts';
import { challengeComplete } from '../campaign/progress.ts';
import type { RunSummary } from '../campaign/progress.ts';
import { AI } from '../game/config/ai-config.ts';
import { SneakControl } from './controls/sneak-control.ts';
import type { SneakMode } from './controls/sneak-control.ts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Game } from '../game/simulation/game.ts';
import type { Level } from '../game/world/level.ts';
import type { GameInput } from '../game/simulation/snapshot.ts';
import type { Snapshot } from '../game/simulation/snapshot.ts';
import { createGuardController } from '../game/ai/guard-machine.ts';
import { topCells } from '../game/ai/belief.ts';
import { EDGE_SANDBOX_LEVEL as LEVEL } from '../scenarios/sandbox-levels.ts';
import { MOVEMENT } from '../game/world/movement.ts';
import { RULES } from '../game/config/game-config.ts';
import type { Cell, Vector } from '../game/world/grid.ts';

const keys: Record<string, Vector> = {
  w: { x: 0, y: -1 }, arrowup: { x: 0, y: -1 },
  d: { x: 1, y: 0 }, arrowright: { x: 1, y: 0 },
  s: { x: 0, y: 1 }, arrowdown: { x: 0, y: 1 },
  a: { x: -1, y: 0 }, arrowleft: { x: -1, y: 0 },
};
const makeGame = (level: Level, seed: number, freeMovement: boolean) => new Game(level.guards!.map(() => createGuardController()), level, seed, freeMovement);
const percent = (value: number) => `${(value * 100).toFixed(2)}%`;
const modeDescriptions = {
  suspicious: 'Checking the area for an intruder before returning to patrol.',
  panic: 'Theft discovered. Frantically sweeping likely escape locations.',
  patrol: 'Following a routine. Calm guards move slowly between their look-around stops; suspicion restores normal speed.',
  investigate: 'Checking a glimpse, sound, or other suspicious clue.',
  search: 'Checking likely locations; confirmed intrusions trigger room-by-room sweeps.',
  chase: 'Direct visual contact at the last observation.',
} as const;

export function PlayScreen({ level = LEVEL, seed = AI.seed, onStart, onInput, onTick, mission, summary, onNextMission, onMissions, onReview }: {
  level?: Level; seed?: number; onStart?: (level:Level,seed:number,freeMovement:boolean)=>void; onInput?: (input:GameInput)=>void;
  onTick?: (snapshot:Snapshot,input:GameInput)=>void; mission?:Mission; summary?:RunSummary|null;
  onNextMission?:()=>void; onMissions?:()=>void; onReview?:()=>void;
}) {
  const { grid } = level;
  const coord = coordFor(grid);
  const [game, setGame] = useState<Game | null>(null);
  const [snapshot, setState] = useState<Snapshot | null>(null);
  const [selectedGuard, setSelectedGuard] = useState('A');
  const selected = snapshot?.guards.find(guard => guard.id === selectedGuard) ?? snapshot?.guards[0];
  const state = snapshot && selected ? { ...snapshot, ...selected, log: snapshot.log.filter(entry => !entry.guardId || entry.guardId === selected.id) } : snapshot;

  const previousInteraction = useRef<string | null>(null);
  const interaction = interactionTarget(state?.interactions ?? [], previousInteraction.current);
  useLayoutEffect(() => { previousInteraction.current = interaction?.id ?? null; }, [interaction?.id, game]);
  const [generation, setGeneration] = useState(0);
  const [overlays, setOverlays] = useState<Record<string, boolean>>({ patrol: false, path: false, destination: true, investigationGhosts: true, lastSeen: true, sounds: true });
  const [speeds,setSpeeds]=useState<SpeedSettings>(DEFAULT_SPEEDS);
  const [simulationRate,setSimulationRate]=useState(1);
  const [aimRate,setAimRate]=useState<number>(RULES.aimTimeScale);
  const [freeMovement,setFreeMovement]=useState(true);
  const movementPreference=useRef(true);
  movementPreference.current=freeMovement;
  const [paused, setPaused] = useState(false);
  const [heatmap, setHeatmap] = useState(false);
  const [cameraZoom, setCameraZoom] = useState(DEFAULT_CAMERA_ZOOM);
  const [view, setView] = useState<BoardView>('isometric');
  const [playerFacing, setPlayerFacing] = useState({x:0,y:1});
  const [showVision, setShowVision] = useState(true);
  const [deceptionEnabled, setDeceptionEnabled] = useState(true);
  const [decoyDelay, setDecoyDelay] = useState(0);
  const [playerPrediction, setPlayerPrediction] = useState(true);
  const [civiliansEnabled,setCiviliansEnabled]=useState(true);
  const [radioEnabled, setRadioEnabled] = useState(true);
  const [longRangeRecognition,setLongRangeRecognition]=useState(true);
  const [detectionFillSpeed,setDetectionFillSpeed]=useState(2);
  const [darknessDetectionSpeed,setDarknessDetectionSpeed]=useState(25);
  const [gradualDetection, setGradualDetection] = useState(true);
  const sneakControl = useRef(new SneakControl());
  const [sneakMode, setSneakMode] = useState<SneakMode>('toggle');
  const [sneaking, setSneaking] = useState(false);
  const [soundThroughWalls, setSoundThroughWalls] = useState(true);
  const [soundRanges, setSoundRanges] = useState({footstepRange: RULES.footstepRange as number, sneakRange: RULES.sneakRange as number, decoyRange: RULES.decoyRange as number});
  const [aiming, setAiming] = useState(false);
  const [slowMotionAiming, setSlowMotionAiming] = useState(false);
  const aimingPaused = aiming && !slowMotionAiming;
  const [message, setMessage] = useState('Press Q to aim a distraction. Lure the guard away, then sneak past.');
  const pressed = useRef(new Set<string>());
  const pendingDecoy = useRef<Cell | undefined>(undefined);
  const pendingInteraction = useRef<string | undefined>(undefined);
  const queueInteraction = useCallback((id: string) => {
    if (pendingInteraction.current !== undefined) return;
    pendingInteraction.current = id; setMessage('Interaction queued for the next step.');
  }, []);
  const manualStep = useCallback(() => {
    if (!game || aimingPaused) return;
    const directions=Array.from(pressed.current).map(key=>keys[key]).filter(Boolean);
    const screenMove=freeMovement?{x:Number(directions.some(d=>d.x===1))-Number(directions.some(d=>d.x===-1)),y:Number(directions.some(d=>d.y===1))-Number(directions.some(d=>d.y===-1))}:directions.at(-1);
    const move=screenMove?movementForView(screenMove,view,freeMovement):undefined;
    if(move && (move.x || move.y))setPlayerFacing(move);
    const decoy = pendingDecoy.current;
    const interact = pendingInteraction.current; pendingInteraction.current = undefined;
    pendingDecoy.current = undefined;
    const input: GameInput = { civiliansEnabled, longRangeRecognition, darknessDetectionSpeed, detectionFillSpeed, speeds, freeMovement, deceptionEnabled, decoyDelay, playerPrediction, soundThroughWalls, ...soundRanges, ...(move ? {move} : {}), sneak: sneakControl.current.active, audibleSneaking: true, gradualDetection, radioEnabled, ...(decoy !== undefined ? {decoy} : {}), ...(interact ? {interact} : {}) };
    const active = game.snapshot().status === 'playing';
    if (active) onInput?.(input);
    const next = game.step(input);
    setState(next);
    if (active) onTick?.(next,input);
  }, [game, view, civiliansEnabled, longRangeRecognition, darknessDetectionSpeed, detectionFillSpeed, speeds, aimingPaused, freeMovement, gradualDetection, radioEnabled, soundThroughWalls, soundRanges, playerPrediction, deceptionEnabled, decoyDelay, onInput, onTick]);
  const restart = useCallback(() => {
    setGeneration(value => value + 1);
    pressed.current.clear();
    setPlayerFacing({x:0,y:1});
    previousInteraction.current=null;
    pendingInteraction.current = undefined;
    sneakControl.current.reset(); setSneaking(false);
    pendingDecoy.current = undefined;
    setPaused(false);
    setAiming(false);
    setMessage('Press Q to aim a distraction. Lure the guard away, then sneak past.');
  }, []);
  useEffect(() => {
    const next = makeGame(level, seed, movementPreference.current);
    onStart?.(next.level, seed, movementPreference.current);
    setGame(next); setState(next.snapshot());
    return () => next.dispose();
  }, [generation, level, seed, onStart]);
  useEffect(() => {
    if (paused || aimingPaused || state?.status !== 'playing') return;
    if (!freeMovement) {
      const timer = window.setInterval(manualStep, RULES.tickMs / (simulationRate * (aiming ? aimRate : 1)));
      return () => window.clearInterval(timer);
    }
    let previous = performance.now(), accumulated = 0, animation = 0;
    const animate = (now: number) => {
      // Catch up short rendering stalls in fixed physics steps, without jumping after a long suspension.
      accumulated += Math.min(100, now-previous) * simulationRate * (aiming ? aimRate : 1);
      previous = now;
      while (accumulated >= MOVEMENT.frameMs) {
        manualStep();
        accumulated -= MOVEMENT.frameMs;
      }
      animation = window.requestAnimationFrame(animate);
    };
    animation = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(animation);
  }, [manualStep, paused, aiming, aimingPaused, freeMovement, simulationRate, aimRate, state?.status]);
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
      if (/^[1-9]$/.test(key)&&!aiming&&state?.status==='playing'){const choice=[...state.interactions].sort((a,b)=>a.id.localeCompare(b.id))[Number(key)-1];if(choice){event.preventDefault();queueInteraction(choice.id);}}
      if (key === 'p') setPaused(value => !value);
      if (key === 'n' && paused) manualStep();
      if (key === 'r') restart();
      if (key === 'e' && !aiming && state?.status === 'playing') {
        if (interaction) queueInteraction(interaction.id);
        else setMessage('Move within 1.5 tiles of a usable object; walls and closed doors block reach.');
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
  }, [paused, manualStep, restart, state?.status, state?.decoys, state?.interactions, interaction, aiming, queueInteraction]);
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
  const exposure = playerLight(state.playerIllumination??state.illumination[state.player]);
  return (
    <main className="shell">
      <header className="hero">
        <div><div className="eyebrow"><span className="signal" /> STEALTH / PROBABILITY LAB <span className="version">1.0</span></div><h1>{mission?.title ?? 'False Belief'}<span>.</span></h1><p>Manipulate what the guard believes, not what it knows.</p></div>
        <div className="header-actions"><button onClick={() => setPaused(v => !v)} disabled={ended}>{paused ? 'Resume' : 'Pause'} <kbd>P</kbd></button><button onClick={manualStep} disabled={!paused || aimingPaused || ended}>Step <kbd>N</kbd></button><button onClick={restart}>Restart <kbd>R</kbd></button></div>
      </header>
      {mission && <details className="in-game-briefing"><summary>Mission briefing · {mission.focus}</summary><p>{mission.briefing}</p><p>{mission.hint}</p><p>Optional challenge: {mission.challengeLabel}.</p></details>}
      <div className="layout">
        <section className="game-panel">
          <div className="panel-bar"><div className="mission"><span className="label">MISSION</span><strong>{state.hasObjective ? '02 · Return to extraction' : '01 · Retrieve the data'}</strong></div><div className="inventory"><span className="label">DECOYS</span><div className="decoys">{Array.from({ length: RULES.initialDecoys }, (_, i) => <span key={i} className={i < state.decoys ? 'available' : ''} />)} <strong>{state.decoys}</strong></div></div></div>
          <div className="view-controls" role="group" aria-label="Board view"><span className="label">VIEW</span>{(['top-down','isometric'] as const).map(mode=><button key={mode} aria-pressed={view===mode} onClick={()=>{pressed.current.clear();setView(mode);}}>{mode==='top-down'?'Top-down':'Isometric · pixel'}</button>)}<span>{view==='isometric' ? freeMovement ? 'WASD / arrows move across the screen' : 'Grid mode: keys follow the diamond’s map axes' : 'Original overhead view'}</span></div>
          {view==='isometric'&&<div className="camera-controls" role="group" aria-label="Camera controls">
            <label>Zoom · {cameraZoom.toFixed(2)}×<input aria-label="Camera zoom" type="range" min="1" max="3" step=".01" value={cameraZoom} disabled={aiming&&!ended} onChange={e=>setCameraZoom(clampZoom(Number(e.target.value)))}/></label>
            <button disabled={aiming&&!ended} aria-pressed={cameraZoom===1} onClick={()=>setCameraZoom(1)}>Fit map</button>
            <button disabled={aiming&&!ended} onClick={()=>setCameraZoom(DEFAULT_CAMERA_ZOOM)}>Follow player</button>
            <span>{aiming&&!ended?'Camera locked while aiming':cameraZoom===1?'Whole-map overview · scroll over the board to zoom':'Gently follows you · scroll over the board to zoom'}</span>
          </div>}
          <div className="board-wrap"><GameBoard decoyRange={soundRanges.decoyRange} soundThroughWalls={soundThroughWalls} onInteract={queueInteraction} interactionId={!aiming&&!ended?interaction?.id:undefined} zoom={view==='isometric'?cameraZoom:1} cameraResetKey={game} onZoomChange={view==='isometric'?setCameraZoom:undefined} view={view} playerFacing={playerFacing} level={level} state={state} aiming={aiming && !ended && state.decoys > 0} heatmap={heatmap} showVision={showVision} overlays={overlays} onThrow={throwDecoy} />
            {ended && <div className="end-overlay"><div className={`end-dialog ${state.status}`}><span className="eyebrow">MISSION {state.status === 'won' ? 'COMPLETE' : 'FAILED'}</span><h2>{state.status === 'won' ? 'Extraction successful.' : 'You were caught.'}</h2><p>{state.status === 'won' ? 'The data is secure. You made it back to extraction.' : 'Break line of sight, sneak, or send the guard after a decoy.'}</p>{mission && summary && <div className="mission-debrief"><p>{summary.ticks} ticks · {summary.sneakSteps} quiet steps · {summary.decoysUsed} distractions used</p><p>{summary.confirmed ? 'An intruder was confirmed.' : 'No guard confirmed an intruder.'}</p>{state.status === 'won' && <p>{challengeComplete(mission,summary) ? 'Optional challenge earned.' : 'Mission complete. Optional challenge remains available.'}</p>}</div>}<div className="debrief-actions">{state.status==='won'&&onNextMission&&<button className="primary" onClick={onNextMission}>Next mission</button>}<button onClick={restart}>{state.status==='won'?'Play again':'Try again'} <kbd>R</kbd></button>{onMissions&&<button onClick={onMissions}>Mission select</button>}{onReview&&<button onClick={onReview}>Review this run</button>}</div></div></div>}
          </div>
          <div className="throw-guide"><button aria-pressed={aiming && !ended} disabled={ended || state.decoys === 0} onClick={() => { if (pendingDecoy.current === undefined) setAiming(value => !value); }}>{aiming && !ended ? 'Cancel aim' : 'Aim distraction'} <kbd>Q</kbd></button><span>{aiming && !ended ? (paused ? 'PAUSED · Click a green outlined tile to queue a throw. Esc cancels.' : aimingPaused ? 'AIMING · Time paused. Click a green outlined tile to throw and resume. Esc cancels.' : `AIMING · ${Math.round(aimRate * 100)}% speed. Click a green outlined tile to throw. Esc cancels.`) : `Aim to ${slowMotionAiming ? 'slow' : 'pause'} time and choose a landing tile. ${decoyDelay ? `Next throw sounds after ${decoyDelay} ticks.` : 'Next throw sounds immediately.'}`}{aiming&&!ended&&' Hover a landing tile to preview the gold sound radius.'}</span></div>
          <div className="throw-guide" aria-label="Nearby environmental interactions">
            <span><kbd>E</kbd> Interact · {state.interactions.length ? 'Click an action around you or press 1–9:' : 'Stand beside a switch, unlinked lamp, supply case, or door.'}</span>
            {state.interactions.map(item => <button key={item.id} disabled={ended||aiming} onClick={() => queueInteraction(item.id)}>{item.label}{item.id === interaction?.id && <> <kbd>E</kbd></>}</button>)}
          </div>
          <div className="legend">{aiming && !ended && <span><i className="throw-symbol" /> Can throw here</span>}<span><i className="player-symbol" /> {view==='isometric'?'You · mint / monochrome':'You'}</span><span><i className="guard-symbol" /> {view==='isometric'?'Guard · uniform':'Guard'}</span><span><i className="goal-symbol" /> Data</span><span><i className="exit-symbol" /> Exit</span><span><i className="vision-symbol" /> Vision · red wave = identifying · solid dark red = confirmed</span>{(state.civilians?.length??0)>0&&<span>Blue vision: janitor · Purple vision: office worker</span>}<span>Warm floor: brighter means faster detection · darkness slows detection, not vision range</span><span>Brown squares: doors · E to open / close</span><span>Gold ripple: footsteps · faint dashed ripple: silent step</span><span>Guard: ? heard / clue · ! spotted · !! theft discovered</span><span><i className="target-symbol" /> Guard target</span><span><i className="ghost-symbol" /> Purple ghost: suspected location · footprints: possible escape route</span></div>
          <div className="controls"><div><span className="label">MOVE</span><span><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> or arrows</span></div><div><span className="label">SNEAK</span><span>{sneakMode === 'toggle' ? 'Tap' : 'Hold'} <kbd>Shift</kbd> · {freeMovement ? `${speeds.sneakSpeed} tiles/s` : 'half speed'} · {soundRanges.sneakRange > 0 ? `${soundRanges.sneakRange}-tile sound` : 'silent'}</span></div><div><span className="label">DISTRACT</span><span><kbd>Q</kbd> to aim, then click · {RULES.throwRange} tile range</span></div></div>
          <div className="player-exposure" title="Darkness slows identification, not vision range. Confirmed guards identify you instantly on sight.">
            <span className="exposure-symbol" style={{background:exposure.body,borderColor:exposure.outline}} aria-hidden="true" />
            <strong>{exposure.label}</strong><span>{Math.round(exposure.brightness*100)}% illumination</span>
            <span>Exposed: instant identification in a guard cone. Shadow: slower identification.</span>
          </div>
          <div className="message" role="status"><strong>{(ended ? state.sneaking : sneaking) ? (soundRanges.sneakRange > 0 ? `SNEAKING · Footsteps carry ${soundRanges.sneakRange} tiles` : "SNEAKING · Silent footsteps") : `WALKING · Footsteps carry ${soundRanges.footstepRange} tiles`}</strong> · {paused && !ended ? 'PAUSED · Hold a direction and press N to advance. ' : aiming && !ended ? `AIMING · ${aimingPaused ? 'Time paused' : `${Math.round(aimRate * 100)}% speed`}. Click to throw or Esc to cancel. ` : ''}{message}</div>
        </section>
        <aside className="debug-panel" aria-label="Bayesian guard debug information">
          <div className="section-title"><h2>{selected ? `Guard ${state.id} intelligence` : 'Simulation controls'}</h2><span className="live-dot">{ended ? 'ENDED' : paused ? 'PAUSED' : aiming ? (aimingPaused ? 'AIMING · PAUSED' : `AIMING · ${Math.round(aimRate * 100)}%`) : 'LIVE'}</span></div>
          <div className="debug-section">{selected ? <><label className="label" htmlFor="guard-select">INSPECT GUARD</label>
            <select id="guard-select" value={selectedGuard} onChange={event => setSelectedGuard(event.target.value)}>
              {state.guards.map(guard => <option key={guard.id} value={guard.id}>{guard.name} · {guard.mode.replaceAll('-', ' ')}</option>)}
            </select>
            <p>Heatmap, route, target, search details and log describe this guard. Vision shows guards and civilians. Each guard keeps its own beliefs; enabled radios share delayed reports.</p>
            <p>All guards use the same behaviour rules. Their observations and patrol routes determine their actions.</p>
            <p><strong>Belief assumptions:</strong> starting suspicion {Math.round(state.personality.beliefs.initialPresence * 100)}%; assumed missed sight {Math.round(state.personality.beliefs.missedDetection * 100)}%; repeat outage explanation: {state.personality.beliefs.outageExplanation}.</p>
            <p><strong>Action policy:</strong> investigate at {Math.round(state.personality.policy.investigateThreshold * 100)}% suspicion; radio at {Math.round(state.personality.policy.radioThreshold * 100)}%; patrol stops {state.personality.policy.patrolPauseTicks} ticks. Confirmed intruders always trigger pursuit.</p>
            </> : <p>This level has no guards. You can still test movement, interactions and the objective.</p>}
            <div className="label">ENVIRONMENT</div>
            <p>Press E to use the highlighted object within 1.5 tiles. The nearby prompt shows the selected action. Walls and intervening closed doors block reach. Dark tiles slow identification without reducing vision range. Guards restore linked lights at their switch and visit lamps for bulb replacement; repeated noticed outages raise suspicion. Closed doors block sight and movement. Guards stop to open them and close behind themselves until an intruder is confirmed. Supply cases do not block movement.</p>
            <p>Noticed outages: {state.noticedOutages.length ? state.noticedOutages.map(o => `${o.name}: ${o.count}`).join(' · ') : 'None'}</p>
            <p>Changed lights/cases: {state.fixtures.filter(f => f.kind !== 'door' && f.changed).length} · Open doors: {state.fixtures.filter(f => f.kind === 'door' && f.changed).length}</p>
            <label className="sound-range"><span>Next distraction delay: {decoyDelay === 0 ? 'Immediate' : `${decoyDelay} ticks`}</span><input aria-label="Distraction delay" type="range" min="0" max="12" step="1" value={decoyDelay} onChange={event=>setDecoyDelay(Number(event.target.value))} /></label>
            <p>Throw a timed distraction, then leave before it sounds. Gold squares count down; grey squares are spent devices. Guards can recognise spent devices within two visible tiles. Timers use simulation ticks and stop while paused.</p>
            <div className="label">GAMEPLAY EXPERIMENT</div>
            <label className="toggle vision"><input type="checkbox" checked={slowMotionAiming} onChange={event=>setSlowMotionAiming(event.target.checked)} /> Slow motion while aiming</label>
            <p>{slowMotionAiming ? `Aiming runs at ${Math.round(aimRate * 100)}% speed.` : 'Aiming pauses time so you can choose your distraction.'} Throw or cancel to resume. A manual pause stays paused. This choice is kept on restart.</p>
            <label className="toggle vision"><input type="checkbox" checked={freeMovement} onChange={event=>setFreeMovement(event.target.checked)} /> Free movement</label>
            <p>{freeMovement?'Smooth movement with diagonal controls and wall sliding.':'Original tile-by-tile movement.'} Applies on the next step. Switching snaps actors to tile centres; the mission continues. Your choice is kept on restart.</p>
            <label className="toggle"><input type="checkbox" checked={civiliansEnabled} onChange={e=>setCiviliansEnabled(e.target.checked)}/> Civilian routines and witnesses</label>
            <p>Applies on the next step. Disabled civilians are hidden and paused; enabling resumes their routines. Your choice is kept on restart.</p>
            <p>Blue cones: janitors · Purple cones: office workers. Civilians use the same detection settings as guards. Gold waves indicate low cover; red fill indicates identification.</p>
            {(state.civilians??[]).map(c=><p key={c.id}>{c.name}: {c.activity}</p>)}
            <details className="speed-tuning" open>
              <summary>Speed tuning</summary>
              <p>Drag sliders for live changes, or enter a number and press Enter. Values are kept on restart. Overall speed affects movement and all timers; movement values below are per simulation second.</p>
              <div className="label">Whole simulation · player and guards</div>
              <SpeedControl label="Overall simulation speed" value={simulationRate} min={.25} max={2} step={.05} unit="×" onChange={setSimulationRate}/>
              <SpeedControl label="Aiming slow-motion speed" value={aimRate} min={.05} max={1} step={.05} unit="× overall speed" onChange={setAimRate}/>
              <p>Aiming speed applies when Slow motion while aiming is enabled. Paused aiming remains paused.</p>
              {([
                {label:'Player movement',keys:['playerSpeed','sneakSpeed']},
                {label:'Guard patrol and turning',keys:['patrolSpeed','turnMultiplier']},
              ] as const).map(group=><fieldset key={group.label} disabled={!freeMovement}><legend>{group.label}</legend>
                {group.keys.map(key=><SpeedControl key={key} {...SPEED_CONTROLS[key]} value={speeds[key]} onChange={value=>setSpeeds(previous=>({...previous,[key]:value}))}/>)}
              </fieldset>)}
              <p>Guard patrols: <strong>{speeds.patrolSpeed.toFixed(2)} tiles/s</strong> — independent of player sneaking. Applies while patrolling.</p>
              <p>Guard investigation, search, chase and theft panic: <strong>{speeds.playerSpeed.toFixed(2)} tiles/s</strong> — matches player walking. Look-around inspections remain stationary.</p>
              {!freeMovement&&<p>Enable Free movement to use these linked movement speeds. Grid mode retains its original tick-based movement.</p>}
              <button onClick={()=>{setSpeeds(DEFAULT_SPEEDS);setSimulationRate(1);setAimRate(RULES.aimTimeScale);}}>Reset speeds</button>
            </details>
            <label className="toggle vision"><input type="checkbox" checked={radioEnabled} onChange={e => setRadioEnabled(e.target.checked)} /> Guard radio communication</label>
            <p>This guard calls “Possible intruder” at {Math.round(state.personality.policy.radioThreshold * 100)}% suspicion, then calls again on confirmation. Ordinary noises stay local. {freeMovement ? 'Without visual contact, calls stop' : 'Calls stop'} the sender and receiver for {AI.radioPauseTicks} ticks (about {(AI.radioPauseTicks * RULES.tickMs / 1000).toFixed(1)} seconds at normal speed). {freeMovement ? 'Guards who can see you keep pursuing while radioing.' : 'Enable free movement for pursuit during radio calls.'} Reports arrive after {AI.radioDelayTicks} ticks. Trusted sightings alert teammates, but only direct sight starts a chase. Turning radio off clears queued messages and room claims on the next tick; learned information remains.</p>
            <p aria-live="polite">{state.radioMessage}{state.radioTick !== null ? ` · received tick ${state.radioTick}` : ''}</p>
            <p>Reports in transit: {state.radioPending} · Default trust {Math.round(state.personality.beliefs.radioTrust * 100)}% × report reliability 90%</p>
            <p>Teammate search claims: {state.radioClaims.length ? state.radioClaims.map(c => `${c.sourceId}: ${c.area}`).join(' · ') : 'None'}</p>
            <label className="toggle vision"><input type="checkbox" checked={longRangeRecognition} onChange={event=>setLongRangeRecognition(event.target.checked)}/> Long-range light recognition</label>
            <p>A narrow 30° cone reaches 10 tiles and instantly identifies players at 20% illumination or brighter. Walls and closed doors block it. The faint dashed extension appears with vision overlays. Applies live and stays on restart; switching off does not erase confirmed alerts.</p>
            <SpeedControl label="Vision cone fill speed" value={detectionFillSpeed} min={.25} max={4} step={.05} unit="×" onChange={setDetectionFillSpeed}/>
            <p>2× is the default. Lower values give you more time before identification. Applies live and stays on restart. Darkness still slows the fill; exposed players are identified instantly.</p>
            <button onClick={()=>setDetectionFillSpeed(2)}>Reset cone fill speed</button>
            <SpeedControl label="Detection speed in darkness" value={darknessDetectionSpeed} min={5} max={100} step={1} unit="% of normal" onChange={setDarknessDetectionSpeed}/>
            <p>Lower values give you more time before identification. Dim light blends toward normal speed in full light. Applies live in both movement modes and stays on restart. Only affects identification while in shadow before confirmation; exposed players are identified instantly. Vision range stays the same.</p>
            <button onClick={()=>setDarknessDetectionSpeed(25)}>Reset darkness detection</button>
            <label className="toggle vision"><input type="checkbox" checked={gradualDetection} onChange={e => setGradualDetection(e.target.checked)} /> Gradual visual detection</label>
            <p>{gradualDetection ? 'Dark red wave: identification progress. Break sight before it reaches you. Every glimpse triggers a check of the glimpsed area. Confirmed guards keep dark red vision and identify you instantly on sight.' : 'Instant visual identification.'} Changing this applies next tick and resets unconfirmed detection waves; confirmed guards stay alert.</p>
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
          <div className="debug-section"><label className="toggle vision"><input type="checkbox" checked={showVision} onChange={e => setShowVision(e.target.checked)} /> Show guard and civilian vision</label>
            {Object.entries({ patrol: 'Patrol route', path: 'Planned path', destination: 'Destination', investigationGhosts: 'Investigation ghosts', lastSeen: 'Last confirmed location', sounds: 'Sound events' }).map(([key, label]) => <label className="toggle vision" key={key}><input type="checkbox" checked={overlays[key]} onChange={e => setOverlays(old => ({ ...old, [key]: e.target.checked }))} />{label}</label>)}
          </div>
          {selected&&<><div className="debug-section"><div className="label">BEHAVIOUR / XSTATE</div><div className={`mode ${state.mode}`}><span />{state.mode.replaceAll('-', ' ')}</div><p>{state.activity}</p><p>{modeDescriptions[state.mode]}</p><div className="state-flow">{(['patrol', 'investigate', 'suspicious', 'search', 'chase', 'panic'] as const).map(mode => <span key={mode} className={mode === state.mode ? 'active' : ''}>{mode.replaceAll('-', ' ')}</span>)}</div></div>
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
          <div className="debug-section"><div className="section-title"><span className="label">BAYESIAN BELIEF MAP</span><label className="toggle"><input type="checkbox" checked={heatmap} onChange={e => setHeatmap(e.target.checked)} /> Heatmap</label></div><div className="gradient" /><div className="range-labels"><span>Less likely</span><span>Most likely</span></div><p>Relative intensity highlights tiles above the uniform prior. Belief is conditioned on an intruder being somewhere on the map.</p><div className="metrics"><div><span className="label">PEAK CELL</span><strong>{percent(top[0]?.probability ?? 0)}</strong></div><div><span className="label">TOTAL MASS</span><strong>{percent(probability)}</strong></div></div><div className="candidates">{top.map(({ cell, probability }, i) => <div key={cell}><span>{i + 1}. Tile ({coord(cell)})</span><span>{percent(probability)}</span><div className="mini-track"><div style={{ width: `${probability / (top[0]?.probability || 1) * 100}%` }} /></div></div>)}</div></div>
          <div className="debug-section">

            <p>{state.intrusionConfirmed ? "INTRUSION CONFIRMED · No return to patrol" : "No confirmed intrusion"}</p><p>Search area: {state.searchArea ?? "Following current evidence"}</p><p>{state.searchArea ? state.searchIntent : "Following current evidence"}</p>
            <p>Intruder suspicion: <strong>{percent(state.presence)}</strong></p><p>{state.theftKnown ? "THEFT CONFIRMED · Emergency search active" : "Theft not discovered"}</p>
            <p>Guard: ({coord(state.guard)}) · Target: ({coord(state.target)})</p>
            <p>Last confirmed: {state.lastConfirmed === null ? 'None' : coord(state.lastConfirmed)}</p>
            <p>Purple silhouettes mark each guard’s suspected player location. Fading footprints lead away along a possible escape route the guard will check. A/B identifies the guard; these are predictions, not your actual footsteps.</p><p>Decision: {state.reason}</p><p>Observation: {state.lastObservation}</p>
            <p>Entropy: {(-state.belief.reduce((sum, p) => sum + (p > 0 ? p * Math.log2(p) : 0), 0)).toFixed(2)} bits</p>
            <p>Log: green = player/world information; intel = guard observations.</p>
          </div>
          </>}
          <div className="debug-section evidence"><div className="section-title"><span className="label">EVIDENCE LOG</span><span className="mono">TICK {state.tick}</span></div><div className="events" aria-label="Recent simulation events">{state.log.map((event, i) => <div className="event" key={`${event.tick}-${i}-${event.text}`}><span className={`event-dot ${event.kind}`} /><span className="event-tick">{String(event.tick).padStart(3, '0')}</span><span>{event.text}</span></div>)}</div></div>
        </aside>
      </div>
      <footer><span>DEVELOPMENT VIEW · seeded simulation · {RULES.tickMs} ms / tick</span><span>React · TypeScript · XState · Discrete Bayesian filter</span></footer>
    </main>
  );
}
