import {DoorResizeHandles} from './door-resize-handles.tsx';
import { useEffect, useState, type PointerEvent } from 'react';
import type { Scenario } from '../scenarios/scenario.ts';
import type { Boundary } from '../game/world/edge-geometry.ts';
import { moveBoundaries, removeBoundaries } from './boundary-commands.ts';

type Drag={ids:string[];edge:Boundary;pointer:number;start:DOMPoint;x:number;y:number};
export function BoundaryMoveTools({draft,isometric,onChange,onError,onSelectDoor}:{onSelectDoor?:(id:string)=>void;draft:Scenario;isometric:boolean;onChange:(s:Scenario)=>void;onError:(s:string)=>void}){
 const [selected,setSelected]=useState<string[]>([]),[drag,setDrag]=useState<Drag|null>(null);
 useEffect(()=>{onSelectDoor?.(selected.length===1?selected[0]:'');},[selected,onSelectDoor]);
 const point=(e:PointerEvent<SVGGElement>)=>{const m=e.currentTarget.getScreenCTM();return m?new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse()):new DOMPoint();};
 const destination=(e:PointerEvent<SVGGElement>,d:Drag)=>{const p=point(e);return {x:d.edge.x+Math.round((p.x-d.start.x)/32),y:d.edge.y+Math.round((p.y-d.start.y)/32)};};
 const apply=(edge:Boundary,x:number,y:number)=>{try{onChange(moveBoundaries(draft,selected.includes(edge.id)?selected:[edge.id],x-edge.x,y-edge.y));onError('');}catch(e){onError((e as Error).message);}};
 let valid=true;if(drag)try{moveBoundaries(draft,drag.ids,drag.x-drag.edge.x,drag.y-drag.edge.y);}catch{valid=false;}
 const shape=(edge:Boundary)=>{const x=edge.x*32,y=edge.y*32,dx=edge.axis==='y'?32*(edge.length??1):0,dy=edge.axis==='x'?32*(edge.length??1):0,h=isometric?(edge.kind==='door'?27:24):0;return `M${x} ${y}L${x+dx} ${y+dy}L${x+dx-h} ${y+dy-h}L${x-h} ${y-h}Z`;};
 return <g aria-label="Move walls and doors">{draft.boundaries?.map(edge=><g key={edge.id} role="button" tabIndex={0} aria-label={`Move ${edge.kind} ${edge.id}`} aria-pressed={selected.includes(edge.id)} style={{cursor:'grab'}}
 onPointerDown={e=>{if(e.button!==0)return;e.stopPropagation();e.preventDefault();e.currentTarget.focus();if(e.shiftKey){setSelected(ids=>ids.includes(edge.id)?ids.filter(id=>id!==edge.id):[...ids,edge.id]);setDrag(null);return;}e.currentTarget.setPointerCapture(e.pointerId);const ids=selected.includes(edge.id)?selected:[edge.id];setSelected(ids);setDrag({ids,edge,pointer:e.pointerId,start:point(e),x:edge.x,y:edge.y});onError('');}}
 onPointerMove={e=>{if(drag?.pointer===e.pointerId)setDrag({...drag,...destination(e,drag)});}}
 onPointerUp={e=>{if(drag?.pointer!==e.pointerId)return;const p=destination(e,drag);apply(edge,p.x,p.y);setDrag(null);}}
 onPointerCancel={()=>setDrag(null)} onLostPointerCapture={()=>setDrag(null)}
 onKeyDown={e=>{if((e.key==='Delete'||e.key==='Backspace')&&selected.includes(edge.id)&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();e.stopPropagation();if(e.repeat)return;try{onChange(removeBoundaries(draft,selected));setDrag(null);setSelected([]);onError('');}catch(error){onError((error as Error).message);}return;}if(e.key==='Escape'){setDrag(null);setSelected([]);return;}if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(ids=>e.shiftKey?(ids.includes(edge.id)?ids.filter(id=>id!==edge.id):[...ids,edge.id]):[edge.id]);}const delta:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};if(delta[e.key]){e.preventDefault();e.stopPropagation();const [dx,dy]=delta[e.key];apply(edge,edge.x+dx,edge.y+dy);}}}>
 <title>Shift-click to select multiple walls and doors. Drag to move the selection. Arrow keys move one tile. Delete or Backspace removes it.</title><path d={shape(edge)} fill={selected.includes(edge.id)?'#52e0aa44':'transparent'} stroke={selected.includes(edge.id)?'#52e0aa':'transparent'} strokeWidth={isometric?3:12} pointerEvents="all"/>
 </g>)}{drag&&draft.boundaries?.filter(e=>drag.ids.includes(e.id)).map(edge=><path key={edge.id} d={shape({...edge,x:edge.x+drag.x-drag.edge.x,y:edge.y+drag.y-drag.edge.y})} fill={valid?'#52e0aa66':'#ff526266'} stroke={valid?'#52e0aa':'#ff5262'} strokeWidth="3" pointerEvents="none"/>) }{selected.length===1&&draft.boundaries?.filter(e=>e.id===selected[0]&&e.kind==='door').map(edge=><DoorResizeHandles key={edge.id} draft={draft} edge={edge} onChange={onChange} onError={onError}/>)}</g>;
}
