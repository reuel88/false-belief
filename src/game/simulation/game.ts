import {doorSoundRange} from '../world/door-definition.ts';
import {YellBehaviour} from '../people/behaviours/yell-behaviour.ts';
import {PersonSystem} from '../people/person-system.ts';
import {RoomLightingBehaviour} from '../people/behaviours/room-lighting-behaviour.ts';
import {fixtureCells} from '../world/fixture-footprint.ts';
import { createGuardController } from '../ai/guard-machine.ts';
import type { CivilianEffect } from '../civilians/civilian-agent.ts';
import { HEIGHTS } from '../world/elevation.ts';
import { coverBlockers } from '../world/cover.ts';
import { DEFAULT_SPEEDS, resolveSpeeds } from '../config/speed-settings.ts';
import type { GameStatus, GameInput, LogEntry, Snapshot } from './snapshot.ts';
import { validateTimelineEdit } from './timeline-edit.ts';
import type { TimelineEdit } from './timeline-edit.ts';
import { DecoyDevices } from './decoy-devices.ts';
import { Environment, visibleInLight } from '../world/environment.ts';
import { RadioNetwork } from '../ai/radio.ts';
import { VisualDetection } from '../ai/visual-detection.ts';
import { GuardAgent } from '../ai/guard-agent.ts';
import type { GuardController } from '../ai/guard.ts';
import { AI } from '../config/ai-config.ts';
import type { Level } from '../world/level.ts';
import { MOVEMENT, seesPoint, cellCenter, positionCell, moveBody, distance, occupiedCells, lineClearPoints, visibleFromPoint } from '../world/movement.ts';
import type { Vector } from '../world/grid.ts';
import type { Cell } from '../world/grid.ts';
import { RULES } from '../config/game-config.ts';
import { STEP_RIPPLE_TICKS } from '../world/sound.ts';
import type { StepRipple } from '../world/sound.ts';
import { perceive } from '../ai/perception.ts';
import type { Sound } from '../ai/perception.ts';

const soundRange = (value: number | undefined, fallback: number, minimum = 1) => value !== undefined && Number.isFinite(value) ? Math.max(minimum, Math.min(15, Math.round(value))) : fallback;

/** Shared world advances once; each independent agent receives its own perception reports. */
export class Game {
  level: Level;
  private seed:number;
  private readonly people:PersonSystem;
  private get civilians(){return this.people.routines;}
  private get agents(){return this.people.responders;}
  private set agents(value:readonly GuardAgent[]){this.people.responders=value;}
  private emptyTelemetry:ReturnType<GuardAgent['snapshot']>;
  private readonly detection = new Map<string, VisualDetection>();
  private readonly environment: Environment;
  private readonly decoyDevices = new DecoyDevices();
  private readonly radio = new RadioNetwork();
  private tick = 0;
  private longRangeRecognition = false;
  private speeds = DEFAULT_SPEEDS;
  private darknessDetectionSpeed = 25;
  private detectionFillSpeed = 1;
  private frame = 0;
  private elapsedMs = 0;
  private freeMovement = false;
  private frameTime = 0;
  private playerPosition: Vector;
  private stride = 0;
  private pendingSounds: Sound[] = [];
  private pendingActions: {decoy?:Cell;interact?:string} = {};
  private status: GameStatus = 'playing';
  private disposed = false;
  private yells=new Map<string,YellBehaviour>();
  private roomLighting=new Map<string,RoomLightingBehaviour>();
  private player: Cell;
  private sneaking = false;
  private hasObjective = false;
  private decoys: number = RULES.initialDecoys;
  private steps: StepRipple[] = [];
  private lastNoise: Snapshot['lastNoise'] = null;
  private decoyRipples: Snapshot['decoyRipples'] = [];
  private log: LogEntry[] = [{ tick: 0, kind: 'player', text: 'Retrieve the data, then return to the exit.' }];
  constructor(controller: GuardController | readonly GuardController[], level: Level, seed: number = AI.seed, freeMovement = false) {
    this.seed=seed;this.level = level; this.player = level.spawn; this.playerPosition=cellCenter(level.grid,level.spawn);
    this.environment = new Environment(level.grid, level.fixtures);
    this.environment.configureRooms(level.searchAreas);
    const definitions = level.guards ?? [{ id: 'A', name: 'Guard A', spawn: level.guardSpawn, facing: level.guardFacing, patrol: level.patrol, patrolSettings: level.patrolSettings }];
    this.level={...level,guards:definitions};
    const controllers = Array.isArray(controller) ? controller : [controller as GuardController];
    if (new Set(controllers).size !== controllers.length || controllers.length !== definitions.length || new Set(definitions.map(g => g.id)).size !== definitions.length) {
      new Set(controllers).forEach(c => c.dispose());
      throw new Error('Each uniquely identified guard requires its own controller.');
    }
    definitions.forEach(guard => this.detection.set(guard.id, new VisualDetection()));
    this.people=new PersonSystem({...level,guards:definitions},controllers,seed);
    const telemetry=new GuardAgent(createGuardController(),{...level,guardSpawn:level.spawn,guardFacing:{x:1,y:0},patrol:[level.spawn]},seed,'','');
    this.emptyTelemetry=telemetry.snapshot();telemetry.dispose();
    this.setFreeMovement(freeMovement);
  }
  applyTimelineEdit(edit:TimelineEdit):void {
    validateTimelineEdit(edit,this.level);
    if(edit.entities){
      const entities=edit.entities;
      const oldKnowledge=new Map([
        ...this.agents.map(a=>{const s=a.snapshot();return [a.id,{confirmed:s.intrusionConfirmed,cell:s.lastConfirmed}] as const;}),
        ...this.civilians.snapshot().map(s=>[s.id,{confirmed:s.confirmed,cell:s.lastSeen}] as const)
      ]);
      this.environment.reconcile(entities.fixtures);
      for(const a of this.agents)if(!entities.guards.some(g=>g.id===a.id)){a.dispose();this.detection.delete(a.id);this.radio.removeSource(a.id);}
      this.agents=entities.guards.map(g=>{
        const existing=this.agents.find(a=>a.id===g.id);if(existing){existing.configureRoutine(g.routine,g.appearance,g.name);existing.editTimeline({id:g.id,patrol:[...g.patrol],patrolSettings:g.patrolSettings?[...g.patrolSettings]:undefined},this.level.objective,this.level.exit);return existing;}
        this.detection.set(g.id,new VisualDetection());
        return new GuardAgent(createGuardController(),{...this.level,fixtures:entities.fixtures,personRoutine:g.routine,personAppearance:g.appearance,guardSpawn:g.spawn,guardFacing:g.facing,patrol:g.patrol,patrolSettings:g.patrolSettings},this.seed+[...g.id].reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,0)-65,g.id,g.name,g.trust,g.reportReliability);
      });
      this.civilians.reconcile(entities.civilians);
      this.level={...this.level,...entities};
      for(const [id,knowledge] of oldKnowledge)if(knowledge.confirmed&&knowledge.cell!==null){
        const responder=this.agents.find(a=>a.id===id);if(responder&&!responder.sensorState().intrusionConfirmed)responder.adoptKnowledge(knowledge.cell,this.tick);
        const resident=this.civilians.agents.find(a=>a.definition.id===id);if(resident&&!resident.snapshot().confirmed)resident.receiveReport({id:`edit:${id}:${this.tick}`,sourceId:id,observedAt:this.tick,deliverAt:this.tick,reliability:1,kind:'sight',cells:[knowledge.cell]});
      }
    }
    // Validate fixture relocation on a temporary copy before changing any live state.
    const check=new Environment(this.level.grid,this.environment.snapshot().map(f=>({...f,cell:f.position,...(f.kind==='case'?{movedCell:f.changed?f.cell:f.movedCell}:{})})));
    for(const f of edit.fixtures??[])check.relocate(f.id,f.position);
    for(const f of edit.fixtures??[])this.environment.relocate(f.id,f.position);
    if(edit.player!==undefined){this.player=edit.player;this.playerPosition=cellCenter(this.level.grid,edit.player);this.stride=0;}
    this.level={...this.level,objective:edit.objective??this.level.objective,exit:edit.exit??this.level.exit,
      fixtures:this.environment.snapshot().map(f=>({...f})),
      guards:this.level.guards?.map(g=>{const e=edit.guards?.find(e=>e.id===g.id);return e?{...g,...(e.patrol?{patrol:e.patrol,patrolSettings:e.patrolSettings}:{})}:g;})};
    for(const agent of this.agents){
      const e=edit.guards?.find(g=>g.id===agent.id);
      agent.editTimeline(e??{id:agent.id},this.level.objective,this.level.exit,(edit.entities||edit.fixtures?.length)?this.environment.snapshot().map(f=>({...f,cell:f.position})):undefined);
      if(e?.cell!==undefined||e?.facing||edit.player!==undefined)this.detection.set(agent.id,new VisualDetection());
    }
    for(const civilian of this.civilians.agents){
      const update=edit.civilians?.find(c=>c.id===civilian.definition.id);
      if(update||edit.entities||edit.fixtures?.length)civilian.edit(update??civilian.definition,!!update);
    }
    if(edit.civilians)this.level={...this.level,civilians:this.civilians.agents.map(c=>c.definition)};
    this.people.updateDefinitions(this.level);
    this.status='playing';
    this.addLog('player','Timeline edit applied. Continuing this take from the edited moment.');
  }
  private addLog(kind: LogEntry['kind'], text: string): void {
    this.log = [{ tick: this.tick, kind, text }, ...this.log].slice(0, 40);
  }
  private describe(cell: Cell): string { const {x,y} = this.level.grid.point(cell); return `(${x}, ${y})`; }
  snapshot(): Snapshot {
    const darkCells = this.environment.darkCells(), closedDoors = this.environment.closedDoors();
    const guards = this.agents.map(agent => {
      const sensor = agent.sensorState();
      const visible = this.freeMovement ? visibleFromPoint(this.level.grid,sensor.position,sensor.facing,RULES.visionRange,closedDoors,darkCells) : visibleInLight(this.level.grid,sensor.guard,sensor.facing,RULES.visionRange,darkCells,closedDoors);
      const guard = agent.snapshot(visible);
      return { ...guard, detection: this.detection.get(agent.id)!.snapshot() };
    });
    const civilians=this.civilians.snapshot();
    return { ...(guards[0]??this.emptyTelemetry), people:this.people.snapshot([...guards,...civilians]), yellRipples:this.people.communication.warningRipples(this.tick+this.frameTime/RULES.tickMs), guards, civilians, civiliansEnabled:this.civilians.enabled, decoyRipples:this.decoyRipples.map(r=>({...r})), decoyDevices:this.decoyDevices.snapshot(), fixtures: this.environment.snapshot(), interactions: this.environment.interactions(this.player,this.playerPosition), illumination:this.environment.illumination(),playerIllumination:this.environment.illumination(this.sneaking?HEIGHTS.crouching:HEIGHTS.standing)[this.player], darkCells, closedDoors, longRangeRecognition:this.longRangeRecognition, radioPending: this.radio.pending, tick: this.tick, frame:this.frame,elapsedMs:this.elapsedMs,freeMovement:this.freeMovement,playerPosition:{...this.playerPosition}, status: this.status, player: this.player,
      sneaking: this.sneaking, hasObjective: this.hasObjective, decoys: this.decoys,
      throwTargets: this.level.grid.walkable.filter(cell => this.throwError(cell,closedDoors) === null),
      steps: this.steps.map(step => ({...step})), lastNoise: this.lastNoise ? {...this.lastNoise} : null,
      log: [...this.log, ...guards.flatMap(guard => guard.log)].sort((a,b) => b.tick-a.tick).slice(0,100),
    };
  }
  canThrow(cell: Cell): string | null {
    return this.throwError(cell,this.environment.closedDoors());
  }
  private throwError(cell:Cell,blocked:ReadonlySet<Cell>): string | null {
    const { grid } = this.level;
    if (this.status !== 'playing') return 'Restart to throw a decoy.';
    if (!this.decoys) return 'No decoys remaining.';
    if (!grid.isWalkable(cell) || cell === this.player) return 'Choose a different floor tile.';
    const a = this.freeMovement?this.playerPosition:grid.point(this.player), b = this.freeMovement?cellCenter(grid,cell):grid.point(cell);
    if (Math.hypot(a.x - b.x, a.y - b.y) > RULES.throwRange) return `Decoy range is ${RULES.throwRange} tiles.`;
    if (!(this.freeMovement?lineClearPoints(grid,a,b,blocked,'physical'):grid.lineClear(this.player, cell, blocked,'physical'))) return 'A wall or closed door blocks the throw.';
    return null;
  }

  private setFreeMovement(enabled:boolean):void {
    if(enabled===this.freeMovement)return;
    this.freeMovement=enabled;this.playerPosition=cellCenter(this.level.grid,this.player);
    this.stride=0;this.frameTime=0;
    this.agents.forEach(agent=>agent.setFreeMovement(enabled));
  }
  private civilianEffect(id:string,e:CivilianEffect):void {
    if(e.roomLighting){const message=this.environment.operateRoomLight(e.id,e.from,id,e.roomLighting.off,e.roomLighting.destination);if(message)this.addLog('intel',message);return;}
    const civilians=this.civilians.snapshot(),positions=[this.playerPosition,...this.agents.map(a=>a.sensorState().position),...civilians.map(c=>c.position)];
    const message=this.environment.guardAction(e.id,e.from,id,e.kind,new Set([...this.occupied(),...civilians.map(c=>c.cell)]),positions);
    if(message)this.addLog('intel',message.replace(`Guard ${id}`,this.civilians.agents.find(c=>c.definition.id===id)?.definition.name??id));
  }
  private occupied():Set<Cell> {
    return new Set(this.freeMovement ? [this.playerPosition,...this.agents.map(a=>a.sensorState().position),...this.civilians.snapshot().map(c=>c.position)].flatMap(p=>occupiedCells(this.level.grid,p)) : [this.player,...this.agents.map(a=>a.sensorState().guard),...this.civilians.snapshot().map(c=>c.cell)]);
  }
  private caught():boolean {
    return this.agents.some(a=>this.freeMovement ? distance(this.playerPosition,a.sensorState().position)<=MOVEMENT.captureDistance && lineClearPoints(this.level.grid,this.playerPosition,a.sensorState().position,this.environment.closedDoors(),'physical') : a.sensorState().guard===this.player);
  }
  private at(cell:Cell):boolean {return this.freeMovement ? distance(this.playerPosition,cellCenter(this.level.grid,cell))<=.45 : this.player===cell;}
  step(input: GameInput = {}): Snapshot {
    if(this.disposed||this.status!=='playing')return this.snapshot();
    if(input.freeMovement!==undefined)this.setFreeMovement(input.freeMovement);
    if(input.longRangeRecognition!==undefined)this.longRangeRecognition=input.longRangeRecognition;
    if(input.detectionFillSpeed!==undefined&&Number.isFinite(input.detectionFillSpeed))this.detectionFillSpeed=Math.max(.25,Math.min(4,input.detectionFillSpeed));
    if(input.darknessDetectionSpeed!==undefined&&Number.isFinite(input.darknessDetectionSpeed))this.darknessDetectionSpeed=Math.max(5,Math.min(100,input.darknessDetectionSpeed));
    if(input.speeds){this.speeds=resolveSpeeds(input.speeds,this.speeds);this.agents.forEach(agent=>agent.setSpeeds(this.speeds));}
    if(input.civiliansEnabled!==undefined)this.civilians.enabled=input.civiliansEnabled;
    for(const message of this.environment.advanceDoors((this.freeMovement?MOVEMENT.frameMs:RULES.tickMs)/1000,this.occupied(),[this.playerPosition,...this.agents.map(a=>a.sensorState().position),...this.civilians.snapshot().map(c=>c.position)]))this.addLog('intel',message);
    this.frame++;
    this.elapsedMs+=this.freeMovement?MOVEMENT.frameMs:RULES.tickMs;
    if(this.freeMovement){
      this.sneaking=!!input.sneak;
      if(input.interact!==undefined)this.pendingActions.interact=input.interact;
      if(input.decoy!==undefined)this.pendingActions.decoy=input.decoy;
      const vector=input.move, length=vector?Math.hypot(vector.x,vector.y):0;
      if(vector&&Number.isFinite(length)&&length>0){
        const travel=(this.sneaking?this.speeds.sneakSpeed:this.speeds.playerSpeed)*MOVEMENT.frameMs/1000;
        const next=moveBody(this.level.grid,this.playerPosition,{x:vector.x/length*travel,y:vector.y/length*travel},this.environment.closedDoors());
        this.stride+=distance(this.playerPosition,next);this.playerPosition=next;this.player=positionCell(this.level.grid,next);
        if(this.stride>=1-1e-9){
          this.stride=Math.max(0,this.stride-1);
          const range=this.sneaking?(input.audibleSneaking===false?0:soundRange(input.sneakRange,RULES.sneakRange,0)):soundRange(input.footstepRange,RULES.footstepRange);
          this.steps.push({cell:this.player,position:{...next},elapsedMs:this.elapsedMs,tick:this.tick,silent:range===0,range,throughWalls:input.soundThroughWalls??false});
          if(range>0)this.pendingSounds.push({source:this.player,position:{...next},kind:'footstep',range});
        }
      }
      if(this.caught()){this.status='caught';this.addLog('player','You ran into the guard.');return this.snapshot();}
      if(!this.hasObjective&&this.at(this.level.objective)){this.hasObjective=true;this.addLog('player','Data acquired. Return to extraction.');}
      this.frameTime+=MOVEMENT.frameMs;
      if(this.frameTime>=RULES.tickMs){
        this.frameTime-=RULES.tickMs;
        this.advanceTick({...input,...this.pendingActions,move:undefined});this.pendingActions={};
      }
      if(this.status==='playing'){
        const dark = this.environment.darkCells(), blocked = this.environment.closedDoors();
        const cover=coverBlockers(blocked,this.environment.snapshot(),this.sneaking,this.level.grid.width);
        const brightness=this.environment.illumination(this.sneaking?HEIGHTS.crouching:HEIGHTS.standing)[this.player];
        for (const agent of this.agents) {
          const guard = agent.sensorState();
          if(!guard.intrusionConfirmed&&(brightness<RULES.recognitionBrightness||!(
            seesPoint(this.level.grid,guard.position,guard.facing,this.playerPosition,RULES.visionRange,cover)||
            this.longRangeRecognition&&seesPoint(this.level.grid,guard.position,guard.facing,this.playerPosition,RULES.recognitionRange,cover,RULES.recognitionAngle))))continue;
          const observation = perceive(this.level.grid,guard.guard,guard.facing,this.player,[],agent.random,this.tick,
            undefined,dark,cover,false,{guard:guard.position,player:this.playerPosition},{enabled:this.longRangeRecognition,brightness});
          if(!guard.intrusionConfirmed&&observation.instantRecognition){
            agent.step(observation,this.tick,undefined,(presence,confirmed)=>(input.radioEnabled??true)&&this.agents.length>1
              ?this.radio.publish(agent.id,observation,this.tick,agent.reportReliability,presence,confirmed,agent.personality.policy.radioThreshold):false,
              undefined,input.playerPrediction??false,input.deceptionEnabled??false);
          }
          agent.trackConfirmedSight(observation);
        }
        for(const agent of this.agents)agent.advanceMotion(MOVEMENT.frameMs/1000,this.environment.closedDoors(),(cell,from,id)=>this.environment.doorState(cell,from,id));
        this.civilians.advance(MOVEMENT.frameMs/1000,this.environment,(id,e)=>this.civilianEffect(id,e));
        if(this.caught()){this.status='caught';this.addLog('player','A guard caught you.');}
        else if(this.hasObjective&&this.at(this.level.exit)){this.status='won';this.addLog('player','Extraction successful.');}
      }
      return this.snapshot();
    }
    const queued={...input,...this.pendingActions};this.pendingActions={};
    this.advanceTick(queued);
    return this.snapshot();
  }
  private advanceTick(input:GameInput): void {
    if (this.disposed || this.status !== 'playing') return;
    this.tick++;
    this.decoyRipples=this.decoyRipples.filter(r=>this.tick-r.tick<STEP_RIPPLE_TICKS);
    this.steps = this.steps.filter(step => this.tick - step.tick < STEP_RIPPLE_TICKS);
    this.sneaking = !!input.sneak;
    const { grid } = this.level;
    const sounds: Sound[] = this.pendingSounds.splice(0);

    if (input.interact !== undefined) {
      const before=this.environment.snapshot().find(f=>f.id===input.interact);
      const result = this.environment.interact(input.interact,this.player,this.occupied(),this.playerPosition,[this.playerPosition,...this.agents.map(a=>a.sensorState().position),...this.civilians.snapshot().map(c=>c.position)]);
      const after=this.environment.snapshot().find(f=>f.id===input.interact);
      if(before?.kind==='door'&&after&&after.revision!==before.revision){
        const range=doorSoundRange(grid.boundaries.find(e=>e.id===before.edgeId)?.door);
        if(range>0){
          sounds.push({source:before.cell,kind:'door',range,eventId:`door:${before.id}:${after.revision}`});
          this.steps.push({cell:before.cell,tick:this.tick,elapsedMs:this.elapsedMs,silent:false,range,throughWalls:input.soundThroughWalls??false});
        }
      }
      this.addLog('player',result ?? 'Move next to that object to interact.');
    }
    // Throws happen before movement so the selected tile is validated at the current position.
    if (input.decoy !== undefined) {
      const error = this.canThrow(input.decoy);
      if (error) this.addLog('player', error);
      else {
        this.decoys--;
        const delay = input.decoyDelay !== undefined && Number.isFinite(input.decoyDelay) ? Math.max(0,Math.min(12,Math.round(input.decoyDelay))) : 0;
        this.decoyDevices.place(input.decoy,this.tick,delay);
        this.addLog('player', `Decoy landed at ${this.describe(input.decoy)}.${delay ? ` Sounds in ${delay} ticks.` : ''}`);
      }
    }
    for(const device of this.decoyDevices.trigger(this.tick)) {
      const range=soundRange(input.decoyRange,RULES.decoyRange);
      sounds.push({source:device.cell,kind:'decoy',range,eventId:`sound:${device.id}`});
      this.lastNoise={cell:device.cell,tick:this.tick,range,throughWalls:input.soundThroughWalls ?? false};
      this.decoyRipples=[...this.decoyRipples,{...this.lastNoise,id:device.id}];
      this.addLog('player',`Distraction sounded at ${this.describe(device.cell)}.`);
    }
    if (input.move && (!input.sneak || this.tick % 2 === 0)) {
      const next = grid.move(this.player, input.move,this.environment.closedDoors());
      if (next !== this.player && !this.environment.closedDoors().has(next)) {
        this.player = next;this.playerPosition=cellCenter(grid,next);
        const range = input.sneak ? (input.audibleSneaking ? soundRange(input.sneakRange, RULES.sneakRange, 0) : 0) : soundRange(input.footstepRange, RULES.footstepRange);
        this.steps.push({ cell: next, tick: this.tick, silent: range === 0, range, throughWalls: input.soundThroughWalls ?? false });
        if (range > 0) sounds.push({ source: this.player, kind: 'footstep', range });
      }
    }
    if (this.caught()) {
      this.status = 'caught';
      this.addLog('player', 'You ran into the guard.');
      return;
    }
    if (this.at(this.level.objective) && !this.hasObjective) {
      this.hasObjective = true;
      this.addLog('player', 'Data acquired. Return to extraction.');
    }

    // Every observation is sampled before any guard moves, preventing order-dependent sensing.
    const darkCells = this.environment.darkCells(), closedDoors = this.environment.closedDoors();
    this.environment.observeOccupancy([...this.agents.map(a=>({id:a.id,cell:a.sensorState().guard})),...this.civilians.snapshot().map(c=>({id:c.id,cell:c.cell}))]);
    const lightingEffects:(()=>void)[]=[];
    for(const agent of this.agents)if(agent.sensorState().intrusionConfirmed)this.roomLighting.get(agent.id)?.cancel();
    const observations = this.agents.map(agent => {
      const guard = agent.sensorState();
      const raw = perceive(grid, guard.guard, guard.facing, this.player, sounds, agent.random, this.tick,
        { cell: this.level.objective, missing: this.hasObjective, discovered: guard.theftKnown }, darkCells, coverBlockers(closedDoors,this.environment.snapshot(),this.sneaking,this.level.grid.width), input.soundThroughWalls ?? false, this.freeMovement?{guard:guard.position,player:this.playerPosition}:undefined,{enabled:this.longRangeRecognition,brightness:this.environment.illumination(this.sneaking?HEIGHTS.crouching:HEIGHTS.standing)[this.player]});
      const clues = [...this.environment.discover(agent.id,this.freeMovement?visibleFromPoint(grid,guard.position,guard.facing,RULES.visionRange,closedDoors):grid.visibleFrom(guard.guard,guard.facing,RULES.visionRange,closedDoors),this.tick), ...(input.deceptionEnabled ? this.decoyDevices.discover(agent.id,grid,guard.guard,raw.visible) : [])];
      const observed = { ...raw, evidence: [...raw.evidence,...clues.map(clue => ({...clue,type:'environment' as const,tick:this.tick,sensor:'guard-vision' as const}))] };
      return this.detection.get(agent.id)!.update(grid, guard.guard, observed, this.tick, input.gradualDetection ?? true, guard.intrusionConfirmed, this.environment.illumination(this.sneaking?HEIGHTS.crouching:HEIGHTS.standing)[this.player], this.darknessDetectionSpeed/100, this.detectionFillSpeed);
    });
    const witnesses=this.civilians.step(this.tick,this.player,this.playerPosition,this.sneaking,sounds,input.soundThroughWalls??false,this.agents.map(a=>{const g=a.sensorState();return {id:a.id,cell:g.guard,position:g.position};}),this.environment,(id,e)=>this.civilianEffect(id,e),{gradual:input.gradualDetection??true,longRange:this.longRangeRecognition,darknessSpeed:this.darknessDetectionSpeed/100,fillSpeed:this.detectionFillSpeed});
    const contacts=[...this.agents.map(a=>({id:a.id,cell:a.sensorState().guard})),...this.civilians.snapshot().map(c=>({id:c.id,cell:c.cell}))];
    this.agents.forEach((agent,i)=>{
      if(agent.sensorState().intrusionConfirmed)return;
      const config=this.level.guards?.find(g=>g.id===agent.id)?.yell;
      let behaviour=this.yells.get(agent.id);if(!behaviour){behaviour=new YellBehaviour();this.yells.set(agent.id,behaviour);}
      const warning=behaviour.propose(agent.id,agent.sensorState().guard,observations[i].seen,this.tick,this.tick,config);
      if(!warning)return;
      this.addLog('intel',`${agent.name} yelled an intruder warning.`);
      for(const recipient of this.people.communication.sendWarning(grid,warning,contacts,input.soundThroughWalls??false,this.tick)){
        const resident=this.civilians.agents.find(c=>c.definition.id===recipient.recipientId);
        if(resident)resident.receiveReport(warning.report);else witnesses.push({guardId:recipient.recipientId,report:warning.report});
      }
    });
    const radioEnabled = input.radioEnabled ?? true;
    if(radioEnabled&&this.agents.length>1)for(const witness of witnesses)this.radio.relayWitness(witness.guardId,witness.report,this.tick);
    if (!radioEnabled) { this.radio.clear(); this.agents.forEach(agent => agent.clearRadio()); }
    const delivery = this.radio.take(this.tick);
    const actions: {id: string; from: Cell; guardId: string; kind: 'restore-light' | 'replace-bulb' | 'open-door' | 'close-door'}[] = [];
    const occupiedBefore = this.occupied();
    this.agents.forEach((agent, i) => agent.step(observations[i], this.tick, {...delivery,reports:[...delivery.reports,...witnesses.filter(w=>w.guardId===agent.id).map(w=>w.report)]},
      (presence, confirmed) => radioEnabled && this.agents.length > 1
        ? this.radio.publish(agent.id, observations[i], this.tick, agent.reportReliability, presence, confirmed, agent.personality.policy.radioThreshold) || witnesses.some(w=>w.guardId===agent.id) : false,
      {routineLighting:(cell,position,destination)=>{
          let behaviour=this.roomLighting.get(agent.id);if(!behaviour){behaviour=new RoomLightingBehaviour();this.roomLighting.set(agent.id,behaviour);}
          const task=behaviour.plan(grid,agent.id,cell,position,destination,this.environment);
          if(!task)return;
          if(task.operate)lightingEffects.push(()=>{const message=this.environment.operateRoomLight(task.id,cell,agent.id,task.off,destination);if(message)this.addLog('intel',message);});
          return {source:'maintenance',kind:task.arrived?'hold':'move',target:task.target,activity:task.off?'Switching lights off before leaving':'Switching room lights on'};
        },furniture:new Set(this.environment.snapshot().filter(f=>f.kind==='furniture').flatMap(f=>fixtureCells(f,this.level.grid.width,f.position))),doorAt: (cell,from) => this.environment.doorAt(cell,from),
        doorState: (cell,from,id) => this.environment.doorState(cell,from,id),
        doorOccupied: (cell,id) => this.environment.isDoorOccupied(cell,id,occupiedBefore,[this.playerPosition,...this.agents.map(a=>a.sensorState().position),...this.civilians.snapshot().map(c=>c.position)]),
        closeDoor: (id,from) => actions.push({id,from,guardId:agent.id,kind:'close-door'}),
        replaceBulb: (id,from) => actions.push({id,from,guardId:agent.id,kind:'replace-bulb'}),
        lightTarget: (id,replace) => this.environment.lightTarget(id,replace),
        restoreLight: (id,from) => actions.push({id,from,guardId:agent.id,kind:'restore-light'}),
        openDoor: (id,from) => actions.push({id,from,guardId:agent.id,kind:'open-door'})}, input.playerPrediction ?? false, input.deceptionEnabled ?? false, this.civilians.snapshot().some(c=>c.listenerId===agent.id)));
    // Commit shared changes only after every guard has sensed and acted this tick.
    if(!this.freeMovement)this.civilians.advance(RULES.tickMs/1000,this.environment,(id,e)=>this.civilianEffect(id,e));
    for(const effect of lightingEffects)effect();
    const occupiedAfter = this.occupied();
    for (const action of actions.sort((a,b) => a.guardId.localeCompare(b.guardId))) {
      const message = this.environment.guardAction(action.id,action.from,action.guardId,action.kind,occupiedAfter,[this.playerPosition,...this.agents.map(a=>a.sensorState().position),...this.civilians.snapshot().map(c=>c.position)]);
      if (message) this.addLog('intel',message);
    }
    if (radioEnabled && this.agents.length > 1) {
      for (const agent of this.agents) {
        const state = agent.snapshot();
        this.radio.claim(agent.id, state.intrusionConfirmed && (state.mode === 'search' || state.mode === 'panic') ? state.searchArea : null, this.tick, state.investigationTrail?.origin, state.investigationTrail?.cells.at(-1));
      }
    }
    if (this.caught()) {
      this.status = 'caught'; this.addLog('player', 'A guard caught you.');
    } else if (this.hasObjective && this.at(this.level.exit)) {
      this.status = 'won'; this.addLog('player', 'Extraction successful.');
    }
    return;
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.agents.forEach(agent => agent.dispose());
  }
}
