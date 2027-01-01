import type { CivilianDefinition, RoutineStop } from '../game/civilians/civilian-types.ts';
import type { Scenario } from '../scenarios/scenario.ts';
import { useState, useEffect } from 'react';
const directions=[[0,'Right'],[45,'Down-right'],[90,'Down'],[135,'Down-left'],[180,'Left'],[-135,'Up-left'],[-90,'Up'],[-45,'Up-right']] as const;
export function CivilianEditor({draft,onChange,frame,selectedId}:{draft:Scenario;onChange:(s:Scenario)=>void;frame:boolean;selectedId?:string}){
 const [selected,setSelected]=useState('');
 useEffect(()=>{if(selectedId)setSelected(selectedId);},[selectedId]);
 const civilians=draft.civilians??[],c=civilians.find(c=>c.id===selected)??civilians[0],width=draft.rows[0].length;
 const update=(patch:Partial<CivilianDefinition>)=>onChange({...draft,civilians:civilians.map(a=>a.id===c.id?{...a,...patch}:a)});
 const cellInput=(label:string,value:number,set:(n:number)=>void)=><div><span>{label}</span><label>X<input aria-label={`${label} X`} type="number" min="0" max={width-1} value={value%width} onChange={e=>{const x=Number(e.target.value);if(Number.isInteger(x)&&x>=0&&x<width)set(Math.floor(value/width)*width+x);}}/></label><label>Y<input aria-label={`${label} Y`} type="number" min="0" max={draft.rows.length-1} value={Math.floor(value/width)} onChange={e=>{const y=Number(e.target.value);if(Number.isInteger(y)&&y>=0&&y<draft.rows.length)set(y*width+value%width);}}/></label></div>;
 const facingInput=(label:string,value:{x:number;y:number},set:(v:{x:number;y:number})=>void)=><label>{label}<select value={Math.round(Math.atan2(value.y,value.x)*180/Math.PI)} onChange={e=>{const a=Number(e.target.value)*Math.PI/180;set({x:Math.cos(a),y:Math.sin(a)});}}>{!directions.some(([a])=>a===Math.round(Math.atan2(value.y,value.x)*180/Math.PI))&&<option value={Math.round(Math.atan2(value.y,value.x)*180/Math.PI)}>Current heading</option>}{directions.map(([a,label])=><option key={a} value={a}>{label}</option>)}</select></label>;
 return <fieldset><legend>Civilians</legend><p>Routine times are simulation seconds. Civilians report what they witnessed, then shelter. They never capture you.</p>
 <button disabled={civilians.length>=12} onClick={()=>{
  const occupied=new Set([draft.spawn,draft.objective,draft.exit,...draft.guards.map(g=>g.spawn),...draft.fixtures.map(f=>f.cell),...civilians.map(c=>c.spawn)]);
  const cell=draft.rows.flatMap((r,y)=>[...r].map((v,x)=>v==='.'?y*width+x:-1)).find(c=>c>=0&&!occupied.has(c));if(cell===undefined)return;
  let i=1;while(civilians.some(c=>c.id===`c-${i}`))i++;const id=`c-${i}`;
  onChange({...draft,civilians:[...civilians,{id,name:`Civilian ${i}`,role:'office-worker',spawn:cell,facing:{x:1,y:0},reportPost:draft.guards[0].spawn,safeCell:cell,routine:[{cell,activity:'work',duration:15,facing:{x:1,y:0}}]}]});setSelected(id);
 }}>Add civilian</button>
 {c&&<><label>Civilian<select value={c.id} onChange={e=>setSelected(e.target.value)}>{civilians.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
 <label>Name<input value={c.name} maxLength={100} onChange={e=>update({name:e.target.value})}/></label>
 <label>Job<select value={c.role} onChange={e=>update({role:e.target.value as CivilianDefinition['role']})}><option value="janitor">Janitor</option><option value="office-worker">Office worker</option></select></label>
 {cellInput(frame?'Position':'Spawn',c.spawn,spawn=>update({spawn}))}{facingInput('Civilian facing',c.facing,facing=>update({facing}))}
 {cellInput('Reporting point',c.reportPost,reportPost=>update({reportPost}))}{cellInput('Safe location',c.safeCell,safeCell=>update({safeCell}))}
 {c.routine.map((stop,i)=>{const edit=(patch:Partial<RoutineStop>)=>update({routine:c.routine.map((s,j)=>i===j?{...s,...patch}:s)});return <fieldset key={i}><legend>Routine stop {i+1}</legend>
 {cellInput(`Stop ${i+1}`,stop.cell,cell=>edit({cell}))}
 <label>Activity<select value={stop.activity} onChange={e=>edit({activity:e.target.value as RoutineStop['activity']})}>{['clean','work','snack','wait'].map(a=><option key={a}>{a}</option>)}</select></label>
 <label>Duration (seconds)<input type="number" min="1" max="120" value={stop.duration} onChange={e=>{const duration=Number(e.target.value);if(Number.isInteger(duration)&&duration>=1&&duration<=120)edit({duration});}}/></label>
 {facingInput(`Stop ${i+1} facing`,stop.facing,facing=>edit({facing}))}
 <button disabled={c.routine.length===1} onClick={()=>update({routine:c.routine.filter((_,j)=>i!==j)})}>Remove stop</button></fieldset>;})}
 <button disabled={c.routine.length>=32} onClick={()=>update({routine:[...c.routine,{cell:c.spawn,activity:'wait',duration:5,facing:c.facing}]})}>Add routine stop</button>
 <button onClick={()=>onChange({...draft,civilians:civilians.filter(a=>a.id!==c.id)})}>Remove civilian</button></>}
 </fieldset>;
}
