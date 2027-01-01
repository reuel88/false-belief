import type { Scenario } from '../scenarios/scenario.ts';
import type { Boundary } from '../game/world/edge-geometry.ts';

export function editBoundary(draft:Scenario,axis:'x'|'y',x:number,y:number,kind:'wall'|'door',remove=false):Scenario {
      const width=draft.rows[0].length,height=draft.rows.length;
      if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>(axis==='x'?width:width-1)||y>(axis==='y'?height:height-1))throw new Error('Edge is outside the map.');
      const next=structuredClone(draft),existing=next.boundaries?.find(e=>e.axis===axis&&e.x===x&&e.y===y);
      next.schemaVersion=2;next.boundaries=(next.boundaries??[]).filter(e=>e!==existing);
      next.fixtures=next.fixtures.filter(f=>!(f.kind==='door'&&f.edgeId===existing?.id&&f.edgeId));
      if(!remove){
        const id=existing?.id??`edge-${axis}-${x}-${y}`;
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

