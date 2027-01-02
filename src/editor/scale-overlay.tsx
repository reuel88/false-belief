import {projectIsometric} from '../rendering/isometric-projection.ts';
import {furnitureHeight} from '../game/world/elevation.ts';
import type {Scenario} from '../scenarios/scenario.ts';
import {OBJECT_DIMENSIONS,WORLD_SCALE,metresToPixels} from '../game/config/world-scale.ts';
import {tile} from '../rendering/board-geometry.ts';
export function ScaleOverlay({draft}:{draft:Scenario}){
 const width=draft.rows[0].length,height=draft.rows.length;
 return <g pointerEvents="none" aria-label="Metre scale overlay" stroke="#9ce6e0" fill="none" opacity=".8">
  {Array.from({length:width+1},(_,x)=><path key={`x${x}`} d={`M${x*tile} 0V${height*tile}`} strokeWidth=".5"/>)}
  {Array.from({length:height+1},(_,y)=><path key={`y${y}`} d={`M0 ${y*tile}H${width*tile}`} strokeWidth=".5"/>)}
 </g>;
}

/** Screen-upright annotations, drawn after raised scenery and anchored in world space. */
export function ScaleLabels({draft,isometric}:{draft:Scenario;isometric:boolean}){
 const width=draft.rows[0].length,height=draft.rows.length;
 const project=(x:number,y:number)=>isometric?projectIsometric({x:x*tile,y:y*tile},height):{x:x*tile,y:y*tile};
 const heading=project(0,0);
 return <g pointerEvents="none" aria-label="Object dimension labels">
  <text x={heading.x+5} y={heading.y+14} fill="#c8fff4" stroke="#101719" strokeWidth="3" paintOrder="stroke" fontSize="11">1 tile = 1 m · Adult {WORLD_SCALE.standingHeight} m · Door {WORLD_SCALE.doorHeight} m</text>
  {draft.fixtures.map(f=>{
   if(f.kind!=='furniture')return null;
   const d=OBJECT_DIMENSIONS[f.style],offset=f.style==='car'?1:.5;
   const p=project(f.cell%width+offset,Math.floor(f.cell/width)+offset);
   const label=`${d.width} × ${d.length} m`,labelWidth=label.length*5.8+10;
   const y=p.y-(isometric?metresToPixels(f.style==='chair'?d.height:furnitureHeight(f)||d.height)+8:0);
   return <g key={f.id} transform={`translate(${p.x} ${y})`}>
    {isometric&&<path d={`M0 4V${p.y-y}`} stroke="#9ce6e0" strokeWidth=".7" strokeDasharray="2 3" opacity=".6"/>}
    <rect x={-labelWidth/2} y="-11" width={labelWidth} height="16" rx="3" fill="#101719" fillOpacity=".9" stroke="#648e8a" strokeWidth=".6"/>
    <text textAnchor="middle" fill="#c8fff4" fontSize="10">{label}</text>
   </g>;
  })}
 </g>;
}
