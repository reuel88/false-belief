import {DraftRecoveryBar} from '../editor/draft-recovery-bar.tsx';
import {serializeRecording} from '../replay/recording.ts';
import {serializeScenario} from '../scenarios/scenario.ts';
import { createEdgeTestLevel } from '../scenarios/edge-test-level.ts';
import { editHistory, undoHistory, redoHistory } from '../editor/editor-model.ts';
import type { DraftHistory } from '../editor/editor-model.ts';
import { MissionSelect } from '../campaign/mission-select.tsx';
import { MISSIONS } from '../campaign/missions.ts';
import type { Mission } from '../campaign/missions.ts';
import { RunTracker, PROGRESS_KEY, parseProgress, emptyProgress, completeMission, isUnlocked } from '../campaign/progress.ts';
import type { RunSummary } from '../campaign/progress.ts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PlayScreen } from '../gameplay/play-screen.tsx';
import type { GameInput, Snapshot } from '../game/simulation/snapshot.ts';
import type { Level } from '../game/world/level.ts';
import { DEFAULT_SCENARIO, levelFromScenario, parseScenario, scenarioFromLevel } from '../scenarios/scenario.ts';
import type { Scenario } from '../scenarios/scenario.ts';
import { recordingLimit, parseRecording } from '../replay/recording.ts';
import type { Recording } from '../replay/recording.ts';
import { TimelineEditor } from '../editor/timeline-editor.tsx';

function download(name:string,value:unknown) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function readJSON(file:File):Promise<unknown> {
  if(file.size>10_000_000)throw new Error('Choose a JSON file smaller than 10 MB.');
  try{return JSON.parse(await file.text());}catch{throw new Error('Could not read this JSON file.');}
}
export function Workbench() {
  const [tab,setTab]=useState<'missions'|'play'|'editor'|'edge-test'>('missions');
  const edgeLevel=useMemo(()=>createEdgeTestLevel(),[]);
  const [scenario,setScenario]=useState<Scenario>(()=>structuredClone(DEFAULT_SCENARIO));
  const [history,setHistory]=useState<DraftHistory>(()=>({past:[],present:structuredClone(DEFAULT_SCENARIO),future:[]}));
  const [draftRestoreVersion,setDraftRestoreVersion]=useState(0);
  const draft=history.present;
  const setDraft=(next:Scenario)=>setHistory(h=>editHistory(h,next));
  const [editorRun,setEditorRun]=useState(false);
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
  const start=useCallback((level:Level,seed:number,freeMovement:boolean)=>{
    current.current={schemaVersion:level.grid.boundaries.length?2:1,engineVersion:'1.5',initialFreeMovement:freeMovement,scenario:scenarioFromLevel(level,scenario.name,seed),inputs:[]};
    tracker.current=new RunTracker(level.spawn);finished.current=false;setSummary(null);
  },[scenario.name]);
  const record=useCallback((input:GameInput)=>{if(current.current && current.current.inputs.length<recordingLimit(current.current))current.current.inputs.push(structuredClone(input));},[]);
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
    capture();setEditorRun(false);setScenario(structuredClone(m.scenario));setMissionId(m.id);setPlayKey(k=>k+1);setTab('play');setError('');
  }
  function sandbox(s:Scenario=structuredClone(DEFAULT_SCENARIO),fromEditor=false) {
    capture();setEditorRun(fromEditor);setScenario(structuredClone(s));setMissionId(null);setPlayKey(k=>k+1);setTab('play');setError('');
  }
  async function importFile(file:File,kind:'scenario'|'recording') {
    try {
      const value=await readJSON(file);
      if(kind==='scenario')setDraft(parseScenario(value));
      else {setSaved(parseRecording(value));}
      setError('');
    }catch(e){setError((e as Error).message);}
  }
  const nextMission=missionIndex>=0?MISSIONS[missionIndex+1]:undefined;
  return <><nav className="workbench-nav" aria-label="Workspace"><strong>FALSE BELIEF <span>1.0</span></strong><div>{(['missions','play','editor','edge-test'] as const).map(t=><button key={t} aria-pressed={t===tab} onClick={()=>navigate(t)}>{t==='missions'?'Missions':t==='play'?'Play':t==='editor'?'Level editor':'Edge walls test'}</button>)}</div><small>{tab==='edge-test'?'Two-room prototype · boundary walls and door · not recorded':tab==='play'?'Recording automatically · opening another tab captures this run':tab==='missions'?'Four missions. Many ways to mislead the guards.':'Returning to Play starts a fresh run; scrub and edit your recorded takes in the timeline.'}</small></nav>
  {tab==='play'&&editorRun&&<div className="editor-test-bar"><strong>Testing editor draft</strong><button onClick={()=>navigate('editor')}>Return to editor</button><span>The editor keeps your layout and recorded takes.</span></div>}
  {error&&<p role="alert" className="lab-error workspace-error">{error}</p>}
  {tab==='missions'?<MissionSelect progress={progress} onLaunch={launch} onSandbox={()=>sandbox()} storageWarning={storageWarning}/>:tab==='play'?<PlayScreen key={playKey} level={level} seed={scenario.seed} onStart={start} onInput={record} onTick={observe} mission={mission} summary={summary} onNextMission={nextMission&&progress.completed[missionId!]?()=>launch(nextMission):undefined} onMissions={()=>navigate('missions')} onReview={()=>{navigate('editor');}}/>:null}
  {tab==='edge-test'&&<><div className="editor-test-bar"><strong>Walls on tile edges</strong><span>Both sides of the partition are usable floor. Use E at the shared door; watch the guard open and close it. Take the data and return. Campaign maps and the editor also support edge walls.</span></div><PlayScreen level={edgeLevel}/></>}
  <div hidden={tab!=='editor'}><DraftRecoveryBar draft={draft} onRestore={next=>{setDraft(next);setDraftRestoreVersion(v=>v+1);}}/><TimelineEditor draftRestoreVersion={draftRestoreVersion} active={tab==='editor'} saved={saved} draft={draft} setDraft={setDraft} onUndo={()=>setHistory(undoHistory)} onRedo={()=>setHistory(redoHistory)} canUndo={history.past.length>0} canRedo={history.future.length>0} onPlay={s=>sandbox(s,true)} onExport={()=>download('false-belief-scenario.json',serializeScenario(draft))} onImport={file=>{void importFile(file,'scenario');}} onImportRecording={file=>{void importFile(file,'recording');}} onExportRecording={r=>download('false-belief-take.json',serializeRecording(r))}/></div>
  </>;
}
