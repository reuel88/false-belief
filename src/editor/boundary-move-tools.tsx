import { useState, type PointerEvent } from 'react';
import type { Scenario } from '../scenarios/scenario.ts';
import type { Boundary } from '../game/world/edge-geometry.ts';
import { moveBoundary, editBoundary } from './boundary-commands.ts';

type Drag={edge:Boundary;pointer:number;start:DOMPoint;x:number;y:number};
export function BoundaryMoveTools({draft,isometric,onChange,onError}:{draft:Scenario;isometric:boolean;onChange:(s:Scenario)=>void;onError:(s:string)=>void}){
 const [selected,setSelected]=useState(''),[drag,setDrag]=useState<Drag|null>(null);
 const point=(e:PointerEvent<SVGGElement>)=>{const m=e.currentTarget.getScreenCTM();return m?new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse()):new DOMPoint();};
 const destination=(e:PointerEvent<SVGGElement>,d:Drag)=>{const p=point(e);return {x:d.edge.x+Math.round((p.x-d.start.x)/32),y:d.edge.y+Math.round((p.y-d.start.y)/32)};};
 const apply=(edge:Boundary,x:number,y:number)=>{try{onChange(moveBoundary(draft,edge.id,x,y));onError('');}catch(e){onError((e as Error).message);}};
 let valid=true;if(drag)try{moveBoundary(draft,drag.edge.id,drag.x,drag.y);}catch{valid=false;}
 const shape=(edge:Boundary)=>{const x=edge.x*32,y=edge.y*32,dx=edge.axis==='y'?32:0,dy=edge.axis==='x'?32:0,h=isometric?(edge.kind==='door'?27:24):0;return `M${x} ${y}L${x+dx} ${y+dy}L${x+dx-h} ${y+dy-h}L${x-h} ${y-h}Z`;};
 return <g aria-label="Move walls and doors">{draft.boundaries?.map(edge=><g key={edge.id} role="button" tabIndex={0} aria-label={`Move ${edge.kind} ${edge.id}`} aria-pressed={selected===edge.id} style={{cursor:'grab'}}
 onPointerDown={e=>{if(e.button!==0)return;e.stopPropagation();e.preventDefault();e.currentTarget.focus();e.currentTarget.setPointerCapture(e.pointerId);setSelected(edge.id);setDrag({edge,pointer:e.pointerId,start:point(e),x:edge.x,y:edge.y});onError('');}}
 onPointerMove={e=>{if(drag?.pointer===e.pointerId)setDrag({...drag,...destination(e,drag)});}}
 onPointerUp={e=>{if(drag?.pointer!==e.pointerId)return;const p=destination(e,drag);apply(edge,p.x,p.y);setDrag(null);}}
 onFocus={()=>setSelected(edge.id)}
 onPointerCancel={()=>setDrag(null)} onLostPointerCapture={()=>setDrag(null)}
 onKeyDown={e=>{if((e.key==='Delete'||e.key==='Backspace')&&selected===edge.id&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();e.stopPropagation();if(e.repeat)return;try{onChange(editBoundary(draft,edge.axis,edge.x,edge.y,edge.kind,true));setDrag(null);setSelected('');onError('');}catch(error){onError((error as Error).message);}return;}if(e.key==='Escape'){setDrag(null);setSelected('');return;}if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(edge.id);}const delta:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};if(delta[e.key]){e.preventDefault();e.stopPropagation();const [dx,dy]=delta[e.key];apply(edge,edge.x+dx,edge.y+dy);}}}>
 <title>Drag this {edge.kind} to another edge. Arrow keys move one tile. Delete or Backspace removes it.</title><path d={shape(edge)} fill={selected===edge.id?'#52e0aa44':'transparent'} stroke={selected===edge.id?'#52e0aa':'transparent'} strokeWidth={isometric?3:12} pointerEvents="all"/>
 </g>)}{drag&&<path d={shape({...drag.edge,x:drag.x,y:drag.y})} fill={valid?'#52e0aa66':'#ff526266'} stroke={valid?'#52e0aa':'#ff5262'} strokeWidth="3" pointerEvents="none"/>}</g>;
}
