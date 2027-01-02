import type {Cell,Grid,Vector} from '../../world/grid.ts';
import {cellCenter,distance} from '../../world/movement.ts';
import {fixtureCells} from '../../world/fixture-footprint.ts';
import type {Environment} from '../../world/environment.ts';
export type LightingTask=Readonly<{id:string;off:boolean;target:Cell;control:Cell}>;
/** Interruptible physical switch operation. World policy decides whether it remains needed. */
export class RoomLightingBehaviour {
 private key='';private elapsed=0;
 cancel(){this.key='';this.elapsed=0;}
 plan(grid:Grid,actor:string,cell:Cell,position:Vector,destination:Cell,environment:Environment){
  const request=environment.roomLightingRequest(actor,cell,destination);
  if(!request){this.cancel();return;}
  const blocked=new Set(environment.snapshot().filter(f=>f.kind==='furniture').flatMap(f=>fixtureCells(f,grid.width,f.position)));
  const distances=grid.distances(cell,blocked),control=environment.lightTarget(request.id);
  const target=[control,...grid.neighbours[control]??[]].filter(c=>!blocked.has(c)&&distances[c]>=0).sort((a,b)=>distances[a]-distances[b]||a-b)[0];
  if(target===undefined){this.cancel();return;}
  const key=`${request.id}:${request.off}`;
  if(key!==this.key){this.elapsed=0;this.key=key;}
  const arrived=cell===target&&distance(position,cellCenter(grid,target))<.12;
  if(!arrived)this.elapsed=0;
  const operate=arrived&&++this.elapsed>=3;
  return {...request,target,control,arrived,operate};
 }
}
