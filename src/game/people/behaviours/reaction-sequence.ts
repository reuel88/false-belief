/** Data-only reactions survive scenario export and deterministic replay. */
export type ReactionStep = Readonly<
  {kind:'yell'} | {kind:'cry'|'freeze';seconds:number} | {kind:'seek-help'|'retreat';expression?:'cry'}
>;
export type ReactionState = Readonly<{index:number;elapsed:number;active:boolean}>;
export class ReactionSequence {
  private state:ReactionState={index:0,elapsed:0,active:false};
  start(){this.state={index:0,elapsed:0,active:true};}
  cancel(){this.state={index:0,elapsed:0,active:false};}
  snapshot():ReactionState{return {...this.state};}
  /** Terminal movement stays active until its action reports completion. */
  advance(steps:readonly ReactionStep[],seconds:number,completed=false):ReactionStep|undefined {
    if(!this.state.active)return;
    const step=steps[this.state.index];
    if(!step){this.cancel();return;}
    const elapsed=this.state.elapsed+seconds;
    const finished=step.kind==='yell'||completed||(('seconds' in step)&&elapsed>=step.seconds);
    this.state=finished?{index:this.state.index+1,elapsed:0,active:true}:{...this.state,elapsed};
    return step;
  }
}
export type ResponseSettings=Readonly<{onDisturbance:'look'|'investigate';onDanger:readonly ReactionStep[]}>;
export function validateResponses(value:unknown):asserts value is ResponseSettings|undefined {
  if(value===undefined)return;
  const v=value as ResponseSettings;
  if(!v||!['look','investigate'].includes(v.onDisturbance)||!Array.isArray(v.onDanger)||v.onDanger.length<1||v.onDanger.length>12)throw new Error('Invalid person response settings.');
  for(const step of v.onDanger){
    if(!step||!['yell','cry','freeze','seek-help','retreat'].includes(step.kind))throw new Error('Unknown reaction action.');
    if('expression' in step&&step.expression!==undefined&&step.expression!=='cry')throw new Error('Unknown concurrent expression.');
    if((step.kind==='cry'||step.kind==='freeze')&&(!Number.isFinite(step.seconds)||step.seconds<=0||step.seconds>60))throw new Error('Reaction duration must be between 0 and 60 seconds.');
  }
  if(!['seek-help','retreat'].includes(v.onDanger.at(-1)!.kind))throw new Error('A danger response must end by seeking help or retreating.');
  if(v.onDanger.slice(0,-1).some(s=>s.kind==='seek-help'||s.kind==='retreat'))throw new Error('Movement responses must be the final reaction action.');
}
