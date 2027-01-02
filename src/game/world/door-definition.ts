/** Authoring presets combine independent panel motion and optical material. */
export type DoorPreset = keyof typeof DOOR_PRESETS;
export type DoorDefinition = Readonly<{preset:DoorPreset; direction?:'start'|'end'}>;
export const DOOR_PRESETS = {
 hinged:{label:'Hinged door',mechanism:'swing',material:'opaque',width:1,height:2.1},
 garage:{label:'Garage door',mechanism:'overhead',material:'opaque',width:3,height:2.4},
 'sliding-glass':{label:'Sliding glass door',mechanism:'slide',material:'glass',width:2,height:2.1},
} as const;
export function doorProperties(definition?:DoorDefinition){return DOOR_PRESETS[definition?.preset??'hinged'];}
export function validDoorDefinition(value:unknown):boolean {
 if(value===undefined)return true;
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const d=value as Record<string,unknown>;
 return Object.hasOwn(DOOR_PRESETS,String(d.preset))&&(d.direction===undefined||d.direction==='start'||d.direction==='end');
}
