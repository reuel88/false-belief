import {useState,useEffect} from 'react';
import {peopleFromLevel,compilePeople,type PersonDefinition} from '../game/people/person-definition.ts';
import type {Scenario} from '../scenarios/scenario.ts';
import type {RoutineStop} from '../game/civilians/civilian-types.ts';
export function PersonEditor({draft,onChange,selectedId,frame}:{draft:Scenario;onChange:(s:Scenario)=>void;selectedId?:string;frame:boolean}){
 const people=peopleFromLevel(draft),[id,setId]=useState(selectedId??people[0]?.id??'');
 useEffect(()=>{if(selectedId)setId(selectedId);},[selectedId]);
 const person=people.find(p=>p.id===id)??people[0],width=draft.rows[0].length;
 const save=(next:readonly PersonDefinition[])=>onChange({...draft,...compilePeople(next)});
 const update=(patch:Partial<PersonDefinition>)=>save(people.map(p=>p.id===person.id?{...p,...patch}:p));
 const behaviour=(patch:Partial<PersonDefinition['behaviours']>)=>update({behaviours:{...person.behaviours,...patch}});
 const location=(label:string,cell:number,set:(cell:number)=>void)=><fieldset><legend>{label}</legend><label>X<input type="number" min="0" max={width-1} value={cell%width} onChange={e=>{const x=Number(e.target.value);if(Number.isInteger(x)&&x>=0&&x<width)set(Math.floor(cell/width)*width+x);}}/></label><label>Y<input type="number" min="0" max={draft.rows.length-1} value={Math.floor(cell/width)} onChange={e=>{const y=Number(e.target.value);if(Number.isInteger(y)&&y>=0&&y<draft.rows.length)set(y*width+cell%width);}}/></label></fieldset>;
 const facing=(value:{x:number;y:number},set:(v:{x:number;y:number})=>void)=><label>Facing<select value={Math.round(Math.atan2(value.y,value.x)*180/Math.PI)} onChange={e=>{const a=Number(e.target.value)*Math.PI/180;set({x:Math.cos(a),y:Math.sin(a)});}}>{[0,45,90,135,180,-135,-90,-45].map(a=><option key={a} value={a}>{a}°</option>)}</select></label>;
 function add(){
  const occupied=new Set([draft.spawn,draft.exit,draft.objective,...people.map(p=>p.spawn),...draft.fixtures.map(f=>f.cell)]);
  const cell=draft.rows.flatMap((row,y)=>[...row].map((v,x)=>v==='.'?y*width+x:-1)).find(c=>c>=0&&!occupied.has(c));if(cell===undefined)return;
  let n=1;while(people.some(p=>p.id===`person-${n}`))n++;const id=`person-${n}`;
  save([...people,{id,name:`Person ${n}`,appearance:'resident',spawn:cell,facing:{x:1,y:0},routine:[{cell,activity:'wait',duration:10,facing:{x:1,y:0}}],behaviours:{pursuit:false,reportPost:cell,safeCell:cell}}]);setId(id);
 }
 return <fieldset><legend>People</legend><button disabled={people.length>=16} onClick={add}>Add person</button>{person&&<>
 <label>Selected person<select value={person.id} onChange={e=>setId(e.target.value)}>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
 <label>Name<input value={person.name} maxLength={100} onChange={e=>update({name:e.target.value})}/></label>
 <label>Appearance<select value={person.appearance} onChange={e=>update({appearance:e.target.value as PersonDefinition['appearance']})}><option value="resident">Resident</option><option value="worker">Worker</option><option value="uniform">Uniform</option></select></label>
 <label>Preset<select value="" onChange={e=>{
  const preset=e.target.value;
  update({behaviours:{...person.behaviours,pursuit:preset==='pursuer',responses:preset==='tough'?{onDisturbance:'investigate',onDanger:[{kind:'yell'},{kind:'cry',seconds:3},{kind:'retreat',expression:'cry'}]}:undefined,yell:preset==='witness'||preset==='tough'?{range:10}:undefined}});
 }}><option value="" disabled>Apply a behaviour preset…</option><option value="pursuer">Pursuer / security</option><option value="witness">Resident who calls for help</option><option value="tough">Acts tough, then breaks down</option><option value="routine">Routine and reporting</option></select></label>
 <label><input type="checkbox" checked={person.behaviours.pursuit} onChange={e=>behaviour({pursuit:e.target.checked})}/>Pursue confirmed intruders and search after losing sight</label>
 {location(frame?'Position':'Starting position',person.spawn,spawn=>update({spawn}))}{facing(person.facing,facing=>update({facing}))}
 {!person.behaviours.pursuit&&<>
 <label>On disturbance<select value={person.behaviours.responses?.onDisturbance??'look'} onChange={e=>behaviour({responses:{onDisturbance:e.target.value as 'look'|'investigate',onDanger:person.behaviours.responses?.onDanger??[{kind:'seek-help'}]}})}><option value="look">Look toward sound</option><option value="investigate">Investigate location</option></select></label>
 <label>On confirmed danger<select value={person.behaviours.responses?.onDanger.some(s=>s.kind==='cry')?'breakdown':person.behaviours.responses?.onDanger.at(-1)?.kind??'seek-help'} onChange={e=>behaviour({responses:{onDisturbance:person.behaviours.responses?.onDisturbance??'look',onDanger:e.target.value==='breakdown'?[{kind:'yell'},{kind:'cry',seconds:3},{kind:'retreat',expression:'cry'}]:[{kind:e.target.value as 'seek-help'|'retreat'}]}})}><option value="seek-help">Find help, report, then shelter</option><option value="retreat">Retreat to safety</option><option value="breakdown">Yell, cry, then retreat</option></select></label>
 {!person.behaviours.yell&&<label>Report to<select value={person.behaviours.reportTo??''} onChange={e=>behaviour({reportTo:e.target.value||undefined})}><option value="">Nearest available responder</option>{people.filter(p=>p.id!==person.id).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
 {location('Look for help here',person.behaviours.reportPost,reportPost=>behaviour({reportPost}))}{location('Safe location',person.behaviours.safeCell,safeCell=>behaviour({safeCell}))}
 </>}
 <label><input type="checkbox" checked={!!person.behaviours.yell} onChange={e=>behaviour({yell:e.target.checked?{range:10,recipientId:person.behaviours.reportTo}:undefined,...(!e.target.checked&&person.behaviours.responses?{responses:{...person.behaviours.responses,onDanger:person.behaviours.responses.onDanger.filter(s=>s.kind!=='yell')}}:{})})}/>Yell immediately on seeing an intruder</label>
 {person.behaviours.yell&&<><label>Yell range<input type="number" min="1" max="30" value={person.behaviours.yell.range} onChange={e=>{const range=Number(e.target.value);if(range>=1&&range<=30)behaviour({yell:{...person.behaviours.yell!,range}});}}/></label><label>Report to<select value={person.behaviours.reportTo??person.behaviours.yell.recipientId??''} onChange={e=>behaviour({reportTo:e.target.value||undefined,yell:{...person.behaviours.yell!,recipientId:e.target.value||undefined}})}><option value="">Nearest available responder</option>{people.filter(p=>p.id!==person.id).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label></>}
 <h3>Routine</h3>{person.routine.map((stop,index)=>{const edit=(patch:Partial<RoutineStop>)=>update({routine:person.routine.map((s,i)=>i===index?{...s,...patch}:s),patrolSettings:undefined,routineStyle:'activities'});return <fieldset key={index}><legend>Stop {index+1}</legend>{location('Location',stop.cell,cell=>edit({cell}))}<label>Activity<select value={stop.activity} onChange={e=>edit({activity:e.target.value as RoutineStop['activity']})}>{['work','watch-tv','snack','drink','clean','wait'].map(a=><option key={a}>{a}</option>)}</select></label><label>Seconds<input type="number" min="1" max="120" value={stop.duration} onChange={e=>{const duration=Number(e.target.value);if(duration>=1&&duration<=120)edit({duration});}}/></label>{facing(stop.facing,facing=>edit({facing}))}<button disabled={person.routine.length===1} onClick={()=>update({routine:person.routine.filter((_,i)=>i!==index),patrolSettings:undefined,routineStyle:'activities'})}>Remove stop</button></fieldset>;})}
 <button disabled={person.routine.length>=32} onClick={()=>update({routine:[...person.routine,{cell:person.spawn,activity:'wait',duration:10,facing:person.facing}],patrolSettings:undefined,routineStyle:'activities'})}>Add routine stop</button>
 <button onClick={()=>save(people.filter(p=>p.id!==person.id).map(p=>(p.behaviours.reportTo===person.id||p.behaviours.yell?.recipientId===person.id)?{...p,behaviours:{...p.behaviours,reportTo:undefined,yell:p.behaviours.yell?{...p.behaviours.yell,recipientId:undefined}:undefined}}:p))}>Remove person</button>
 </>}
 {draft.searchAreas?.map((room,i)=><label key={room.name}>{room.name} lighting<select disabled={frame} value={room.lighting??'manual'} onChange={e=>onChange({...draft,searchAreas:draft.searchAreas!.map((r,j)=>i===j?{...r,lighting:e.target.value as 'manual'|'occupied'|'always-on'}:r)})}><option value="manual">Existing / manual</option><option value="occupied">Last person switches off</option><option value="always-on">Keep lights on</option></select></label>)}
 </fieldset>;
}
