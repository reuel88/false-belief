import {useEffect,useState} from 'react';
import {DOOR_PRESETS,type DoorDefinition,type DoorPreset} from '../game/world/door-definition.ts';
import type {Scenario} from '../scenarios/scenario.ts';
import {setDoorOpening} from './door-commands.ts';
export function DoorControls({definition,width,onChange,preserveWidth=false}:{preserveWidth?:boolean;definition:DoorDefinition;width:number;onChange:(d:DoorDefinition,w:number)=>void}){
 const [text,setText]=useState(String(width));
 useEffect(()=>setText(String(width)),[width]);
 function commit(){const n=Number(text);if(text.trim()&&Number.isInteger(n)&&n>=1&&n<=32&&n!==width)onChange(definition,n);setText(String(width));}
 return <><label>Door type <select value={definition.preset} onChange={e=>{const preset=e.target.value as DoorPreset;onChange({...definition,preset},preserveWidth?width:DOOR_PRESETS[preset].width);}}>{Object.entries(DOOR_PRESETS).map(([id,p])=><option key={id} value={id}>{p.label}</option>)}</select></label>
 <label>Opening width · m <input aria-label="Door opening width" type="number" min="1" max="32" step="1" title="Press Enter or leave the field to apply" value={text} onChange={e=>setText(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setText(String(width));}}}/></label>
 {definition.preset!=='garage'&&<label>{definition.preset==='sliding-glass'?'Slide towards':'Hinge at'} <select value={definition.direction??'start'} onChange={e=>onChange({...definition,direction:e.target.value as 'start'|'end'},width)}><option value="start">Start of wall</option><option value="end">End of wall</option></select></label>}</>;
}
export function DoorInspector({draft,id,onChange,onError}:{draft:Scenario;id:string;onChange:(s:Scenario)=>void;onError:(s:string)=>void}){
 const edge=draft.boundaries?.find(e=>e.id===id&&e.kind==='door');if(!edge)return null;
 return <div className="editor-door-controls" aria-label="Selected door"><strong>Selected door</strong><DoorControls key={edge.id} preserveWidth definition={edge.door??{preset:'hinged'}} width={edge.length??1} onChange={(door,length)=>{try{onChange(setDoorOpening(draft,{...edge,door,length}));onError('');}catch(e){onError((e as Error).message);}}}/><span>Drag either endpoint to resize · Drag the door to move along a wall</span></div>;
}
