import {useState} from 'react';
import type {Scenario} from '../scenarios/scenario.ts';
import {buildingRooms,roomBounds} from './room-commands.ts';
import {captureRoom,parseRoomPreset,ROOM_PRESETS_KEY,type RoomPreset} from './room-presets.ts';
export function RoomPresetLibrary({draft,onChoose}:{draft:Scenario;onChoose:(p:RoomPreset)=>void}){
 const [error,setError]=useState(''),[name,setName]=useState('My room'),[selected,setSelected]=useState(0);
 const [presets,setPresets]=useState<RoomPreset[]>(()=>{try{const a=JSON.parse(localStorage.getItem(ROOM_PRESETS_KEY)??'[]');return Array.isArray(a)&&a.length<=50?a.map(parseRoomPreset):[];}catch{return [];}});
 const rooms=buildingRooms(draft),index=Math.min(selected,rooms.length-1);
 function store(next:RoomPreset[]){try{if(next.length>50)throw new Error('Keep at most 50 room presets.');localStorage.setItem(ROOM_PRESETS_KEY,JSON.stringify(next));setPresets(next);setError('');}catch(e){setError((e as Error).message);}}
 return <section aria-label="Room presets"><h2>Room presets</h2><p>Save floors, walls, doors and furnishings. People and mission markers stay in the level.</p><label>Room to save<select value={index} onChange={e=>setSelected(Number(e.target.value))}>{rooms.map((r,i)=>{const b=roomBounds(r,draft.rows[0].length);return <option key={r[0]} value={i}>Room {i+1} · {b.right-b.left} × {b.bottom-b.top} m · ({b.left}, {b.top})</option>;})}</select></label><label>Preset name<input value={name} maxLength={100} onChange={e=>setName(e.target.value)}/></label><button disabled={!rooms.length} onClick={()=>{try{store([...presets,captureRoom(draft,rooms[index][0],name)]);}catch(e){setError((e as Error).message);}}}>Save furnished room</button>{presets.map((p,i)=><div key={i} className="lab-actions"><button onClick={()=>onChoose(p)}>Place {p.name}</button><button aria-label={`Delete preset ${p.name}`} onClick={()=>store(presets.filter((_,j)=>i!==j))}>×</button></div>)}{error&&<p role="alert">{error}</p>}</section>;
}
