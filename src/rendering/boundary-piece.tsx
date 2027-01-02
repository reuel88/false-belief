import {WORLD_SCALE,metresToPixels} from '../game/config/world-scale.ts';
import type { Boundary } from '../game/world/edge-geometry.ts';
import { edgeEnds } from '../game/world/edge-geometry.ts';
import type { Vector } from '../game/world/grid.ts';

export function BoundaryPiece({edge,project,open=false,selected=false,isometric=true,faded=false,wallView='cutaway'}:{edge:Boundary;project:(p:Vector)=>Vector;open?:boolean;selected?:boolean;isometric?:boolean;faded?:boolean;wallView?:'full'|'cutaway'|'hidden'}) {
  const [start,end]=edgeEnds(edge),a=project(start),b=project(end);
  const leaf=open?project({x:start.x-(end.y-start.y)*.85,y:start.y+(end.x-start.x)*.85}):b;
  const door=edge.kind==='door',colour=door?'#987052':'#526a76',outline=selected?'#9bf4cf':door?'#d5b58b':'#8b9a9c';
  const label=door?`Boundary door: ${open?'open':'closed'}`:'Boundary wall';
  if(!isometric||wallView==='hidden')return <g role="img" aria-label={label} pointerEvents="none"><title>{label}</title>
    {open&&<path d={`M ${a.x} ${a.y} L ${b.x} ${b.y}`} stroke={outline} strokeWidth="2" strokeDasharray="3 3"/>}
    <path d={`M ${a.x} ${a.y} L ${leaf.x} ${leaf.y}`} stroke={colour} strokeWidth={door?5:6}/>
    {selected&&<path d={`M ${a.x} ${a.y} L ${b.x} ${b.y}`} stroke={outline} strokeWidth="9" strokeOpacity=".45"/>}
  </g>;
  const height=metresToPixels(door?WORLD_SCALE.doorHeight:(wallView==='full'?WORLD_SCALE.wallHeight:WORLD_SCALE.wallCutawayHeight));
  return <g role="img" aria-label={label} pointerEvents="none" opacity={faded && !selected ? .45 : 1} shapeRendering="crispEdges"><title>{label}</title>
    <path d={`M ${a.x} ${a.y} L ${leaf.x} ${leaf.y} L ${leaf.x} ${leaf.y-height} L ${a.x} ${a.y-height} Z`} fill={colour} stroke={outline} strokeWidth={selected?2:1}/>
    <path d={`M ${a.x} ${a.y-height} L ${leaf.x} ${leaf.y-height}`} stroke={outline} strokeWidth="3"/>
    {!door&&<path d={`M ${a.x} ${a.y-10} L ${leaf.x} ${leaf.y-10}`} stroke="#2d424d" strokeWidth="1"/>}
    {door&&<><path d={`M ${a.x} ${a.y} V ${a.y-height-2} M ${b.x} ${b.y} V ${b.y-height-2}`} stroke="#c0a686" strokeWidth="3"/>
      {open&&<path d={`M ${a.x} ${a.y} L ${b.x} ${b.y}`} stroke={outline} strokeDasharray="3 3"/>}
      {!open&&<rect x={a.x+(b.x-a.x)*.75-1} y={a.y+(b.y-a.y)*.75-height*.5} width="3" height="3" fill="#ffe5a3"/>}
    </>}
  </g>;
}
