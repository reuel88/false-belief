import { useState } from 'react';
import type { Scenario } from './scenario.ts';
import { DEFAULT_SCENARIO, parseScenario } from './scenario.ts';
import { PERSONALITIES } from '../game/personality.ts';
import type { PersonalityId } from '../game/personality.ts';

type Tool='wall'|'floor'|'player'|'exit'|'data'|'guard'|'patrol'|'door'|'light'|'case'|'erase-fixture';
export function Editor({draft,setDraft,onPlay,onExport,onImport}: {draft:Scenario;setDraft:(s:Scenario)=>void;onPlay:(s:Scenario)=>void;onExport:()=>void;onImport:(file:File)=>void}) {
  const [tool,setTool]=useState<Tool>('wall'), [guardId,setGuardId]=useState(draft.guards[0].id), [error,setError]=useState('');
  const [width,setWidth]=useState(15), [height,setHeight]=useState(11);
  const selected=draft.guards.find(g=>g.id===guardId) ?? draft.guards[0];
  const columns=draft.rows[0].length;
  const updateGuard=(patch:Partial<Scenario['guards'][number]>)=>setDraft({...draft,guards:draft.guards.map(g=>g.id===selected.id?{...g,...patch}:g)});
  let validation='';try{parseScenario(draft);}catch(e){validation=(e as Error).message;}
  function paint(cell:number) {
    const next=structuredClone(draft), x=cell%columns, y=Math.floor(cell/columns);
    const floor=next.rows[y][x]==='.';
    setError('');
    if(tool==='wall') {
      const occupied=[next.spawn,next.exit,next.objective,...next.guards.flatMap(g=>[g.spawn,...g.patrol]),...next.fixtures.flatMap(f=>f.kind==='case'?[f.cell,f.movedCell]:[f.cell])];
      if(occupied.includes(cell)){setError('Move the marker, patrol stop, or fixture before placing a wall here.');return;}
      next.rows[y]=next.rows[y].slice(0,x)+'#'+next.rows[y].slice(x+1);delete next.searchAreas;
    }else if(tool==='floor') {next.rows[y]=next.rows[y].slice(0,x)+'.'+next.rows[y].slice(x+1);delete next.searchAreas;}
    else if(!floor){setError('Choose a floor tile.');return;}
    else if(tool==='player')next.spawn=cell;
    else if(tool==='exit')next.exit=cell;
    else if(tool==='data')next.objective=cell;
    else if(tool==='guard')next.guards=next.guards.map(g=>g.id===selected.id?{...g,spawn:cell}:g);
    else if(tool==='patrol')next.guards=next.guards.map(g=>g.id===selected.id?{...g,patrol:g.patrol.includes(cell)?g.patrol.filter(c=>c!==cell):[...g.patrol,cell]}:g);
    else if(tool==='erase-fixture')next.fixtures=next.fixtures.filter(f=>f.cell!==cell);
    else {
      const id=`${tool}-${cell}`;
      next.fixtures=next.fixtures.filter(f=>f.cell!==cell);
      if(tool==='case') {
        const neighbour=[cell-1,cell+1,cell-columns,cell+columns].find(c=>c>=0&&c<columns*next.rows.length&&Math.abs(c%columns-x)+Math.abs(Math.floor(c/columns)-y)===1&&next.rows[Math.floor(c/columns)][c%columns]==='.');
        if(neighbour===undefined){setError('A supply case needs an adjacent floor tile to move onto.');return;}
        next.fixtures.push({id,name:'supply case',kind:'case',cell,movedCell:neighbour});
      }else if(tool==='light')next.fixtures.push({id,name:'lamp',kind:'light',cell,radius:3});
      else next.fixtures.push({id,name:'door',kind:'door',cell});
    }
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
  return <section className="lab-panel" aria-label="Level editor">
    <div className="lab-heading"><div><h1>Level editor</h1><p>Choose a tool, then click a tile. Changes stay in the draft until you play this scenario.</p></div><button className="primary" disabled={!!validation} onClick={()=>onPlay(parseScenario(draft))}>Play this scenario</button></div>
    <div className="lab-fields"><label>Scenario name<input value={draft.name} maxLength={100} onChange={e=>setDraft({...draft,name:e.target.value})}/></label><label>Simulation seed<input type="number" min="0" max="4294967295" value={draft.seed} onChange={e=>setDraft({...draft,seed:Number(e.target.value)})}/></label><button onClick={onExport} disabled={!!validation}>Export scenario</button><label className="file-control">Import scenario<input type="file" accept=".json,application/json" onChange={e=>{if(e.target.files?.[0])onImport(e.target.files[0]);e.target.value='';}}/></label></div>
    <div className="editor-layout"><div><div className="editor-tools" aria-label="Painting tools">{(['wall','floor','player','exit','data','guard','patrol','door','light','case','erase-fixture'] as Tool[]).map(t=><button key={t} aria-pressed={tool===t} onClick={()=>setTool(t)}>{t==='guard'?`Guard ${selected.id}`:t==='patrol'?`${selected.id} patrol`:t.replace('-',' ')}</button>)}</div>
    <div className="editor-grid" style={{gridTemplateColumns:`repeat(${columns},minmax(0,1fr))`}} aria-label="Editable map">{draft.rows.flatMap((row,y)=>[...row].map((v,x)=>{
      const c=y*columns+x, guard=draft.guards.find(g=>g.spawn===c),fixture=draft.fixtures.find(f=>f.cell===c),stop=selected.patrol.indexOf(c);
      const markers=[c===draft.spawn?'P':'',c===draft.exit?'E':'',c===draft.objective?'◆':'',guard?.id??'',fixture?.kind==='door'?'D':fixture?.kind==='light'?'L':fixture?.kind==='case'?'C':''].filter(Boolean).join(' ');
      return <button key={c} className={v==='#'?'wall':'floor'} aria-label={`Tile ${x}, ${y}: ${v==='#'?'wall':'floor'}${markers?' '+markers:''}${stop>=0?`, patrol stop ${stop+1}`:''}`} title={`(${x}, ${y}) ${markers}`} onClick={()=>paint(c)}>{markers}{stop>=0&&<small>{stop+1}</small>}</button>;
    }))}</div><p>P player · E exit · ◆ data · A–D guards · D door · L lamp · C case. Small numbers show the selected guard’s patrol order.</p></div>
    <aside><h2>Guard route</h2><label>Selected guard<select value={selected.id} onChange={e=>setGuardId(e.target.value)}>{draft.guards.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label><label>Personality<select value={selected.personality??'balanced'} onChange={e=>updateGuard({personality:e.target.value as PersonalityId})}>{Object.values(PERSONALITIES).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>Starting direction<select value={Math.round(Math.atan2(selected.facing.y,selected.facing.x)*180/Math.PI)} onChange={e=>{const a=Number(e.target.value)*Math.PI/180;updateGuard({facing:{x:Math.cos(a),y:Math.sin(a)}});}}>{[[0,'Right'],[45,'Down-right'],[90,'Down'],[135,'Down-left'],[180,'Left'],[-135,'Up-left'],[-90,'Up'],[-45,'Up-right']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    <p>Use the patrol tool to add or remove stops in click order. Each guard needs at least one stop.</p><button onClick={()=>updateGuard({patrol:[selected.spawn]})}>Reset patrol to spawn</button><div className="lab-actions"><button disabled={draft.guards.length>=4} onClick={addGuard}>Add guard</button><button disabled={draft.guards.length===1} onClick={()=>setDraft({...draft,guards:draft.guards.filter(g=>g.id!==selected.id)})}>Remove guard</button></div>
    <p>{draft.searchAreas?'Authored room-search areas retained.':'Automatic connected-floor search area.'} Painting walls or floors resets authored search areas; scenario JSON can define custom rooms.</p></aside></div>
    {(error||validation)&&<p role="alert" className="lab-error">{error||validation}</p>}
    <details><summary>Start a different draft</summary><div className="lab-fields"><label>Width<input type="number" min="5" max="32" value={width} onChange={e=>setWidth(Number(e.target.value))}/></label><label>Height<input type="number" min="5" max="24" value={height} onChange={e=>setHeight(Number(e.target.value))}/></label><button onClick={blank}>Create blank draft</button><button onClick={()=>{setDraft(structuredClone(DEFAULT_SCENARIO));setError('');}}>Restore original draft</button></div><p>These buttons replace the current draft. Export it first if you want to keep a copy.</p></details>
  </section>;
}
