import type { Scenario } from '../scenarios/scenario.ts';
import type { Boundary } from '../game/world/edge-geometry.ts';

export function editBoundary(draft:Scenario,axis:'x'|'y',x:number,y:number,kind:'wall'|'door',remove=false):Scenario {
      const width=draft.rows[0].length,height=draft.rows.length;
      if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>(axis==='x'?width:width-1)||y>(axis==='y'?height:height-1))throw new Error('Edge is outside the map.');
      const next=structuredClone(draft),existing=next.boundaries?.find(e=>e.axis===axis&&e.x===x&&e.y===y);
      next.schemaVersion=2;next.boundaries=(next.boundaries??[]).filter(e=>e!==existing);
      next.fixtures=next.fixtures.filter(f=>!(f.kind==='door'&&f.edgeId===existing?.id&&f.edgeId));
      if(!remove){
        const base=existing?.id??`edge-${axis}-${x}-${y}`;
        let id=base,suffix=1;
        while(next.boundaries.some(e=>e.id===id)||next.fixtures.some(f=>f.id===`door-${id}`))id=`${base}-${suffix++}`;
        const edge:Boundary={id,axis,x,y,kind};next.boundaries.push(edge);
        if(kind==='door'){
          const width=next.rows[0].length;
          const candidates=axis==='x'?[[x-1,y],[x,y]]:[[x,y-1],[x,y]];
          const tile=candidates.find(([a,b])=>next.rows[b]?.[a]==='.'&&!next.fixtures.some(f=>f.cell===b*width+a));
          if(!tile)throw new Error('A door needs an adjacent unoccupied floor tile.');
          next.fixtures.push({id:`door-${id}`,name:'door',kind:'door',edgeId:id,cell:tile[1]*width+tile[0]});
        }
      }
      next.searchAreas=undefined;
      return next;
}

/** Move one boundary atomically, preserving door identity and authored metadata. */
export function moveBoundary(draft:Scenario,id:string,x:number,y:number):Scenario {
  const edge=draft.boundaries?.find(e=>e.id===id);
  if(!edge)throw new Error('Select the wall or door again.');
  const width=draft.rows[0].length,height=draft.rows.length;
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>(edge.axis==='x'?width:width-1)||y>(edge.axis==='y'?height:height-1))throw new Error('Keep the wall or door inside the map.');
  if(x===edge.x&&y===edge.y)return draft;
  if(draft.boundaries?.some(e=>e.id!==id&&e.axis===edge.axis&&e.x===x&&e.y===y))throw new Error('That edge already contains a wall or door.');
  const next=structuredClone(draft);
  next.boundaries=next.boundaries?.map(e=>e.id===id?{...e,x,y}:e);
  if(edge.kind==='door'){
    const door=next.fixtures.find(f=>f.kind==='door'&&f.edgeId===id);
    if(!door)throw new Error('Door fixture is missing.');
    const translated={x:door.cell%width+x-edge.x,y:Math.floor(door.cell/width)+y-edge.y};
    const candidates=[translated,...(edge.axis==='x'?[{x:x-1,y},{x,y}]:[{x,y:y-1},{x,y}])];
    const target=candidates.find(p=>p.x>=0&&p.x<width&&p.y>=0&&p.y<height&&next.rows[p.y][p.x]==='.'&&!next.fixtures.some(f=>f.id!==door.id&&f.cell===p.y*width+p.x));
    if(!target)throw new Error('A door needs an adjacent unoccupied floor tile.');
    next.fixtures=next.fixtures.map(f=>f.id===door.id?{...f,cell:target.y*width+target.x}:f);
  }
  delete next.searchAreas;
  return next;
}
