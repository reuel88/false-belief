import {RoomLightingBehaviour} from '../people/behaviours/room-lighting-behaviour.ts';
import {ReactionSequence} from '../people/behaviours/reaction-sequence.ts';
import {YellBehaviour, type Warning} from '../people/behaviours/yell-behaviour.ts';
import {CivilianMaintenance} from './civilian-maintenance.ts';
import {fixtureCells} from '../world/fixture-footprint.ts';
import { VisualDetection } from '../ai/visual-detection.ts';
import { RULES } from '../config/game-config.ts';
import { cellCenter, distance, moveBody, positionCell, seesPoint, lineClearPoints, visibleFromPoint } from '../world/movement.ts';
import { turnToward } from '../ai/turning.ts';
import type { Cell, Grid, Vector } from '../world/grid.ts';
import type { CivilianDefinition, CivilianMode, CivilianSnapshot } from './civilian-types.ts';
import type { Environment } from '../world/environment.ts';
import type { RadioReport } from '../ai/radio.ts';
export type CivilianObservation={seen:Cell|null;exposed:boolean;glimpse?:Cell;acquiring?:boolean;heard:Cell|null;visible?:ReadonlySet<Cell>;heardKind?:'footstep'|'decoy'|'door';guards:readonly {id:string;cell:Cell;position:Vector}[]};
export type CivilianEffect={id:string;from:Cell;kind:'restore-light'|'open-door'|'close-door';roomLighting?:{off:boolean;destination:Cell}};
export type WitnessDelivery={guardId:string;report:RadioReport};
const activities={clean:'Cleaning',work:'Working at desk',snack:'Making a snack',wait:'Taking a break','watch-tv':'Watching TV',drink:'Getting a drink'};
/** Civilians know their authored building routine, but actors enter memory only through observations. */
export class CivilianAgent {
 private roomLighting=new RoomLightingBehaviour();
 private expression:'cry'|undefined;
 private reaction=new ReactionSequence();
 private yell=new YellBehaviour();
 private maintenance=new CivilianMaintenance();
 detection=new VisualDetection();
 definition:CivilianDefinition;
 position:Vector;facing:Vector;
 private distractionLook:Cell|null=null;private distractionUntil=0;
 private mode:CivilianMode='routine';private index=0;private target:Cell;
 private wait=0;private taskTime=0;private disturbances=0;private lastDisturbance=-100;
 private clue:Cell|null=null;private lastDirection:Vector|undefined;private observedAt=0;private confirmed=false;private reported=false;
 private receiver:string|null=null;private reportTime=0;private stalled=0;
 private opened:{id:string;from:Cell;crossTo:Cell}|null=null;private doorWait=0;
 private moving=false;private activity='Following routine';
 private readonly grid:Grid;
 constructor(grid:Grid,definition:CivilianDefinition){this.grid=grid;this.definition=definition;this.position=cellCenter(grid,definition.spawn);this.facing={...definition.facing};this.target=definition.routine[0].cell;}
 receiveReport(report:RadioReport){
  if(this.confirmed||!report.cells.length)return;
  this.clue=report.cells[0];this.observedAt=report.observedAt;this.confirmed=report.kind==='sight'||report.kind==='theft';
  this.reported=true;this.mode='sheltering';this.target=this.definition.safeCell;
  this.activity='Heard warning — going somewhere safe';
 }
 acknowledge(){
  this.reported=true;
  if(this.mode==='seeking-help'||this.mode==='reporting'||this.mode==='reacting'){this.mode='sheltering';this.target=this.definition.safeCell;this.activity='Help acknowledged — going somewhere safe';}
 }
 get cell(){return positionCell(this.grid,this.position);}
 snapshot():CivilianSnapshot{return {appearance:this.definition.appearance,id:this.definition.id,name:this.definition.name,role:this.definition.role,cell:this.cell,position:{...this.position},facing:{...this.facing},mode:this.mode,activity:this.expression?`Crying · ${this.activity}`:this.activity,expression:this.expression,routineIndex:this.index,target:this.target,detection:this.detection.snapshot(),...(this.mode==='reporting'&&this.receiver?{listenerId:this.receiver}:{}),confirmed:this.confirmed,lastSeen:this.clue};}
 edit(definition:CivilianDefinition,relocated=false){this.expression=undefined;this.reaction.cancel();this.roomLighting.cancel();this.maintenance.reset();this.distractionLook=null;this.distractionUntil=0;this.detection=new VisualDetection();this.definition=definition;if(relocated){this.position=cellCenter(this.grid,definition.spawn);this.facing={...definition.facing};}this.index=0;this.taskTime=0;this.wait=0;this.opened=null;this.moving=false;this.target=this.confirmed?(this.reported?definition.safeCell:definition.reportPost):definition.routine[0].cell;this.mode=this.confirmed?(this.reported?'sheltering':'seeking-help'):'routine';}
 step(observation:CivilianObservation,tick:number,environment:Environment):{effects:CivilianEffect[];delivery?:WitnessDelivery;warning?:Warning}{
  const effects:CivilianEffect[]=[];this.moving=false;
  const dt=RULES.tickMs/1000,stop=this.definition.routine[this.index];
  if(this.opened&&this.cell===this.opened.crossTo&&distance(this.position,cellCenter(this.grid,this.cell))<.1){effects.push({id:this.opened.id,from:this.cell,kind:'close-door'});this.opened=null;}
  if(observation.seen!==null&&!this.reported){
   if(this.clue!==null&&this.clue!==observation.seen){const a=this.grid.point(this.clue),b=this.grid.point(observation.seen),length=Math.hypot(b.x-a.x,b.y-a.y);this.lastDirection={x:(b.x-a.x)/length,y:(b.y-a.y)/length};}
   this.clue=observation.seen;this.observedAt=tick;
   if(!this.confirmed){
    this.confirmed=true;this.mode='reacting';this.wait=3;this.taskTime=0;
    if(this.definition.responses)this.reaction.start();
    const warning=!this.definition.responses?this.yell.propose(this.definition.id,this.cell,this.clue,this.observedAt,tick,this.definition.yell):undefined;
    if(warning){this.activity='! Yelling for help';return {effects,warning};}
   }
  }
  if(this.confirmed&&this.definition.responses&&this.reaction.snapshot().active){
   const configured=this.definition.responses.onDanger;
   const steps=this.definition.yell&&!configured.some(s=>s.kind==='yell')?[{kind:'yell' as const},...configured]:configured;
   const reaction=this.reaction.advance(steps,dt);
   if(reaction){
    this.maintenance.pause();
    if(reaction.kind==='yell'){
     this.activity='! Yelling for help';
     return {effects,warning:this.yell.propose(this.definition.id,this.cell,this.clue,this.observedAt,tick,this.definition.yell??{range:10})};
    }
    if(reaction.kind==='cry'||reaction.kind==='freeze'){
     this.activity=reaction.kind==='cry'?'Crying — frightened':'Frozen with fear';
     return {effects};
    }
    this.reaction.cancel();
    this.expression='expression' in reaction?reaction.expression:undefined;
    this.mode=reaction.kind==='retreat'||this.reported?'sheltering':'seeking-help';
   }
  }
  if(!this.confirmed&&observation.glimpse!==undefined){this.clue=observation.glimpse;this.observedAt=tick;if(tick-this.lastDisturbance>=8){this.disturbances++;this.lastDisturbance=tick;}this.mode=this.disturbances>=3?'seeking-help':'checking';this.wait=8;}

  if(observation.heardKind==='decoy'&&this.definition.responses?.onDisturbance!=='investigate'&&observation.heard!==null&&!this.confirmed&&this.mode==='routine'){this.distractionLook=observation.heard;this.distractionUntil=tick+6;}
  if(!this.confirmed&&(observation.heardKind!=='decoy'||this.definition.responses?.onDisturbance==='investigate')&&observation.heard!==null&&tick-this.lastDisturbance>=8&&this.mode!=='seeking-help'&&this.mode!=='reporting'){
   this.clue=observation.heard;this.observedAt=tick;this.lastDisturbance=tick;this.disturbances++;this.taskTime=0;
   this.mode=this.disturbances>=3?'seeking-help':'checking';this.wait=8;
  }
  if(!this.confirmed){
   const visible=observation.visible??visibleFromPoint(this.grid,this.position,this.facing,RULES.visionRange,environment.closedDoors());
   for(const clue of environment.discover(this.definition.id,visible,tick)){
    if(clue.kind==='disabled-light')this.maintenance.observe(clue.fixtureId);
    if((clue.occurrences??1)>=3||clue.kind!=='disabled-light'){
     if(tick-this.lastDisturbance>=8){this.disturbances++;this.lastDisturbance=tick;}
     if(clue.kind!=='disabled-light'&&this.mode==='routine'){this.clue=clue.cell;this.observedAt=tick;this.mode='checking';this.wait=8;}
     if((clue.occurrences??0)>=3||this.disturbances>=3){this.clue=clue.cell;this.observedAt=tick;this.mode='seeking-help';}
    }
   }
  }
  if(!this.confirmed&&tick-this.lastDisturbance>68)this.disturbances=0;
  if(!this.confirmed&&this.mode==='routine'&&!observation.acquiring&&this.distractionLook!==null&&tick<this.distractionUntil){const p=cellCenter(this.grid,this.distractionLook);this.facing=turnToward(this.facing,{x:p.x-this.position.x,y:p.y-this.position.y},35);this.activity='Looking toward a sound';this.maintenance.pause();return {effects};}
  if(!this.confirmed&&this.mode==='routine'&&!observation.acquiring){
   const lighting=this.roomLighting.plan(this.grid,this.definition.id,this.cell,this.position,stop.cell,environment);
   if(lighting){
    this.target=lighting.target;this.moving=!lighting.arrived;
    this.activity=lighting.off?'Switching lights off before leaving':'Switching room lights on';
    if(lighting.operate)effects.push({id:lighting.id,from:this.cell,kind:'restore-light',roomLighting:{off:lighting.off,destination:stop.cell}});
    return {effects};
   }
   const task=this.maintenance.plan(this.grid,this.cell,this.position,environment);
   if(task){this.target=task.target;this.moving=!task.arrived;this.activity=task.arrived?'Turning lights back on':'Going to turn lights on';
    if(task.arrived){const p=cellCenter(this.grid,task.control);this.facing=turnToward(this.facing,{x:p.x-this.position.x,y:p.y-this.position.y},35);}
    if(task.restore)effects.push({id:task.id,from:this.cell,kind:'restore-light'});
    return {effects};
   }
  }else {this.maintenance.pause();this.roomLighting.cancel();}
  if(this.mode==='reacting'){this.activity='! Intruder — backing away';if(--this.wait<=0)this.mode='seeking-help';else if(this.clue!==null){const source=cellCenter(this.grid,this.clue);this.target=[this.cell,...this.grid.neighbours[this.cell]].sort((a,b)=>distance(cellCenter(this.grid,b),source)-distance(cellCenter(this.grid,a),source))[0];this.moving=true;}}
  else if(this.mode==='checking'){
   this.activity='? Checking a disturbance';
   if(this.definition.responses?.onDisturbance==='investigate'&&this.clue!==null&&distance(this.position,cellCenter(this.grid,this.clue))>.15){
    const blocked=new Set(environment.snapshot().filter(f=>f.kind==='furniture').flatMap(f=>fixtureCells(f,this.grid.width,f.position)));
    const distances=this.grid.distances(this.cell,blocked);
    const candidates=[this.clue,...this.grid.neighbours[this.clue]].filter(c=>!blocked.has(c)&&distances[c]>=0);
    const target=candidates[0];
    if(target!==undefined&&target!==this.cell){this.target=target;this.moving=true;this.activity='Investigating disturbance';return {effects};}
   }
   if(this.clue!==null){const p=cellCenter(this.grid,this.clue);this.facing=turnToward(this.facing,{x:p.x-this.position.x,y:p.y-this.position.y},35);}
   if(--this.wait<=0&&observation.seen===null&&!observation.acquiring){this.mode='routine';this.target=stop.cell;}
  }else if(this.mode==='seeking-help'||this.mode==='reporting'){
   const visible=observation.guards.filter(g=>!(this.definition.reportTo??this.definition.yell?.recipientId)||g.id===(this.definition.reportTo??this.definition.yell?.recipientId)).sort((a,b)=>distance(this.position,a.position)-distance(this.position,b.position));
   const guard=visible.find(g=>g.id===this.receiver)??visible[0];
   if(guard&&distance(this.position,guard.position)<=1.6){
    if(this.receiver!==guard.id||this.mode!=='reporting')this.reportTime=0;
    this.receiver=guard.id;this.mode='reporting';this.activity='Reporting intruder';
    if(++this.reportTime>=3&&this.clue!==null){
     this.reported=true;this.mode='sheltering';this.target=this.definition.safeCell;
     return {effects,delivery:{guardId:guard.id,report:{id:`witness:${this.definition.id}:${this.observedAt}`,sourceId:this.definition.id,observedAt:this.observedAt,deliverAt:tick,reliability:1,kind:this.confirmed?'sight':'suspicion',cells:[this.clue],witness:true,channel:'witness',...(this.lastDirection?{direction:{...this.lastDirection}}:{})}}};
    }
   }else{
    this.mode='seeking-help';this.reportTime=0;this.receiver=guard?.id??null;this.target=guard?.cell??this.definition.reportPost;this.moving=true;this.activity='Finding help';
    if(!guard&&distance(this.position,cellCenter(this.grid,this.target))<.15&&++this.stalled>20){this.mode='sheltering';this.target=this.definition.safeCell;}
   }
  }else if(this.mode==='sheltering'){
   this.target=this.definition.safeCell;this.moving=distance(this.position,cellCenter(this.grid,this.target))>.1;this.activity=this.moving?'Going somewhere safe':'Waiting somewhere safe';if(!this.moving)this.expression=undefined;
   if(!this.confirmed&&this.reported&&!this.moving&&++this.wait>20){this.mode='routine';this.reported=false;this.disturbances=0;this.taskTime=0;this.wait=0;}
   // A witness who could not reach help can still speak to a guard who arrives.
   if(!this.reported&&observation.guards.some(g=>distance(this.position,g.position)<1.6)){this.mode='seeking-help';this.stalled=0;}
  }else{
   this.target=stop.cell;
   if(distance(this.position,cellCenter(this.grid,stop.cell))>.1){this.moving=true;this.activity=`Going to ${stop.activity==='clean'?'clean':stop.activity==='work'?'work':stop.activity==='snack'?'the kitchen':stop.activity==='drink'?'get a drink':stop.activity==='watch-tv'?'watch TV':'take a break'}`;}
   else{
    this.facing=turnToward(this.facing,stop.facing,35);this.activity=activities[stop.activity];this.taskTime+=dt;
    if(this.taskTime>=stop.duration){this.index=(this.index+1)%this.definition.routine.length;this.taskTime=0;}
   }
  }
  return {effects};
 }
 advance(seconds:number,environment:Environment):CivilianEffect|undefined{
  if(this.opened&&this.cell===this.opened.crossTo&&distance(this.position,cellCenter(this.grid,this.cell))<.02){const door=this.opened;this.opened=null;return {id:door.id,from:this.cell,kind:'close-door'};}
  if(!this.moving)return;
  if(this.doorWait>0){this.doorWait=Math.max(0,this.doorWait-seconds);return;}
  const fixtures=environment.snapshot(),furniture=new Set(fixtures.filter(f=>f.kind==='furniture').flatMap(f=>fixtureCells(f,this.grid.width,f.position)));
  const current=this.cell,next=this.grid.nextStep(current,this.target,furniture);
  if(next===current&&current!==this.target){this.stalled+=seconds;this.activity='Route blocked — waiting safely';if(this.stalled>8){if(this.mode==='routine'){this.index=(this.index+1)%this.definition.routine.length;this.taskTime=0;}else{this.mode='sheltering';this.target=this.definition.safeCell;}this.stalled=0;}return;}
  const centre=cellCenter(this.grid,current),aligned=distance(this.position,centre)<.02;
  // Cross one portal at a time; centre first if a route changes mid-step.
  const destination=cellCenter(this.grid,this.opened?.crossTo??(next===current?this.target:next));
  const point=!aligned&&Math.abs(destination.x-this.position.x)>.02&&Math.abs(destination.y-this.position.y)>.02?centre:destination;
  const door=environment.doorAt(next,current);
  if(door){this.opened={id:door.id,from:current,crossTo:next};this.doorWait=.6;this.activity='Opening door';return {id:door.id,from:current,kind:'open-door'};}
  const delta={x:point.x-this.position.x,y:point.y-this.position.y},length=Math.hypot(delta.x,delta.y);
  if(length<1e-6)return;
  this.facing=turnToward(this.facing,delta,180*seconds);
  const travel=Math.min(length,seconds*(this.mode==='routine'?1.2:2.2));
  const moved=moveBody(this.grid,this.position,{x:delta.x/length*travel,y:delta.y/length*travel},environment.closedDoors());
  if(distance(moved,this.position)<1e-7)this.stalled+=seconds;else this.stalled=0;
  this.position=moved;
 }
}
export function visibleCivilianGuards(grid:Grid,position:Vector,facing:Vector,guards:readonly {id:string;cell:Cell;position:Vector}[],blocked:ReadonlySet<Cell>){return guards.filter(g=>seesPoint(grid,position,facing,g.position,5,blocked)||distance(position,g.position)<=1.6&&lineClearPoints(grid,position,g.position,blocked));}
