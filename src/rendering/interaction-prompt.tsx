import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { Vector } from '../game/world/grid.ts';
import type { Interaction } from '../game/world/environment.ts';

/** Screen-space action ring keeps labels clear of the character at every zoom. */
export function InteractionPrompt({svg,point,choices,selected,onInteract,onHighlight}:{svg:RefObject<SVGSVGElement|null>;point:Vector;choices:readonly Interaction[];selected?:string;onInteract:(id:string)=>void;onHighlight:(id:string|undefined)=>void}) {
 const root=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  let frame=0;
  const update=()=>{
   const board=svg.current,group=root.current;
   if(board&&group){const matrix=board.getScreenCTM(),parent=group.parentElement;
    if(matrix&&parent){
     const anchor=new DOMPoint(point.x,point.y).matrixTransform(matrix),bounds=board.getBoundingClientRect(),container=parent.getBoundingClientRect();
     const used:{x:number;y:number;w:number;h:number}[]=[{x:anchor.x-28,y:anchor.y-48,w:56,h:65}];
     for(const [i,button] of Array.from(group.querySelectorAll('button')).entries()){
      const w=button.offsetWidth,h=button.offsetHeight;let placed=false;
      for(let attempt=0;attempt<32;attempt++){
       const angle=-Math.PI/2+((i+attempt)%8)*Math.PI/4,ring=1+Math.floor(attempt/8)*.4;
       const x=Math.max(bounds.left+6,Math.min(bounds.right-w-6,anchor.x+Math.cos(angle)*130*ring-w/2));
       const y=Math.max(bounds.top+6,Math.min(bounds.bottom-h-6,anchor.y-16+Math.sin(angle)*95*ring-h/2));
       if(used.some(r=>x<r.x+r.w+5&&x+w+5>r.x&&y<r.y+r.h+5&&y+h+5>r.y))continue;
       button.style.transform=`translate(${x-container.left}px,${y-container.top}px)`;button.style.visibility='visible';used.push({x,y,w,h});placed=true;break;
      }
      if(!placed)button.style.visibility='hidden';
     }
    }
   }
   frame=requestAnimationFrame(update);
  };update();return()=>cancelAnimationFrame(frame);
 },[svg,point.x,point.y,choices]);
 return <div ref={root} role="group" aria-label="Nearby actions" className="interaction-ring">{choices.map((choice,i)=><button key={choice.id} className="object-interaction-prompt" aria-label={`${i+1}: ${choice.label}`} onClick={()=>onInteract(choice.id)} onMouseEnter={()=>onHighlight(choice.id)} onMouseLeave={()=>onHighlight(undefined)} onFocus={()=>onHighlight(choice.id)} onBlur={()=>onHighlight(undefined)}><span className="interaction-keys"><kbd>{i<9?i+1:'•'}</kbd>{choice.id===selected&&<>/<kbd>E</kbd></>}</span><span>{choice.label}</span></button>)}</div>;
}
