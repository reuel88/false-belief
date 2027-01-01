import test from 'node:test';
import assert from 'node:assert/strict';
import { Environment, lightCoverage, switchMount } from '../../src/game/world/environment.ts';
import { Grid } from '../../src/game/world/grid.ts';
import { EDGE_SANDBOX_LEVEL as level } from '../../src/scenarios/sandbox-levels.ts';

function check(env:Environment,height:number){
 const fixtures=env.snapshot(),blocked=env.closedDoors(),expected=Array(level.grid.size).fill(0);
 for(const f of fixtures)if(f.kind==='light'&&!f.changed){
  const origin=level.grid.point(f.cell);
  for(const c of lightCoverage(level.grid,f,blocked,fixtures,height)){
   const p=level.grid.point(c);
   expected[c]=Math.min(1,expected[c]+Math.max(0,1-Math.hypot(p.x-origin.x,p.y-origin.y)/(f.radius+.5)));
  }
 }
 assert.deepEqual(env.illumination(height),expected.map(v=>Math.round(v*1e12)/1e12));
}
test('cached lighting matches fresh coverage at each height through physical changes',()=>{
 const env=new Environment(level.grid,level.fixtures);
 const checkAll=()=>{for(const h of [0,.6,1.5,2])check(env,h);};
 checkAll();
 const before=env.illumination();assert.equal(before,env.illumination());assert.ok(Object.isFrozen(before));
 const lamp=env.snapshot().find(f=>f.id==='sandbox-demo-lamp')!;
 assert.ok(env.interact(lamp.id,lamp.cell));checkAll();assert.notEqual(before,env.illumination());
 assert.ok(env.guardAction(lamp.id,lamp.cell,'A','restore-light'));checkAll();
 const door=env.snapshot().find(f=>f.kind==='door')!;
 assert.ok(env.guardAction(door.id,door.cell,'A','open-door'));checkAll();
 assert.ok(env.guardAction(door.id,door.cell,'A','close-door',new Set()));checkAll();
 env.relocate('sandbox-demo-table',level.grid.cell(3,3));checkAll();
 env.relocate(lamp.id,level.grid.cell(3,2));checkAll();
 const control=env.snapshot().find(f=>f.kind==='switch')!;
 assert.ok(env.interact(control.id,control.cell));checkAll();
});
test('edge lookup preserves boundary tokens and switch mounting is scoped to geometry',()=>{
 const grid=new Grid(['..','..'],[{id:'door',axis:'x',x:1,y:0,kind:'door'}]);
 assert.equal(grid.edgeToken('door'),-2);assert.equal(grid.edgeToken('missing'),-1);
 assert.equal(grid.edgeBetween(0,1)?.id,'door');assert.equal(grid.edgeBetween(1,0)?.id,'door');
 assert.equal(grid.edgeBetween(0,3),undefined);
 const f={id:'s',name:'switch',kind:'switch' as const,lightIds:[],cell:0,position:0,revision:0,changed:false,changedBy:null};
 assert.equal(switchMount(grid,f),undefined);
 const walls=new Grid(['..','..'],[{id:'wall',axis:'x',x:0,y:0,kind:'wall'}]);
 assert.ok(switchMount(walls,f));assert.equal(switchMount(walls,f),switchMount(walls,{...f}));
});

test('indexed ray intersections agree with exhaustive boundaries, including tangencies',async()=>{
 const {segmentHitsEdge}=await import('../../src/game/world/edge-geometry.ts');
 const grid=level.grid,blocked=new Environment(grid,level.fixtures).closedDoors();
 let seed=42;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
 const points=[{x:0,y:0},{x:1,y:1},{x:7,y:3},{x:7,y:7},{x:23,y:15}];
 for(let i=0;i<500;i++)points.push({x:random()*25-1,y:random()*17-1});
 for(let i=0;i<points.length;i++)for(const b of [...points.slice(0,10),{x:points[i].x,y:3},{x:7,y:points[i].y}]){
  const a=points[i];
  for(const closed of [blocked,new Set<number>()])assert.equal(grid.edgeLineClear(a,b,closed),!grid.boundaries.some(e=>grid.edgeBlocked(e,closed)&&segmentHitsEdge(a,b,e)),JSON.stringify({a,b}));
 }
});

test('whole paths match repeated nextStep routes and tie ordering',()=>{
 const grid=level.grid;
 for(const blocked of [new Set<number>(),new Set([grid.cell(11,5),grid.cell(11,6)])]){
  for(let i=0;i<grid.walkable.length;i+=11)for(let j=0;j<grid.walkable.length;j+=13){
   const from=grid.walkable[i],to=grid.walkable[j],expected=[from];
   while(expected.length<=grid.size&&expected.at(-1)!==to){
    const next=grid.nextStep(expected.at(-1)!,to,blocked);
    if(next===expected.at(-1))break;
    expected.push(next);
   }
   assert.deepEqual(grid.path(from,to,blocked),expected);
  }
 }
 assert.deepEqual(grid.path(-1,0),[-1]);
 assert.deepEqual(grid.path(0,0),[0]);
 const disconnected=new Grid(['.#.']);
 assert.deepEqual(disconnected.path(0,2),[0]);
});
