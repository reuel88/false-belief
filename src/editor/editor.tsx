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

type Tool='lamp'|'chair'|'counter'|'desk'|'cabinet'|'edge-wall'|'edge-door'|'erase-edge'|'move'|'wall'|'floor'|'player'|'exit'|'data'|'guard'|'patrol'|'door'|'light'|'switch'|'case'|'erase-fixture';
export function Editor({draft,setDraft,onPlay,onExport,onImport,onUndo,onRedo,canUndo,canRedo,timeline,frame,onPause}: {timeline?:ReactNode;frame?:{level:Level;state:Snapshot};onPause?:()=>void;onUndo:()=>void;onRedo:()=>void;canUndo:boolean;canRedo:boolean;draft:Scenario;setDraft:(s:Scenario)=>void;onPlay:(s:Scenario)=>void;onExport:()=>void;onImport:(file:File)=>void}) {
  const [tool,setTool]=useState<Tool>('move'), [guardId,setGuardId]=useState(draft.guards[0].id), [error,setError]=useState('');
  const [width,setWidth]=useState(15), [height,setHeight]=useState(11);
  const selected=draft.guards.find(g=>g.id===guardId) ?? draft.guards[0];
  const [selectedKey,setSelectedKey]=useState('');
  const objects=editorObjects(draft);
  function selectObject(object:EditorObject) {
    setSelectedKey(objectKey(object));
    if(object.kind==='guard'||object.kind==='patrol')setGuardId(object.id);
    if(object.kind==='patrol')setStopIndex(object.index);
  }
  const selectedSwitch=draft.fixtures.find(f=>f.kind==='switch'&&selectedKey===`fixture:${f.id}:`);
  const selectedLight=draft.fixtures.find(f=>f.kind==='light'&&selectedKey===`fixture:${f.id}:`);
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
    const next=structuredClone(draft), x=cell%columns, y=Math.floor(cell/columns);
    const floor=next.rows[y][x]==='.';
    setError('');
    if(tool==='wall') {
      const occupied=[next.spawn,next.exit,next.objective,...next.guards.flatMap(g=>[g.spawn,...g.patrol]),...(next.civilians??[]).flatMap(c=>[c.spawn,c.safeCell,c.reportPost,...c.routine.map(r=>r.cell)]),...next.fixtures.flatMap(f=>f.kind==='case'?[f.cell,f.movedCell]:[f.cell])];
      if(occupied.includes(cell)){setError('Move the marker, patrol stop, or fixture before placing a wall here.');return;}
      next.rows[y]=next.rows[y].slice(0,x)+'#'+next.rows[y].slice(x+1);delete next.searchAreas;
    }else if(tool==='floor') {next.rows[y]=next.rows[y].slice(0,x)+'.'+next.rows[y].slice(x+1);delete next.searchAreas;}
    else if(!floor){setError('Choose a floor tile.');return;}
    else if(tool==='player')next.spawn=cell;
    else if(tool==='exit')next.exit=cell;
    else if(tool==='data')next.objective=cell;
    else if(tool==='guard')next.guards=next.guards.map(g=>g.id===selected.id?{...g,spawn:cell}:g);
    else if(tool==='patrol') {
      next.guards=next.guards.map(g=>{
        if(g.id!==selected.id)return g;
        const index=g.patrol.indexOf(cell), stops=g.patrol.map((_,i)=>g.patrolSettings?.[i]??null);
        setStopIndex(index<0?g.patrol.length:0);
        return {...g,patrol:index<0?[...g.patrol,cell]:g.patrol.filter((_,i)=>i!==index),patrolSettings:index<0?[...stops,null]:stops.filter((_,i)=>i!==index)};
      });
    }
    else if(tool==='erase-fixture')next.fixtures=next.fixtures.filter(f=>f.cell!==cell);
    else {
      const id=`${tool}-${cell}`;
      next.fixtures=next.fixtures.filter(f=>f.cell!==cell);
      if(tool==='chair'||tool==='counter'||tool==='desk'||tool==='cabinet'){if([next.spawn,next.exit,next.objective,...next.guards.flatMap(g=>[g.spawn,...g.patrol])].includes(cell)){setError('Place furniture away from actors, objectives and patrol stops.');return;}next.fixtures.push({id,name:tool,kind:'furniture',style:tool,cover:tool==='chair'?'none':tool==='cabinet'?'tall':'low',cell});}
      else if(tool==='case') {
        const neighbour=[cell-1,cell+1,cell-columns,cell+columns].find(c=>c>=0&&c<columns*next.rows.length&&Math.abs(c%columns-x)+Math.abs(Math.floor(c/columns)-y)===1&&next.rows[Math.floor(c/columns)][c%columns]==='.');
        if(neighbour===undefined){setError('A supply case needs an adjacent floor tile to move onto.');return;}
        next.fixtures.push({id,name:'supply case',kind:'case',cell,movedCell:neighbour});
      }else if(tool==='switch')next.fixtures.push({id,name:'light switch',kind:'switch',cell,lightIds:[]});
      else if(tool==='lamp')next.fixtures.push({id,name:'floor lamp',kind:'light',cell,radius:3,mounting:'lamp'});
      else if(tool==='light')next.fixtures.push({id,name:'ceiling light',kind:'light',cell,radius:3,mounting:'ceiling'});
      else next.fixtures.push({id,name:'door',kind:'door',cell});
    }
    if(next.boundaries)next.boundaries=next.boundaries.filter(e=>e.kind!=='door'||next.fixtures.some(f=>f.kind==='door'&&f.edgeId===e.id));
    const lightIds=new Set(next.fixtures.filter(f=>f.kind==='light').map(f=>f.id));
    next.fixtures=next.fixtures.map(f=>f.kind==='switch'?{...f,lightIds:f.lightIds.filter(id=>lightIds.has(id))}:f);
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
  return <section className="lab-panel" aria-label="Level editor" onKeyDown={e=>{
    if(!(e.metaKey||e.ctrlKey)||e.key.toLowerCase()!=='z'||(e.target instanceof HTMLElement&&['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)))return;
    e.preventDefault();setError('');if(e.shiftKey)onRedo();else onUndo();
  }}>
    <div className="lab-heading"><div><h1>Level editor</h1><p>{frame?'Scrub to a moment, then drag or edit the guard settings. Each change creates a new take.':'Arrange the base layout, then test it or play forward on the timeline.'}</p></div>{!frame&&<button className="primary" disabled={!!validation} onClick={()=>onPlay(parseScenario(draft))}>Test from start</button>}</div>
    {!frame&&<>
    <div className="lab-fields"><label>Scenario name<input value={draft.name} maxLength={100} onChange={e=>setDraft({...draft,name:e.target.value})}/></label><label>Simulation seed<input type="number" min="0" max="4294967295" value={draft.seed} onChange={e=>setDraft({...draft,seed:Number(e.target.value)})}/></label><button onClick={onExport} disabled={!!validation}>Export scenario</button><label className="file-control">Import scenario<input type="file" accept=".json,application/json" onChange={e=>{if(e.target.files?.[0])onImport(e.target.files[0]);e.target.value='';}}/></label></div>
    </>}
    <div className="lab-actions"><button disabled={!canUndo} onClick={()=>{setError('');onUndo();}}>Undo</button><button disabled={!canRedo} onClick={()=>{setError('');onRedo();}}>Redo</button></div>
    <div className="editor-layout"><div><div className="editor-tools" aria-label="Painting tools">{((frame?['move','patrol']:['move','chair','counter','desk','cabinet','edge-wall','edge-door','erase-edge','wall','floor','player','exit','data','guard','patrol','door','light','lamp','switch','case','erase-fixture']) as Tool[]).map(t=><button key={t} aria-pressed={tool===t} onClick={()=>setTool(t)}>{t==='light'?'Ceiling light':t==='move'?'Select / move':t==='guard'?`Guard ${selected.id}`:t==='patrol'?`${selected.id} patrol`:t.replace('-',' ')}</button>)}</div>
    {!frame&&<p>Edge tools: click an edge or drag across edges to paint. Each segment can be undone. Leave an opening or use a door to keep rooms connected.</p>}
    {!frame&&<BoundaryEditor draft={draft} onChange={setDraft}/>}
    <EditorCanvas edgeTool={!frame&&(tool==='edge-wall'||tool==='edge-door'||tool==='erase-edge')?tool:undefined} draft={draft} frame={frame} onPause={onPause} moveMode={tool==='move'||!!frame&&tool!=='patrol'} selectedKey={selectedKey} guardId={selected.id} stopIndex={activeStop} onSelect={selectObject} onMove={setDraft} onPaint={paint} onError={setError}/>
    {timeline}
    <p>Drag symbols to move objects. Numbered handles move the selected guard’s patrol stops. Click a guard or stop to edit its settings. Green previews are valid; red previews cannot be placed. Focus an object and use arrow keys to move it, or Escape to cancel a drag.</p></div>
    <aside onPointerDown={onPause} onFocusCapture={onPause}><label>Selected object<select value={objects.some(o=>objectKey(o)===selectedKey)?selectedKey:''} onChange={e=>{const o=objects.find(o=>objectKey(o)===e.target.value);if(o){selectObject(o);setTool('move');}}}><option value="">Select an object…</option>{objects.map(o=><option key={objectKey(o)} value={objectKey(o)}>{o.label}</option>)}</select></label>{selectedLight?.kind==='light'&&<fieldset disabled={!!frame}><legend>{selectedLight.mounting==='ceiling'?'Ceiling light':'Lamp'}</legend><label>Light radius (tiles)<input type="number" min="1" max="15" value={selectedLight.radius} onChange={e=>{const radius=Number(e.target.value);if(Number.isInteger(radius)&&radius>=1&&radius<=15)setDraft({...draft,fixtures:draft.fixtures.map(f=>f.id===selectedLight.id?{...selectedLight,radius}:f)});}}/></label><p>{draft.fixtures.find(f=>f.kind==='switch'&&f.lightIds.includes(selectedLight.id))?.name??(selectedLight.mounting==='ceiling'?'No switch linked. Select a wall switch and tick this light under Linked lights.':'Operated directly with E. You can optionally link a wall switch.')}</p></fieldset>}{selectedSwitch?.kind==='switch'&&<fieldset disabled={!!frame}><legend>Linked lights</legend><p>Select lights controlled by this switch. Place switches beside solid walls near doors. One switch can control several ceiling lights.</p>{draft.fixtures.filter(f=>f.kind==='light').map(light=><label className="toggle" key={light.id}><input type="checkbox" checked={selectedSwitch.lightIds.includes(light.id)} disabled={draft.fixtures.some(f=>f.kind==='switch'&&f.id!==selectedSwitch.id&&f.lightIds.includes(light.id))} onChange={e=>setDraft({...draft,fixtures:draft.fixtures.map(f=>f.id===selectedSwitch.id?{...selectedSwitch,lightIds:e.target.checked?[...selectedSwitch.lightIds,light.id]:selectedSwitch.lightIds.filter(id=>id!==light.id)}:f)})}/>{light.name} ({light.cell%columns}, {Math.floor(light.cell/columns)})</label>)}{selectedSwitch.lightIds.length===0&&<p>No lights linked yet.</p>}</fieldset>}<p>Player and exit can share a tile. Patrol routes can cross objects.</p><CivilianEditor draft={draft} onChange={setDraft} frame={!!frame}/><h2>Guard route</h2><label>Selected guard<select value={selected.id} onChange={e=>{setGuardId(e.target.value);setStopIndex(0);}}>{draft.guards.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label><label>{frame?'Facing now':'Starting direction'}<select value={Math.round(Math.atan2(selected.facing.y,selected.facing.x)*180/Math.PI)} onChange={e=>{const a=Number(e.target.value)*Math.PI/180;updateGuard({facing:{x:Math.cos(a),y:Math.sin(a)}});}}>{[[0,'Right'],[45,'Down-right'],[90,'Down'],[135,'Down-left'],[180,'Left'],[-135,'Up-left'],[-90,'Up'],[-45,'Up-right']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    <p>Use the patrol tool to add or remove stops in click order. Each guard needs at least one stop.</p><button onClick={()=>updateGuard({patrol:[selected.spawn],patrolSettings:undefined})}>Reset patrol to spawn</button><div className="lab-actions"><button disabled={!!frame||draft.guards.length>=4} onClick={addGuard}>Add guard</button><button disabled={!!frame||draft.guards.length===1} onClick={()=>setDraft({...draft,guards:draft.guards.filter(g=>g.id!==selected.id)})}>Remove guard</button></div>
    {activeStop>=0&&<fieldset className="patrol-stop-controls"><legend>Patrol stop settings</legend>
      <label>Patrol stop<select value={activeStop} onChange={e=>setStopIndex(Number(e.target.value))}>{selected.patrol.map((cell,i)=><option key={i} value={i}>Stop {i+1} · ({cell%columns}, {Math.floor(cell/columns)})</option>)}</select></label>
      <label>Stop behaviour<select value={settings?.behavior??'look-around'} onChange={e=>updateStop(e.target.value==='face'?{behavior:'face',facing:settings?.facing??selected.facing}:{behavior:'look-around'})}><option value="look-around">Look around</option><option value="face">Face chosen direction</option></select></label>
      {settings?.behavior==='face'&&<div className="patrol-compass" role="group" aria-label="Facing at patrol stop">{directions.map(([angle,name,arrow])=><button key={angle} aria-label={name} title={name} aria-pressed={angleOf(settings.facing!)===angle} onClick={()=>{const a=angle*Math.PI/180;updateStop({facing:{x:Math.cos(a),y:Math.sin(a)}});}}>{arrow}</button>)}</div>}
      <label><input type="checkbox" checked={settings?.waitTicks!==undefined} onChange={e=>updateStop({waitTicks:e.target.checked?Math.round(2000/RULES.tickMs):undefined})}/> Custom wait duration</label>
      {settings?.waitTicks!==undefined&&<label>Wait (seconds)<input type="number" min="0.44" max="59.84" step="0.44" value={Number((settings.waitTicks*RULES.tickMs/1000).toFixed(2))} onChange={e=>{const ticks=Math.round(Number(e.target.value)*1000/RULES.tickMs);if(ticks>=1&&ticks<=136)updateStop({waitTicks:ticks});}}/><span>At normal speed; rounded to the nearest 0.44 seconds.</span></label>}
      <p>{settings?.behavior==='face'?'The guard turns to the arrow, then waits before continuing.':'The guard scans left and right based on its arrival direction.'} Without a custom wait, the standard guard wait duration applies. Sounds and sightings can interrupt.</p>
    </fieldset>}
    {frame&&<p>Terrain and adding/removing objects are edited in Base layout. This frame keeps the guards’ existing knowledge.</p>}
    <p>{draft.searchAreas?'Authored room-search areas retained.':'Automatic connected-floor search area.'} Painting walls or floors resets authored search areas; scenario JSON can define custom rooms.</p></aside></div>
    {(error||(!frame&&validation))&&<p role="alert" className="lab-error">{error||validation}</p>}
    {!frame&&<details><summary>Start a different draft</summary><div className="lab-fields"><label>Width<input type="number" min="5" max="32" value={width} onChange={e=>setWidth(Number(e.target.value))}/></label><label>Height<input type="number" min="5" max="24" value={height} onChange={e=>setHeight(Number(e.target.value))}/></label><button onClick={blank}>Create blank draft</button><button onClick={()=>{setDraft(structuredClone(DEFAULT_SCENARIO));setError('');}}>Restore original draft</button></div><p>These buttons replace the current draft. Export it first if you want to keep a copy.</p></details>
    }
  </section>;
}
