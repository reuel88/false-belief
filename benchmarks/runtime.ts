import { performance } from 'node:perf_hooks';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Snapshot } from '../src/game/simulation/snapshot.ts';

// Load either the working tree or an exported baseline with this same driver.
const root=process.env.RUNTIME_ROOT ?? process.cwd();
const load=(file:string)=>import(pathToFileURL(resolve(root,file)).href);
const { EDGE_SANDBOX_LEVEL: level } = await load('src/scenarios/sandbox-levels.ts') as typeof import('../src/scenarios/sandbox-levels.ts');
const { Environment } = await load('src/game/world/environment.ts') as typeof import('../src/game/world/environment.ts');
const { Game } = await load('src/game/simulation/game.ts') as typeof import('../src/game/simulation/game.ts');
const { createGuardController } = await load('src/game/ai/guard-machine.ts') as typeof import('../src/game/ai/guard-machine.ts');
const createGame=()=>new Game(level.guards!.map(()=>createGuardController()),level,42,true);
const serialize=(value:unknown)=>JSON.stringify(value,(_key,value)=>value instanceof Set || ArrayBuffer.isView(value) ? Array.from(value as Iterable<unknown>) : value);

if(process.argv.includes('--trace')){
 const game=createGame();
 const hash=createHash('sha256');
 const states=new Set<string>(),actions=new Set<string>();
 try {
  for(let frame=0;frame<600;frame++){
   // Exercise edits, movement, posture, distractions, pursuit, and repairs.
   if(frame===120)game.applyTimelineEdit({player:level.grid.cell(2,2),fixtures:[{id:'sandbox-demo-table',position:level.grid.cell(3,3)}]});
   if(frame===240)game.applyTimelineEdit({player:level.grid.cell(11,4),guards:[{id:'A',cell:level.grid.cell(10,4),facing:{x:1,y:0}}]});
   if(frame===360)game.applyTimelineEdit({player:level.spawn,fixtures:[{id:'sandbox-demo-lamp',position:level.grid.cell(3,2)}]});
   if(frame===480)game.applyTimelineEdit({player:level.grid.cell(10,6)});
   const snapshot=game.step({
    sneak:frame%100<50,
    move:frame<100?{x:frame%40<20?1:-1,y:0}:undefined,
    interact:frame===125?'sandbox-demo-lamp':frame===485?'office-switch':frame===505?'office-door':undefined,
    decoy:frame===30?level.grid.cell(4,12):undefined,
    longRangeRecognition:true,playerPrediction:true,deceptionEnabled:true,
   });
   for(const g of snapshot.guards){states.add(g.mode);actions.add(g.activity);}
   hash.update(serialize(snapshot));
  }
  console.log(JSON.stringify({digest:hash.digest('hex'),frames:600,states:[...states].sort(),activities:[...actions].sort()}));
 } finally {game.dispose();}
} else {
 const env=new Environment(level.grid,level.fixtures),game=createGame();
 const results:Record<string,{medianMs:number;samplesMs:number[]}>={};
 function bench(name:string,fn:()=>unknown,n:number){
  for(let i=0;i<20;i++)fn();
  const runs=[];
  for(let r=0;r<5;r++){
   const start=performance.now();for(let i=0;i<n;i++)fn();
   runs.push((performance.now()-start)/n);
  }
  results[name]={medianMs:[...runs].sort((a,b)=>a-b)[2],samplesMs:runs};
 }
 let last:Snapshot=game.snapshot();
 try {
  bench('illumination',()=>env.illumination(),200);
  bench('snapshot',()=>game.snapshot(),100);
  bench('frame',()=>{last=game.step({});if(last.status!=='playing')throw new Error('Benchmark reached a terminal game state.');},100);
  console.log(JSON.stringify({results,finalStatus:last.status,frames:last.frame}));
 } finally {game.dispose();}
}
