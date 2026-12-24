import { MissionSelect } from '../campaign/MissionSelect.tsx';
import { MISSIONS } from '../campaign/missions.ts';
import type { Mission } from '../campaign/missions.ts';
import { RunTracker, PROGRESS_KEY, parseProgress, emptyProgress, completeMission, isUnlocked } from '../campaign/progress.ts';
import type { RunSummary } from '../campaign/progress.ts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App, Board } from '../App.tsx';
import type { GameInput, Snapshot } from '../game/game.ts';
import type { Level } from '../game/level.ts';
import { RULES } from '../game/level.ts';
import { DEFAULT_SCENARIO, levelFromScenario, parseScenario, scenarioFromLevel } from './scenario.ts';
import type { Scenario } from './scenario.ts';
import { MAX_RECORDING_TICKS, parseRecording, ReplaySession, runExperiments } from './recording.ts';
import type { ExperimentResult, Recording } from './recording.ts';
import { Editor } from './Editor.tsx';

function download(name:string,value:unknown) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function readJSON(file:File):Promise<unknown> {
  if(file.size>2_000_000)throw new Error('Choose a JSON file smaller than 2 MB.');
  try{return JSON.parse(await file.text());}catch{throw new Error('Could not read this JSON file.');}
}
function Laboratory({recording,onImport}: {recording:Recording|null;onImport:(file:File)=>void}) {
  const [cursor,setCursor]=useState(0),[playing,setPlaying]=useState(false),[selected,setSelected]=useState('A');
  const [results,setResults]=useState<ExperimentResult[]>([]),[busy,setBusy]=useState(false),[progress,setProgress]=useState(''),[error,setError]=useState('');
  const [seedCount,setSeedCount]=useState(3);
  const abort=useRef<AbortController|null>(null);
  const replay=useRef<ReplaySession|null>(null);
  const [state,setState]=useState<Snapshot|null>(null);
  useEffect(()=>()=>abort.current?.abort(),[]);
  useEffect(()=>{setCursor(0);setPlaying(false);setResults([]);setError('');setProgress('');abort.current?.abort();},[recording]);
  const position=Math.min(cursor,recording?.inputs.length??0);
  useEffect(()=>{
    const next=recording?new ReplaySession(recording):null;replay.current=next;setState(next?.seek(0)??null);
    return ()=>{next?.dispose();replay.current=null;};
  },[recording]);
  useEffect(()=>{if(replay.current)setState(replay.current.seek(position));},[recording,position]);
  const level=useMemo(()=>recording?levelFromScenario(recording.scenario):null,[recording]);
  useEffect(()=>{
    if(!playing||!recording)return;
    if(position>=recording.inputs.length){setPlaying(false);return;}
    const timer=setInterval(()=>setCursor(c=>Math.min(c+1,recording.inputs.length)),RULES.tickMs);
    return ()=>clearInterval(timer);
  },[playing,recording,position]);
  const guard=state?.guards.find(g=>g.id===selected)??state?.guards[0];
  async function compare() {
    if(!recording)return;
    const controller=new AbortController();abort.current=controller;setBusy(true);setResults([]);setError('');setProgress('Starting comparisons…');
    try {
      const seeds=Array.from({length:seedCount},(_,i)=>(recording.scenario.seed+i)>>>0);
      const rows=await runExperiments(recording,seeds,controller.signal,(done,total)=>setProgress(`${done} of ${total} runs complete`));
      setResults(rows);
    }catch(e){setProgress(controller.signal.aborted ? 'Comparisons cancelled' : 'Comparisons stopped');setError((e as Error).message);}finally{setBusy(false);abort.current=null;}
  }
  return <section className="lab-panel" aria-label="Simulation laboratory"><div className="lab-heading"><div><h1>Simulation laboratory</h1><p>Replay what happened, then compare guard behavior against the same sequence of player commands.</p></div><label className="file-control">Import recording<input disabled={busy} type="file" accept=".json,application/json" onChange={e=>{if(e.target.files?.[0])onImport(e.target.files[0]);e.target.value='';}}/></label></div>
  {!recording||!state||!level||!guard?<p className="lab-empty">Play a scenario, then open the laboratory to capture its recording. Every movement, wait, interaction, distraction, and experiment setting is recorded automatically.</p>:<>
    <div className="lab-fields"><strong>{recording.scenario.name}</strong><span>Seed {recording.scenario.seed} · {recording.inputs.length} recorded ticks</span><button onClick={()=>download('false-belief-recording.json',recording)}>Export recording</button></div>
    {recording.inputs.length===MAX_RECORDING_TICKS&&<p>Recording reached its {MAX_RECORDING_TICKS}-tick limit. Only the first {MAX_RECORDING_TICKS} ticks are available.</p>}
    <div className="lab-actions"><button onClick={()=>{setCursor(0);setPlaying(false);}}>Rewind</button><button disabled={position===0} onClick={()=>{setPlaying(false);setCursor(position-1);}}>Previous tick</button><button disabled={!recording.inputs.length||position===recording.inputs.length} onClick={()=>setPlaying(v=>!v)}>{playing?'Pause replay':'Play replay'}</button><button disabled={position===recording.inputs.length} onClick={()=>{setPlaying(false);setCursor(position+1);}}>Next tick</button><label>Replay tick {position} / {recording.inputs.length}<input aria-label="Replay timeline" type="range" min="0" max={recording.inputs.length} value={position} onChange={e=>{setPlaying(false);setCursor(Number(e.target.value));}}/></label></div>
    <div className="replay-layout"><div className="board-wrap"><Board level={level} state={{...state,...guard}} aiming={false} heatmap={true} showVision={true} overlays={{destination:true,investigationGhosts:true,sounds:true,lastSeen:true,path:true}} onThrow={()=>{}}/></div><aside><h2>Recorded state</h2><label>Inspect guard<select value={guard.id} onChange={e=>setSelected(e.target.value)}>{state.guards.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label><p>Mission: {state.status} · Data {state.hasObjective?'collected':'not collected'}</p><p>{guard.mode} · {guard.activity}</p><p>Suspicion: {(guard.presence*100).toFixed(1)}%</p><p>{guard.lastObservation}</p><p>{guard.radioMessage}</p><p>Search: {guard.searchIntent}</p><ol className="replay-events">{state.log.filter(e=>!e.guardId||e.guardId===guard.id).slice(0,8).map((e,i)=><li key={i}>Tick {e.tick}: {e.text}</li>)}</ol></aside></div>
    <h2>Compare AI configurations</h2><p>Run the recording unchanged, with prediction off, and with all guards balanced. Each configuration uses the same seeds and command sequence. Guards may interrupt the route or catch the player sooner; these are matched-command experiments, not a ranking of optimal strategies.</p>
    <div className="lab-fields"><label>Seed count<select disabled={busy} value={seedCount} onChange={e=>setSeedCount(Number(e.target.value))}>{[1,2,3,4].map(n=><option key={n}>{n}</option>)}</select></label><button disabled={busy||!recording.inputs.length} onClick={()=>{setPlaying(false);void compare();}}>Run comparisons</button>{busy&&<button onClick={()=>abort.current?.abort()}>Cancel experiments</button>}<span role="status">{progress}</span>{results.length>0&&<button onClick={()=>download('false-belief-experiments.json',{engineVersion:'1.0',recording,results})}>Export results</button>}</div>
    {error&&<p role="alert" className="lab-error">{error}</p>}
    {!!results.length&&<div className="results-scroll"><table><caption>Outcomes over {recording.inputs.length} recorded commands. “Playing” means the recording ended before capture or extraction.</caption><thead><tr><th>Configuration</th><th>Seed</th><th>Outcome</th><th>Ticks</th><th>First confirmation</th><th>Alerted guards</th><th>Reports sent</th><th>Decoys used</th></tr></thead><tbody>{results.map(r=><tr key={`${r.variant}-${r.seed}`}><td>{r.variant}</td><td>{r.seed}</td><td>{r.status}</td><td><span className="result-bar" style={{width:`${100*r.ticks/Math.max(1,recording.inputs.length)}%`}}/>{r.ticks}</td><td>{r.firstConfirmation??'Never'}</td><td>{r.alertedGuards}</td><td>{r.radioReports}</td><td>{r.decoysUsed}</td></tr>)}</tbody></table></div>}
  </>}
  </section>;
}

export function Workbench() {
  const [tab,setTab]=useState<'missions'|'play'|'editor'|'lab'>('missions');
  const [scenario,setScenario]=useState<Scenario>(()=>structuredClone(DEFAULT_SCENARIO));
  const [draft,setDraft]=useState<Scenario>(()=>structuredClone(DEFAULT_SCENARIO));
  const [saved,setSaved]=useState<Recording|null>(null),[error,setError]=useState('');
  const [missionId,setMissionId]=useState<string|null>(null),[playKey,setPlayKey]=useState(0);
  const [summary,setSummary]=useState<RunSummary|null>(null);
  const [progress,setProgress]=useState(()=>{try{return parseProgress(localStorage.getItem(PROGRESS_KEY));}catch{return emptyProgress();}});
  const [storageWarning,setStorageWarning]=useState('');
  const current=useRef<Recording|null>(null), tracker=useRef(new RunTracker()), finished=useRef(false);
  const mission=MISSIONS.find(m=>m.id===missionId);
  const missionIndex=MISSIONS.findIndex(m=>m.id===missionId);
  const level=useMemo(()=>levelFromScenario(scenario),[scenario]);
  useEffect(()=>{try{localStorage.setItem(PROGRESS_KEY,JSON.stringify(progress));}catch{setStorageWarning('Progress is available for this session, but this browser could not save it.');}},[progress]);
  const start=useCallback((level:Level,seed:number)=>{
    current.current={schemaVersion:1,engineVersion:'1.0',scenario:scenarioFromLevel(level,scenario.name,seed),inputs:[]};
    tracker.current=new RunTracker(level.spawn);finished.current=false;setSummary(null);
  },[scenario.name]);
  const record=useCallback((input:GameInput)=>{if(current.current && current.current.inputs.length<MAX_RECORDING_TICKS)current.current.inputs.push(structuredClone(input));},[]);
  const observe=useCallback((state:Snapshot,input:GameInput)=>{
    if(finished.current)return;
    const result=tracker.current.observe(state,input);
    if(state.status!=='playing') {
      finished.current=true;setSummary(result);
      if(mission)setProgress(previous=>completeMission(previous,mission,result));
    }
  },[mission]);
  function capture() {if(tab==='play'&&current.current)setSaved(structuredClone(current.current));}
  function navigate(next:typeof tab) {
    if(next!==tab)capture();
    setError('');setTab(next);
  }
  function launch(m:Mission) {
    if(!isUnlocked(progress,MISSIONS.findIndex(item=>item.id===m.id)))return;
    capture();setScenario(structuredClone(m.scenario));setMissionId(m.id);setPlayKey(k=>k+1);setTab('play');setError('');
  }
  function sandbox(s:Scenario=structuredClone(DEFAULT_SCENARIO)) {
    capture();setScenario(s);setMissionId(null);setPlayKey(k=>k+1);setTab('play');setError('');
  }
  async function importFile(file:File,kind:'scenario'|'recording') {
    try {
      const value=await readJSON(file);
      if(kind==='scenario')setDraft(parseScenario(value));
      else setSaved(parseRecording(value));
      setError('');
    }catch(e){setError((e as Error).message);}
  }
  const nextMission=missionIndex>=0?MISSIONS[missionIndex+1]:undefined;
  return <><nav className="workbench-nav" aria-label="Workspace"><strong>FALSE BELIEF <span>1.0</span></strong><div>{(['missions','play','editor','lab'] as const).map(t=><button key={t} aria-pressed={t===tab} onClick={()=>navigate(t)}>{t==='missions'?'Missions':t==='play'?'Play':t==='editor'?'Level editor':'Simulation lab'}</button>)}</div><small>{tab==='play'?'Recording automatically · opening another tab captures this run':tab==='missions'?'Four missions. Many ways to mislead the guards.':'Returning to Play starts a fresh run; your captured recording stays in the lab.'}</small></nav>
  {error&&<p role="alert" className="lab-error workspace-error">{error}</p>}
  {tab==='missions'?<MissionSelect progress={progress} onLaunch={launch} onSandbox={()=>sandbox()} storageWarning={storageWarning}/>:tab==='play'?<App key={playKey} level={level} seed={scenario.seed} onStart={start} onInput={record} onTick={observe} mission={mission} summary={summary} onNextMission={nextMission&&progress.completed[missionId!]?()=>launch(nextMission):undefined} onMissions={()=>navigate('missions')} onReview={()=>navigate('lab')}/>:tab==='editor'?<Editor draft={draft} setDraft={setDraft} onPlay={sandbox} onExport={()=>download('false-belief-scenario.json',parseScenario(draft))} onImport={file=>{void importFile(file,'scenario');}}/>:<Laboratory recording={saved} onImport={file=>{void importFile(file,'recording');}}/>}
  </>;
}
