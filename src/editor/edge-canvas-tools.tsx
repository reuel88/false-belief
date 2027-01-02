import {setDoorOpening} from './door-commands.ts';
import {edgeContains} from '../game/world/edge-geometry.ts';
import type {DoorDefinition} from '../game/world/door-definition.ts';
import { useEffect, useRef, useState } from 'react';
import type { Scenario } from '../scenarios/scenario.ts';
import { editBoundary } from './boundary-commands.ts';

export function EdgeCanvasTools({draft,tool,onChange,onError,doorDefinition={preset:'hinged'},doorWidth=1}:{doorDefinition?:DoorDefinition;doorWidth?:number;draft:Scenario;tool:'edge-wall'|'edge-door'|'erase-edge';onChange:(s:Scenario)=>void;onError:(s:string)=>void}) {
  const current=useRef(draft);

  const painting=useRef(false),pending=useRef<Scenario|null>(null);
  if(!painting.current)current.current=draft;
  useEffect(()=>{
    const finish=()=>{painting.current=false;if(pending.current){onChange(pending.current);pending.current=null;}};
    const cancel=()=>{painting.current=false;pending.current=null;current.current=draft;};
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){cancel();setHover('');}};
    window.addEventListener('keydown',key);window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',cancel);
    return ()=>{window.removeEventListener('keydown',key);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',cancel);};
  },[draft,onChange]);
  const [hover,setHover]=useState('');
  const width=draft.rows[0].length,height=draft.rows.length;
  const edges=Array.from({length:height},(_,y)=>Array.from({length:width+1},(_,x)=>({axis:'x' as const,x,y}))).flat();
  const all:[ 'x'|'y',number,number][]=[...edges.map(e=>[e.axis,e.x,e.y] as ['x',number,number]),...Array.from({length:height+1},(_,y)=>Array.from({length:width},(_,x)=>['y',x,y] as ['y',number,number])).flat()];
  function paint(axis:'x'|'y',x:number,y:number){
    const existing=current.current.boundaries?.find(e=>edgeContains(e,axis,x,y));
    if(tool==='edge-door'&&!existing){onError('Place doors on an existing wall. Draw a room or wall first.');return;}
    const kind=tool==='edge-door'?'door':'wall';
    if(tool==='erase-edge'?!existing:existing?.kind===kind)return;
    try{const next=tool==='edge-door'?setDoorOpening(current.current,{id:existing!.id,axis,x,y,kind:'door',length:doorWidth,door:doorDefinition}):editBoundary(current.current,axis,x,y,kind,tool==='erase-edge'&&existing?.kind!=='door');current.current=next;if(painting.current)pending.current=next;else onChange(next);onError('');}
    catch(e){onError((e as Error).message);}
  }
  return <g className="edge-canvas-tools" aria-label="Draw boundary edges">{all.filter(([axis,x,y])=>tool==='edge-wall'||draft.boundaries?.some(e=>edgeContains(e,axis,x,y))).map(([axis,x,y])=>{
    const key=`${axis}-${x}-${y}`,x1=x*32,y1=y*32,x2=x1+(axis==='y'?32*(tool==='edge-door'&&hover===key?doorWidth:1):0),y2=y1+(axis==='x'?32*(tool==='edge-door'&&hover===key?doorWidth:1):0);
    return <g key={key}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={tool==='erase-edge'?'#ff7777':tool==='edge-door'?'#ffcd82':'#52e0aa'} strokeWidth={hover===key?5:1} opacity={hover===key?1:.25} pointerEvents="none"/>
      <rect role="button" tabIndex={0} aria-label={`${tool.replaceAll('-',' ')} ${axis==='x'?'vertical':'horizontal'} ${x}, ${y}`} x={x1-(axis==='x'?6:0)} y={y1-(axis==='y'?6:0)} width={axis==='x'?12:32} height={axis==='y'?12:32} fill="transparent" pointerEvents="all"
        onPointerEnter={e=>{setHover(key);if(tool!=='edge-door'&&e.buttons===1&&painting.current)paint(axis,x,y);}} onPointerLeave={()=>setHover('')}
        onPointerDown={e=>{if(e.button!==0)return;e.preventDefault();painting.current=true;paint(axis,x,y);}}
        onFocus={()=>setHover(key)} onBlur={()=>setHover('')}
        onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();paint(axis,x,y);}}}/>
    </g>;
  })}</g>;
}
