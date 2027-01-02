/** Physical door motion advances on simulation time, never on rendering time. */
export type DoorMotion = Readonly<{phase:'closed'|'opening'|'open'|'closing'|'obstructed';progress:number}>;
export const doorIsPassable=(motion:DoorMotion|undefined,open:boolean):boolean=>motion?motion.progress===1:open;
export function requestDoorMotion(motion:DoorMotion,open:boolean):DoorMotion {
 if(open)return motion.progress===1?{phase:'open',progress:1}:{phase:'opening',progress:motion.progress};
 return motion.progress===0?{phase:'closed',progress:0}:{phase:'closing',progress:motion.progress};
}
export function advanceDoorMotion(motion:DoorMotion,seconds:number,duration:number,occupied:boolean):DoorMotion {
 if(!Number.isFinite(seconds)||seconds<=0)return motion;
 if(motion.phase==='obstructed')return {phase:'open',progress:1};
 if(motion.phase!=='opening'&&motion.phase!=='closing')return motion;
 // Fail open if an actor appears in a closing doorway, including timeline edits.
 // Immediate clearance avoids trapping a body inside a newly solid boundary.
 if(motion.phase==='closing'&&occupied)return {phase:'obstructed',progress:1};
 const delta=seconds/Math.max(.001,duration)*(motion.phase==='opening'?1:-1);
 const progress=Math.max(0,Math.min(1,Math.round((motion.progress+delta)*1e9)/1e9));
 return {phase:progress===1?'open':progress===0?'closed':motion.phase,progress};
}
