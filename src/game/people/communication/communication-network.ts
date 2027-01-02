import {audibleTiles} from '../../world/sound.ts';
import type {Grid,Cell} from '../../world/grid.ts';
import {warningRecipients,type Warning} from '../behaviours/yell-behaviour.ts';
export type Contact=Readonly<{id:string;cell:Cell}>;
/** Warnings and acknowledgements are physical messages, never shared knowledge. */
export class CommunicationNetwork {
 private delivered=new Set<string>();
 private replies:{sourceId:string;recipientId:string;at:number}[]=[];
 sendWarning(grid:Grid,warning:Warning,contacts:readonly Contact[],throughWalls:boolean,tick:number){
  const recipients=warningRecipients(grid,warning,contacts,throughWalls).filter(p=>!this.delivered.has(`${warning.report.id}:${p.id}`));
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
