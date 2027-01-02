import {useEffect,useState} from 'react';
import {doorDuration,doorSoundRange,DOOR_PRESETS,type DoorDefinition,type DoorPreset} from '../game/world/door-definition.ts';
import type {Scenario} from '../scenarios/scenario.ts';
import {setDoorOpening} from './door-commands.ts';
export function DoorControls({definition,width,onChange,preserveWidth=false}:{preserveWidth?:boolean;definition:DoorDefinition;width:number;onChange:(d:DoorDefinition,w:number)=>void}){
 const [text,setText]=useState(String(width));
 const duration=doorDuration(definition),[timeText,setTimeText]=useState(String(duration));
 useEffect(()=>setTimeText(String(duration)),[duration]);
 function commitTime(){const n=Number(timeText);if(timeText.trim()&&Number.isFinite(n)&&n>=0&&n<=10&&n!==duration)onChange({...definition,durationSeconds:n},width);setTimeText(String(duration));}
 useEffect(()=>setText(String(width)),[width]);
 function commit(){const n=Number(text);if(text.trim()&&Number.isInteger(n)&&n>=1&&n<=32&&n!==width)onChange(definition,n);setText(String(width));}
 return <><label>Door type <select value={definition.preset} onChange={e=>{const preset=e.target.value as DoorPreset;onChange({...definition,preset},preserveWidth?width:DOOR_PRESETS[preset].width);}}>{Object.entries(DOOR_PRESETS).map(([id,p])=><option key={id} value={id}>{p.label}</option>)}</select></label>
 <label>Access <select aria-label="Door access" value={definition.access??'public'} onChange={e=>onChange({...definition,access:e.target.value as 'public'|'residents'},width)}><option value="public">Everyone</option><option value="residents">Residents only</option></select></label>
 <label>Opening width · m <input aria-label="Door opening width" type="number" min="1" max="32" step="1" title="Press Enter or leave the field to apply" value={text} onChange={e=>setText(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setText(String(width));}}}/></label>
 <label>Open / close time · s <input aria-label="Door open and close time" title="0 is instant. Press Enter or leave the field to apply" type="number" min="0" max="10" step="0.1" value={timeText} onChange={e=>setTimeText(e.target.value)} onBlur={commitTime} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setTimeText(String(duration));}}}/></label>
 <label>Sound range · m <input aria-label="Door sound range" type="range" min="0" max="15" step="1" value={doorSoundRange(definition)} onChange={e=>onChange({...definition,soundRange:Number(e.target.value)},width)}/><span>{doorSoundRange(definition)===0?'Silent':doorSoundRange(definition)+' m'}</span></label>
 <label>Auto-close delay · s <input aria-label="Door auto-close delay" type="range" min="0" max="30" step="1" value={definition.autoCloseSeconds??0} onChange={e=>onChange({...definition,autoCloseSeconds:Number(e.target.value)},width)}/><span>{definition.autoCloseSeconds?definition.autoCloseSeconds+' s':'Manual'}</span></label>
 {definition.preset!=='garage'  &&<label>{definition.preset==='sliding-glass'?'Slide towards':'Hinge at'} <select value={definition.direction??'start'} onChange={e=>onChange({...definition,direction:e.target.value as 'start'|'end'},width)}><option value="start">Start of wall</option><option value="end">End of wall</option></select></label>}</>;
}
export function DoorInspector({draft,id,onChange,onError}:{draft:Scenario;id:string;onChange:(s:Scenario)=>void;onError:(s:string)=>void}){
 const edge=draft.boundaries?.find(e=>e.id===id&&e.kind==='door');if(!edge)return null;
 return <div className="editor-door-controls" aria-label="Selected door"><strong>Selected door</strong><DoorControls key={edge.id} preserveWidth definition={edge.door??{preset:'hinged'}} width={edge.length??1} onChange={(door,length)=>{try{onChange(setDoorOpening(draft,{...edge,door,length}));onError('');}catch(e){onError((e as Error).message);}}}/><span>Drag either endpoint to resize · Drag the door to move along a wall</span></div>;
}
