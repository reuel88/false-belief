import { boundaryLayout } from './boundary-layout.ts';
import { Grid } from '../game/world/grid.ts';
import type { Level } from '../game/world/level.ts';

// 23 x 15. Wall segments are data, not part of the AI.
const width = 23, height = 15;
const rows = Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) =>
  x === 0 || y === 0 || x === width - 1 || y === height - 1 ? '#' : '.'));
for (let y = 1; y <= 8; y++) if (y !== 3 && y !== 7) rows[y][7] = '#';
for (let y = 1; y <= 13; y++) if (y !== 4 && y !== 10) rows[y][15] = '#';
for (let x = 8; x <= 14; x++) if (x !== 11) rows[6][x] = '#';
for (let x = 1; x <= 7; x++) if (x !== 3 && x !== 6) rows[9][x] = '#';
for (let x = 16; x <= 21; x++) if (x !== 19) rows[11][x] = '#';
for (let y = 10; y <= 13; y++) if (y !== 12) rows[y][10] = '#';

const grid = new Grid(rows.map(row => row.join('')));
const at = (x: number, y: number) => grid.cell(x, y);

export const LEVEL: Level = {
  grid,
  searchAreas: [
    { name: 'West rooms', entrances: [at(7,3),at(7,7),at(3,9),at(6,9)], viewpoints: [at(4,3),at(4,7)], cells: grid.walkable.filter(c => { const p=grid.point(c); return p.x<=7 && p.y<=9; }) },
    { name: 'Extraction room', entrances: [at(3,10),at(6,10),at(10,12)], viewpoints: [at(3,12),at(8,12)], cells: grid.walkable.filter(c => { const p=grid.point(c); return p.x<=10 && p.y>9; }) },
    { name: 'Central office', entrances: [at(8,3),at(11,6),at(15,4)], viewpoints: [at(10,3),at(13,4)], cells: grid.walkable.filter(c => { const p=grid.point(c); return p.x>7 && p.x<=15 && p.y<=6; }) },
    { name: 'Central corridor', entrances: [at(8,7),at(11,7),at(15,10),at(11,12)], viewpoints: [at(11,8),at(13,12)], cells: grid.walkable.filter(c => { const p=grid.point(c); return p.x>7 && p.x<=15 && p.y>6 && (p.x>10 || p.y<=9); }) },
    { name: 'Data room', entrances: [at(16,4),at(16,10),at(19,11)], viewpoints: [at(19,3),at(19,8)], cells: grid.walkable.filter(c => { const p=grid.point(c); return p.x>15 && p.y<=11; }) },
    { name: 'East storage', entrances: [at(19,12)], viewpoints: [at(17,13),at(21,13)], cells: grid.walkable.filter(c => { const p=grid.point(c); return p.x>15 && p.y>11; }) },
  ],
  spawn: at(2, 13),
  exit: at(2, 13),
  objective: at(20, 2),
  guardSpawn: at(11, 3),
  guardFacing: { x: 1, y: 0 },
  patrol: [at(13, 3), at(13, 8), at(19, 8), at(19, 3), at(20, 2), at(19, 4), at(10, 3), at(4, 3), at(4, 7), at(11, 8), at(11, 3)],
};

/** v0.3 mission; LEVEL remains the original single-guard scenario for regression testing. */
export const MULTI_GUARD_LEVEL: Level = {
  ...LEVEL,
  fixtures: [
    {id:'west-light',name:'west lamp',kind:'light',cell:at(3,13),radius:3},
    {id:'office-light',name:'office lamp',kind:'light',cell:at(12,4),radius:3},
    {id:'data-light',name:'data-room lamp',kind:'light',cell:at(19,7),radius:3},
    {id:'west-case',name:'west supply case',kind:'case',cell:at(5,7),movedCell:at(5,8)},
    {id:'office-case',name:'office supply case',kind:'case',cell:at(13,3),movedCell:at(14,3)},
  ],
  guards: [
    { id: 'A', name: 'A · Roaming patrol', spawn: LEVEL.guardSpawn, facing: LEVEL.guardFacing, patrol: LEVEL.patrol },
    { id: 'B', name: 'B · East patrol', spawn: at(19,13), facing: {x:1,y:0}, patrol: [at(21,13),at(19,12),at(19,8),at(17,4),at(20,2),at(19,8),at(19,13)] },
  ],
};


/** Current interactive mission; earlier fixtures remain available for isolated regressions. */
export const INTERACTIVE_LEVEL: Level = {
  ...MULTI_GUARD_LEVEL,
  fixtures: [...(MULTI_GUARD_LEVEL.fixtures ?? []),
    {id:'west-door',name:'west office door',kind:'door',cell:at(7,7)},
    {id:'office-door',name:'central office door',kind:'door',cell:at(11,6)},
    {id:'data-door',name:'data-room door',kind:'door',cell:at(15,4)},
    {id:'storage-door',name:'storage door',kind:'door',cell:at(19,11)},
  ],
};


/** v0.6 default: same world, distinct decision policies for each guard. */
export const PERSONALITY_LEVEL: Level = {
  ...INTERACTIVE_LEVEL,
  fixtures:[...(INTERACTIVE_LEVEL.fixtures??[]),
    {id:'west-switch',name:'extraction room switch',kind:'switch',cell:at(3,10),lightIds:['west-light']},
    {id:'office-switch',name:'office entrance switch',kind:'switch',cell:at(11,5),lightIds:['office-light']},
    {id:'data-switch',name:'data-room entrance switch',kind:'switch',cell:at(16,4),lightIds:['data-light']},
  ],
  guards: INTERACTIVE_LEVEL.guards!.map(g => ({...g,personality:'balanced'})),
};

/** The playable sandbox uses thin partitions; legacy levels above remain replay fixtures. */
const edgeGrid=new Grid(Array.from({length:height},()=>'.'.repeat(width)),boundaryLayout(width,height,[
  {axis:'x',line:8,start:0,end:10,openings:[3,7],doors:{7:'west-door'}},
  {axis:'x',line:16,start:0,end:height,openings:[4,10],doors:{4:'data-door'}},
  {axis:'y',line:7,start:8,end:16,openings:[11],doors:{11:'office-door'}},
  {axis:'y',line:10,start:0,end:8,openings:[3,6]},
  {axis:'y',line:12,start:16,end:width,openings:[19],doors:{19:'storage-door'}},
  {axis:'x',line:11,start:10,end:height,openings:[12]},
]));
const roomContains=[
  (x:number,y:number)=>x<=7&&y<=9,
  (x:number,y:number)=>x<=10&&y>9,
  (x:number,y:number)=>x>7&&x<=15&&y<=6,
  (x:number,y:number)=>x>7&&x<=15&&y>6&&(x>10||y<=9),
  (x:number,y:number)=>x>15&&y<=11,
  (x:number,y:number)=>x>15&&y>11,
];
export const EDGE_SANDBOX_LEVEL:Level={
  ...PERSONALITY_LEVEL,grid:edgeGrid,
  civilians:[
    {id:'c-janitor',name:'Janitor',role:'janitor',spawn:at(10,4),facing:{x:0,y:1},reportPost:at(11,3),safeCell:at(1,1),routine:[
      {cell:at(10,4),activity:'clean',duration:8,facing:{x:0,y:1}},
      {cell:at(10,6),activity:'clean',duration:10,facing:{x:0,y:-1}},
      {cell:at(6,12),activity:'clean',duration:8,facing:{x:1,y:0}}]},
    {id:'c-worker',name:'Overtime worker',role:'office-worker',spawn:at(13,3),facing:{x:-1,y:0},reportPost:at(11,3),safeCell:at(14,1),routine:[
      {cell:at(13,3),activity:'work',duration:18,facing:{x:-1,y:0}},
      {cell:at(3,3),activity:'snack',duration:10,facing:{x:0,y:-1}},
      {cell:at(13,3),activity:'work',duration:18,facing:{x:-1,y:0}}]},
  ],
  fixtures:[...PERSONALITY_LEVEL.fixtures!.map(f=>f.kind==='door'?{...f,edgeId:f.id}:f.kind==='switch'&&f.id==='west-switch'?{...f,lightIds:[...f.lightIds,'west-light-2']}:f.id==='office-switch'?{...f,cell:at(10,6)}:f.kind==='light'?{...f,mounting:'ceiling' as const,name:f.name.replace('lamp','ceiling light')}:f),
    {id:'sandbox-demo-lamp',name:'west room floor lamp',kind:'light',mounting:'lamp',cell:at(2,2),radius:5},
    {id:'sandbox-demo-table',name:'west room solid table',kind:'furniture',style:'desk',cover:'low',cell:at(2,3)},
    {id:'sandbox-demo-chair',name:'west room chair',kind:'furniture',style:'chair',cover:'none',cell:at(2,4)},
    {id:'entry-counter',name:'extraction room counter',kind:'furniture',style:'counter',cover:'low',cell:at(5,12)},
    {id:'west-counter',name:'west office counter',kind:'furniture',style:'counter',cover:'low',cell:at(4,6)},
    {id:'office-desk',name:'office desk',kind:'furniture',style:'desk',cover:'low',cell:at(12,3)},
    {id:'office-chair',name:'office chair',kind:'furniture',style:'chair',cover:'none',cell:at(12,2)},
    {id:'data-cabinet',name:'data room cabinet',kind:'furniture',style:'cabinet',cover:'tall',cell:at(18,6)},
    {id:'west-light-2',name:'extraction ceiling light 2',kind:'light',mounting:'ceiling',cell:at(7,12),radius:3},
  ],
  searchAreas:PERSONALITY_LEVEL.searchAreas!.map((area,i)=>({...area,cells:edgeGrid.walkable.filter(c=>{
    const p=edgeGrid.point(c);return roomContains[i](p.x,p.y);
  })})),
};
