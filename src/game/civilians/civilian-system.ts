import { CIVILIAN_VISION } from './civilian-vision.ts';
import { CivilianAgent, visibleCivilianGuards } from './civilian-agent.ts';
import type { WitnessDelivery, CivilianEffect } from './civilian-agent.ts';
import type { CivilianDefinition } from './civilian-types.ts';
import { seesPoint, cellCenter, distance } from '../world/movement.ts';
import { coverBlockers } from '../world/cover.ts';
import { HEIGHTS } from '../world/elevation.ts';
import { soundDistances } from '../world/sound.ts';
import type { Sound } from '../ai/perception.ts';
import type { Environment } from '../world/environment.ts';
import type { Grid, Cell, Vector } from '../world/grid.ts';
export class CivilianSystem {
 readonly agents:CivilianAgent[];enabled=true;
 private readonly grid:Grid;
 constructor(grid:Grid,definitions:readonly CivilianDefinition[]=[]){this.grid=grid;this.agents=definitions.map(c=>new CivilianAgent(grid,c));}
 snapshot(){return this.enabled?this.agents.map(c=>c.snapshot()):[];}
 step(tick:number,player:Cell,position:Vector,sneaking:boolean,sounds:readonly Sound[],throughWalls:boolean,guards:readonly {id:string;cell:Cell;position:Vector}[],environment:Environment,apply:(actor:string,e:CivilianEffect)=>void):WitnessDelivery[]{
  if(!this.enabled||!this.agents.length)return [];
  const blocked=environment.closedDoors(),cover=coverBlockers(blocked,environment.snapshot(),sneaking);
  const exposed=environment.illumination(sneaking?HEIGHTS.crouching:HEIGHTS.standing)[player]>=.2;
  const outcomes=this.agents.map(agent=>{
   const visible=seesPoint(this.grid,agent.position,agent.facing,position,CIVILIAN_VISION.range,cover,CIVILIAN_VISION.angle);
   const distances=throughWalls?null:soundDistances(this.grid,agent.cell,false);
   const heard=sounds.find(s=>{const d=throughWalls?distance(agent.position,s.position??cellCenter(this.grid,s.source)):distances![s.source];return d>=0&&d<=(s.range??3);});
   return {agent,result:agent.step({seen:visible?player:null,exposed,heard:heard?.source??null,guards:visibleCivilianGuards(this.grid,agent.position,agent.facing,guards,blocked)},tick,environment)};
  });
  for(const {agent,result} of outcomes)for(const effect of result.effects)apply(agent.definition.id,effect);
  return outcomes.flatMap(o=>o.result.delivery?[o.result.delivery]:[]);
 }
 advance(seconds:number,environment:Environment,apply:(actor:string,e:CivilianEffect)=>void){if(this.enabled)for(const c of this.agents){const effect=c.advance(seconds,environment);if(effect)apply(c.definition.id,effect);}}
}
