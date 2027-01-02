import { parseScenario, type Scenario } from '../scenarios/scenario.ts';
import type { Fixture } from '../game/world/environment.ts';
import { placeFixtureTemplate } from './fixture-template.ts';
export type Prefab={schemaVersion:1;name:string;source:Scenario;ids:string[]};
export function parsePrefab(value:unknown):Prefab {
  if(!value||typeof value!=='object')throw new Error('Invalid prefab.');
  const p=value as Prefab;
  if(p.schemaVersion!==1||typeof p.name!=='string'||!p.name.trim()||p.name.length>100||!Array.isArray(p.ids)||!p.ids.length||p.ids.length>100||new Set(p.ids).size!==p.ids.length)throw new Error('Invalid prefab definition.');
  const source=parseScenario(p.source);
  if(p.ids.some(id=>typeof id!=='string'||!source.fixtures.some(f=>f.id===id)))throw new Error('Unknown prefab object.');
  if(source.fixtures.some(f=>p.ids.includes(f.id)&&f.kind==='door'&&f.edgeId))throw new Error('Use edge tools for boundary doors.');
  return structuredClone({schemaVersion:1,name:p.name,source,ids:p.ids});
}
export function placePrefab(s:Scenario,p:Prefab,cell:number):Scenario {
  const fixtures=p.source.fixtures.filter(f=>p.ids.includes(f.id)),sw=p.source.rows[0].length,w=s.rows[0].length;
  const anchor=fixtures[0].cell,ids=new Map<string,string>();let next=s;
  for(const f of fixtures){
    const x=cell%w+f.cell%sw-anchor%sw,y=Math.floor(cell/w)+Math.floor(f.cell/sw)-Math.floor(anchor/sw);
    if(x<0||x>=w||y<0||y>=s.rows.length)throw new Error('Group extends outside the map.');
    next=placeFixtureTemplate(next,f,y*w+x);ids.set(f.id,next.fixtures.at(-1)!.id);
  }
  next={...next,fixtures:next.fixtures.map(f=>{
    const original=fixtures.find(old=>ids.get(old.id)===f.id);
    return f.kind==='switch'&&original?.kind==='switch'?{...f,lightIds:original.lightIds.flatMap(id=>ids.has(id)?[ids.get(id)!]:[])}:f;
  })};
  return next;
}
export function makePrefab(s:Scenario,fixtures:Fixture[],name:string):Prefab {
  return parsePrefab({schemaVersion:1,name,source:s,ids:fixtures.map(f=>f.id)});
}
export const PREFAB_STORAGE_KEY='false-belief-prefabs-v1';
export function loadPrefabs(storage:Pick<Storage,'getItem'>):Prefab[]{
  const value=JSON.parse(storage.getItem(PREFAB_STORAGE_KEY)??'[]');
  if(!Array.isArray(value)||value.length>100)throw new Error('Invalid prefab library.');
  return value.map(parsePrefab);
}
export function savePrefabs(storage:Pick<Storage,'setItem'>,prefabs:Prefab[]){if(prefabs.length>100)throw new Error('Keep at most 100 presets.');prefabs.forEach(parsePrefab);storage.setItem(PREFAB_STORAGE_KEY,JSON.stringify(prefabs));}

/** Session-only capture from an authored draft; saved/imported presets retain strict validation. */
export function captureDraftGroup(s:Scenario,ids:readonly string[]):Prefab {
  if(!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!s.fixtures.some(f=>f.id===id)))throw new Error('Select existing objects to copy.');
  if(s.fixtures.some(f=>ids.includes(f.id)&&f.kind==='door'&&f.edgeId))throw new Error('Use edge tools for boundary doors.');
  return structuredClone({schemaVersion:1,name:'Object group',source:s,ids:[...ids]});
}
