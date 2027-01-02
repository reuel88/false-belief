import {audibleTiles} from '../../world/sound.ts';
import type {Grid,Cell} from '../../world/grid.ts';
import {warningRecipients,type Warning} from '../behaviours/yell-behaviour.ts';
export type YellRipple=Readonly<{id:string;sourceId:string;cell:Cell;range:number;throughWalls:boolean;tick:number;age:number;listeners:readonly Contact[]}>;
export type Contact=Readonly<{id:string;cell:Cell}>;
/** Warnings and acknowledgements are physical messages, never shared knowledge. */
export class CommunicationNetwork {
 private waves:Omit<YellRipple,'age'>[]=[];
 private emitted=new Set<string>();
 warningRipples(tick:number):YellRipple[]{return this.waves.filter(w=>tick-w.tick<5).map(w=>({...w,age:Math.max(0,tick-w.tick),listeners:w.listeners.map(p=>({...p}))}));}
 private delivered=new Set<string>();
 private replies:{sourceId:string;recipientId:string;at:number}[]=[];
 sendWarning(grid:Grid,warning:Warning,contacts:readonly Contact[],throughWalls:boolean,tick:number){
  const recipients=warningRecipients(grid,warning,contacts,throughWalls).filter(p=>!this.delivered.has(`${warning.report.id}:${p.id}`));
  this.waves=this.waves.filter(w=>tick-w.tick<5);
  if(!this.emitted.has(warning.report.id)){
   this.emitted.add(warning.report.id);
   this.waves.push({id:warning.report.id,sourceId:warning.report.sourceId,cell:warning.sourceCell,range:warning.range,throughWalls,tick,listeners:recipients.map(p=>({...p}))});
  }
  for(const p of recipients){this.delivered.add(`${warning.report.id}:${p.id}`);this.replies.push({sourceId:p.id,recipientId:warning.report.sourceId,at:tick+1});}
  return recipients.map(p=>({recipientId:p.id,report:warning.report}));
 }
 hearReplies(grid:Grid,tick:number,contacts:readonly Contact[],throughWalls:boolean):string[]{
  const heard:string[]=[];
  for(const reply of this.replies.filter(r=>r.at<=tick)){
   const source=contacts.find(p=>p.id===reply.sourceId),recipient=contacts.find(p=>p.id===reply.recipientId);
   if(source&&recipient&&audibleTiles(grid,source.cell,8,throughWalls).includes(recipient.cell))heard.push(recipient.id);
  }
  this.replies=this.replies.filter(r=>r.at>tick);
  return heard;
 }
}
