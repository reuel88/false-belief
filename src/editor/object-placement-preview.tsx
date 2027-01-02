import {useEffect,useRef,useState,type PointerEvent} from 'react';
import type {Scenario} from '../scenarios/scenario.ts';
import {OBJECT_CATALOG,type ObjectTool} from './object-catalog.ts';
import {placeObject} from './object-commands.ts';
import {fixtureOffsets} from '../game/world/fixture-footprint.ts';
import type {Fixture} from '../game/world/environment.ts';

/** Preview and commit use the same placement validation, including rotated footprints. */
export function ObjectPlacementPreview({draft,tool,rotation,onPlace,onInfo}:{draft:Scenario;tool:ObjectTool;rotation:0|90|180|270;onPlace:(tool:ObjectTool,cell:number)=>void;onInfo:(text:string)=>void}){
 const root=useRef<SVGGElement>(null),[cell,setCell]=useState<number>();
 const width=draft.rows[0].length;
 let problem='';
 if(cell!==undefined)try{placeObject(draft,tool,cell,rotation);}catch(error){problem=(error as Error).message;}
 const fixture={...OBJECT_CATALOG[tool].defaults,id:'preview',name:'Preview',cell:cell??0,rotation} as Fixture;
 const offsets=fixtureOffsets(fixture),colour=problem?'#ff7777':'#52e0aa';
 const footprint=`${Math.max(...offsets.map(p=>p.x))-Math.min(...offsets.map(p=>p.x))+1} × ${Math.max(...offsets.map(p=>p.y))-Math.min(...offsets.map(p=>p.y))+1} m placement footprint`;
 const info=cell===undefined?`${OBJECT_CATALOG[tool].label} · Hover over floor to preview placement`:problem||`${OBJECT_CATALOG[tool].label} · ${footprint} · Click to place · V to finish`;
 useEffect(()=>{onInfo(info);return ()=>onInfo('');},[info,onInfo]);
 function at(e:PointerEvent<SVGElement>){const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(root.current!.getScreenCTM()!.inverse());return Math.floor(p.y/32)*width+Math.floor(p.x/32);}
 return <g ref={root} aria-label="Object placement preview">
  <rect width={width*32} height={draft.rows.length*32} fill="transparent" style={{cursor:problem?'not-allowed':'crosshair'}} onPointerMove={e=>setCell(at(e))} onPointerLeave={()=>setCell(undefined)} onPointerDown={e=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();const c=at(e);setCell(c);onPlace(tool,c);}}/>
  {cell!==undefined&&<g pointerEvents="none" aria-label={problem?'Invalid object placement':'Valid object placement'}>{offsets.map((p,i)=><rect key={i} x={(cell%width+p.x)*32+1} y={(Math.floor(cell/width)+p.y)*32+1} width="30" height="30" fill={colour} fillOpacity=".25" stroke={colour} strokeWidth="2"/>)}</g>}
 </g>;
}
