// Usage: bun scripts/run-editor-runtime-benchmark.ts [output.json]
// Requires Chrome; CHROME_BIN overrides the macOS default. Uses an isolated temporary profile.
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname,basename} from 'node:path';
const dir=await mkdtemp(join(tmpdir(),'false-belief-perf-'));
try {
 const result=await Bun.build({entrypoints:[resolve('scripts/benchmark-editor-runtime.tsx')],outdir:dir,target:'browser',minify:true,plugins:process.env.EDITOR_BENCH_BASELINE?[{name:'baseline',setup(build){build.onLoad({filter:/\/(editor-canvas|editor|game-board|vision-shape)\.tsx?$/},async args=>({contents:await readFile(join(process.env.EDITOR_BENCH_BASELINE!,basename(args.path)),'utf8'),loader:args.path.endsWith('.tsx')?'tsx':'ts',resolveDir:dirname(args.path)}));}}]:[],define:{'process.env.NODE_ENV':'"production"'}});
 if(!result.success)throw new Error(result.logs.join('\n'));
 await writeFile(join(dir,'index.html'),`<!doctype html><html><head><meta charset="utf-8"><style>${await readFile('src/styles/app.css','utf8')}</style></head><body><script src="benchmark-editor-runtime.js"></script></body></html>`);
 const chrome=process.env.CHROME_BIN??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
 const proc=Bun.spawn([chrome,'--headless=new','--no-first-run','--no-default-browser-check',`--user-data-dir=${join(dir,'profile')}`,'--window-size=1440,1000','--disable-background-timer-throttling','--remote-debugging-port=0',`file://${join(dir,'index.html')}`],{stdout:'ignore',stderr:'ignore'});
 let json;
 try {
  let port='';
  for(let i=0;i<100&&!port;i++){await Bun.sleep(100);try{port=(await readFile(join(dir,'profile/DevToolsActivePort'),'utf8')).split('\n')[0];}catch{}}
  if(!port)throw new Error('Chrome failed to start');
  const tabs=await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const socket=new WebSocket(tabs.find((t:any)=>t.type==='page').webSocketDebuggerUrl);
  await new Promise<void>((resolve,reject)=>{socket.onopen=()=>resolve();socket.onerror=reject;});
  let id=0;const pending=new Map<number,(value:any)=>void>();
  socket.onmessage=e=>{const r=JSON.parse(String(e.data));pending.get(r.id)?.(r);pending.delete(r.id);};
  const evaluate=(expression:string)=>new Promise<any>(resolve=>{const n=++id;pending.set(n,resolve);socket.send(JSON.stringify({id:n,method:'Runtime.evaluate',params:{expression,returnByValue:true}}));});
  for(let i=0;i<240;i++){
   const r=await evaluate(`document.querySelector('#benchmark-result, #benchmark-error')?.textContent`);
   if(r.result?.result?.value){try{json=JSON.parse(r.result.result.value);}catch{throw new Error(r.result.result.value);}break;}
   await Bun.sleep(250);
  }
  socket.close();
  if(!json)throw new Error('Benchmark timed out');
 } finally {proc.kill();await proc.exited;}
 console.log(JSON.stringify(json,null,2));
 if(process.argv[2])await writeFile(process.argv[2],JSON.stringify(json,null,2)+'\n');
} finally {await rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:200});}
