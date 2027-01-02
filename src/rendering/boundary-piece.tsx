import {doorProperties} from '../game/world/door-definition.ts';
import {WORLD_SCALE,metresToPixels} from '../game/config/world-scale.ts';
import type { Boundary } from '../game/world/edge-geometry.ts';
import { edgeEnds } from '../game/world/edge-geometry.ts';
import type { Vector } from '../game/world/grid.ts';

export function BoundaryPiece({edge,project,open=false,selected=false,isometric=true,faded=false,wallView='cutaway'}:{edge:Boundary;project:(p:Vector)=>Vector;open?:boolean;selected?:boolean;isometric?:boolean;faded?:boolean;wallView?:'full'|'cutaway'|'hidden'}) {
  const [first,last]=edgeEnds(edge),reverse=edge.door?.direction==='end',start=reverse?last:first,end=reverse?first:last;
  const properties=doorProperties(edge.door),glass=edge.kind==='door'&&properties.material==='glass',garage=edge.kind==='door'&&properties.mechanism==='overhead',sliding=edge.kind==='door'&&properties.mechanism==='slide';
  const a=project(start),b=project(end);
  if(edge.kind==='door'&&(sliding||garage)){
    const height=isometric&&wallView!=='hidden'?metresToPixels(properties.height):0;
    const panelStart=open&&sliding?project({x:start.x-(end.x-start.x)*.35,y:start.y-(end.y-start.y)*.35}):a;
    const panelEnd=open&&sliding?a:b,raised=open&&garage?height*.88:0;
    const colour=glass?'#8dc5d4':'#728490',outline=selected?'#9bf4cf':glass?'#d0eff7':'#bbc8cc';
    const label=`${properties.label}: ${open?'open':'closed'} · ${edge.length??1} m`;
    return <g role="img" aria-label={label} pointerEvents="none" opacity={faded&&!selected?.45:1}><title>{label}</title>
      <path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} stroke={outline} strokeDasharray="3 3" strokeWidth="2"/>
      {height>0?<>
        <path d={`M${panelStart.x} ${panelStart.y-raised}L${panelEnd.x} ${panelEnd.y-raised}L${panelEnd.x} ${panelEnd.y-height}L${panelStart.x} ${panelStart.y-height}Z`} fill={colour} fillOpacity={glass?.28:1} stroke={outline} strokeWidth={selected?2:1}/>
        <path d={`M${a.x} ${a.y}V${a.y-height}L${b.x} ${b.y-height}V${b.y}`} fill="none" stroke={outline} strokeWidth="3"/>
        {Array.from({length:garage?4:1},(_,i)=>{const t=garage?(i+1)/5:.5;return <path key={i} d={garage?`M${panelStart.x} ${panelStart.y-raised-(height-raised)*t}L${panelEnd.x} ${panelEnd.y-raised-(height-raised)*t}`:`M${(panelStart.x+panelEnd.x)/2} ${(panelStart.y+panelEnd.y)/2}v${-height}`} stroke={outline} strokeWidth="1.5"/>;})}
      </>:<path d={`M${panelStart.x} ${panelStart.y}L${panelEnd.x} ${panelEnd.y}`} stroke={colour} strokeWidth={open&&garage?2:5} strokeOpacity={open&&garage?.3:1}/>}
    </g>;
  }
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
