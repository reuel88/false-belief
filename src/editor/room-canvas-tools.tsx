import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { Scenario } from '../scenarios/scenario.ts';
import {floorCanvasTile,floorEdges,moveFloorShape,resizeFloorEdge,type FloorEdge} from './floor-shapes.ts';
import {buildingRooms,drawRoom,resizeRoom,moveRoom,deleteRoom,roomBounds} from './room-commands.ts';

type Point={x:number;y:number};
type Drag={pointer:number;start:Point;cells:number[];edge?:FloorEdge;kind:'new'|'move'|'edge'|'corner';corner?:string};
export function RoomCanvasTools({active,selectOnly=false,draft,onChange,onError,onInfo,selectedCell,onSelectRoom}:{selectedCell?:number;onSelectRoom:(cell:number|undefined)=>void;onInfo?:(info:string)=>void;active:boolean;selectOnly?:boolean;draft:Scenario;onChange:(s:Scenario)=>void;onError:(s:string)=>void}) {
  const root=useRef<SVGGElement>(null),drag=useRef<Drag|null>(null);
  const selected=selectedCell,setSelected=onSelectRoom;
  const [preview,setPreview]=useState<number[]>();
  const width=draft.rows[0].length,height=draft.rows.length,shapes=buildingRooms(draft);
  const current=preview??shapes.find(c=>selected!==undefined&&c.includes(selected));
  function point(e:PointerEvent<SVGElement>):Point {
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(root.current!.getScreenCTM()!.inverse());
    return {x:floorCanvasTile(p.x),y:floorCanvasTile(p.y)};
  }
  function begin(e:PointerEvent<SVGElement>,kind:Drag['kind'],cells:number[]=[],edge?:FloorEdge,corner?:string){
    if(e.button!==0)return;
    e.preventDefault();e.stopPropagation();root.current!.focus();
    drag.current={pointer:e.pointerId,start:point(e),cells,kind,edge,corner};
    setSelected(cells[0]);setPreview(undefined);onError('');root.current!.setPointerCapture(e.pointerId);
  }
  function updated(e:PointerEvent<SVGElement>):number[] {
    const d=drag.current!,p=point(e),dx=p.x-d.start.x,dy=p.y-d.start.y;
    if(d.kind==='new'){
      const left=Math.max(0,Math.min(width-1,d.start.x,p.x)),right=Math.min(width-1,Math.max(0,d.start.x,p.x));
      const top=Math.max(0,Math.min(height-1,d.start.y,p.y)),bottom=Math.min(height-1,Math.max(0,d.start.y,p.y));
      const cells=[];for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++)cells.push(y*width+x);return cells;
    }
    if(d.kind==='move'){
      const xs=d.cells.map(c=>c%width),ys=d.cells.map(c=>Math.floor(c/width));
      return moveFloorShape(d.cells,width,Math.max(-Math.min(...xs),Math.min(width-1-Math.max(...xs),dx)),Math.max(-Math.min(...ys),Math.min(height-1-Math.max(...ys),dy)));
    }
    if(d.kind==='corner'){
      const xs=d.cells.map(c=>c%width),ys=d.cells.map(c=>Math.floor(c/width));
      let left=Math.min(...xs),right=Math.max(...xs)+1,top=Math.min(...ys),bottom=Math.max(...ys)+1;
      if(d.corner!.includes('w'))left=Math.max(0,Math.min(right-1,left+dx));else right=Math.min(width,Math.max(left+1,right+dx));
      if(d.corner!.includes('n'))top=Math.max(0,Math.min(bottom-1,top+dy));else bottom=Math.min(height,Math.max(top+1,bottom+dy));
      const cells=[];for(let y=top;y<bottom;y++)for(let x=left;x<right;x++)cells.push(y*width+x);return cells;
    }
    const edge=d.edge!,horizontal=edge.side==='n'||edge.side==='s';
    const delta=Math.max(-edge.line,Math.min((horizontal?height:width)-edge.line,horizontal?dy:dx));
    return resizeFloorEdge(d.cells,width,edge,delta);
  }
  function apply(after:number[]){
    const d=drag.current!;
    if(d.kind==='new')return drawRoom(draft,roomBounds(after,width));
    if(d.kind==='move')return moveRoom(draft,d.cells,after[0]%width-d.cells[0]%width,Math.floor(after[0]/width)-Math.floor(d.cells[0]/width));
    return resizeRoom(draft,d.cells,after);
  }
  function cancel(){drag.current=null;setPreview(undefined);}
  let valid=true,problem='';
  if(preview)try{apply(preview);}catch(error){valid=false;problem=(error as Error).message;}
  const colour=valid?'#52e0aa':'#ff5262';
  const path=(cells:readonly number[])=>cells.map(c=>`M${c%width*32},${Math.floor(c/width)*32}h32v32h-32z`).join(' ');
  const line=(edge:FloorEdge)=>{const horizontal=edge.side==='n'||edge.side==='s';return {x1:(horizontal?edge.start:edge.line)*32,y1:(horizontal?edge.line:edge.start)*32,x2:(horizontal?edge.end:edge.line)*32,y2:(horizontal?edge.line:edge.end)*32};};
  const xs=current?.map(c=>c%width)??[],ys=current?.map(c=>Math.floor(c/width))??[];
  const left=Math.min(...xs),right=Math.max(...xs)+1,top=Math.min(...ys),bottom=Math.max(...ys)+1;
  const rectangular=!!current&&current.length===(right-left)*(bottom-top);
  const info=active&&current?problem||`Room · ${right-left} × ${bottom-top} m · ${current.length} m² · ${rectangular?'Drag handles to resize':'Use walls to reshape'} · Drag the floor to move contents`:'';
  useEffect(()=>{onInfo?.(info);},[info,onInfo]);
  if(!active)return null;
  return <g ref={root} tabIndex={0} role="group" aria-label="Room building tool" style={{touchAction:'none'}}
    onKeyDown={e=>{
      if(e.key==='Escape'){cancel();setSelected(undefined);onError('');}
      if((e.key==='Delete'||e.key==='Backspace')&&!e.metaKey&&!e.ctrlKey&&!e.altKey){
        const cells=shapes.find(c=>selected!==undefined&&c.includes(selected));
        if(!cells)return;
        e.preventDefault();e.stopPropagation();cancel();
        try{onChange(deleteRoom(draft,cells));setSelected(undefined);onError('');}catch(error){onError((error as Error).message);}
      }
    }}
    onPointerMove={e=>{if(drag.current?.pointer===e.pointerId)setPreview(updated(e));}}
    onPointerUp={e=>{if(drag.current?.pointer!==e.pointerId)return;try{const after=updated(e);const next=apply(after);if(next!==draft)onChange(next);setSelected(after[0]);onError('');}catch(error){onError((error as Error).message);}cancel();}}
    onPointerCancel={cancel} onLostPointerCapture={cancel}>
    <rect width={width*32} height={height*32} fill="transparent" style={{cursor:'crosshair'}} aria-label="Draw enclosed room" pointerEvents={selectOnly?'none':undefined} onPointerDown={e=>begin(e,'new')}/>
    {shapes.map(cells=><g key={cells[0]}>
      <path d={cells.map(c=>`M${c%width*32+5},${Math.floor(c/width)*32+5}h22v22h-22z`).join(' ')} fill="#52e0aa" fillOpacity="0" role="button" tabIndex={0} aria-label={`Select room ${cells[0]}`} style={{cursor:'move'}} onPointerDown={e=>begin(e,'move',cells)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(cells[0]);}}}/>
      {floorEdges(cells,width).map((edge,i)=><line key={i} {...line(edge)} stroke="#52e0aa" strokeOpacity=".3" pointerEvents="none"/>)}
    </g>)}
    {current&&<g>
      <path d={path(current)} fill={colour} fillOpacity={preview?.16:.08} pointerEvents="none"/>
      {rectangular&&floorEdges(current,width).map((edge,i)=>{const coords=line(edge),x=(coords.x1+coords.x2)/2,y=(coords.y1+coords.y2)/2;
        return <g key={i}>
          <line {...coords} stroke={colour} strokeWidth="2" pointerEvents="none"/>
          <line {...coords} stroke="transparent" strokeWidth="10" style={{cursor:edge.side==='n'||edge.side==='s'?'ns-resize':'ew-resize'}} aria-label={`Resize room ${edge.side} edge ${i}`} onPointerDown={e=>begin(e,'edge',current,edge)}/>
          <rect x={x-5} y={y-5} width="10" height="10" fill="#10191e" stroke={colour} strokeWidth="2" aria-label={`Resize room edge ${i}`} style={{cursor:edge.side==='n'||edge.side==='s'?'ns-resize':'ew-resize'}} onPointerDown={e=>begin(e,'edge',current,edge)}/>
        </g>;
      })}
      {rectangular&&(['nw','ne','sw','se'] as const).map(corner=><rect key={corner} x={(corner.includes('w')?left:right)*32-5} y={(corner.includes('n')?top:bottom)*32-5} width="10" height="10" fill="#10191e" stroke={colour} strokeWidth="2" aria-label={`Resize room ${corner} corner`} style={{cursor:'nwse-resize'}} onPointerDown={e=>begin(e,'corner',current,undefined,corner)}/>)}
    </g>}
  </g>;
}
