import {useState,type PointerEvent} from 'react';
import type {Scenario} from '../scenarios/scenario.ts';
import type {Boundary} from '../game/world/edge-geometry.ts';
import {resizeDoorOpening} from './door-commands.ts';
export function DoorResizeHandles({draft,edge,onChange,onError}:{draft:Scenario;edge:Boundary;onChange:(s:Scenario)=>void;onError:(s:string)=>void}){
 const start=edge.axis==='x'?edge.y:edge.x,end=start+(edge.length??1);
 const [drag,setDrag]=useState<{pointer:number;side:0|1;value:number}|null>(null);
 const at=(e:PointerEvent<SVGCircleElement>)=>{const m=(e.currentTarget.parentNode as SVGGElement).getScreenCTM();const p=m?new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse()):new DOMPoint();return Math.round((edge.axis==='x'?p.y:p.x)/32);};
 function apply(side:0|1,value:number){try{onChange(resizeDoorOpening(draft,edge.id,side===0?value:start,side===1?value:end));onError('');}catch(e){onError((e as Error).message);}}
 const a=drag?.side===0?drag.value:start,b=drag?.side===1?drag.value:end;
 let valid=true;if(drag)try{resizeDoorOpening(draft,edge.id,a,b);}catch{valid=false;}
 return <g aria-label="Resize door opening">{drag&&<line x1={(edge.axis==='y'?a:edge.x)*32} y1={(edge.axis==='x'?a:edge.y)*32} x2={(edge.axis==='y'?b:edge.x)*32} y2={(edge.axis==='x'?b:edge.y)*32} stroke={valid?'#52e0aa':'#ff7777'} strokeWidth="5" pointerEvents="none"/>}{([0,1] as const).map(side=>{const value=drag?.side===side?drag.value:side===0?start:end;return <circle key={side} role="slider" tabIndex={0} aria-label={`Door ${side===0?'start':'end'} handle`} aria-valuenow={value} aria-valuemin={0} aria-valuemax={edge.axis==='x'?draft.rows.length:draft.rows[0].length} cx={(edge.axis==='y'?value:edge.x)*32} cy={(edge.axis==='x'?value:edge.y)*32} r="7" fill="#b4ffe0" stroke="#183b30" strokeWidth="2" style={{cursor:edge.axis==='x'?'ns-resize':'ew-resize'}}
 onPointerDown={e=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();e.currentTarget.focus();e.currentTarget.setPointerCapture(e.pointerId);setDrag({pointer:e.pointerId,side,value});}}
 onPointerMove={e=>{if(drag?.pointer===e.pointerId){e.stopPropagation();setDrag({...drag,value:at(e)});}}}
 onPointerUp={e=>{if(drag?.pointer!==e.pointerId)return;e.stopPropagation();apply(side,at(e));setDrag(null);}}
 onPointerCancel={()=>setDrag(null)} onLostPointerCapture={()=>setDrag(null)}
 onKeyDown={e=>{if(e.key==='Escape'){setDrag(null);return;}if(['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'].includes(e.key)){e.preventDefault();e.stopPropagation();apply(side,value+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1));}}}/>;})}</g>;
}
