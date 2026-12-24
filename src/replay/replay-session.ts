import type { Game } from '../game/simulation/game.ts';
import type { Snapshot } from '../game/simulation/snapshot.ts';
import { parseRecording } from './recording.ts';
import type { Recording } from './recording.ts';
import { createScenarioGame } from '../scenarios/create-scenario-game.ts';

/** Forward playback reuses actors; seeking backward rebuilds the deterministic initial state. */
export class ReplaySession {
  private game: Game;
  private cursor=0;
  private readonly recording: Recording;
  constructor(recording:Recording) {this.recording=parseRecording(recording);this.game=createScenarioGame(this.recording.scenario,this.recording.initialFreeMovement??false);this.applyEdits();}
  get level(){return this.game.level;}
  /** Keep live actors when the editor appends waiting time to an otherwise identical take. */
  extend(next:Recording):boolean {
    if(next.inputs.length!==this.recording.inputs.length+1 || JSON.stringify(next.scenario)!==JSON.stringify(this.recording.scenario) || JSON.stringify(next.edits)!==JSON.stringify(this.recording.edits) || JSON.stringify(next.inputs.slice(0,-1))!==JSON.stringify(this.recording.inputs))return false;
    const checked=parseRecording(next);this.recording.inputs.push(checked.inputs.at(-1)!);return true;
  }
  private applyEdits():void {for(const edit of this.recording.edits??[])if(edit.tick===this.cursor)this.game.applyTimelineEdit(edit.patch);}
  seek(cursor:number):Snapshot {
    if(!Number.isInteger(cursor)||cursor<0||cursor>this.recording.inputs.length)throw new Error('Invalid replay position.');
    if(cursor<this.cursor){this.game.dispose();this.game=createScenarioGame(this.recording.scenario,this.recording.initialFreeMovement??false);this.cursor=0;this.applyEdits();}
    let state=this.game.snapshot();
    while(this.cursor<cursor && state.status==='playing'){
      this.game.step(this.recording.inputs[this.cursor++]);this.applyEdits();state=this.game.snapshot();
    }
    return state;
  }
  dispose():void {this.game.dispose();}
}
export function replayAt(recording: Recording, cursor: number): Snapshot {
  const replay=new ReplaySession(recording);
  try{return replay.seek(cursor);}finally{replay.dispose();}
}
