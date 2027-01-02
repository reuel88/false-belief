import type { Scenario } from '../scenarios/scenario.ts';
import { reserved } from './object-commands.ts';

/** Inverse SVG transforms can put exact grid lines a few ulps below an integer. */
export const floorCanvasTile=(coordinate:number)=>Math.floor(coordinate/32+1e-7);
export type FloorEdge={side:'n'|'s'|'e'|'w';line:number;start:number;end:number};
/** Shared sides connect floor; diagonal contact alone does not merge rooms. */
export function floorShapes(rows:readonly string[]):number[][] {
  const width=rows[0].length,remaining=new Set<number>();
  rows.forEach((r,y)=>[...r].forEach((c,x)=>{if(c==='.')remaining.add(y*width+x);}));
  const shapes:number[][]=[];
  while(remaining.size){
    const cells=[remaining.values().next().value!];remaining.delete(cells[0]);
    for(let i=0;i<cells.length;i++){
      const c=cells[i],x=c%width;
      for(const n of [x>0?c-1:-1,x<width-1?c+1:-1,c-width,c+width])if(remaining.delete(n))cells.push(n);
    }
    shapes.push(cells.sort((a,b)=>a-b));
  }
  return shapes;
}
export function floorEdges(cells:readonly number[],width:number):FloorEdge[] {
  const set=new Set(cells),units=new Map<string,number[]>();
  for(const c of cells){const x=c%width,y=Math.floor(c/width);
    for(const [side,line,along,neighbour] of [['n',y,x,c-width],['s',y+1,x,c+width],['w',x,y,x>0?c-1:-1],['e',x+1,y,x<width-1?c+1:-1]] as const){
      if(set.has(neighbour))continue;
      const key=`${side}:${line}`;units.set(key,[...(units.get(key)??[]),along]);
    }
  }
  const edges:FloorEdge[]=[];
  for(const [key,values] of units){const [side,line]=key.split(':');values.sort((a,b)=>a-b);
    for(let i=0;i<values.length;){const start=values[i++];let end=start+1;while(values[i]===end){end++;i++;}edges.push({side:side as FloorEdge['side'],line:Number(line),start,end});}
  }
  return edges;
}
export function moveFloorShape(cells:readonly number[],width:number,dx:number,dy:number):number[] {
  return cells.map(c=>(Math.floor(c/width)+dy)*width+c%width+dx);
}
export function resizeFloorEdge(cells:readonly number[],width:number,edge:FloorEdge,delta:number):number[] {
  const result=new Set(cells),horizontal=edge.side==='n'||edge.side==='s';
  const outward=(edge.side==='n'||edge.side==='w')?delta<0:delta>0;
  for(let line=Math.min(edge.line,edge.line+delta);line<Math.max(edge.line,edge.line+delta);line++)for(let along=edge.start;along<edge.end;along++){
    const c=horizontal?line*width+along:along*width+line;
    if(outward)result.add(c);else result.delete(c);
  }
  return [...result].sort((a,b)=>a-b);
}
/** A shape edit changes terrain only; existing actors and boundaries stay in place. */
export function replaceFloorShape(s:Scenario,before:readonly number[],after:readonly number[]):Scenario {
  return writeFloorShape(s,before,after,false);
}
export function deleteFloorShape(s:Scenario,cells:readonly number[]):Scenario {
  if(!cells.length)return s;
  return writeFloorShape(s,cells,[],true);
}
function writeFloorShape(s:Scenario,before:readonly number[],after:readonly number[],allowEmpty:boolean):Scenario {
  const width=s.rows[0].length,size=width*s.rows.length;
  if((!allowEmpty&&!after.length)||after.some(c=>!Number.isInteger(c)||c<0||c>=size))throw new Error('Keep a nonempty floor shape inside the canvas.');
  const rows=s.rows.map(r=>[...r]);
  for(const c of before)rows[Math.floor(c/width)][c%width]=s.floorBaseRows?.[Math.floor(c/width)]?.[c%width]==='#'?'#':' ';
  for(const c of after)rows[Math.floor(c/width)][c%width]='.';
  for(const c of reserved(s))if(c>=0&&s.rows[Math.floor(c/width)]?.[c%width]==='.'&&rows[Math.floor(c/width)][c%width]!=='.')throw new Error('Move the object or route before removing its floor.');
  const next={...s,rows:rows.map(r=>r.join('')),searchAreas:undefined};
  delete next.floorAreas;delete next.floorBaseRows;
  return next;
}
