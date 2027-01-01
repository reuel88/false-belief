import { paintLayout, type LayoutTool } from './layout-commands.ts';
import { loadPrefabs, savePrefabs, makePrefab, parsePrefab, placePrefab, type Prefab } from './prefab-library.ts';
import { FixtureInspector } from './fixture-inspector.tsx';
import { OBJECT_CATALOG, objectTools, isObjectTool, type ObjectTool } from './object-catalog.ts';
import { placeObject, removeObjects } from './object-commands.ts';
import { CivilianEditor } from './civilian-editor.tsx';
import { BoundaryEditor } from './boundary-editor.tsx';
import type { Snapshot } from '../game/simulation/snapshot.ts';
import type { Level } from '../game/world/level.ts';
import type { ReactNode } from 'react';
import { EditorCanvas } from './editor-canvas.tsx';
import { editorObjects, objectKey } from './editor-model.ts';
import type { EditorObject } from './editor-model.ts';
import { RULES } from '../game/config/game-config.ts';
import type { PatrolStopSettings } from '../game/world/level.ts';
import { useState } from 'react';
import type { Scenario } from '../scenarios/scenario.ts';
import { DEFAULT_SCENARIO, parseScenario } from '../scenarios/scenario.ts';

const directions = [[-135,'Up-left','↖'],[-90,'Up','↑'],[-45,'Up-right','↗'],[180,'Left','←'],[0,'Right','→'],[135,'Down-left','↙'],[90,'Down','↓'],[45,'Down-right','↘']] as const;
const angleOf=(v:{x:number;y:number})=>Math.round(Math.atan2(v.y,v.x)*180/Math.PI);

type Tool='template'|ObjectTool|'edge-wall'|'edge-door'|'erase-edge'|'move'|'wall'|'floor'|'player'|'exit'|'data'|'guard'|'patrol'|'door'|'light'|'switch'|'case'|'erase-fixture';
export function Editor({draft,setDraft,onPlay,onExport,onImport,onUndo,onRedo,canUndo,canRedo,timeline,frame,onPause}: {timeline?:ReactNode;frame?:{level:Level;state:Snapshot};onPause?:()=>void;onUndo:()=>void;onRedo:()=>void;canUndo:boolean;canRedo:boolean;draft:Scenario;setDraft:(s:Scenario)=>void;onPlay:(s:Scenario)=>void;onExport:()=>void;onImport:(file:File)=>void}) {
  const [tool,setTool]=useState<Tool>('move'), [guardId,setGuardId]=useState(draft.guards[0].id), [error,setError]=useState('');
  const [templates,setTemplates]=useState<Prefab[]>(()=>{try{return loadPrefabs(localStorage);}catch{return [];}}),[template,setTemplate]=useState<Prefab|null>(null);
  const [width,setWidth]=useState(15), [height,setHeight]=useState(11);
  const selected=draft.guards.find(g=>g.id===guardId) ?? draft.guards[0];
  const [selectedKey,setSelectedKey]=useState('');
  const objects=editorObjects(draft);
  const [selectedIds,setSelectedIds]=useState<string[]>([]);
  const chosen=draft.fixtures.filter(f=>selectedIds.includes(f.id)||(!selectedIds.length&&selectedKey===`fixture:${f.id}:`));
  const storeTemplates=(next:Prefab[])=>{try{savePrefabs(localStorage,next);setTemplates(next);}catch(e){setError(`Could not save presets: ${(e as Error).message}`);}};
  const capture=()=>{try{return makePrefab(draft,chosen,chosen.length===1?chosen[0].name:'Object group');}catch(e){setError((e as Error).message);return null;}};

  function selectObject(object:EditorObject) {
    setSelectedKey(objectKey(object));
    if(object.kind==='guard'||object.kind==='patrol')setGuardId(object.id);
    if(object.kind==='patrol')setStopIndex(object.index);
  }
  const columns=draft.rows[0].length;
  const [stopIndex,setStopIndex]=useState(0);
  const activeStop=Math.min(stopIndex,selected.patrol.length-1);
  const settings=selected.patrolSettings?.[activeStop];
  const updateStop=(patch:Partial<PatrolStopSettings>)=>{
    const stops=selected.patrol.map((_,i)=>selected.patrolSettings?.[i]??null);
    stops[activeStop]={behavior:'look-around',...settings,...patch};
    updateGuard({patrolSettings:stops});
  };
  const updateGuard=(patch:Partial<Scenario['guards'][number]>)=>setDraft({...draft,guards:draft.guards.map(g=>g.id===selected.id?{...g,...patch}:g)});
  let validation='';try{parseScenario(draft);}catch(e){validation=(e as Error).message;}
  function paint(cell:number) {
    const next=structuredClone(draft);
    setError('');
    if(['wall','floor','player','exit','data','guard','patrol'].includes(tool)) {
      try{setDraft(paintLayout(draft,tool as LayoutTool,cell,selected.id));if(tool==='patrol')setStopIndex(0);}catch(e){setError((e as Error).message);}return;
    }
    else if(tool==='template'&&template){try{setDraft(placePrefab(next,template,cell));}catch(e){setError((e as Error).message);}return;}
    else if(tool==='erase-fixture') {
      setDraft(removeObjects(next,next.fixtures.filter(f=>f.cell===cell).map(f=>f.id)));return;
    } else if(isObjectTool(tool)) {
      try {setDraft(placeObject(next,tool,cell));} catch(e) {setError((e as Error).message);}
      return;
    } else return;
    setDraft(next);
  }
  function blank() {
    if(!Number.isInteger(width)||!Number.isInteger(height)||width<5||width>32||height<5||height>24){setError('Choose a width of 5–32 and a height of 5–24.');return;}
    const rows=Array.from({length:height},(_,y)=>Array.from({length:width},(_,x)=>x===0||y===0||x===width-1||y===height-1?'#':'.').join(''));
    setDraft({schemaVersion:1,name:'New scenario',seed:42,rows,spawn:width+1,exit:width+1,objective:width*(height-2)+width-2,guards:[{id:'A',name:'Guard A',spawn:width+width-2,facing:{x:-1,y:0},patrol:[width+width-2],personality:'balanced'}],fixtures:[]});setError('');
  }
  function addGuard() {
    if(draft.guards.length>=4)return;
    const occupied=new Set([draft.spawn,...draft.guards.map(g=>g.spawn)]);
    const cell=draft.rows.flatMap((row,y)=>[...row].map((v,x)=>v==='.'?y*columns+x:-1)).find(c=>c>=0&&!occupied.has(c));
    if(cell===undefined){setError('No free floor tile for another guard.');return;}
    const id=['A','B','C','D','E'].find(id=>!draft.guards.some(g=>g.id===id))!;
    setDraft({...draft,guards:[...draft.guards,{id,name:`Guard ${id}`,spawn:cell,facing:{x:1,y:0},patrol:[cell],personality:'balanced'}]});setGuardId(id);
  }
  return <section className="lab-panel level-editor" aria-label="Level editor" onKeyDown={e=>{
    if(!(e.metaKey||e.ctrlKey)||e.key.toLowerCase()!=='z'||(e.target instanceof HTMLElement&&['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)))return;
    e.preventDefault();setError('');if(e.shiftKey)onRedo();else onUndo();
  }}>
    <div className="lab-heading"><div><h1>Level editor</h1><p>{frame?'Scrub to a moment, then drag or edit the guard settings. Each change creates a new take.':'Arrange the base layout, then test it or play forward on the timeline.'}</p></div>{!frame&&<button className="primary" disabled={!!validation} onClick={()=>onPlay(parseScenario(draft))}>Test from start</button>}</div>
    {!frame&&<>
    <div className="lab-fields"><label>Scenario name<input value={draft.name} maxLength={100} onChange={e=>setDraft({...draft,name:e.target.value})}/></label><label>Simulation seed<input type="number" min="0" max="4294967295" value={draft.seed} onChange={e=>setDraft({...draft,seed:Number(e.target.value)})}/></label><button onClick={onExport} disabled={!!validation}>Export scenario</button><label className="file-control">Import scenario<input type="file" accept=".json,application/json" onChange={e=>{if(e.target.files?.[0])onImport(e.target.files[0]);e.target.value='';}}/></label></div>
    </>}
    <div className="lab-actions"><button disabled={!canUndo} onClick={()=>{setError('');onUndo();}}>Undo</button><button disabled={!canRedo} onClick={()=>{setError('');onRedo();}}>Redo</button></div>
    <div className="editor-layout"><div><div className="editor-tools" aria-label="Painting tools">{((frame?['move',...objectTools.filter(t=>t!=='door'),'template','erase-fixture','patrol']:['move',...objectTools,'edge-wall','edge-door','erase-edge','wall','floor','player','exit','data','guard','patrol','erase-fixture']) as Tool[]).map(t=><button key={t} aria-pressed={tool===t} onClick={()=>setTool(t)}>{isObjectTool(t)?OBJECT_CATALOG[t].label:t==='move'?'Select / move':t==='guard'?`Guard ${selected.id}`:t==='patrol'?`${selected.id} patrol`:t.replace('-',' ')}</button>)}</div>
    {<div className="lab-actions"><button disabled={!chosen.length} onClick={()=>{const p=capture();if(p){setTemplate(p);setTool('template');}}}>Duplicate selected</button><button disabled={!chosen.length} onClick={()=>{const p=capture();if(p)storeTemplates([...templates,p]);}}>Save object preset</button>{templates.map((f,i)=><span key={i}><button aria-pressed={tool==='template'&&template===f} onClick={()=>{setTemplate(f);setTool('template');}}>{f.name}</button><button aria-label={`Remove preset ${f.name}`} onClick={()=>storeTemplates(templates.filter((_,j)=>i!==j))}>×</button></span>)}{tool==='template'&&<p>Click an empty floor tile to place a copy. Links within the group are preserved. External links are cleared. Presets are saved in this browser.</p>}</div>}
    <details><summary>Object selection and preset files</summary><p>Select several objects to duplicate, save or remove together. Copies are placed relative to the first object.</p>{draft.fixtures.map(f=><label className="toggle" key={f.id}><input type="checkbox" checked={selectedIds.includes(f.id)} onChange={e=>setSelectedIds(ids=>e.target.checked?[...ids,f.id]:ids.filter(id=>id!==f.id))}/>{f.name}</label>)}<button onClick={()=>setSelectedIds([])}>Clear selection</button><button disabled={!chosen.length} onClick={()=>{setDraft(removeObjects(draft,chosen.map(f=>f.id)));setSelectedIds([]);}}>Remove selected group</button><label>Import prefab<input type="file" accept=".json" onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;try{const p=parsePrefab(JSON.parse(await file.text()));storeTemplates([...templates,p]);}catch(error){setError((error as Error).message);}}}/></label>{templates.map((p,i)=><button key={i} onClick={()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='prefab.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),0);}}>Export {p.name}</button>)}</details>
    {!frame&&<p>Edge tools: click an edge or drag across edges to paint. Each drag stroke can be undone. Leave an opening or use a door to keep rooms connected.</p>}
    {!frame&&<BoundaryEditor draft={draft} onChange={setDraft}/>}
    <EditorCanvas edgeTool={!frame&&(tool==='edge-wall'||tool==='edge-door'||tool==='erase-edge')?tool:undefined} draft={draft} frame={frame} onPause={onPause} moveMode={tool==='move'} selectedKey={selectedKey} guardId={selected.id} stopIndex={activeStop} onSelect={selectObject} onMove={setDraft} onPaint={paint} onError={setError}/>
    {timeline}
    <p>Drag symbols to move objects. Numbered handles move the selected guard’s patrol stops. Click a guard or stop to edit its settings. Green previews are valid; red previews cannot be placed. Focus an object and use arrow keys to move it, or Escape to cancel a drag.</p></div>
    <aside onPointerDown={onPause} onFocusCapture={onPause}><label>Selected object<select value={objects.some(o=>objectKey(o)===selectedKey)?selectedKey:''} onChange={e=>{const o=objects.find(o=>objectKey(o)===e.target.value);if(o){selectObject(o);setTool('move');}}}><option value="">Select an object…</option>{objects.map(o=><option key={objectKey(o)} value={objectKey(o)}>{o.label}</option>)}</select></label><FixtureInspector draft={draft} setDraft={setDraft} selectedKey={selectedKey} disabled={false}/>{objects.find(o=>objectKey(o)===selectedKey)?.kind==='fixture'&&<button onClick={()=>{const o=objects.find(o=>objectKey(o)===selectedKey);if(o?.kind==='fixture'){setDraft(removeObjects(draft,[o.id]));setSelectedKey('');}}}>Remove selected object</button>}<p>Player and exit can share a tile. Patrol routes can cross objects.</p><CivilianEditor draft={draft} onChange={setDraft} frame={!!frame}/><h2>Guard route</h2><label>Selected guard<select value={selected.id} onChange={e=>{setGuardId(e.target.value);setStopIndex(0);}}>{draft.guards.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label><label>{frame?'Facing now':'Starting direction'}<select value={Math.round(Math.atan2(selected.facing.y,selected.facing.x)*180/Math.PI)} onChange={e=>{const a=Number(e.target.value)*Math.PI/180;updateGuard({facing:{x:Math.cos(a),y:Math.sin(a)}});}}>{[[0,'Right'],[45,'Down-right'],[90,'Down'],[135,'Down-left'],[180,'Left'],[-135,'Up-left'],[-90,'Up'],[-45,'Up-right']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    <p>Use the patrol tool to add or remove stops in click order. Each guard needs at least one stop.</p><button onClick={()=>updateGuard({patrol:[selected.spawn],patrolSettings:undefined})}>Reset patrol to spawn</button><div className="lab-actions"><button disabled={draft.guards.length>=4} onClick={addGuard}>Add guard</button><button disabled={draft.guards.length===1} onClick={()=>setDraft({...draft,guards:draft.guards.filter(g=>g.id!==selected.id)})}>Remove guard</button></div>
    {activeStop>=0&&<fieldset className="patrol-stop-controls"><legend>Patrol stop settings</legend>
      <label>Patrol stop<select value={activeStop} onChange={e=>setStopIndex(Number(e.target.value))}>{selected.patrol.map((cell,i)=><option key={i} value={i}>Stop {i+1} · ({cell%columns}, {Math.floor(cell/columns)})</option>)}</select></label>
      <label>Stop behaviour<select value={settings?.behavior??'look-around'} onChange={e=>updateStop(e.target.value==='face'?{behavior:'face',facing:settings?.facing??selected.facing}:{behavior:'look-around'})}><option value="look-around">Look around</option><option value="face">Face chosen direction</option></select></label>
      {settings?.behavior==='face'&&<div className="patrol-compass" role="group" aria-label="Facing at patrol stop">{directions.map(([angle,name,arrow])=><button key={angle} aria-label={name} title={name} aria-pressed={angleOf(settings.facing!)===angle} onClick={()=>{const a=angle*Math.PI/180;updateStop({facing:{x:Math.cos(a),y:Math.sin(a)}});}}>{arrow}</button>)}</div>}
      <label><input type="checkbox" checked={settings?.waitTicks!==undefined} onChange={e=>updateStop({waitTicks:e.target.checked?Math.round(2000/RULES.tickMs):undefined})}/> Custom wait duration</label>
      {settings?.waitTicks!==undefined&&<label>Wait (seconds)<input type="number" min="0.44" max="59.84" step="0.44" value={Number((settings.waitTicks*RULES.tickMs/1000).toFixed(2))} onChange={e=>{const ticks=Math.round(Number(e.target.value)*1000/RULES.tickMs);if(ticks>=1&&ticks<=136)updateStop({waitTicks:ticks});}}/><span>At normal speed; rounded to the nearest 0.44 seconds.</span></label>}
      <p>{settings?.behavior==='face'?'The guard turns to the arrow, then waits before continuing.':'The guard scans left and right based on its arrival direction.'} Without a custom wait, the standard guard wait duration applies. Sounds and sightings can interrupt.</p>
    </fieldset>}
    {frame&&<p>Object and actor edits create a new take and preserve surviving actors’ knowledge. Terrain and boundary doors are edited in Base layout.</p>}
    <p>{draft.searchAreas?'Authored room-search areas retained.':'Automatic connected-floor search area.'} Painting walls or floors resets authored search areas; scenario JSON can define custom rooms.</p></aside></div>
    {(error||(!frame&&validation))&&<p role="alert" className="lab-error">{error||validation}</p>}
    {!frame&&<details><summary>Start a different draft</summary><div className="lab-fields"><label>Width<input type="number" min="5" max="32" value={width} onChange={e=>setWidth(Number(e.target.value))}/></label><label>Height<input type="number" min="5" max="24" value={height} onChange={e=>setHeight(Number(e.target.value))}/></label><button onClick={blank}>Create blank draft</button><button onClick={()=>{setDraft(structuredClone(DEFAULT_SCENARIO));setError('');}}>Restore original draft</button></div><p>These buttons replace the current draft. Export it first if you want to keep a copy.</p></details>
    }
  </section>;
}
