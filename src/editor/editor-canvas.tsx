import { EdgeCanvasTools } from './edge-canvas-tools.tsx';
import type { Snapshot } from '../game/simulation/snapshot.ts';
import type { Level } from '../game/world/level.ts';
import { useMemo, useState } from 'react';
import type { PointerEvent } from 'react';
import { GameBoard } from '../rendering/game-board.tsx';
import { Grid } from '../game/world/grid.ts';
import { Game } from '../game/simulation/game.ts';
import { createGuardController } from '../game/ai/guard-machine.ts';
import type { Scenario } from '../scenarios/scenario.ts';
import { editorObjects, moveEditorObject, objectKey } from './editor-model.ts';
import type { EditorObject } from './editor-model.ts';

export function EditorCanvas({edgeTool,draft,moveMode,selectedKey,guardId,stopIndex,onSelect,onMove,onPaint,onError,frame,onPause}: {edgeTool?:'edge-wall'|'edge-door'|'erase-edge';frame?:{level:Level;state:Snapshot};onPause?:()=>void;
  draft:Scenario;moveMode:boolean;selectedKey:string;guardId:string;stopIndex:number;
  onSelect:(o:EditorObject)=>void;onMove:(s:Scenario)=>void;onPaint:(cell:number)=>void;onError:(message:string)=>void;
}) {
  const [drag,setDrag]=useState<{object:EditorObject;cell:number;pointer:number}|null>(null);
  const {level,state}=useMemo(()=>{
    if(frame)return frame;
    const first=draft.guards[0];
    const level={grid:new Grid(draft.rows,draft.boundaries),spawn:draft.spawn,exit:draft.exit,objective:draft.objective,guards:draft.guards,civilians:draft.civilians,fixtures:draft.fixtures,guardSpawn:first.spawn,guardFacing:first.facing,patrol:first.patrol,searchAreas:draft.searchAreas};
    const game=new Game(draft.guards.map(()=>createGuardController()),level,draft.seed);
    try{return {level,state:game.snapshot()};}finally{game.dispose();}
  },[draft,frame]);
  const objects=editorObjects(draft).filter(o=>!(o.kind==='data'&&state.hasObjective)), width=level.grid.width;
  const selectedGuard=state.guards.find(g=>g.id===guardId)??state.guards[0];
  const route=draft.guards.find(g=>g.id===guardId)!;
  const point=(cell:number)=>({x:(cell%width+.5)*32,y:(Math.floor(cell/width)+.5)*32});
  function pointerCell(e:PointerEvent<SVGElement>):number {
    const svg=e.currentTarget.ownerSVGElement!;
    const matrix=svg.getScreenCTM();if(!matrix)return -1;
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
    const x=Math.floor(p.x/32),y=Math.floor(p.y/32);
    return x<0||y<0||x>=width||y>=level.grid.height?-1:y*width+x;
  }
  function begin(e:PointerEvent<SVGElement>,object:EditorObject) {
    if(!moveMode||e.button!==0)return;
    onPause?.();e.stopPropagation();e.preventDefault();e.currentTarget.focus();onSelect(object);onError('');
    (e.currentTarget.parentElement as unknown as SVGElement).setPointerCapture(e.pointerId);
    setDrag({object,cell:object.cell,pointer:e.pointerId});
  }
  function finish(e:PointerEvent<SVGElement>) {
    if(!drag||drag.pointer!==e.pointerId)return;
    const cell=pointerCell(e);
    try{onMove(moveEditorObject(draft,drag.object,cell));onError('');}catch(error){onError((error as Error).message);}
    setDrag(null);
  }
  let valid=true;
  if(drag)try{moveEditorObject(draft,drag.object,drag.cell);}catch{valid=false;}
  return <div className="editor-canvas board-wrap" onKeyDown={e=>{if(e.key==='Escape'){setDrag(null);onError('');}}}>
    <GameBoard level={level} state={{...state,...selectedGuard}} aiming={false} heatmap={false} showVision={true} overlays={{patrol:true}} onThrow={()=>{}} label="Editable simulation. Drag objects or patrol handles; arrow keys move a focused object.">
      <g pointerEvents="none">{draft.fixtures.flatMap(f=>f.kind==='switch'&&selectedKey===`fixture:${f.id}:`?f.lightIds.map(id=>{
        const light=draft.fixtures.find(l=>l.id===id);if(!light)return null;const a=point(f.cell),b=point(light.cell);
        return <line key={id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#f9d48c" strokeDasharray="4 4" strokeWidth="2"/>;
      }):[])}</g>
      <g className="editor-surface" onPointerMove={e=>{if(drag?.pointer===e.pointerId)setDrag({...drag,cell:pointerCell(e)});}}
        onPointerUp={finish} onPointerCancel={()=>setDrag(null)} onLostPointerCapture={()=>setDrag(null)}>
        {draft.rows.flatMap((row,y)=>[...row].map((value,x)=><rect key={y*width+x} x={x*32} y={y*32} width="32" height="32" fill="transparent" role="button" tabIndex={moveMode?-1:0} aria-label={`Tile ${x}, ${y}: ${value==='#'?'wall':'floor'}`} onClick={()=>{if(!moveMode)onPaint(y*width+x);}} onKeyDown={e=>{if(!moveMode&&(e.key==='Enter'||e.key===' ')){e.preventDefault();onPaint(y*width+x);}}}/>))}
        {objects.filter(o=>o.kind!=='patrol'||o.id===guardId).sort((a,b)=>{
          const priority=(o:EditorObject)=>objectKey(o)===selectedKey?4:o.kind==='patrol'?3:o.kind==='fixture'?1:2;
          return priority(a)-priority(b);
        }).map(o=>{
          const position=o.kind==='player'?state.playerPosition:o.kind==='civilian'?state.civilians?.find(c=>c.id===o.id)?.position:o.kind==='guard'?state.guards.find(g=>g.id===o.id)?.position:undefined;
          const p=position?{x:position.x*32,y:position.y*32}:point(o.cell), key=objectKey(o), patrol=o.kind==='patrol';
          const x=p.x+(patrol?10:o.kind==='exit'?-10:0),y=p.y+(patrol?-10:o.kind==='exit'?10:0);
          const active=key===selectedKey||(patrol&&o.index===stopIndex);
          const setting=patrol?route.patrolSettings?.[o.index]:undefined;
          return <g key={key} role="button" tabIndex={moveMode?0:-1} aria-label={`Move ${o.label}`} aria-pressed={active} className={moveMode?'editor-handle':''} pointerEvents={moveMode?'all':'none'}
            onPointerDown={e=>begin(e,o)}
            onKeyDown={e=>{
              if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(o);}
              const delta:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
              if(delta[e.key]){onPause?.();e.preventDefault();const [dx,dy]=delta[e.key],x=o.cell%width+dx,y=Math.floor(o.cell/width)+dy;try{onMove(moveEditorObject(draft,o,x<0||x>=width||y<0||y>=level.grid.height?-1:y*width+x));onSelect({...o,cell:y*width+x});onError('');}catch(error){onError((error as Error).message);}}
            }}>
            <title>{o.label} · Drag to move; click to select</title>
            <circle cx={x} cy={y} r={patrol||o.kind==='exit'?7:14} fill={patrol?'#172126':'transparent'} stroke={active?'#52e0aa':patrol?'#ffcd82':'transparent'} strokeWidth="1.5"/>
            {patrol&&<text x={x} y={y+3} textAnchor="middle" fontSize="9" fill="#ffcd82" pointerEvents="none">{o.index+1}</text>}
            {setting?.behavior==='face'&&<path d="M 0 0 L 12 0 M 8 -3 L 12 0 L 8 3" transform={`translate(${p.x} ${p.y}) rotate(${Math.atan2(setting.facing!.y,setting.facing!.x)*180/Math.PI})`} stroke="#52e0aa" strokeWidth="2" fill="none" pointerEvents="none"/>}
          </g>;
        })}
        {drag&&drag.cell>=0&&<g pointerEvents="none"><rect x={drag.cell%width*32+1} y={Math.floor(drag.cell/width)*32+1} width="30" height="30" fill={valid?'#52e0aa':'#ff5262'} fillOpacity=".25" stroke={valid?'#52e0aa':'#ff5262'} strokeWidth="2"/><text x={point(drag.cell).x} y={point(drag.cell).y+4} textAnchor="middle" fontSize="12" fill="white">{valid?'✓':'×'}</text></g>}
      </g>
      {edgeTool&&<EdgeCanvasTools draft={draft} tool={edgeTool} onChange={onMove} onError={onError}/>}
    </GameBoard>
  </div>;
}
