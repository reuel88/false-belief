import {renameRoom} from './room-details-commands.ts';
import {useEffect,useState} from 'react';
import type {Scenario} from '../scenarios/scenario.ts';
import {buildingRooms,roomBounds} from './room-commands.ts';
export function RoomDetails({draft,cell,onChange,onClear}:{draft:Scenario;cell?:number;onChange:(s:Scenario)=>void;onClear:()=>void}){
 const cells=buildingRooms(draft).find(r=>cell!==undefined&&r.includes(cell));
 const currentName=draft.searchAreas?.find(a=>cell!==undefined&&a.cells.includes(cell))?.name??'';
 const [name,setName]=useState(currentName),[error,setError]=useState('');
 useEffect(()=>{setName(currentName);setError('');},[cell,currentName]);
 if(!cells)return <p>Click a room’s floor with Select / Move to use its lighting, rotation and preset controls.</p>;
 const b=roomBounds(cells,draft.rows[0].length);
 return <section className="selected-room-details" aria-label="Selected room"><div className="context-heading"><h2>{currentName||'Selected room'}</h2><button onClick={onClear} aria-label="Clear room selection">×</button></div><p>{b.right-b.left} × {b.bottom-b.top} m · {cells.length} m² · ({b.left}, {b.top})</p><label>Room name<input value={name} maxLength={100} placeholder="Study, kitchen, garage…" onChange={e=>setName(e.target.value)}/></label><button disabled={!name.trim()||name.trim()===currentName} onClick={()=>{try{onChange(renameRoom(draft,cell!,name));setError('');}catch(e){setError((e as Error).message);}}}>Rename room</button>{error&&<p role="alert">{error}</p>}<p>The room tools below use this selection.</p></section>;
}
