import type { Boundary } from '../game/world/edge-geometry.ts';

/** A partition lies on a tile edge; openings are offsets along that partition. */
export type Partition = {axis:'x'|'y';line:number;start:number;end:number;openings:number[];doors?:Record<number,string>};
export function boundaryLayout(width:number,height:number,partitions:Partition[]):Boundary[] {
  const edges:Boundary[]=[];
  const add=(axis:'x'|'y',line:number,offset:number,door?:string)=>edges.push({
    id:door??`${axis}-${line}-${offset}`,axis,x:axis==='x'?line:offset,y:axis==='y'?line:offset,kind:door?'door':'wall',
  });
  for(let x=0;x<width;x++){add('y',0,x);add('y',height,x);}
  for(let y=0;y<height;y++){add('x',0,y);add('x',width,y);}
  for(const p of partitions)for(let i=p.start;i<p.end;i++) {
    const door=p.doors?.[i];
    if(door||!p.openings.includes(i))add(p.axis,p.line,i,door);
  }
  return edges;
}
