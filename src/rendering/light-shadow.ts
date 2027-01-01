import type { Vector } from '../game/world/grid.ts';
/** Project a solid unit footprint from a point light onto a horizontal receiving plane. */
export function lightShadow(origin:Vector,sourceHeight:number,targetHeight:number,corner:Vector,height:number,reach:number):Vector[]{
 if(height<=Math.min(sourceHeight,targetHeight))return [];
 const near=[corner,{x:corner.x+1,y:corner.y},{x:corner.x+1,y:corner.y+1},{x:corner.x,y:corner.y+1}];
 const factor=sourceHeight>height?(sourceHeight-targetHeight)/(sourceHeight-height):reach*4;
 const points=[...near,...near.map(p=>({x:origin.x+(p.x-origin.x)*factor,y:origin.y+(p.y-origin.y)*factor}))].sort((a,b)=>a.x-b.x||a.y-b.y);
 const cross=(a:Vector,b:Vector,c:Vector)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 const half=(values:Vector[])=>{const out:Vector[]=[];for(const p of values){while(out.length>1&&cross(out[out.length-2],out[out.length-1],p)<=0)out.pop();out.push(p);}return out;};
 return [...half(points).slice(0,-1),...half([...points].reverse()).slice(0,-1)];
}
