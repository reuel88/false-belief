import type { Scenario } from '../scenarios/scenario.ts';
import { reserved } from './object-commands.ts';
export type CanvasBounds={left:number;top:number;right:number;bottom:number};
export function resizeCanvas(s:Scenario,b:CanvasBounds):Scenario {
  const oldWidth=s.rows[0].length,width=b.right-b.left,height=b.bottom-b.top;
  if(!Object.values(b).every(Number.isInteger)||width<5||width>32||height<5||height>24)throw new Error('Canvas size must be 5–32 tiles wide and 5–24 tiles high.');
  const inside=(x:number,y:number)=>x>=b.left&&x<b.right&&y>=b.top&&y<b.bottom;
  for(let y=0;y<s.rows.length;y++)for(let x=0;x<oldWidth;x++)if(s.rows[y][x]!==' '&&!inside(x,y))throw new Error('The canvas cannot cut through existing floor or walls.');
  const cells=[...reserved(s),...(s.searchAreas??[]).flatMap(a=>[...a.cells,...a.entrances??[],...a.viewpoints??[]])];
  if(cells.some(c=>c>=0&&!inside(c%oldWidth,Math.floor(c/oldWidth))))throw new Error('The canvas cannot cut through objects, actors or routes.');
  for(const e of s.boundaries??[])if(e.x<b.left||e.y<b.top||e.x+(e.axis==='y'?(e.length??1):0)>b.right||e.y+(e.axis==='x'?(e.length??1):0)>b.bottom)throw new Error('The canvas cannot cut through an edge wall or door.');
  if(b.left===0&&b.top===0&&width===oldWidth&&height===s.rows.length)return s;
  const cell=(c:number)=>c<0?c:(Math.floor(c/oldWidth)-b.top)*width+c%oldWidth-b.left;
  const rows=Array.from({length:height},(_,y)=>Array.from({length:width},(_,x)=>s.rows[y+b.top]?.[x+b.left]??' ').join(''));
  const next:Scenario={...s,rows,spawn:cell(s.spawn),exit:cell(s.exit),objective:cell(s.objective),
    guards:s.guards.map(g=>({...g,spawn:cell(g.spawn),patrol:g.patrol.map(cell)})),
    fixtures:s.fixtures.map(f=>({...f,cell:cell(f.cell),...(f.kind==='case'?{movedCell:cell(f.movedCell)}:{})})),
    ...(s.civilians?{civilians:s.civilians.map(c=>({...c,spawn:cell(c.spawn),safeCell:cell(c.safeCell),reportPost:cell(c.reportPost),routine:c.routine.map(r=>({...r,cell:cell(r.cell)}))}))}:{}),
    ...(s.boundaries?{boundaries:s.boundaries.map(e=>({...e,x:e.x-b.left,y:e.y-b.top}))}:{}),
    ...(s.searchAreas?{searchAreas:s.searchAreas.map(a=>({...a,cells:a.cells.map(cell),...(a.entrances?{entrances:a.entrances.map(cell)}:{}),...(a.viewpoints?{viewpoints:a.viewpoints.map(cell)}:{})}))}:{})};
  // The flattened terrain preserves legacy rectangle footprints as selectable shapes.
  delete next.floorAreas;delete next.floorBaseRows;
  return next;
}
