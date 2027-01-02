import {fixtureTool,placeFixtureTemplate} from './fixture-template.ts';
import type {Fixture} from '../game/world/environment.ts';
import {playReadiness} from './play-readiness.ts';
import {PlayReadinessPanel} from './play-readiness-panel.tsx';
import {RoomDetails} from './room-details.tsx';
import {RoomTransformPanel} from './room-transform-panel.tsx';
import {RoomLightingPanel} from './room-lighting-panel.tsx';
import {RoomPresetLibrary} from './room-preset-library.tsx';
import type {RoomPreset} from './room-presets.ts';
import {mansionExample} from '../scenarios/mansion-example.ts';
import { deleteEditorObject } from './delete-editor-object.ts';
import { EDITOR_MODES, type EditorMode } from './editor-mode.ts';
import { ObjectPalette } from './object-palette.tsx';
import { paintLayout, type LayoutTool } from './layout-commands.ts';
import { captureDraftGroup, loadPrefabs, savePrefabs, makePrefab, parsePrefab, placePrefab, type Prefab } from './prefab-library.ts';
import { FixtureInspector } from './fixture-inspector.tsx';
import { isObjectTool, type ObjectTool } from './object-catalog.ts';
import { placeObject, removeObjects } from './object-commands.ts';
import {PersonEditor} from './person-editor.tsx';
import { BoundaryEditor } from './boundary-editor.tsx';
import type { Snapshot } from '../game/simulation/snapshot.ts';
import type { Level } from '../game/world/level.ts';
import type { ReactNode } from 'react';
import { EditorCanvas } from './editor-canvas.tsx';
import { editorObjects, objectKey } from './editor-model.ts';
import type { EditorObject } from './editor-model.ts';
import { RULES } from '../game/config/game-config.ts';
import type { PatrolStopSettings } from '../game/world/level.ts';
import { useState, useEffect, useMemo, useCallback } from 'react';
import type { Scenario } from '../scenarios/scenario.ts';
import { DEFAULT_SCENARIO, parseScenario } from '../scenarios/scenario.ts';

const directions = [[-135,'Up-left','↖'],[-90,'Up','↑'],[-45,'Up-right','↗'],[180,'Left','←'],[0,'Right','→'],[135,'Down-left','↙'],[90,'Down','↓'],[45,'Down-right','↘']] as const;
const angleOf=(v:{x:number;y:number})=>Math.round(Math.atan2(v.y,v.x)*180/Math.PI);

type Tool='copy-object'|'room-preset'|'room'|'resize-canvas'|'floor-rectangle'|'template'|ObjectTool|'edge-wall'|'edge-door'|'erase-edge'|'move'|'wall'|'floor'|'erase-floor'|'player'|'exit'|'data'|'guard'|'patrol'|'door'|'light'|'switch'|'case'|'erase-fixture';
export function Editor({active=true,mode,onModeChange,draft,setDraft,onPlay,onExport,onImport,onUndo,onRedo,canUndo,canRedo,timeline,frame,onPause}: {active?:boolean;mode:EditorMode;onModeChange:(mode:EditorMode)=>void;timeline?:ReactNode;frame?:{level:Level;state:Snapshot};onPause?:()=>void;onUndo:()=>void;onRedo:()=>void;canUndo:boolean;canRedo:boolean;draft:Scenario;setDraft:(s:Scenario)=>void;onPlay:(s:Scenario)=>void;onExport:()=>void;onImport:(file:File)=>void}) {
  const [showDisconnected,setShowDisconnected]=useState(false);
  const readiness=useMemo(()=>playReadiness(draft),[draft]);
  const [copySource,setCopySource]=useState<Fixture>();
  const [selectedRoom,setSelectedRoom]=useState<number>();
  const [roomPreset,setRoomPreset]=useState<RoomPreset>(),[roomTurns,setRoomTurns]=useState(0);
  const [placementRotation,setPlacementRotation]=useState<0|90|180|270>(0);
  const [tool,setTool]=useState<Tool>('move'), [guardId,setGuardId]=useState(draft.guards[0]?.id??''), [error,setError]=useState('');
  const [templates,setTemplates]=useState<Prefab[]>(()=>{try{return loadPrefabs(localStorage);}catch{return [];}}),[template,setTemplate]=useState<Prefab|null>(null);
  const [width,setWidth]=useState(15), [height,setHeight]=useState(11);
  const selected=draft.guards.find(g=>g.id===guardId) ?? draft.guards[0]??{id:'',name:'',spawn:-1,facing:{x:1,y:0},patrol:[] as number[],patrolSettings:undefined};
  const [selectedKey,setSelectedKey]=useState('');
  useEffect(()=>{setSelectedRoom(undefined);setTool('move');setSelectedKey('');setSelectedIds([]);},[mode]);
  const objects=editorObjects(draft);
  const [selectedIds,setSelectedIds]=useState<string[]>([]);
  const selectRoom=useCallback((cell:number|undefined)=>{setSelectedRoom(cell);if(cell!==undefined){setSelectedKey('');setSelectedIds([]);}},[]);
  const chosen=draft.fixtures.filter(f=>selectedIds.includes(f.id)||(!selectedIds.length&&selectedKey===`fixture:${f.id}:`));
  const storeTemplates=(next:Prefab[])=>{try{savePrefabs(localStorage,next);setTemplates(next);}catch(e){setError(`Could not save presets: ${(e as Error).message}`);}};
  const capture=()=>{try{return makePrefab(draft,chosen,chosen.length===1?chosen[0].name:'Object group');}catch(e){setError((e as Error).message);return null;}};

  function selectObject(object:EditorObject) {
    setSelectedRoom(undefined);
    setTool('move');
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
  const validation=useMemo(()=>{try{parseScenario(draft);return '';}catch(e){return (e as Error).message;}},[draft]);
  function paint(cell:number,paintTool:Tool=tool) {
    const tool=paintTool;
    const next=structuredClone(draft);
    setError('');
    if(tool==='copy-object'&&copySource){try{const source={...copySource,...(copySource.kind==='furniture'?{rotation:placementRotation}:{})};setDraft(placeFixtureTemplate(draft,source,cell));}catch(e){setError((e as Error).message);}return;}
    if(['wall','floor','erase-floor','player','exit','data','guard','patrol'].includes(tool)) {
      try{setDraft(paintLayout(draft,tool as LayoutTool,cell,selected.id));if(tool==='patrol')setStopIndex(0);}catch(e){setError((e as Error).message);}return;
    }
    else if(tool==='template'&&template){try{setDraft(placePrefab(next,template,cell));}catch(e){setError((e as Error).message);}return;}
    else if(tool==='erase-fixture') {
      setDraft(removeObjects(next,next.fixtures.filter(f=>f.cell===cell).map(f=>f.id)));return;
    } else if(isObjectTool(tool)) {
      try {setDraft(placeObject(next,tool,cell,placementRotation));} catch(e) {setError((e as Error).message);}
      return;
    } else return;
  }
  function blank() {
    setSelectedRoom(undefined);
    if(!Number.isInteger(width)||!Number.isInteger(height)||width<5||width>32||height<5||height>24){setError('Choose a width of 5–32 and a height of 5–24.');return;}
    const rows=Array.from({length:height},()=> ' '.repeat(width));
    setDraft({schemaVersion:2,boundaries:[],name:'New scenario',seed:42,rows,spawn:-1,exit:-1,objective:-1,guards:[],fixtures:[]});
    setTool('room');setGuardId('A');setStopIndex(0);setSelectedKey('');setSelectedIds([]);setError('');
  }
  function addGuard() {
    if(draft.guards.length>=4)return;
    const occupied=new Set([draft.spawn,...draft.guards.map(g=>g.spawn)]);
    const cell=draft.rows.flatMap((row,y)=>[...row].map((v,x)=>v==='.'?y*columns+x:-1)).find(c=>c>=0&&!occupied.has(c));
    if(cell===undefined){setError('No free floor tile for another guard.');return;}
    const id=['A','B','C','D','E'].find(id=>!draft.guards.some(g=>g.id===id))!;
    setDraft({...draft,guards:[...draft.guards,{id,name:`Guard ${id}`,spawn:cell,facing:{x:1,y:0},patrol:[cell],personality:'balanced'}]});setGuardId(id);
  }
  const activeObject=objects.find(o=>objectKey(o)===selectedKey);
  const [detailTools,setDetailTools]=useState(false);
  const [view,setView]=useState<'top-down'|'isometric'>('isometric');
  const changeMode=(next:EditorMode)=>{setTool('move');setSelectedKey('');setSelectedIds([]);setError('');onModeChange(next);};
  function duplicateFixture(id:string){
    const source=draft.fixtures.find(f=>f.id===id);if(!source)return;
    if(source.kind==='door'&&source.edgeId){setError('Use the Door tool to draw another wall opening.');return;}
    setCopySource(structuredClone(source));setPlacementRotation(source.kind==='furniture'?(source.rotation??0):0);setTool('copy-object');setSelectedKey('');setSelectedIds([]);setError('');
  }
  const rotatingCar=tool==='car'||tool==='copy-object'&&copySource?.kind==='furniture'&&copySource.style==='car';
  const context=activeObject?.kind==='fixture'&&tool==='move'?<div className="object-context" aria-label="Selected object controls"><div className="context-heading"><strong>{activeObject.label}</strong><button aria-label="Close object controls" onClick={()=>setSelectedKey('')}>×</button></div><div className="lab-actions"><button disabled={!!frame} onClick={()=>duplicateFixture(activeObject.id)}>Duplicate</button><button onClick={()=>{setDraft(removeObjects(draft,[activeObject.id]));setSelectedKey('');}}>Delete</button></div><FixtureInspector draft={draft} setDraft={setDraft} selectedKey={selectedKey}/></div>:undefined;
  const modeTools:Tool[]=mode==='layout'?['move','room','edge-wall','edge-door','erase-edge']:mode==='actors'?['move','guard','patrol']:mode==='test'?['move','patrol','erase-fixture']:['move','erase-fixture'];
  useEffect(()=>{
    if(!active)return;
    const shortcut=(e:KeyboardEvent)=>{
      if(e.defaultPrevented||e.altKey||e.isComposing)return;
      if(e.target instanceof Element&&e.target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))return;
      const key=e.key.toLowerCase();
      if(key==='escape'&&!e.metaKey&&!e.ctrlKey){setTool('move');setError('');return;}
      if(key==='v'&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey){e.preventDefault();setTool('move');setSelectedKey('');return;}
      if(key==='r'&&!e.metaKey&&!e.ctrlKey&&rotatingCar&&!frame){e.preventDefault();setPlacementRotation(r=>((r+(e.shiftKey?270:90))%360) as 0|90|180|270);return;}
      if(!(e.metaKey||e.ctrlKey))return;
      const redo=key==='z'&&e.shiftKey||key==='y'&&e.ctrlKey;
      if(key!=='z'&&!redo)return;
      e.preventDefault();setError('');if(redo){if(canRedo)onRedo();}else if(canUndo)onUndo();
    };
    document.addEventListener('keydown',shortcut);return ()=>document.removeEventListener('keydown',shortcut);
  },[active,onUndo,onRedo,canUndo,canRedo,rotatingCar,frame]);
  return <section className="lab-panel level-editor" aria-label="Level editor">
    <header className="editor-header"><div><h1>{draft.name}</h1><span className="editor-subtitle">Level editor{frame?' · Editing a replay take':''}</span></div><div className="lab-actions"><button disabled={!canUndo} onClick={()=>{setError('');onUndo();}} title="Undo (⌘Z / Ctrl+Z)">Undo</button><button disabled={!canRedo} onClick={()=>{setError('');onRedo();}} title="Redo (⇧⌘Z / Ctrl+Shift+Z)">Redo</button>{!frame&&<button onClick={onExport} disabled={!!validation}>Export level</button>}<button className="primary" disabled={!!validation} onClick={()=>onPlay(parseScenario(draft))}>Play level</button></div></header>
    <nav className="editor-modes" aria-label="Editor modes">{EDITOR_MODES.map((m,i)=><button key={m.id} aria-pressed={mode===m.id} onClick={()=>changeMode(m.id)}><span>{i+1}</span>{m.label}</button>)}</nav>
    <div className="guided-workspace"><div className="editor-stage"><div className="canvas-toolbar"><div className="editor-tools" aria-label="Painting tools">{[...modeTools,...(mode==='layout'&&detailTools?['resize-canvas','floor-rectangle','wall','floor','erase-floor','player','exit','data'] as Tool[]:[])].map(t=><button key={t} title={t==='move'?'Select / move (V)':undefined} aria-keyshortcuts={t==='move'?'V':undefined} aria-pressed={tool===t} onClick={()=>{setTool(t);setSelectedKey('');}}>{t==='move'?'Select / move':t==='room'?'Draw room':t==='edge-wall'?'Wall':t==='edge-door'?'Door':t==='erase-edge'?'Remove wall / door':t==='wall'?'Solid wall tile':t.replaceAll('-',' ')}</button>)}{mode==='layout'&&<button aria-expanded={detailTools} onClick={()=>{if(detailTools&&!modeTools.includes(tool))setTool('move');setDetailTools(v=>!v);}}>More tools</button>}</div><div className="lab-actions"><button aria-pressed={view==='isometric'} onClick={()=>setView('isometric')}>Isometric</button><button aria-pressed={view==='top-down'} onClick={()=>setView('top-down')}>Top-down</button></div></div>
<EditorCanvas prefab={tool==='template'&&template&&!frame?template:undefined} copySource={tool==='copy-object'?copySource:undefined} diagnosticCells={!frame&&mode==='layout'&&showDisconnected?readiness.disconnectedCells:undefined} selectedRoom={selectedRoom} onSelectRoom={selectRoom} roomPreset={tool==='room-preset'?roomPreset:undefined} roomTurns={roomTurns} placementTool={tool==='copy-object'&&copySource?fixtureTool(copySource):isObjectTool(tool)?tool:undefined} placementRotation={placementRotation} roomTool={tool==='room'&&!frame} resizeCanvas={tool==='resize-canvas'&&!frame} floorRectangle={tool==='floor-rectangle'&&!frame} terrainTool={tool==='floor'||tool==='wall'||tool==='erase-floor'?tool:undefined} moveBoundaries={mode==='layout'&&!frame} edgeTool={!frame&&(tool==='edge-wall'||tool==='edge-door'||tool==='erase-edge')?tool:undefined} draft={draft} frame={frame} onPause={onPause} moveMode={tool==='move'} selectedKey={selectedKey} guardId={selected.id} stopIndex={activeStop} onSelect={selectObject} onDelete={o=>{try{const next=deleteEditorObject(draft,o);if(frame)parseScenario(next);setDraft(next);setSelectedKey('');setSelectedIds([]);setError('');}catch(e){setError((e as Error).message);}}} onMove={setDraft} onPaint={paint} onPlace={(t,cell)=>paint(cell,tool==='copy-object'?'copy-object':t)} view={view} context={context} onError={setError}/>
    {tool==='copy-object'&&copySource&&<div className="lab-actions"><strong>Copy of {copySource.name}</strong><span>Click to place copies · V or Esc to finish</span>{copySource.kind==='switch'&&<span>Copied switches start with no linked lights.</span>}{rotatingCar&&<><button onClick={()=>setPlacementRotation(r=>((r+270)%360) as 0|90|180|270)}>↶ Rotate copy</button><button onClick={()=>setPlacementRotation(r=>((r+90)%360) as 0|90|180|270)}>↷ Rotate copy</button></>}<button onClick={()=>setTool('move')}>Finish copying</button></div>}
    <div className="editor-status"><span>{tool==='room'?'Drag empty space to build a room · Select its floor to move · Handles resize walls · V selects · Esc cancels':tool==='edge-door'?'Click a wall to insert a door · Hover to preview':tool==='erase-edge'?'Remove a wall to join rooms · Removing a door restores its wall':tool==='resize-canvas'?'Drag the blue canvas edges or corners · Existing content is protected · Esc cancels':tool==='floor-rectangle'?'Drag to draw · Outer edges resize · Middle moves · Delete removes selection · Esc cancels':tool==='move'?EDITOR_MODES.find(m=>m.id===mode)?.hint:`${tool==='copy-object'?`Copy of ${copySource?.name}`:tool==='template'?template?.name:tool} selected · Click a tile to place · Select / move to finish`}</span><span>{validation?'Layout needs attention':'✓ Ready to test'}</span></div>
    {mode==='test'&&timeline}
    </div><aside className="guided-inspector" onPointerDown={onPause} onFocusCapture={onPause}>
    {mode==='layout'&&<>{!frame&&<PlayReadinessPanel readiness={readiness} validation={validation} showDisconnected={showDisconnected} onShowDisconnected={setShowDisconnected} onChoose={t=>{setTool(t);setDetailTools(true);setSelectedRoom(undefined);setSelectedKey('');setSelectedIds([]);setError('');if(t==='edge-door')setShowDisconnected(true);}}/>}<RoomDetails draft={draft} cell={selectedRoom} onChange={setDraft} onClear={()=>setSelectedRoom(undefined)}/>{tool==='room-preset'&&<div className="lab-actions"><strong>{roomPreset?.name} · {roomTurns*90}°</strong><button onClick={()=>setRoomTurns(t=>(t+3)%4)}>↶ Rotate room</button><button onClick={()=>setRoomTurns(t=>(t+1)%4)}>↷ Rotate room</button><button onClick={()=>setTool('move')}>Cancel placement</button></div>}<RoomPresetLibrary selectedCell={selectedRoom} onSelectRoom={selectRoom} draft={draft} onChoose={p=>{setRoomPreset(p);setRoomTurns(0);setTool('room-preset');setSelectedKey('');}}/><RoomTransformPanel selectedCell={selectedRoom} onSelectRoom={selectRoom} draft={draft} onChange={setDraft}/><RoomLightingPanel selectedCell={selectedRoom} onSelectRoom={selectRoom} draft={draft} onChange={setDraft}/><h2>Build your house</h2><p><strong>1. Draw rooms.</strong> Drag to build floors and walls together. Adjacent rooms share a wall.</p><p><strong>2. Connect them.</strong> Choose Door and click a wall. Remove a dividing wall to join rooms.</p><p><strong>3. Make it yours.</strong> Furnish in Objects, then add People and test.</p><p>Press V and click a room’s floor to select it. Drag its middle to move the room and contents; drag a handle to resize rectangular rooms. Objects and routes are protected. More tools includes floor painting, canvas size and mission markers.</p>    {!frame&&<>
    <div className="lab-fields"><label>Scenario name<input value={draft.name} maxLength={100} onChange={e=>setDraft({...draft,name:e.target.value})}/></label><label>Simulation seed<input type="number" min="0" max="4294967295" value={draft.seed} onChange={e=>setDraft({...draft,seed:Number(e.target.value)})}/></label><button onClick={onExport} disabled={!!validation}>Export scenario</button><label className="file-control">Import scenario<input type="file" accept=".json,application/json" onChange={e=>{if(e.target.files?.[0])onImport(e.target.files[0]);e.target.value='';}}/></label></div>
    </>}
<BoundaryEditor draft={draft} onChange={setDraft}/></>}
    {(mode==='objects'||mode==='test')&&<>{rotatingCar&&<div className="lab-actions" aria-label="Placement rotation"><span>Car rotation · {placementRotation}° · R / Shift+R</span><button onClick={()=>setPlacementRotation(r=>((r+270)%360) as 0|90|180|270)}>↶ Rotate left</button><button onClick={()=>setPlacementRotation(r=>((r+90)%360) as 0|90|180|270)}>↷ Rotate right</button></div>}<ObjectPalette tool={tool} onChoose={t=>{setTool(t);setSelectedKey('');}}/><details><summary>Presets &amp; groups</summary>    {<div className="lab-actions"><button disabled={!chosen.length||!!frame} onClick={()=>{if(chosen.length===1){duplicateFixture(chosen[0].id);return;}try{setTemplate(captureDraftGroup(draft,chosen.map(f=>f.id)));setTool('template');setSelectedKey('');setError('');}catch(e){setError((e as Error).message);}}}>Duplicate selected</button><button disabled={!chosen.length} onClick={()=>{const p=capture();if(p)storeTemplates([...templates,p]);}}>Save object preset</button>{templates.map((f,i)=><span key={i}><button aria-pressed={tool==='template'&&template===f} onClick={()=>{setTemplate(f);setTool('template');}}>{f.name}</button><button aria-label={`Remove preset ${f.name}`} onClick={()=>storeTemplates(templates.filter((_,j)=>i!==j))}>×</button></span>)}{tool==='template'&&<p>Click an empty floor tile to place a copy. Links within the group are preserved. External links are cleared. Presets are saved in this browser.</p>}</div>}
    <details><summary>Object selection and preset files</summary><p>Select several objects to duplicate, save or remove together. Copies are placed relative to the first object.</p>{draft.fixtures.map(f=><label className="toggle" key={f.id}><input type="checkbox" checked={selectedIds.includes(f.id)} onChange={e=>setSelectedIds(ids=>e.target.checked?[...ids,f.id]:ids.filter(id=>id!==f.id))}/>{f.name}</label>)}<button onClick={()=>setSelectedIds([])}>Clear selection</button><button disabled={!chosen.length} onClick={()=>{setDraft(removeObjects(draft,chosen.map(f=>f.id)));setSelectedIds([]);}}>Remove selected group</button><label>Import prefab<input type="file" accept=".json" onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;try{const p=parsePrefab(JSON.parse(await file.text()));storeTemplates([...templates,p]);}catch(error){setError((error as Error).message);}}}/></label>{templates.map((p,i)=><button key={i} onClick={()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='prefab.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),0);}}>Export {p.name}</button>)}</details>
</details></>}
    <label>Selected object<select value={objects.some(o=>objectKey(o)===selectedKey)?selectedKey:''} onChange={e=>{const o=objects.find(o=>objectKey(o)===e.target.value);if(o){selectObject(o);setTool('move');}}}><option value="">Select an object…</option>{objects.map(o=><option key={objectKey(o)} value={objectKey(o)}>{o.label}</option>)}</select></label>
    {(mode==='actors'||mode==='test')&&<><h2>Actor routines</h2><PersonEditor draft={draft} onChange={setDraft} frame={!!frame} selectedId={activeObject&&(activeObject.kind==='civilian'||activeObject.kind==='guard')?activeObject.id:undefined}/>{draft.guards.length>0&&<details><summary>Advanced patrol controls</summary><h2>Patrol route</h2><label>Selected guard<select value={selected.id} onChange={e=>{setGuardId(e.target.value);setStopIndex(0);}}>{draft.guards.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label><label>{frame?'Facing now':'Starting direction'}<select value={Math.round(Math.atan2(selected.facing.y,selected.facing.x)*180/Math.PI)} onChange={e=>{const a=Number(e.target.value)*Math.PI/180;updateGuard({facing:{x:Math.cos(a),y:Math.sin(a)}});}}>{[[0,'Right'],[45,'Down-right'],[90,'Down'],[135,'Down-left'],[180,'Left'],[-135,'Up-left'],[-90,'Up'],[-45,'Up-right']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    <p>Use the patrol tool to add or remove stops in click order. Each guard needs at least one stop.</p><button onClick={()=>updateGuard({patrol:[selected.spawn],patrolSettings:undefined})}>Reset patrol to spawn</button><div className="lab-actions"><button disabled={draft.guards.length>=4} onClick={addGuard}>Add guard</button><button disabled={draft.guards.length===1} onClick={()=>setDraft({...draft,guards:draft.guards.filter(g=>g.id!==selected.id)})}>Remove guard</button></div>
    {activeStop>=0&&<fieldset className="patrol-stop-controls"><legend>Patrol stop settings</legend>
      <label>Patrol stop<select value={activeStop} onChange={e=>setStopIndex(Number(e.target.value))}>{selected.patrol.map((cell,i)=><option key={i} value={i}>{cell<0?'Place the guard to start its route':`Stop ${i+1} · (${cell%columns}, ${Math.floor(cell/columns)})`}</option>)}</select></label>
      <label>Stop behaviour<select value={settings?.behavior??'look-around'} onChange={e=>updateStop(e.target.value==='face'?{behavior:'face',facing:settings?.facing??selected.facing}:{behavior:'look-around'})}><option value="look-around">Look around</option><option value="face">Face chosen direction</option></select></label>
      {settings?.behavior==='face'&&<div className="patrol-compass" role="group" aria-label="Facing at patrol stop">{directions.map(([angle,name,arrow])=><button key={angle} aria-label={name} title={name} aria-pressed={angleOf(settings.facing!)===angle} onClick={()=>{const a=angle*Math.PI/180;updateStop({facing:{x:Math.cos(a),y:Math.sin(a)}});}}>{arrow}</button>)}</div>}
      <label><input type="checkbox" checked={settings?.waitTicks!==undefined} onChange={e=>updateStop({waitTicks:e.target.checked?Math.round(2000/RULES.tickMs):undefined})}/> Custom wait duration</label>
      {settings?.waitTicks!==undefined&&<label>Wait (seconds)<input type="number" min="0.44" max="59.84" step="0.44" value={Number((settings.waitTicks*RULES.tickMs/1000).toFixed(2))} onChange={e=>{const ticks=Math.round(Number(e.target.value)*1000/RULES.tickMs);if(ticks>=1&&ticks<=136)updateStop({waitTicks:ticks});}}/><span>At normal speed; rounded to the nearest 0.44 seconds.</span></label>}
      <p>{settings?.behavior==='face'?'The guard turns to the arrow, then waits before continuing.':'The guard scans left and right based on its arrival direction.'} Without a custom wait, the standard guard wait duration applies. Sounds and sightings can interrupt.</p>
    </fieldset>}
</details>}</>}
    </aside></div>
    {(error||(!frame&&validation))&&<p role="alert" className="lab-error">{error||validation}</p>}
    {mode==='layout'&&!frame&&<details><summary>Start a different draft</summary><div className="lab-fields"><label>Canvas width<input type="number" min="5" max="32" value={width} onChange={e=>setWidth(Number(e.target.value))}/></label><label>Canvas height<input type="number" min="5" max="24" value={height} onChange={e=>setHeight(Number(e.target.value))}/></label><button onClick={blank}>Create empty canvas</button><button onClick={()=>{setSelectedRoom(undefined);setDraft(mansionExample());setError('');}}>Load mansion behaviour example</button><button onClick={()=>{setSelectedRoom(undefined);setDraft(structuredClone(DEFAULT_SCENARIO));setError('');}}>Restore original draft</button></div><p>Dimensions set the canvas size, not the room shape. Paint any connected footprint within it. These buttons replace the current draft. Export it first if you want to keep a copy.</p></details>
    }
  </section>;
}
