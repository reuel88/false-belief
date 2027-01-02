/** Authoring presets combine independent panel motion and optical material. */
export type DoorPreset = keyof typeof DOOR_PRESETS;
export type DoorDefinition = Readonly<{preset:DoorPreset; direction?:'start'|'end';durationSeconds?:number;soundRange?:number;autoCloseSeconds?:number;access?:'public'|'residents'}>;
export const DOOR_PRESETS = {
 hinged:{label:'Hinged door',mechanism:'swing',material:'opaque',width:1,height:2.1,durationSeconds:.6,soundRange:3},
 garage:{label:'Garage door',mechanism:'overhead',material:'opaque',width:3,height:2.4,durationSeconds:2,soundRange:8},
 'sliding-glass':{label:'Sliding glass door',mechanism:'slide',material:'glass',width:2,height:2.1,durationSeconds:1.2,soundRange:2},
} as const;
export function doorProperties(definition?:DoorDefinition){return DOOR_PRESETS[definition?.preset??'hinged'];}
export function validDoorDefinition(value:unknown):boolean {
 if(value===undefined)return true;
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const d=value as Record<string,unknown>;
 return (d.access===undefined||d.access==='public'||d.access==='residents')&&(d.autoCloseSeconds===undefined||typeof d.autoCloseSeconds==='number'&&Number.isFinite(d.autoCloseSeconds)&&d.autoCloseSeconds>=0&&d.autoCloseSeconds<=30)&&(d.soundRange===undefined||Number.isInteger(d.soundRange)&&Number(d.soundRange)>=0&&Number(d.soundRange)<=15)&&Object.hasOwn(DOOR_PRESETS,String(d.preset))&&(d.durationSeconds===undefined||typeof d.durationSeconds==='number'&&Number.isFinite(d.durationSeconds)&&d.durationSeconds>=0&&d.durationSeconds<=10)&&(d.direction===undefined||d.direction==='start'||d.direction==='end');
}

/** Unconverted legacy doors retain their original instant operation. */
export function doorDuration(definition?:DoorDefinition):number {return definition?(definition.durationSeconds??doorProperties(definition).durationSeconds):0;}

export function doorSoundRange(definition?:DoorDefinition):number {return definition?(definition.soundRange??doorProperties(definition).soundRange):0;}

/** Access controls operation, never collision: an open restricted door is passable. */
export function canOperateDoor(definition:DoorDefinition|undefined,actor:'player'|'resident',opening:boolean):boolean {
 return !opening||actor==='resident'||definition?.access!=='residents';
}
