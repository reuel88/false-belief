import {useRef,useState,type PointerEvent} from 'react';
import type {Scenario} from '../scenarios/scenario.ts';
import {resizeCanvas,type CanvasBounds} from './resize-canvas.ts';
type Handle='n'|'s'|'e'|'w'|'nw'|'ne'|'sw'|'se';
export function CanvasResizeTools({draft,onChange,onError}:{draft:Scenario;onChange:(s:Scenario)=>void;onError:(s:string)=>void}){
 const root=useRef<SVGGElement>(null),drag=useRef<{pointer:number;handle:Handle;x:number;y:number;bounds:CanvasBounds}|null>(null);
 const [preview,setPreview]=useState<CanvasBounds>();
 const bounds=preview??{left:0,top:0,right:draft.rows[0].length,bottom:draft.rows.length};
 function point(e:PointerEvent<SVGElement>){return new DOMPoint(e.clientX,e.clientY).matrixTransform(root.current!.getScreenCTM()!.inverse());}
 function begin(e:PointerEvent<SVGElement>,handle:Handle){if(e.button!==0)return;e.preventDefault();e.stopPropagation();root.current!.focus();const p=point(e);drag.current={pointer:e.pointerId,handle,x:p.x,y:p.y,bounds};root.current!.setPointerCapture(e.pointerId);onError('');}
 function updated(e:PointerEvent<SVGElement>){const d=drag.current!,p=point(e),dx=Math.round((p.x-d.x)/32),dy=Math.round((p.y-d.y)/32),b={...d.bounds};if(d.handle.includes('w'))b.left+=dx;if(d.handle.includes('e'))b.right+=dx;if(d.handle.includes('n'))b.top+=dy;if(d.handle.includes('s'))b.bottom+=dy;return b;}
 function cancel(){drag.current=null;setPreview(undefined);}
 let error='';if(preview)try{resizeCanvas(draft,preview);}catch(e){error=(e as Error).message;}
 const colour=error?'#ff5262':'#79b9f7',x=bounds.left*32,y=bounds.top*32,w=(bounds.right-bounds.left)*32,h=(bounds.bottom-bounds.top)*32;
 return <g ref={root} tabIndex={0} role="group" aria-label="Resize canvas" style={{touchAction:'none'}}
 onKeyDown={e=>{if(e.key==='Escape'){cancel();onError('');}}}
 onPointerMove={e=>{if(drag.current?.pointer===e.pointerId)setPreview(updated(e));}}
 onPointerUp={e=>{if(drag.current?.pointer!==e.pointerId)return;try{const next=resizeCanvas(draft,updated(e));if(next!==draft)onChange(next);onError('');}catch(error){onError((error as Error).message);}cancel();}}
 onLostPointerCapture={cancel} onPointerCancel={cancel}>
 <rect x={x} y={y} width={Math.max(0,w)} height={Math.max(0,h)} stroke={colour} strokeWidth="2" strokeDasharray="6 4" fill={colour} fillOpacity=".03" pointerEvents="none"/>
 <text x={x+w/2} y={y-16} textAnchor="middle" fontSize="12" fill={colour} stroke="#10191e" strokeWidth="3" paintOrder="stroke" pointerEvents="none">Canvas · {w/32} × {h/32}{error?' · Cannot crop content or exceed size limits':''}</text>
 {(['n','s','e','w'] as const).map(side=><line key={side} x1={side==='e'?x+w:x} y1={side==='s'?y+h:y} x2={side==='w'?x:x+w} y2={side==='n'?y:y+h} stroke="transparent" strokeWidth="12" aria-label={`Resize canvas ${side} edge`} style={{cursor:side==='n'||side==='s'?'ns-resize':'ew-resize'}} onPointerDown={e=>begin(e,side)}/>)}
 {(['nw','n','ne','e','se','s','sw','w'] as const).map(side=><rect key={side} x={x+(side.includes('w')?0:side.includes('e')?w:w/2)-6} y={y+(side.includes('n')?0:side.includes('s')?h:h/2)-6} width="12" height="12" fill="#10191e" stroke={colour} strokeWidth="2" aria-label={`Resize canvas ${side}`} style={{cursor:side==='n'||side==='s'?'ns-resize':side==='e'||side==='w'?'ew-resize':side==='nw'||side==='se'?'nwse-resize':'nesw-resize'}} onPointerDown={e=>begin(e,side)}/>)}
 </g>;
}
