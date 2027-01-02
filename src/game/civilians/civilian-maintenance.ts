import {fixtureCells} from '../world/fixture-footprint.ts';
import {cellCenter,distance} from '../world/movement.ts';
import type {Environment} from '../world/environment.ts';
import type {Grid,Vector} from '../world/grid.ts';
/** Remember only observed outages; never scan unseen rooms for work. */
export class CivilianMaintenance {
 private tasks=new Set<string>();private current:string|undefined;private progress=0;
 observe(id:string){this.tasks.add(id);}
 reset(){this.tasks.clear();this.current=undefined;this.progress=0;}
 pause(){this.progress=0;}
 plan(grid:Grid,cell:number,position:Vector,environment:Environment){
  const fixtures=environment.snapshot(),blocked=new Set(fixtures.filter(f=>f.kind==='furniture').flatMap(f=>fixtureCells(f,grid.width,f.position))),distances=grid.distances(cell,blocked);
  for(const id of this.tasks)if(!fixtures.some(f=>f.id===id&&f.kind==='light'&&f.changed))this.tasks.delete(id);
  const options=[...this.tasks].flatMap(id=>{
   const control=environment.lightTarget(id);
   const cells=[control,...grid.neighbours[control]??[]].filter(c=>!blocked.has(c)&&distances[c]>=0);
   return cells.map(target=>({id,target,control}));
  }).sort((a,b)=>distances[a.target]-distances[b.target]||a.id.localeCompare(b.id));
  const task=options[0];if(!task){this.pause();return;}
  if(task.id!==this.current){this.current=task.id;this.progress=0;}
  const arrived=cell===task.target&&distance(position,cellCenter(grid,task.target))<.12;
  if(!arrived)this.progress=0;
  const restore=arrived&&++this.progress>=3;
  if(restore){this.tasks.delete(task.id);this.progress=0;}
  return {...task,arrived,restore};
 }
}
