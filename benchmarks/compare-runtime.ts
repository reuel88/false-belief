import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

// Export committed sources without touching the user's branch or working tree.
const reference=process.argv[2]??'ae88482';
const root=process.cwd(),temp=mkdtempSync(join(tmpdir(),'false-belief-runtime-'));
const driver=resolve('benchmarks/runtime.ts');
function run(source:string,trace=false){
 return JSON.parse(execFileSync(process.execPath,['--experimental-strip-types',driver,...(trace?['--trace']:[])],{cwd:root,env:{...process.env,RUNTIME_ROOT:source},encoding:'utf8',maxBuffer:10*1024*1024}));
}
try {
 const archive=execFileSync('git',['archive',reference],{maxBuffer:50*1024*1024});
 execFileSync('tar',['-x','-C',temp],{input:archive});
 symlinkSync(resolve('node_modules'),join(temp,'node_modules'),'dir');
 const baselineTrace=run(temp,true),currentTrace=run(root,true);
 assert.deepEqual(currentTrace,baselineTrace,'Simulation trace diverged from the baseline');
 // Alternate the order to reduce warm-machine/order bias; each process has its own warm-up.
 const baseline=[],current=[];
 for(let round=0;round<3;round++){
  if(round%2===0){baseline.push(run(temp));current.push(run(root));}
  else {current.push(run(root));baseline.push(run(temp));}
 }
 const median=(values:number[])=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
 const comparison=Object.fromEntries(['illumination','snapshot','frame'].map(name=>{
  const before=median(baseline.flatMap(r=>r.results[name].samplesMs));
  const after=median(current.flatMap(r=>r.results[name].samplesMs));
  return [name,{beforeMs:before,afterMs:after,speedup:before/after}];
 }));
 const report={baseline:execFileSync('git',['rev-parse',reference],{encoding:'utf8'}).trim(),node:process.version,platform:process.platform,arch:process.arch,trace:currentTrace,comparison,baselineRuns:baseline,currentRuns:current};
 writeFileSync(resolve('benchmarks/runtime-results.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({trace:currentTrace,comparison},null,2));
} finally {rmSync(temp,{recursive:true,force:true});}
