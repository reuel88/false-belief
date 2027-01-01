import { useState } from 'react';
import type { Scenario } from '../scenarios/scenario.ts';
import { parseScenario } from '../scenarios/scenario.ts';
import type { Boundary } from '../game/world/edge-geometry.ts';
import { createEdgeTestLevel } from '../scenarios/edge-test-level.ts';
import { scenarioFromLevel } from '../scenarios/scenario.ts';

export function editBoundary(draft:Scenario,axis:'x'|'y',x:number,y:number,kind:'wall'|'door',remove=false):Scenario {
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
      return parseScenario(next);
}

export function BoundaryEditor({draft,onChange}:{draft:Scenario;onChange:(s:Scenario)=>void}) {
  const [axis,setAxis]=useState<'x'|'y'>('x'),[x,setX]=useState(1),[y,setY]=useState(1),[kind,setKind]=useState<'wall'|'door'>('wall'),[error,setError]=useState('');
  function apply(remove=false){
    try{
      onChange(editBoundary(draft,axis,x,y,kind,remove));setError('');
    }catch(e){setError((e as Error).message);}
  }
  return <details className="debug-section"><summary>Edge walls and doors</summary>
    <p>Coordinates are tile corners, starting at 0. Vertical edges run down one tile; horizontal edges run right one tile. Select an existing edge below to replace or remove it. Disconnected rooms need a door opening.</p>
    <label>Direction <select value={axis} onChange={e=>setAxis(e.target.value as 'x'|'y')}><option value="x">Vertical</option><option value="y">Horizontal</option></select></label>
    <label>X <input type="number" min="0" max={draft.rows[0].length} value={x} onChange={e=>setX(Number(e.target.value))}/></label>
    <label>Y <input type="number" min="0" max={draft.rows.length} value={y} onChange={e=>setY(Number(e.target.value))}/></label>
    <label>Kind <select value={kind} onChange={e=>setKind(e.target.value as 'wall'|'door')}><option value="wall">Wall</option><option value="door">Door</option></select></label>
    <button onClick={()=>apply()}>Place / replace edge</button><button onClick={()=>apply(true)}>Remove edge</button>
    <button onClick={()=>onChange(scenarioFromLevel(createEdgeTestLevel(),'Two edge rooms'))}>Load two-room template</button>
    <button onClick={()=>{const s=scenarioFromLevel(createEdgeTestLevel(),'Cover practice');s.fixtures.push({id:'practice-counter',name:'practice counter',kind:'furniture',style:'counter',cover:'low',cell:5*12+8});s.spawn=5*12+7;onChange(s);}}>Load cover practice</button>
    <button onClick={()=>{const s=scenarioFromLevel(createEdgeTestLevel(),'Lighting heights');s.fixtures=s.fixtures.map(f=>f.id==='left-light'&&f.kind==='light'?{...f,name:'comparison floor lamp',mounting:'lamp',radius:6}:f.id==='left-light-2'&&f.kind==='light'?{...f,name:'comparison ceiling light',cell:2*12+3,radius:6}:f.id==='left-switch'&&f.kind==='switch'?{...f,lightIds:['left-light-2']}:f);s.fixtures.push({id:'light-counter',name:'shadow counter',kind:'furniture',style:'counter',cover:'low',cell:4*12+3},{id:'light-cabinet',name:'shadow cabinet',kind:'furniture',style:'cabinet',cover:'tall',cell:4*12+1});onChange(s);}}>Load lighting comparison</button>
    <ul className="boundary-list" aria-label="Existing edges">{draft.boundaries?.map(e=><li key={e.id}><button onClick={()=>{setAxis(e.axis);setX(e.x);setY(e.y);setKind(e.kind);}}>{e.kind} · {e.axis==='x'?'vertical':'horizontal'} ({e.x}, {e.y})</button></li>)}</ul>
    {error&&<p role="alert">{error}</p>}
  </details>;
}
