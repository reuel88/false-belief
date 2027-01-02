import {CommunicationNetwork} from './communication/communication-network.ts';
import {GuardAgent} from '../ai/guard-agent.ts';
import {CivilianSystem} from '../civilians/civilian-system.ts';
import type {GuardController} from '../ai/guard.ts';
import type {Level} from '../world/level.ts';
import {peopleFromLevel} from './person-definition.ts';
import type {PersonDefinition} from './person-definition.ts';

/** One roster owns people. Existing security/routine engines are behaviour adapters,
 * not separate authored entity types. Compatibility views keep old replay/render APIs stable. */
export class PersonSystem {
 readonly communication=new CommunicationNetwork();
 responders:readonly GuardAgent[];
 readonly routines:CivilianSystem;
 private definitions:PersonDefinition[];
 constructor(level:Level,controllers:readonly GuardController[],seed:number){
  const definitions=level.guards??[];
  this.definitions=peopleFromLevel(level);
  this.routines=new CivilianSystem(level.grid,level.civilians,seed,this.communication);
  this.responders=definitions.map((g,i)=>new GuardAgent(controllers[i],{...level,personRoutine:g.routine,personAppearance:g.appearance,guardSpawn:g.spawn,guardFacing:g.facing,patrol:g.patrol,patrolSettings:g.patrolSettings},seed+[...g.id].reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,0)-65,g.id,g.name,g.trust,g.reportReliability));
 }
 updateDefinitions(level:Level){this.definitions=peopleFromLevel(level);}
 get people(){return this.definitions.map(definition=>({definition,behaviour:this.responders.find(a=>a.id===definition.id)??this.routines.agents.find(a=>a.definition.id===definition.id)!}));}
 snapshot(states:readonly ({id:string}&object)[]){return states.map(state=>{const definition=this.definitions.find(d=>d.id===state.id)!;return {id:state.id,name:definition.name,appearance:definition.appearance,behaviours:definition.behaviours,state};});}
}
