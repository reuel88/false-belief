import { perceive, seededRandom } from '../ai/perception.ts';
import { CivilianAgent, visibleCivilianGuards } from './civilian-agent.ts';
import type { WitnessDelivery, CivilianEffect } from './civilian-agent.ts';
import type { CivilianDefinition } from './civilian-types.ts';
import { coverBlockers } from '../world/cover.ts';
import { HEIGHTS } from '../world/elevation.ts';
import type { Sound } from '../ai/perception.ts';
import type { Environment } from '../world/environment.ts';
import type { Grid, Cell, Vector } from '../world/grid.ts';
export class CivilianSystem {
 private readonly random:()=>number;
 readonly agents:CivilianAgent[];enabled=true;
 private readonly grid:Grid;
 constructor(grid:Grid,definitions:readonly CivilianDefinition[]=[],seed=73){this.random=seededRandom(seed);this.grid=grid;this.agents=definitions.map(c=>new CivilianAgent(grid,c));}
 reconcile(definitions:readonly CivilianDefinition[]){
  const next=definitions.map(c=>this.agents.find(a=>a.definition.id===c.id)??new CivilianAgent(this.grid,c));
  this.agents.splice(0,this.agents.length,...next);
 }
 snapshot(){return this.enabled?this.agents.map(c=>c.snapshot()):[];}
 step(tick:number,player:Cell,position:Vector,sneaking:boolean,sounds:readonly Sound[],throughWalls:boolean,guards:readonly {id:string;cell:Cell;position:Vector}[],environment:Environment,apply:(actor:string,e:CivilianEffect)=>void,settings:{gradual?:boolean;longRange?:boolean;darknessSpeed?:number;fillSpeed?:number}={}):WitnessDelivery[]{
  if(!this.enabled||!this.agents.length)return [];
  const blocked=environment.closedDoors(),cover=coverBlockers(blocked,environment.snapshot(),sneaking,this.grid.width);
  const brightness=environment.illumination(sneaking?HEIGHTS.crouching:HEIGHTS.standing)[player];
  const outcomes=this.agents.map(agent=>{
   const raw=perceive(this.grid,agent.cell,agent.facing,player,sounds,this.random,tick,undefined,environment.darkCells(),cover,throughWalls,{guard:agent.position,player:position},{enabled:settings.longRange??false,brightness});
   const observed=agent.detection.update(this.grid,agent.cell,raw,tick,settings.gradual??true,agent.snapshot().confirmed,brightness,settings.darknessSpeed??.25,settings.fillSpeed??1);
   const glimpse=observed.evidence.find(e=>e.type==='glimpse');
   return {agent,result:agent.step({seen:observed.seen,exposed:!!observed.instantRecognition,glimpse:glimpse?.type==='glimpse'?glimpse.cells[0]:undefined,acquiring:observed.acquiring,heard:observed.heard?.source??null,heardKind:observed.heard?.kind,visible:raw.visible,guards:visibleCivilianGuards(this.grid,agent.position,agent.facing,guards,blocked)},tick,environment)};
  });
  for(const {agent,result} of outcomes)for(const effect of result.effects)apply(agent.definition.id,effect);
  return outcomes.flatMap(o=>o.result.delivery?[o.result.delivery]:[]);
 }
 advance(seconds:number,environment:Environment,apply:(actor:string,e:CivilianEffect)=>void){if(this.enabled)for(const c of this.agents){const effect=c.advance(seconds,environment);if(effect)apply(c.definition.id,effect);}}
}
