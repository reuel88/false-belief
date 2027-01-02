import {PrefabPlacementPreview} from './prefab-placement-preview.tsx';
import type {Prefab} from './prefab-library.ts';
import type {Fixture} from '../game/world/environment.ts';
import {DoorControls,DoorInspector} from './door-controls.tsx';
import type {DoorDefinition} from '../game/world/door-definition.ts';
import {ReadinessOverlay} from './readiness-overlay.tsx';
import {RoomPresetPreview} from './room-preset-preview.tsx';
import type {RoomPreset} from './room-presets.ts';
import {ObjectPlacementPreview} from './object-placement-preview.tsx';
import {RoomCanvasTools} from './room-canvas-tools.tsx';
import {ScaleOverlay,ScaleLabels} from './scale-overlay.tsx';
import {fixtureCells} from '../game/world/fixture-footprint.ts';
import { moveObjectGroup, deleteObjectGroup } from './object-group.ts';
import { CanvasResizeTools } from './canvas-resize-tools.tsx';
import { FloorRectangleTools } from './floor-rectangle-tools.tsx';
import { draftPreview } from './draft-preview.ts';
import { paintLayout } from './layout-commands.ts';
import { BoundaryMoveTools } from './boundary-move-tools.tsx';
import { OBJECT_DRAG_TYPE } from './object-palette.tsx';
import { isObjectTool, type ObjectTool } from './object-catalog.ts';
import { EdgeCanvasTools } from './edge-canvas-tools.tsx';
import type { Snapshot } from '../game/simulation/snapshot.ts';
import type { Level } from '../game/world/level.ts';
import { useMemo, useState, useRef, useLayoutEffect, useEffect } from 'react';
import type { PointerEvent, ReactNode } from 'react';
import { GameBoard } from '../rendering/game-board.tsx';
import type { Scenario } from '../scenarios/scenario.ts';
import { editorObjects, moveEditorObject, objectKey } from './editor-model.ts';
import type { EditorObject } from './editor-model.ts';

const editorOverlays={patrol:true};
const ignoreThrow=()=>{};

export function EditorCanvas({prefab,copySource,diagnosticCells,selectedRoom,onSelectRoom=()=>{},roomPreset,roomTurns=0,placementTool,placementRotation=0,roomTool=false,resizeCanvas=false,floorRectangle=false,terrainTool,moveBoundaries=false,view='top-down',context,onPlace,edgeTool,draft,moveMode,selectedKey,guardId,stopIndex,onSelect,onDelete,onMove,onPaint,onError,frame,onPause}: {prefab?:Prefab;copySource?:Fixture;diagnosticCells?:number[];selectedRoom?:number;onSelectRoom?:(cell:number|undefined)=>void;roomPreset?:RoomPreset;roomTurns?:number;placementTool?:ObjectTool;placementRotation?:0|90|180|270;roomTool?:boolean;resizeCanvas?:boolean;floorRectangle?:boolean;terrainTool?:'floor'|'wall'|'erase-floor';moveBoundaries?:boolean;view?:'top-down'|'isometric';context?:ReactNode;onPlace?:(tool:ObjectTool,cell:number)=>void;edgeTool?:'edge-wall'|'edge-door'|'erase-edge';frame?:{level:Level;state:Snapshot};onPause?:()=>void;
  draft:Scenario;moveMode:boolean;selectedKey:string;guardId:string;stopIndex:number;
  onSelect:(o:EditorObject)=>void;onDelete:(o:EditorObject)=>void;onMove:(s:Scenario)=>void;onPaint:(cell:number)=>void;onError:(message:string)=>void;
}) {
  const [doorDefinition,setDoorDefinition]=useState<DoorDefinition>({preset:'hinged'}),[doorWidth,setDoorWidth]=useState(1),[selectedDoor,setSelectedDoor]=useState('');
  const [wallView,setWallView]=useState<'full'|'cutaway'|'hidden'>('cutaway');
  const [placementInfo,setPlacementInfo]=useState('');
  const [roomInfo,setRoomInfo]=useState('');
  const [showScale,setShowScale]=useState(false),[showVision,setShowVision]=useState(false);
  const [group,setGroup]=useState<string[]>([]);
  useEffect(()=>{if(!moveMode)setGroup([]);},[moveMode]);
  const wrapper=useRef<HTMLDivElement>(null);
  const [pan,setPan]=useState({x:0,y:0}),[space,setSpace]=useState(false),[panning,setPanning]=useState(false);
  const suppressPanClick=useRef(false);
  const spaceHeld=useRef(false),panDrag=useRef<{pointer:number;x:number;y:number;pan:{x:number;y:number};scale:number}|null>(null);
  useEffect(()=>{
    const release=()=>{spaceHeld.current=false;setSpace(false);panDrag.current=null;setPanning(false);};
    const up=(e:KeyboardEvent)=>{if(e.code==='Space'){spaceHeld.current=false;setSpace(false);}};
    window.addEventListener('keyup',up);window.addEventListener('blur',release);
    return ()=>{window.removeEventListener('keyup',up);window.removeEventListener('blur',release);};
  },[]);
  const [zoom,setZoom]=useState(1),[cameraReset,setCameraReset]=useState(0);
  const [anchor,setAnchor]=useState({left:12,top:12});
  useLayoutEffect(()=>{
    const host=wrapper.current;if(!host||!context)return;
    const position=()=>{const handle=host.querySelector(`[data-object-key="${CSS.escape(selectedKey)}"]`);if(!handle)return;const a=handle.getBoundingClientRect(),b=host.getBoundingClientRect();const next={left:Math.max(12,Math.min(a.right-b.left+12,b.width-280)),top:Math.max(12,Math.min(a.top-b.top,b.height-300))};setAnchor(previous=>previous.left===next.left&&previous.top===next.top?previous:next);};
    position();const observer=new ResizeObserver(position);observer.observe(host);const camera=host.querySelector('svg.board');const mutations=new MutationObserver(position);if(camera)mutations.observe(camera,{attributes:true,attributeFilter:['viewBox']});return ()=>{observer.disconnect();mutations.disconnect();};
  },[selectedKey,context,view,draft,frame]);
  const [stroke,setStroke]=useState<Set<number>|null>(null);
  const strokeRef=useRef<Set<number>|null>(null);
  const lastPaint=useRef<number>(-1);
  const [drag,setDrag]=useState<{object:EditorObject;cell:number;pointer:number}|null>(null);
  const {level,state}=useMemo(()=>{
    if(frame)return frame;
    return draftPreview(draft);
  },[draft,frame]);
  const objects=editorObjects(draft).filter(o=>o.cell>=0).filter(o=>!(o.kind==='data'&&state.hasObjective)), width=level.grid.width;
  const selectedGuard=state.guards.find(g=>g.id===guardId)??state.guards[0];
  const boardState=useMemo(()=>({...state,...selectedGuard}),[state,selectedGuard]);
  const route=draft.guards.find(g=>g.id===guardId)!;
  const point=(cell:number)=>({x:(cell%width+.5)*32,y:(Math.floor(cell/width)+.5)*32});
  function pointerCell(e:PointerEvent<SVGElement>):number {
    const svg=e.currentTarget.ownerSVGElement!;
    const matrix=svg.querySelector<SVGGElement>('.editor-surface')?.getScreenCTM();if(!matrix)return -1;
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
    const x=Math.floor(p.x/32),y=Math.floor(p.y/32);
    return x<0||y<0||x>=width||y>=level.grid.height?-1:y*width+x;
  }
  function begin(e:PointerEvent<SVGElement>,object:EditorObject) {
    if(!moveMode||e.button!==0)return;
    onPause?.();e.stopPropagation();e.preventDefault();e.currentTarget.focus();onError('');
    const key=objectKey(object);
    if(e.shiftKey){setGroup(keys=>keys.includes(key)?keys.filter(k=>k!==key):[...keys,key]);return;}
    if(!group.includes(key)){setGroup([key]);onSelect(object);}
    (e.currentTarget.parentElement as unknown as SVGElement).setPointerCapture(e.pointerId);
    setDrag({object,cell:object.cell,pointer:e.pointerId});
  }
  function finish(e:PointerEvent<SVGElement>) {
    if(!drag||drag.pointer!==e.pointerId)return;
    const cell=pointerCell(e);
    if(cell<0){setDrag(null);onError('Keep the entire selection inside the map.');return;}
    try{onMove(group.length>1?moveObjectGroup(draft,group,cell%width-drag.object.cell%width,Math.floor(cell/width)-Math.floor(drag.object.cell/width)):moveEditorObject(draft,drag.object,cell));onError('');}catch(error){onError((error as Error).message);}
    setDrag(null);
  }
  let valid=true;
  if(drag)try{if(group.length>1)moveObjectGroup(draft,group,drag.cell%width-drag.object.cell%width,Math.floor(drag.cell/width)-Math.floor(drag.object.cell/width));else moveEditorObject(draft,drag.object,drag.cell);}catch{valid=false;}
  // Navigation changes only the camera; retain the editing surface until its inputs change.
  const editingLayer=useMemo(()=><>
      <g pointerEvents="none">{draft.fixtures.flatMap(f=>f.kind==='switch'&&selectedKey===`fixture:${f.id}:`?f.lightIds.map(id=>{
        const light=draft.fixtures.find(l=>l.id===id);if(!light)return null;const a=point(f.cell),b=point(light.cell);
        return <line key={id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#f9d48c" strokeDasharray="4 4" strokeWidth="2"/>;
      }):[])}</g>
      <g className="editor-surface" onPointerMove={e=>{if(strokeRef.current){const cell=pointerCell(e);if(cell>=0&&cell!==lastPaint.current){const previous=lastPaint.current<0?cell:lastPaint.current;const ax=previous%width,ay=Math.floor(previous/width),dx=cell%width-ax,dy=Math.floor(cell/width)-ay,steps=Math.max(Math.abs(dx),Math.abs(dy),1);for(let i=0;i<=steps;i++)strokeRef.current.add(Math.round(ay+dy*i/steps)*width+Math.round(ax+dx*i/steps));lastPaint.current=cell;setStroke(new Set(strokeRef.current));}}if(drag?.pointer===e.pointerId){const cell=pointerCell(e);if(cell!==drag.cell)setDrag({...drag,cell});}}}
        onPointerUp={e=>{if(strokeRef.current&&terrainTool){try{let next=draft;for(const cell of strokeRef.current)next=paintLayout(next,terrainTool,cell,guardId);onMove(next);onError('');}catch(error){onError((error as Error).message);}strokeRef.current=null;setStroke(null);}else finish(e);}} onPointerCancel={()=>{setDrag(null);strokeRef.current=null;setStroke(null);}} onLostPointerCapture={()=>{setDrag(null);strokeRef.current=null;setStroke(null);}}>
        {draft.rows.flatMap((row,y)=>[...row].map((value,x)=><rect key={y*width+x} x={x*32} y={y*32} width="32" height="32" fill={stroke?.has(y*width+x)?(terrainTool==='erase-floor'?'#10191e':'#52e0aa'):'transparent'} stroke={value===' '?'#27373e':undefined} strokeWidth=".5" role="button" tabIndex={moveMode?-1:0} aria-label={`Tile ${x}, ${y}: ${value==='#'?'wall':value===' '?'empty':'floor'}`} onPointerDown={e=>{if(!terrainTool||e.button!==0)return;e.preventDefault();lastPaint.current=y*width+x;strokeRef.current=new Set([y*width+x]);setStroke(new Set(strokeRef.current));e.currentTarget.parentElement!.setPointerCapture(e.pointerId);}} onClick={()=>{if(!moveMode&&!terrainTool)onPaint(y*width+x);}} onKeyDown={e=>{if(!moveMode&&(e.key==='Enter'||e.key===' ')){e.preventDefault();onPaint(y*width+x);}}}/>))}
        <FloorRectangleTools active={floorRectangle} selectOnly={!floorRectangle} draft={draft} onChange={onMove} onError={onError}/>
      {moveBoundaries&&moveMode&&<BoundaryMoveTools onSelectDoor={setSelectedDoor} draft={draft} isometric={view==='isometric'&&wallView!=='hidden'} onChange={onMove} onError={onError}/>}
        <RoomCanvasTools selectedCell={selectedRoom} onSelectRoom={onSelectRoom} onInfo={setRoomInfo} active={roomTool||(moveBoundaries&&moveMode)} selectOnly={!roomTool} draft={draft} onChange={onMove} onError={onError}/>
        {objects.filter(o=>o.kind!=='patrol'||o.id===guardId).sort((a,b)=>{
          const priority=(o:EditorObject)=>objectKey(o)===selectedKey?4:o.kind==='patrol'?3:o.kind==='fixture'?1:2;
          return priority(a)-priority(b);
        }).map(o=>{
          const position=o.kind==='player'?state.playerPosition:o.kind==='civilian'?state.civilians?.find(c=>c.id===o.id)?.position:o.kind==='guard'?state.guards.find(g=>g.id===o.id)?.position:undefined;
          const p=position?{x:position.x*32,y:position.y*32}:point(o.cell), key=objectKey(o), patrol=o.kind==='patrol';
          const x=p.x+(patrol?10:o.kind==='exit'?-10:0),y=p.y+(patrol?-10:o.kind==='exit'?10:0);
          const active=group.includes(key)||key===selectedKey||(patrol&&o.index===stopIndex);
          const fixture=o.kind==='fixture'?draft.fixtures.find(f=>f.id===o.id):undefined;
          const setting=patrol?route?.patrolSettings?.[o.index]:undefined;
          return <g key={key} data-object-key={key} role="button" tabIndex={moveMode?0:-1} aria-label={`Move ${o.label}`} aria-pressed={active} className={moveMode?'editor-handle':''} pointerEvents={moveMode?'all':'none'}
            onPointerDown={e=>begin(e,o)}
            onKeyDown={e=>{
              if((e.key==='Delete'||e.key==='Backspace')&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();e.stopPropagation();if(!e.repeat&&moveMode){setDrag(null);if(group.length>1&&group.includes(key)){try{onMove(deleteObjectGroup(draft,group));setGroup([]);onError('');}catch(error){onError((error as Error).message);}}else{onDelete(o);setGroup([]);}}return;}
              if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(o);}
              const delta:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
              if(delta[e.key]){onPause?.();e.preventDefault();const [dx,dy]=delta[e.key],x=o.cell%width+dx,y=Math.floor(o.cell/width)+dy;try{onMove(group.length>1&&group.includes(key)?moveObjectGroup(draft,group,dx,dy):moveEditorObject(draft,o,x<0||x>=width||y<0||y>=level.grid.height?-1:y*width+x));onSelect({...o,cell:y*width+x});onError('');}catch(error){onError((error as Error).message);}}
            }}>
            <title>{o.label} · Drag to move; click to select</title>
            {fixture?.kind==='furniture'&&fixture.style==='car'&&fixtureCells(fixture,width).map(cell=><rect key={cell} x={cell%width*32} y={Math.floor(cell/width)*32} width="32" height="32" fill="#52e0aa" fillOpacity={active?.1:0} stroke={active?'#52e0aa':'none'} strokeWidth=".6"/>)}
            <circle cx={x} cy={y} r={patrol||o.kind==='exit'?7:14} fill={patrol?'#172126':'transparent'} stroke={active?'#52e0aa':patrol?'#ffcd82':'transparent'} strokeWidth="1.5"/>
            {patrol&&<text x={x} y={y+3} textAnchor="middle" fontSize="9" fill="#ffcd82" pointerEvents="none">{o.index+1}</text>}
            {setting?.behavior==='face'&&<path d="M 0 0 L 12 0 M 8 -3 L 12 0 L 8 3" transform={`translate(${p.x} ${p.y}) rotate(${Math.atan2(setting.facing!.y,setting.facing!.x)*180/Math.PI})`} stroke="#52e0aa" strokeWidth="2" fill="none" pointerEvents="none"/>}
          </g>;
        })}
        {drag&&drag.cell>=0&&<g pointerEvents="none"><rect x={drag.cell%width*32+1} y={Math.floor(drag.cell/width)*32+1} width="30" height="30" fill={valid?'#52e0aa':'#ff5262'} fillOpacity=".25" stroke={valid?'#52e0aa':'#ff5262'} strokeWidth="2"/><text x={point(drag.cell).x} y={point(drag.cell).y+4} textAnchor="middle" fontSize="12" fill="white">{valid?'✓':'×'}</text></g>}
      </g>

      {resizeCanvas&&<CanvasResizeTools draft={draft} onChange={onMove} onError={onError}/>}
      {prefab&&<PrefabPlacementPreview draft={draft} prefab={prefab} onPlace={onPaint} onInfo={setPlacementInfo}/>}
      {roomPreset&&<RoomPresetPreview draft={draft} preset={roomPreset} turns={roomTurns} onChange={onMove} onInfo={setPlacementInfo} onError={onError}/>}
      {placementTool&&onPlace&&<ObjectPlacementPreview source={copySource} draft={draft} tool={placementTool} rotation={placementRotation} onPlace={onPlace} onInfo={setPlacementInfo}/>}
      {edgeTool&&<EdgeCanvasTools doorDefinition={doorDefinition} doorWidth={doorWidth} draft={draft} tool={edgeTool} onChange={onMove} onError={onError}/>}
  </>,[doorDefinition,doorWidth,draft,state,level,moveMode,selectedKey,guardId,stopIndex,group,drag,stroke,
    selectedRoom,onSelectRoom,roomPreset,roomTurns,prefab,copySource,placementTool,placementRotation,onPlace,terrainTool,roomTool,floorRectangle,moveBoundaries,resizeCanvas,edgeTool,view,wallView,
    onPause,onSelect,onDelete,onMove,onPaint,onError]);
  return <div ref={wrapper} tabIndex={0} className={`editor-canvas board-wrap${panning?' is-panning':space?' pan-ready':''}`} style={{cursor:panning?'grabbing':space?'grab':undefined}}
    onKeyDownCapture={e=>{if(e.code!=='Space'||(e.target instanceof Element&&e.target.closest('input,textarea,select,[contenteditable="true"]')))return;e.preventDefault();e.stopPropagation();spaceHeld.current=true;setSpace(true);}}
    onPointerDownCapture={e=>{if(!(spaceHeld.current&&e.button===0)&&e.button!==1)return;
      const svg=wrapper.current?.querySelector<SVGSVGElement>('svg.board'),m=svg?.getScreenCTM();if(!m)return;
      e.preventDefault();e.stopPropagation();wrapper.current!.focus();wrapper.current!.setPointerCapture(e.pointerId);
      suppressPanClick.current=e.button===0;panDrag.current={pointer:e.pointerId,x:e.clientX,y:e.clientY,pan,scale:m.a};setPanning(true);
    }}
    onPointerMoveCapture={e=>{const d=panDrag.current;if(!d||d.pointer!==e.pointerId)return;e.preventDefault();e.stopPropagation();setPan({x:d.pan.x-(e.clientX-d.x)/d.scale,y:d.pan.y-(e.clientY-d.y)/d.scale});}}
    onPointerUpCapture={e=>{if(panDrag.current?.pointer!==e.pointerId)return;e.preventDefault();e.stopPropagation();panDrag.current=null;setPanning(false);}}
    onClickCapture={e=>{if(spaceHeld.current||suppressPanClick.current){e.preventDefault();e.stopPropagation();suppressPanClick.current=false;}}}
    onPointerCancel={()=>{panDrag.current=null;setPanning(false);}}
    onLostPointerCapture={()=>{panDrag.current=null;setPanning(false);}}
 onDragOver={e=>{if(e.dataTransfer.types.includes(OBJECT_DRAG_TYPE)){e.preventDefault();e.dataTransfer.dropEffect='copy';}}} onDrop={e=>{
      const tool=e.dataTransfer.getData(OBJECT_DRAG_TYPE);if(!isObjectTool(tool))return;e.preventDefault();onPause?.();
      const matrix=wrapper.current?.querySelector<SVGGElement>('.editor-surface')?.getScreenCTM();if(!matrix)return;
      const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());const x=Math.floor(p.x/32),y=Math.floor(p.y/32);
      if(x<0||y<0||x>=width||y>=level.grid.height){onError('Drop inside the map.');return;}onPlace?.(tool,y*width+x);
    }} onKeyDown={e=>{if(e.key==='Escape'){setDrag(null);setGroup([]);onError('');}}}>
    <div className="editor-canvas-header">
    {placementInfo&&<div className="editor-group-status" role="status">{placementInfo}</div>}
    {!placementInfo&&roomInfo&&group.length<2&&<div className="editor-group-status" role="status">{roomInfo}</div>}
    {group.length>1&&<div className="editor-group-status">{group.length} objects selected · Shift-click to toggle · Drag to move · Delete to remove · Esc clears</div>}
    {edgeTool==='edge-door'&&<div className="editor-door-controls" aria-label="Door placement settings"><DoorControls definition={doorDefinition} width={doorWidth} onChange={(d,w)=>{setDoorDefinition(d);setDoorWidth(w);}}/><span>Click a straight wall · Width snaps to metres</span></div>}
    {moveBoundaries&&moveMode&&selectedDoor&&<DoorInspector draft={draft} id={selectedDoor} onChange={onMove} onError={onError}/>}
    </div>
    <GameBoard wallView={wallView} foreground={<>{showScale&&<ScaleLabels draft={draft} isometric={view==='isometric'}/>} {!!diagnosticCells?.length&&<ReadinessOverlay cells={diagnosticCells} width={width} height={level.grid.height} isometric={view==='isometric'}/>}</>} manualPan={pan} editorMargin={resizeCanvas?64:0} zoom={resizeCanvas?1:zoom} onZoomChange={setZoom} cameraResetKey={cameraReset} view={view} level={level} state={boardState} aiming={false} heatmap={false} showVision={!!frame||showVision} overlays={frame||showVision?editorOverlays:{}} onThrow={ignoreThrow} label="Editable simulation. Drag objects or patrol handles; arrow keys move a focused object.">
      {editingLayer}
      {showScale&&<ScaleOverlay draft={draft}/>}
    </GameBoard>
    <div className="editor-camera" aria-label="Canvas navigation">{view==='isometric'&&<label>Walls <select aria-label="Wall visibility" value={wallView} onChange={e=>setWallView(e.target.value as typeof wallView)}><option value="full">Full height</option><option value="cutaway">Cutaway</option><option value="hidden">Floor outlines</option></select></label>}<button aria-pressed={showVision} onClick={()=>setShowVision(v=>!v)}>Vision / routes</button><button aria-pressed={showScale} onClick={()=>setShowScale(v=>!v)}>Metre grid / dimensions</button>{([['left',-80,0,'←'],['up',0,-80,'↑'],['down',0,80,'↓'],['right',80,0,'→']] as const).map(([direction,x,y,label])=><button key={direction} aria-label={`Pan ${direction}`} onClick={()=>setPan(p=>({x:p.x+x,y:p.y+y}))}>{label}</button>)}<button aria-label="Zoom out" onClick={()=>setZoom(z=>Math.max(1,z-.25))}>−</button><span>{Math.round(zoom*100)}%</span><button aria-label="Zoom in" onClick={()=>setZoom(z=>Math.min(3,z+.25))}>+</button><button onClick={()=>{setZoom(1);setPan({x:0,y:0});setCameraReset(k=>k+1);}}>Fit map</button><span>Space + drag · Scroll to zoom</span></div>
    {context&&<div className="canvas-context" style={anchor} onPointerDown={e=>{onPause?.();e.stopPropagation();}}>{context}</div>}
  </div>;
}
