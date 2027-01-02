import {CommunicationNetwork} from '../people/communication/communication-network.ts';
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
 private communication:CommunicationNetwork;
 readonly agents:CivilianAgent[];enabled=true;
 private readonly grid:Grid;
 constructor(grid:Grid,definitions:readonly CivilianDefinition[]=[],seed=73,communication=new CommunicationNetwork()){this.communication=communication;this.random=seededRandom(seed);this.grid=grid;this.agents=definitions.map(c=>new CivilianAgent(grid,c));}
 reconcile(definitions:readonly CivilianDefinition[]){
  const next=definitions.map(c=>{const existing=this.agents.find(a=>a.definition.id===c.id);if(existing){if(JSON.stringify(existing.definition)!==JSON.stringify(c))existing.edit(c);return existing;}return new CivilianAgent(this.grid,c);});
  this.agents.splice(0,this.agents.length,...next);
 }
 snapshot(){return this.enabled?this.agents.map(c=>c.snapshot()):[];}
 step(tick:number,player:Cell,position:Vector,sneaking:boolean,sounds:readonly Sound[],throughWalls:boolean,guards:readonly {id:string;cell:Cell;position:Vector}[],environment:Environment,apply:(actor:string,e:CivilianEffect)=>void,settings:{gradual?:boolean;longRange?:boolean;darknessSpeed?:number;fillSpeed?:number}={}):WitnessDelivery[]{
  if(!this.enabled||!this.agents.length)return [];
  const contacts=[...guards,...this.agents.map(a=>({id:a.definition.id,cell:a.cell,position:a.position}))];
  for(const id of this.communication.hearReplies(this.grid,tick,contacts,throughWalls))this.agents.find(a=>a.definition.id===id)?.acknowledge();
  const blocked=environment.closedDoors(),cover=coverBlockers(blocked,environment.snapshot(),sneaking,this.grid.width);
  const brightness=environment.illumination(sneaking?HEIGHTS.crouching:HEIGHTS.standing)[player];
  const outcomes=this.agents.map(agent=>{
   const raw=perceive(this.grid,agent.cell,agent.facing,player,sounds,this.random,tick,undefined,environment.darkCells(),cover,throughWalls,{guard:agent.position,player:position},{enabled:settings.longRange??false,brightness});
   const observed=agent.detection.update(this.grid,agent.cell,raw,tick,settings.gradual??true,agent.snapshot().confirmed,brightness,settings.darknessSpeed??.25,settings.fillSpeed??1);
   const glimpse=observed.evidence.find(e=>e.type==='glimpse');
   return {agent,result:agent.step({seen:observed.seen,exposed:!!observed.instantRecognition,glimpse:glimpse?.type==='glimpse'?glimpse.cells[0]:undefined,acquiring:observed.acquiring,heard:observed.heard?.source??null,heardKind:observed.heard?.kind,visible:raw.visible,guards:visibleCivilianGuards(this.grid,agent.position,agent.facing,(agent.definition.reportTo??agent.definition.yell?.recipientId)?contacts.filter(p=>p.id!==agent.definition.id):guards,blocked)},tick,environment)};
  });
  for(const {agent,result} of outcomes)for(const effect of result.effects)apply(agent.definition.id,effect);
  const deliveries:WitnessDelivery[]=[];
  for(const {agent,result} of outcomes){
   const reports=[...(result.delivery?[result.delivery]:[]),...(result.warning?this.communication.sendWarning(this.grid,result.warning,(agent.definition.reportTo??agent.definition.yell?.recipientId)?contacts:guards,throughWalls,tick).map(p=>({guardId:p.recipientId,report:p.report})):[])];
   for(const delivery of reports){
    const resident=this.agents.find(a=>a.definition.id===delivery.guardId);
    if(resident)resident.receiveReport(delivery.report);else deliveries.push(delivery);
   }
  }
  return deliveries;
 }
 advance(seconds:number,environment:Environment,apply:(actor:string,e:CivilianEffect)=>void){if(this.enabled)for(const c of this.agents){const effect=c.advance(seconds,environment);if(effect)apply(c.definition.id,effect);}}
}
