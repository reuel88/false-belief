import { boundaryLayout } from '../scenarios/boundary-layout.ts';
import type { Scenario } from '../scenarios/scenario.ts';
import { DEFAULT_SCENARIO, parseScenario } from '../scenarios/scenario.ts';

export type Mission = Readonly<{
  id:string; title:string; subtitle:string; briefing:string; focus:string; hint:string;
  challenge:'unseen'|'diversion'|'environment'|'escape-search'; challengeLabel:string;
  scenario:Scenario;
}>;
const floor=(width:number,height:number)=>Array.from({length:height},()=>'.'.repeat(width));
const at=(width:number,x:number,y:number)=>y*width+x;
const first:Scenario={schemaVersion:2,name:'Quiet entry',seed:42,
  rows:floor(13,9),
  spawn:at(13,2,6),exit:at(13,2,6),objective:at(13,10,6),fixtures:[],
  guards:[{id:'A',name:'A · Gallery watch',spawn:at(13,8,5),facing:{x:0,y:1},personality:'balanced',patrol:[[10,5],[10,2],[7,2],[7,5]].map(([x,y])=>at(13,x,y))}]};
const second:Scenario={schemaVersion:2,name:'False alarm',seed:72,
  rows:floor(17,11),
  spawn:at(17,2,8),exit:at(17,2,8),objective:at(17,14,2),
  fixtures:[{id:'service-door',name:'service door',kind:'door',cell:at(17,6,8)},{id:'supply-case',name:'supply case',kind:'case',cell:at(17,8,8),movedCell:at(17,8,9)}],
  guards:[{id:'A',name:'A · Loading-bay watch',spawn:at(17,9,3),facing:{x:1,y:0},personality:'balanced',patrol:[[12,3],[12,7],[8,7],[8,3]].map(([x,y])=>at(17,x,y))}]};
const third:Scenario={schemaVersion:2,name:'After hours',seed:91,
  rows:floor(19,13),
  spawn:at(19,2,10),exit:at(19,2,10),objective:at(19,16,2),
  fixtures:[{id:'entry-light',name:'entry lamp',kind:'light',cell:at(19,3,10),radius:3},{id:'office-light',name:'office lamp',kind:'light',cell:at(19,10,4),radius:4},{id:'vault-light',name:'vault lamp',kind:'light',cell:at(19,16,3),radius:4},
    {id:'office-door',name:'office door',kind:'door',cell:at(19,7,9)},{id:'vault-door',name:'vault door',kind:'door',cell:at(19,13,3)},{id:'south-door',name:'south door',kind:'door',cell:at(19,13,9)}],
  guards:[{id:'A',name:'A · Maintenance watch',spawn:at(19,10,3),facing:{x:1,y:0},personality:'balanced',patrol:[[10,3],[10,9],[4,9],[4,3]].map(([x,y])=>at(19,x,y))},
    {id:'B',name:'B · Vault watch',spawn:at(19,16,9),facing:{x:0,y:-1},personality:'balanced',patrol:[[16,9],[16,4],[16,2]].map(([x,y])=>at(19,x,y))}]};

// Keep actor coordinates and mission IDs stable while reclaiming former wall tiles.
first.boundaries=boundaryLayout(13,9,[
  {axis:'x',line:7,start:0,end:6,openings:[3]},
  {axis:'y',line:5,start:0,end:7,openings:[4]},
]);
second.boundaries=boundaryLayout(17,11,[
  {axis:'x',line:7,start:0,end:11,openings:[3,8],doors:{8:'service-door'}},
  {axis:'y',line:6,start:7,end:17,openings:[10,14]},
]);
third.boundaries=boundaryLayout(19,13,[
  {axis:'x',line:8,start:0,end:13,openings:[4,9],doors:{9:'office-door'}},
  {axis:'x',line:14,start:0,end:13,openings:[3,9],doors:{3:'vault-door',9:'south-door'}},
  {axis:'y',line:7,start:8,end:14,openings:[10]},
]);
for(const scenario of [first,second,third]) {
  scenario.fixtures=scenario.fixtures.map(f=>f.kind==='door'?{...f,edgeId:f.id}:f);
}

type RoomDefinition={name:string;contains:(x:number,y:number)=>boolean;entrances:[number,number][];viewpoints:[number,number][]};
function rooms(s:Scenario,definitions:RoomDefinition[]):void {
  const width=s.rows[0].length;
  const floor=s.rows.flatMap((row,y)=>[...row].flatMap((c,x)=>c==='.'?[{x,y,cell:at(width,x,y)}]:[]));
  s.searchAreas=definitions.map(d=>({name:d.name,cells:floor.filter(p=>d.contains(p.x,p.y)).map(p=>p.cell),entrances:d.entrances.map(([x,y])=>at(width,x,y)),viewpoints:d.viewpoints.map(([x,y])=>at(width,x,y))}));
}
rooms(first,[
  {name:'Service entrance',contains:x=>x<=6,entrances:[[6,3],[6,6]],viewpoints:[[4,3],[4,6]]},
  {name:'Gallery',contains:x=>x>6,entrances:[[7,3],[7,6]],viewpoints:[[8,3],[10,6]]},
]);
rooms(second,[
  {name:'Service hall',contains:x=>x<=6,entrances:[[6,3],[6,8]],viewpoints:[[3,3],[3,8]]},
  {name:'Archive',contains:(x,y)=>x>6&&y<=5,entrances:[[7,3],[10,5],[14,5]],viewpoints:[[10,3],[14,2]]},
  {name:'Loading bay',contains:(x,y)=>x>6&&y>5,entrances:[[7,8],[10,6],[14,6]],viewpoints:[[9,8],[14,8]]},
]);
rooms(third,[
  {name:'Service offices',contains:x=>x<=7,entrances:[[7,4],[7,9]],viewpoints:[[4,3],[4,10]]},
  {name:'North office',contains:(x,y)=>x>7&&x<=13&&y<=6,entrances:[[8,4],[10,6],[13,3]],viewpoints:[[10,3],[12,4]]},
  {name:'South office',contains:(x,y)=>x>7&&x<=13&&y>6,entrances:[[8,9],[10,7],[13,9]],viewpoints:[[10,9],[12,10]]},
  {name:'Vault',contains:x=>x>13,entrances:[[14,3],[14,9]],viewpoints:[[16,3],[16,9]]},
]);

export const MISSIONS:readonly Mission[]=[
  {id:'quiet-entry',title:'Quiet entry',subtitle:'Learn the rhythm',focus:'Patrol timing and quiet movement',
    briefing:'A lone guard watches the gallery. Recover the archive from the east room and return to the green exit. Watch a patrol cycle before crossing the open floor.',
    hint:'Tap Shift to sneak. Quiet steps carry one tile, walking carries three. Wait behind a wall while the cone turns away; proximity and line of sight still matter.',
    challenge:'unseen',challengeLabel:'Extract without any guard confirming an intruder',scenario:first},
  {id:'false-alarm',title:'False alarm',subtitle:'Give them another explanation',focus:'Distractions and uncertain evidence',
    briefing:'The loading bay has one guard and several routes into the archive. A clang can draw attention away from your crossing. Collect the data and leave by the service entrance.',
    hint:'Press Q to aim in slow motion, then click a green tile. A throw changes what a guard believes, not its exact destination. Try a delayed throw, or move the supply case to support your false lead.',
    challenge:'diversion',challengeLabel:'Extract after a guard hears a distraction',scenario:second},
  {id:'after-hours',title:'After hours',subtitle:'Leave a trace worth following',focus:'Lights, doors, and maintenance',
    briefing:'Two guards cover the offices and vault. Switchable lamps create concealment, but guards can notice a failure and come to repair it. Use doors and the service corridors to reach the vault and escape.',
    hint:'Press E or use a nearby-action button to interact. Darkness slows identification but does not shorten vision range. Guards repair lights they notice; close a door to break sight, and move before the repair is finished.',
    challenge:'environment',challengeLabel:'Extract after a guard discovers a changed light, door, or case',scenario:third},
  {id:'false-belief',title:'False belief',subtitle:'Put it all together',focus:'Two guards, radio reports, and a tense extraction',
    briefing:'The full facility is watched by a methodical patrol and an impulsive guard. Steal the data from the northeast room, then return to extraction. Once the theft is discovered, the search will not stop.',
    hint:'A radio call holds a guard still for six ticks. Use that window, break sight before identification finishes, and leave conflicting clues behind you. You can inspect each guard’s beliefs in the sidebar.',
    challenge:'escape-search',challengeLabel:'Extract after a guard discovers the theft',scenario:{...structuredClone(DEFAULT_SCENARIO),name:'False belief',fixtures:structuredClone(DEFAULT_SCENARIO.fixtures.filter(f=>!f.id.startsWith('sandbox-demo-')))}},
].map(m=>({...m,scenario:parseScenario(m.scenario)})) as readonly Mission[];
