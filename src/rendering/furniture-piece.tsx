import {OBJECT_DIMENSIONS,metresToPixels} from '../game/config/world-scale.ts';
import type {Fixture} from '../game/world/environment.ts';
import {furnitureHeight} from '../game/world/elevation.ts';
export function FurniturePiece({fixture:f}:{fixture:Extract<Fixture,{kind:'furniture'}>}){
 const d=OBJECT_DIMENSIONS[f.style],w=metresToPixels(d.width)/2,l=metresToPixels(d.length)/2;
 const h=metresToPixels(f.style==='chair'?OBJECT_DIMENSIONS.chair.seatHeight:furnitureHeight(f)||d.height);
 const p=(x:number,y:number,z:number)=>`${x-y},${(x+y)/2-z}`;
 const box=(z:number,height:number)=> <g stroke="#d4b791" strokeWidth=".8"><polygon points={[p(-w,l,z),p(w,l,z),p(w,l,height),p(-w,l,height)].join(' ')} fill="#80684f"/><polygon points={[p(w,-l,z),p(w,l,z),p(w,l,height),p(w,-l,height)].join(' ')} fill="#655449"/><polygon points={[p(-w,-l,height),p(w,-l,height),p(w,l,height),p(-w,l,height)].join(' ')} fill="#ad9272"/></g>;
 return <g>{f.style==='chair'?<><path d={`M${p(-w,l,0)}L${p(-w,l,h)}M${p(w,l,0)}L${p(w,l,h)}M${p(w,-l,0)}L${p(w,-l,h)}`} stroke="#604b38" strokeWidth="3"/>{box(h-2,h)}<polygon points={[p(-w,-l,h),p(w,-l,h),p(w,-l,metresToPixels(d.height)),p(-w,-l,metresToPixels(d.height))].join(' ')} fill="#80684f" stroke="#d4b791"/></>:box(0,h)}</g>;
}
