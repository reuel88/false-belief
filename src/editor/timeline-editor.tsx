import { ReplayTracks } from './replay-tracks.tsx';
import type { EditorMode } from './editor-mode.ts';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Snapshot } from '../game/simulation/snapshot.ts';
import type { Level } from '../game/world/level.ts';
import { MOVEMENT } from '../game/world/movement.ts';
import { RULES } from '../game/config/game-config.ts';
import { Editor } from './editor.tsx';
import { framePatch, frameScenario, forkRecording, extendRecording } from '../replay/timeline.ts';
import { recordingLimit } from '../replay/recording.ts';
import { ReplaySession } from '../replay/replay-session.ts';
import { runExperiments } from '../replay/experiments.ts';
import type { Recording } from '../replay/recording.ts';
import type { ExperimentResult } from '../replay/experiments.ts';
import type { Scenario } from '../scenarios/scenario.ts';

type Take={id:number;name:string;recording:Recording;extendable?:boolean};
type Position={take:number;cursor:number};
export function TimelineEditor({draftRestoreVersion=0,active,saved,draft,setDraft,onPlay,onExport,onImport,onImportRecording,onExportRecording,onUndo,onRedo,canUndo,canRedo}: {
  draftRestoreVersion?:number;active:boolean;saved:Recording|null;draft:Scenario;setDraft:(s:Scenario)=>void;onPlay:(s:Scenario)=>void;
  onExport:()=>void;onImport:(file:File)=>void;onImportRecording:(file:File)=>void;onExportRecording:(r:Recording)=>void;
  onUndo:()=>void;onRedo:()=>void;canUndo:boolean;canRedo:boolean;
}) {
  const [mode,setMode]=useState<EditorMode>('layout');
  useEffect(()=>{setMode('layout');},[draftRestoreVersion]);
  const [takes,setTakes]=useState<Take[]>([]),[position,setPosition]=useState<Position>({take:0,cursor:0});
  const [past,setPast]=useState<Position[]>([]),[future,setFuture]=useState<Position[]>([]);
  const [playing,setPlaying]=useState(false),[error,setError]=useState('');
  const [frame,setFrame]=useState<{level:Level;state:Snapshot;recording:Recording}|null>(null);
  const [results,setResults]=useState<ExperimentResult[]>([]),[busy,setBusy]=useState(false);
  const comparisons=useRef<AbortController|null>(null);
  const sequence=useRef(0),session=useRef<ReplaySession|null>(null);
  const take=takes.find(t=>t.id===position.take),recording=take?.recording;
  useEffect(()=>{
    if(!saved)return;
    const id=++sequence.current;setTakes(t=>[...t,{id,name:`Recorded run ${id} · ${saved.scenario.name}`,recording:structuredClone(saved)}]);
    setPosition({take:id,cursor:0});setMode('test');setPlaying(false);setError('');setPast([]);setFuture([]);
  },[saved]);
  useEffect(()=>{if(!active){setPlaying(false);comparisons.current?.abort();}},[active]);
  useLayoutEffect(()=>{
    comparisons.current?.abort();setResults([]);
    if(!recording){session.current?.dispose();session.current=null;setFrame(null);return;}
    if(session.current?.extend(recording))return;
    session.current?.dispose();session.current=new ReplaySession(recording);
  },[recording]);
  useLayoutEffect(()=>{
    if(!recording||!session.current)return;
    try{const state=session.current.seek(Math.min(position.cursor,recording.inputs.length));setFrame({level:session.current.level,state,recording});setError('');}
    catch(e){setError((e as Error).message);setPlaying(false);}
  },[recording,position.cursor]);
  useEffect(()=>()=>{comparisons.current?.abort();session.current?.dispose();session.current=null;},[]);
  const visibleFrame=frame&&frame.recording===recording?frame:undefined;
  const view=useMemo(()=>recording&&visibleFrame?frameScenario(recording.scenario,visibleFrame.level,visibleFrame.state):draft,[recording,visibleFrame,draft]);
  function remember(next:Position) {setPast(h=>[...h,position]);setFuture([]);setPosition(next);}
  function addTake(next:Recording,cursor:number,label:string) {
    const check=new ReplaySession(next);try{check.seek(cursor);}finally{check.dispose();}
    const id=++sequence.current;setTakes(t=>[...t.map(item=>({...item,extendable:false})),{id,name:`Take ${id} · ${label}`,recording:next,extendable:true}]);remember({take:id,cursor});setError('');
  }
  function edit(next:Scenario) {
    setPlaying(false);
    if(mode!=='test'||!recording||!visibleFrame){setDraft(next);return;}
    try{
      const patch=framePatch(view,next);if(!Object.keys(patch).length)return;
      const tick=visibleFrame.state.frame;
      const label=patch.entities?'Objects / actors edited':patch.civilians?'Civilian edit':patch.guards?'Guard / patrol edit':patch.fixtures?'Object moved':'Position edit';
      addTake(forkRecording(recording,tick,patch,label),tick,`${label} at ${tick}`);
    }catch(e){setError((e as Error).message);}
  }
  function advance() {
    if(!recording){
      const initial:Recording={schemaVersion:draft.schemaVersion===2?2:1,engineVersion:'1.6',initialFreeMovement:true,scenario:structuredClone(draft),inputs:[{freeMovement:true}]};
      try{addTake(initial,1,'Layout preview');}catch(e){setError((e as Error).message);setPlaying(false);}return;
    }
    if(!visibleFrame)return;
    if(visibleFrame.state.status!=='playing'){setPlaying(false);return;}
    if(position.cursor<recording.inputs.length){setPosition(p=>({...p,cursor:p.cursor+1}));return;}
    if(recording.inputs.length>=recordingLimit(recording)){setPlaying(false);return;}
    // Extending also creates a take, so the source recording is never overwritten.
    try{const extended=extendRecording(recording);if(take?.extendable){setTakes(t=>t.map(item=>item.id===take.id?{...item,recording:extended}:item));setPosition(p=>({...p,cursor:p.cursor+1}));}else addTake(extended,position.cursor+1,'Extended playback');}catch(e){setError((e as Error).message);setPlaying(false);}
  }
  useEffect(()=>{
    if(!active||!playing||mode!=='test')return;
    const timer=setTimeout(advance,(recording?.inputs[position.cursor]?.freeMovement??visibleFrame?.state.freeMovement??true)?MOVEMENT.frameMs:RULES.tickMs);return ()=>clearTimeout(timer);
  });
  function seek(cursor:number){setPlaying(false);setPosition(p=>({...p,cursor}));}
  function undo(){setPlaying(false);if(!recording){onUndo();return;}const previous=past.at(-1);if(previous){setPast(h=>h.slice(0,-1));setFuture(h=>[position,...h]);setPosition(previous);}}
  function redo(){setPlaying(false);const next=future[0];if(!next&&!recording){onRedo();return;}if(next){setFuture(h=>h.slice(1));setPast(h=>[...h,position]);setPosition(next);}}
  const timeline=<div className="editor-timeline" aria-label="Simulation timeline">
    <div className="lab-fields"><label>Take<select value={position.take} onChange={e=>{setPlaying(false);setPosition({take:Number(e.target.value),cursor:0});setPast([]);setFuture([]);}}><option value="0">Base layout</option>{takes.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
      <label className="file-control">Import recording<input type="file" accept=".json,application/json" onChange={e=>{setPlaying(false);if(e.target.files?.[0])onImportRecording(e.target.files[0]);e.target.value='';}}/></label>
      {recording&&<button onClick={()=>onExportRecording(recording)}>Export take</button>}
      {visibleFrame&&<button onClick={()=>{setPlaying(false);setDraft(structuredClone(view));setPosition({take:0,cursor:0});setPast([]);setFuture([]);}}>Copy frame to base layout</button>}
      {visibleFrame&&<span>Copying keeps authored positions, starts fresh AI state, and preserves the original take.</span>}
    </div>
    <div className="lab-actions"><button disabled={!recording||position.cursor===0} onClick={()=>seek(0)}>Rewind</button><button disabled={!recording||position.cursor===0} onClick={()=>seek(position.cursor-1)}>Previous frame</button><button onClick={()=>setPlaying(p=>!p)}>{playing?'Pause':'Play'}</button><button disabled={recording&&position.cursor>=recordingLimit(recording)} onClick={()=>{setPlaying(false);advance();}}>Next frame</button><strong>Frame {visibleFrame?.state.frame??0} / {recording?.inputs.length??0} · {((visibleFrame?.state.elapsedMs??0)/1000).toFixed(2)} s</strong></div>
    <input className="timeline-slider" aria-label="Replay timeline" type="range" min="0" max={recording?.inputs.length??0} value={position.cursor} onChange={e=>seek(Number(e.target.value))}/>
    {recording&&<ReplayTracks recording={recording} scenario={view} cursor={position.cursor} onSeek={seek}/>}
    <div className="timeline-markers" aria-label="Timeline edits">{recording?.edits?.map((e,i)=><button key={i} title={e.label} onClick={()=>seek(e.tick)}>◆ {e.tick} · {e.label}</button>)}</div>
    <p>{recording?'Edits create a new take at this moment. Future player commands are replayed against the changed world; after the recording ends, playback adds waiting time.':'Play to preview this layout, or Test from start to record your own movements.'} {visibleFrame&&visibleFrame.state.status!=='playing'?`Run ${visibleFrame.state.status} at tick ${visibleFrame.state.tick}. Scrub earlier or edit this frame to continue a new take.`:''}</p>
    {visibleFrame&&<p>Guard states: {visibleFrame.state.guards.map(g=>`${g.id}: ${g.mode} · ${g.activity}`).join(' | ')}</p>}
    {error&&<p role="alert" className="lab-error">{error}</p>}
    {recording&&<details><summary>Compare AI configurations</summary><button disabled={busy} onClick={async()=>{
      setPlaying(false);const controller=new AbortController();comparisons.current=controller;setBusy(true);
      try{setResults(await runExperiments(recording,[recording.scenario.seed],controller.signal));}catch(e){if(!controller.signal.aborted)setError((e as Error).message);}finally{setBusy(false);}
    }}>{busy?'Comparing…':'Run comparisons'}</button>{busy&&<button onClick={()=>comparisons.current?.abort()}>Cancel</button>}
    {!!results.length&&<table><thead><tr><th>Configuration</th><th>Outcome</th><th>Ticks</th><th>First confirmation</th></tr></thead><tbody>{results.map(r=><tr key={r.variant}><td>{r.variant}</td><td>{r.status}</td><td>{r.ticks}</td><td>{r.firstConfirmation??'Never'}</td></tr>)}</tbody></table>}</details>}
  </div>;
  return <Editor active={active} mode={mode} onModeChange={next=>{setPlaying(false);setMode(next);}} draft={mode==='test'?view:draft} setDraft={edit} frame={mode==='test'?visibleFrame:undefined} onPause={()=>setPlaying(false)} timeline={timeline} onPlay={onPlay} onExport={onExport} onImport={onImport} onUndo={mode==='test'?undo:onUndo} onRedo={mode==='test'?redo:onRedo} canUndo={mode==='test'&&recording?past.length>0:canUndo} canRedo={mode==='test'&&recording?future.length>0:canRedo}/>;
}
