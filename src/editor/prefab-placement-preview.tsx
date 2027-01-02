import {useEffect,useRef,useState,type PointerEvent} from 'react';
import {placePrefab,type Prefab} from './prefab-library.ts';
import {fixtureOffsets} from '../game/world/fixture-footprint.ts';
import type {Scenario} from '../scenarios/scenario.ts';

export function PrefabPlacementPreview({draft,prefab,onPlace,onInfo}:{draft:Scenario;prefab:Prefab;onPlace:(cell:number)=>void;onInfo:(text:string)=>void}) {
 const root=useRef<SVGGElement>(null),[cell,setCell]=useState<number>();
 const width=draft.rows[0].length,sourceWidth=prefab.source.rows[0].length;
 const fixtures=prefab.source.fixtures.filter(f=>prefab.ids.includes(f.id)),anchor=fixtures[0].cell;
 let problem='';if(cell!==undefined)try{placePrefab(draft,prefab,cell);}catch(e){problem=(e as Error).message;}
 const info=problem||`${fixtures.length} objects · ${fixtures[0].name} is the placement anchor · Click to copy · V or Esc to finish`;
 useEffect(()=>{onInfo(info);return ()=>onInfo('');},[info,onInfo]);
 function at(e:PointerEvent<SVGElement>){const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(root.current!.getScreenCTM()!.inverse());const x=Math.floor(p.x/32),y=Math.floor(p.y/32);return x<0||y<0||x>=width||y>=draft.rows.length?-1:y*width+x;}
 const color=problem?'#ff7777':'#52e0aa';
 return <g ref={root} aria-label="Group placement preview">
  <rect width={width*32} height={draft.rows.length*32} fill="transparent" style={{cursor:problem?'not-allowed':'crosshair'}} onPointerMove={e=>setCell(at(e))} onPointerLeave={()=>setCell(undefined)} onPointerDown={e=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();const next=at(e);setCell(next);onPlace(next);}}/>
  {cell!==undefined&&<g pointerEvents="none" aria-label={problem?'Invalid group placement':'Valid group placement'}>
   {fixtures.flatMap(f=>fixtureOffsets(f).map((offset,i)=>{const x=cell%width+f.cell%sourceWidth-anchor%sourceWidth+offset.x,y=Math.floor(cell/width)+Math.floor(f.cell/sourceWidth)-Math.floor(anchor/sourceWidth)+offset.y;return <rect key={`${f.id}-${i}`} x={x*32+1} y={y*32+1} width="30" height="30" fill={color} fillOpacity=".25" stroke={color} strokeWidth="2"/>;}))}
   <circle cx={(cell%width+.5)*32} cy={(Math.floor(cell/width)+.5)*32} r="5" fill="none" stroke={color} strokeWidth="2"/>
  </g>}
 </g>;
}
