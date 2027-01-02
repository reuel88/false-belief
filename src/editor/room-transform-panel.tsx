import {useMemo,useState} from 'react';
import type {Scenario} from '../scenarios/scenario.ts';
import {buildingRooms,roomBounds} from './room-commands.ts';
import {rotateRoom} from './rotate-room.ts';
export function RoomTransformPanel({draft,onChange}:{draft:Scenario;onChange:(s:Scenario)=>void}){
 const [index,setIndex]=useState(0),[turns,setTurns]=useState<1|2|3>(1);
 const rooms=useMemo(()=>buildingRooms(draft),[draft]),room=rooms[Math.min(index,rooms.length-1)],b=room?roomBounds(room,draft.rows[0].length):undefined;
 const preview=useMemo(()=>{try{return {next:rotateRoom(draft,room?.[0]??-1,turns),error:''};}catch(e){return {next:undefined,error:(e as Error).message};}},[draft,room,turns]);
 return <details><summary>Rotate an existing room</summary><p>Rotate the room and its contents around its top-left corner. Nearby rooms stay in place. One undo restores everything.</p><label>Room<select value={Math.min(index,rooms.length-1)} onChange={e=>setIndex(Number(e.target.value))}>{rooms.map((r,i)=>{const b=roomBounds(r,draft.rows[0].length);return <option key={r[0]} value={i}>{draft.searchAreas?.find(a=>a.cells.includes(r[0]))?.name??`Room ${i+1}`} · ({b.left}, {b.top}) · {b.right-b.left} × {b.bottom-b.top} m</option>;})}</select></label><label>Rotation<select value={turns} onChange={e=>setTurns(Number(e.target.value) as 1|2|3)}><option value="1">90° clockwise</option><option value="2">180°</option><option value="3">90° counterclockwise</option></select></label>{b&&<p>Result: {turns===2?b.right-b.left:b.bottom-b.top} × {turns===2?b.bottom-b.top:b.right-b.left} m at ({b.left}, {b.top}).</p>}{preview.error&&<p role="status">{preview.error}</p>}<button disabled={!preview.next} onClick={()=>{if(preview.next)onChange(preview.next);}}>Rotate room and contents</button></details>;
}
