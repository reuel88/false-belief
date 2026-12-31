import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { Vector } from '../game/world/grid.ts';

/** HTML stays legible at every SVG zoom; its anchor follows the camera projection. */
export function InteractionPrompt({ svg, point, label }: { svg: RefObject<SVGSVGElement | null>; point: Vector; label: string }) {
  const prompt=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    let animation=0;
    const update=()=>{
      const board=svg.current,element=prompt.current;
      if(board&&element){
        const matrix=board.getScreenCTM(),parent=element.parentElement;
        if(matrix&&parent){
          const anchor=new DOMPoint(point.x,point.y).matrixTransform(matrix),rect=board.getBoundingClientRect(),container=parent.getBoundingClientRect();
          element.style.maxWidth=`${Math.max(0,Math.min(280,rect.width-16))}px`;
          const width=element.offsetWidth,height=element.offsetHeight;
          const x=Math.max(rect.left+8,Math.min(rect.right-width-8,anchor.x-width/2));
          const y=Math.max(rect.top+8,Math.min(rect.bottom-height-8,anchor.y-height-10));
          element.style.transform=`translate(${x-container.left}px,${y-container.top}px)`;
          element.style.visibility='visible';
        }
      }
      animation=requestAnimationFrame(update);
    };
    update();return()=>cancelAnimationFrame(animation);
  },[svg,point.x,point.y,label]);
  return <div ref={prompt} className="object-interaction-prompt" role="status" title={`E · ${label}`}><kbd>E</kbd><span>{label}</span></div>;
}
