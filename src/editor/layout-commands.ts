import type { Scenario } from '../scenarios/scenario.ts';
import { floor, reserved } from './object-commands.ts';
export type LayoutTool='wall'|'floor'|'erase-floor'|'player'|'exit'|'data'|'guard'|'patrol';
export function paintLayout(s:Scenario,tool:LayoutTool,cell:number,guardId:string):Scenario {
  const width=s.rows[0].length,x=cell%width,y=Math.floor(cell/width);
  if(!Number.isInteger(cell)||cell<0||cell>=width*s.rows.length)throw new Error('Choose a tile inside the map.');
  const next=structuredClone(s);
  if(tool==='wall'||tool==='floor'||tool==='erase-floor'){
    delete next.floorAreas;delete next.floorBaseRows;
    if(tool!=='floor'&&reserved(s).has(cell))throw new Error('Move the object or route before removing floor here.');
    next.rows[y]=next.rows[y].slice(0,x)+(tool==='wall'?'#':tool==='floor'?'.':' ')+next.rows[y].slice(x+1);delete next.searchAreas;return next;
  }
  if(!floor(s,cell))throw new Error('Choose a floor tile.');
  if(tool==='player')next.spawn=cell;
  if(tool==='exit')next.exit=cell;
  if(tool==='data')next.objective=cell;
  if(tool==='guard')next.guards=next.guards.map(g=>g.id===guardId?{...g,spawn:cell,...(g.patrol.some(c=>c<0)?{patrol:[cell],patrolSettings:undefined}:{})}:g);
  if(tool==='patrol')next.guards=next.guards.map(g=>{
    if(g.id!==guardId)return g;
    if(g.patrol.some(c=>c<0))return {...g,patrol:[cell],patrolSettings:undefined};
    const index=g.patrol.indexOf(cell),settings=g.patrol.map((_,i)=>g.patrolSettings?.[i]??null);
    if(index>=0&&g.patrol.length===1)throw new Error('Keep at least one patrol stop.');
    return {...g,patrol:index<0?[...g.patrol,cell]:g.patrol.filter((_,i)=>i!==index),patrolSettings:index<0?[...settings,null]:settings.filter((_,i)=>i!==index)};
  });
  return next;
}
