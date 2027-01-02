import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Editor} from '../src/editor/editor.tsx';
import type {Scenario} from '../src/scenarios/scenario.ts';
import {DEFAULT_SCENARIO} from '../src/scenarios/scenario.ts';
import type {EditorMode} from '../src/editor/editor-mode.ts';
const noop=()=>{};
let replaceDraft:(draft:Scenario)=>void;
function Bench(){
 const [draft,setDraft]=useState(DEFAULT_SCENARIO),[mode,setMode]=useState<EditorMode>('layout');
 replaceDraft=setDraft;
 return <Editor mode={mode} onModeChange={setMode} draft={draft} setDraft={setDraft} onPlay={noop} onExport={noop} onImport={noop} onUndo={noop} onRedo={noop} canUndo={false} canRedo={false}/>;
}
const host=document.createElement('main');document.body.append(host);
flushSync(()=>createRoot(host).render(<Bench/>));
const button=(label:string)=>document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
const batches:Record<string,number[]>={};
const workloads={
 pan:(i:number)=>button(i%2?'Pan left':'Pan right').click(),
 zoom:(i:number)=>button(i%2?'Zoom out':'Zoom in').click(),
 selection:(i:number)=>document.querySelector(`[data-object-key="fixture:sandbox-demo-${i%2?'table':'chair'}:"]`)!.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})),
};
// Measure synchronous event handling, React render/commit, and forced SVG layout.
// Yield between batches so pending effects/observers can settle. Paint and RAF
// camera interpolation are outside the timed synchronous update, not FPS.
async function run(){
 for(const [name,act] of Object.entries(workloads)){
  for(let i=0;i<10;i++)flushSync(()=>act(i));
  await new Promise(resolve=>setTimeout(resolve,20));
  const values=[];
  for(let batch=0;batch<7;batch++){
   const start=performance.now();
   for(let i=0;i<40;i++){flushSync(()=>act(i));document.querySelector('svg.board')!.getBoundingClientRect();}
   values.push((performance.now()-start)/40);
   await new Promise(resolve=>setTimeout(resolve,20));
  }
  batches[name]=values;
 }
 const assert=(condition:unknown,message:string)=>{if(!condition)throw new Error(message);};
 const cones=()=>Array.from(document.querySelectorAll('clipPath[id*="-cone-"] polygon')).map(p=>p.getAttribute('points')).join('|');
 const originalCones=cones();assert(originalCones,'Guard cones missing');
 flushSync(()=>replaceDraft({...DEFAULT_SCENARIO,guards:DEFAULT_SCENARIO.guards.map((g,i)=>i?g:{...g,facing:{x:-g.facing.x,y:-g.facing.y}})}));
 assert(cones()!==originalCones,'Guard facing edit failed to invalidate vision');
 flushSync(()=>replaceDraft(DEFAULT_SCENARIO));
 assert(cones()===originalCones,'Restored guard facing did not restore vision');
 const lights=()=>document.querySelector('[aria-label="Floor lighting"]')!.childElementCount;
 const originalLights=lights();
 flushSync(()=>replaceDraft({...DEFAULT_SCENARIO,fixtures:DEFAULT_SCENARIO.fixtures.filter(f=>f.id!=='sandbox-demo-lamp')}));
 assert(lights()===originalLights-1,'Removed lamp still rendered');
 flushSync(()=>replaceDraft(DEFAULT_SCENARIO));
 assert(lights()===originalLights,'Restored lamp missing');
 const chair=()=>document.querySelector('[data-object-key="fixture:sandbox-demo-chair:"]');
 flushSync(()=>chair()!.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})));
 assert(chair()?.getAttribute('aria-pressed')==='true','Selection highlight stale');
 flushSync(()=>chair()!.dispatchEvent(new KeyboardEvent('keydown',{key:'Delete',bubbles:true})));
 assert(!chair(),'Deleted chair handle still rendered');
 assert(!document.querySelector('[aria-label="west room chair: in place"]'),'Deleted chair still rendered');
 flushSync(()=>replaceDraft(DEFAULT_SCENARIO));
 assert(chair(),'Restored chair missing');
 const result={checks:['vision invalidation and restore','lamp removal and restore','selection highlight','object deletion and restore'],userAgent:navigator.userAgent,results:Object.fromEntries(Object.entries(batches).map(([name,values])=>[name,{medianMs:[...values].sort((a,b)=>a-b)[3],batches:values}]))};
 const pre=document.createElement('pre');pre.id='benchmark-result';pre.textContent=JSON.stringify(result);document.body.replaceChildren(pre);
}
run().catch(e=>{document.body.innerHTML='<pre id="benchmark-error"></pre>';document.querySelector('pre')!.textContent=String(e.stack??e);});
