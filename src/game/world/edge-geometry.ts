import type { Vector } from './grid.ts';

/** x edges run vertically; y edges run horizontally, on integer tile boundaries. */
export type Boundary = Readonly<{id:string;axis:'x'|'y';x:number;y:number;kind:'wall'|'door'}>;
export function edgeEnds(edge:Boundary):readonly [Vector,Vector] {
  return [{x:edge.x,y:edge.y},{x:edge.x+(edge.axis==='y'?1:0),y:edge.y+(edge.axis==='x'?1:0)}];
}
export function edgeMidpoint(edge:Boundary):Vector {
  const [a,b]=edgeEnds(edge);return {x:(a.x+b.x)/2,y:(a.y+b.y)/2};
}
export function distanceToEdge(point:Vector,edge:Boundary):number {
  const [a,b]=edgeEnds(edge),dx=b.x-a.x,dy=b.y-a.y;
  const t=Math.max(0,Math.min(1,(point.x-a.x)*dx+(point.y-a.y)*dy));
  return Math.hypot(point.x-a.x-dx*t,point.y-a.y-dy*t);
}
export function segmentHitsEdge(a:Vector,b:Vector,edge:Boundary):boolean {
  const axis=edge.axis,other=axis==='x'?'y':'x',delta=b[axis]-a[axis];
  if(Math.abs(delta)<1e-10)return Math.abs(a[axis]-edge[axis])<1e-10 && Math.max(a[other],b[other])>=edge[other]-1e-10 && Math.min(a[other],b[other])<=edge[other]+1+1e-10;
  const t=(edge[axis]-a[axis])/delta;
  if(t<0||t>1)return false;
  const along=a[other]+(b[other]-a[other])*t;
  return along>=edge[other]-1e-10&&along<=edge[other]+1+1e-10;
}
