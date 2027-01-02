import {useEffect,useRef,useState,type PointerEvent} from 'react';
import type {Scenario} from '../scenarios/scenario.ts';
import {fixtureCells} from '../game/world/fixture-footprint.ts';
import {placeRoomPreset,type RoomPreset} from './room-presets.ts';
export function RoomPresetPreview({draft,preset,turns,onChange,onInfo,onError}:{draft:Scenario;preset:RoomPreset;turns:number;onChange:(s:Scenario)=>void;onInfo:(s:string)=>void;onError:(s:string)=>void}){
 const root=useRef<SVGGElement>(null),[cell,setCell]=useState<number>();const w=draft.rows[0].length;
 let next:Scenario|undefined,problem='';if(cell!==undefined)try{next=placeRoomPreset(draft,preset,cell,turns);}catch(e){problem=(e as Error).message;}
 const info=problem||`${preset.name} · ${turns*90}° · Hover on empty canvas, then click to place · V cancels`;
 useEffect(()=>{onInfo(info);return ()=>onInfo('');},[info,onInfo]);
 const at=(e:PointerEvent<SVGElement>)=>{const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(root.current!.getScreenCTM()!.inverse());return Math.floor(p.y/32)*w+Math.floor(p.x/32);};
 return <g ref={root} aria-label="Room preset placement"><rect width={w*32} height={draft.rows.length*32} fill="transparent" onPointerMove={e=>setCell(at(e))} onPointerLeave={()=>setCell(undefined)} onPointerDown={e=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();try{onChange(placeRoomPreset(draft,preset,at(e),turns));onError('');}catch(error){onError((error as Error).message);}}}/><g pointerEvents="none">{next?next.rows.flatMap((r,y)=>[...r].flatMap((v,x)=>v==='.'&&draft.rows[y][x]!=='.'?[<rect key={`${x}:${y}`} x={x*32} y={y*32} width="32" height="32" fill="#52e0aa" fillOpacity=".3" stroke="#52e0aa"/>]:[])):cell!==undefined&&<rect x={cell%w*32} y={Math.floor(cell/w)*32} width="32" height="32" fill="#ff7777" fillOpacity=".5"/>}{next&&next.boundaries?.filter(e=>!draft.boundaries?.some(old=>old.id===e.id)).map(e=><line key={e.id} x1={e.x*32} y1={e.y*32} x2={(e.x+(e.axis==='y'?(e.length??1):0))*32} y2={(e.y+(e.axis==='x'?(e.length??1):0))*32} stroke={e.kind==='door'?'#ffcd82':'#dcfff0'} strokeWidth="3"/>)}{next&&next.fixtures.filter(f=>!draft.fixtures.some(old=>old.id===f.id)).flatMap(f=>fixtureCells(f,w).map(c=><rect key={`${f.id}:${c}`} x={c%w*32+5} y={Math.floor(c/w)*32+5} width="22" height="22" fill="#ffcd82" fillOpacity=".5"/>))}</g></g>;
}
