import type {Scenario} from '../scenarios/scenario.ts';
import {buildingRooms,reconcileRoomAreas} from './room-commands.ts';
export function renameRoom(s:Scenario,cell:number,name:string):Scenario{
 name=name.trim();if(!name||name.length>100)throw new Error('Use a room name of 1–100 characters.');
 const rooms=buildingRooms(s);if(!rooms.some(r=>r.includes(cell)))throw new Error('Select a room first.');
 if(rooms.length>32)throw new Error('Named rooms support up to 32 rooms.');
 const base=s.searchAreas?s:{...s,searchAreas:rooms.map((cells,i)=>({name:`Room ${i+1}`,cells}))};
 const next=reconcileRoomAreas(base,{...s});
 if(next.searchAreas!.some(a=>!a.cells.includes(cell)&&a.name.toLowerCase()===name.toLowerCase()))throw new Error('Another room already uses that name.');
 return {...next,searchAreas:next.searchAreas!.map(a=>a.cells.includes(cell)?{...a,name}:a)};
}
