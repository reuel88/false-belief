import { Grid } from '../game/world/grid.ts';
import type { Boundary } from '../game/world/edge-geometry.ts';
import type { Level } from '../game/world/level.ts';

export function createEdgeTestLevel():Level {
  const width=12,height=8,edges:Boundary[]=[];
  for(let x=0;x<width;x++)for(const y of [0,height])edges.push({id:`outer-y-${x}-${y}`,axis:'y',x,y,kind:'wall'});
  for(let y=0;y<height;y++)for(const x of [0,width])edges.push({id:`outer-x-${x}-${y}`,axis:'x',x,y,kind:'wall'});
  for(let y=0;y<height;y++)edges.push({id:y===3?'shared-door':`partition-${y}`,axis:'x',x:6,y,kind:y===3?'door':'wall'});
  const grid=new Grid(Array.from({length:height},()=>'.'.repeat(width)),edges),at=(x:number,y:number)=>grid.cell(x,y);
  const guard={id:'A',name:'Boundary patrol',spawn:at(9,2),facing:{x:0,y:1},patrol:[at(9,2),at(3,2),at(3,5),at(9,5)]};
  return {grid,spawn:at(2,5),exit:at(2,5),objective:at(10,4),guards:[guard],guardSpawn:guard.spawn,guardFacing:guard.facing,patrol:guard.patrol,fixtures:[
    {id:'door',name:'shared door',kind:'door',cell:at(5,3),edgeId:'shared-door'},
    {id:'left-light',name:'left room lamp',kind:'light',mounting:'ceiling',cell:at(4,2),radius:4},
    {id:'left-light-2',name:'left ceiling light 2',kind:'light',mounting:'ceiling',cell:at(2,5),radius:3},
    {id:'left-switch',name:'left switch',kind:'switch',cell:at(5,4),lightIds:['left-light','left-light-2']},
    {id:'right-light',name:'right room lamp',kind:'light',mounting:'ceiling',cell:at(8,4),radius:4},
    {id:'right-light-2',name:'right ceiling light 2',kind:'light',mounting:'ceiling',cell:at(10,2),radius:3},
    {id:'right-switch',name:'right switch',kind:'switch',cell:at(6,4),lightIds:['right-light','right-light-2']},
  ]};
}
