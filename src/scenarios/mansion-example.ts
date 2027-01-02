import type {Scenario} from './scenario.ts';
import {compilePeople,type PersonDefinition} from '../game/people/person-definition.ts';
import type {Boundary} from '../game/world/edge-geometry.ts';
/** A small behaviour test scene, not a finished campaign mission. */
export function mansionExample():Scenario {
 const width=15,height=10,at=(x:number,y:number)=>y*width+x,boundaries:Boundary[]=[];
 for(let x=0;x<width;x++)for(const y of [0,height])boundaries.push({id:`outer-y-${x}-${y}`,axis:'y',x,y,kind:'wall'});
 for(let y=0;y<height;y++)for(const x of [0,width])boundaries.push({id:`outer-x-${x}-${y}`,axis:'x',x,y,kind:'wall'});
 for(const x of [5,10])for(let y=0;y<height;y++)boundaries.push({id:`partition-${x}-${y}`,axis:'x',x,y,kind:y===5?'door':'wall'});
 const husband:PersonDefinition={id:'husband',name:'Husband',appearance:'resident',spawn:at(2,2),facing:{x:0,y:-1},routineStyle:'activities',routine:[{cell:at(2,2),activity:'work',duration:20,facing:{x:0,y:-1}},{cell:at(7,4),activity:'snack',duration:6,facing:{x:0,y:-1}}],behaviours:{pursuit:true,reportPost:at(2,2),safeCell:at(2,2)}};
 const wife:PersonDefinition={id:'wife',name:'Wife',appearance:'resident',spawn:at(12,2),facing:{x:0,y:-1},routineStyle:'activities',routine:[{cell:at(12,2),activity:'watch-tv',duration:15,facing:{x:0,y:-1}},{cell:at(7,6),activity:'drink',duration:5,facing:{x:0,y:1}}],behaviours:{pursuit:false,yell:{range:10,recipientId:'husband'},responses:{onDisturbance:'look',onDanger:[{kind:'seek-help'}]},reportPost:at(2,2),safeCell:at(13,1)}};
 return {schemaVersion:2,name:'Mansion · behaviour example',seed:42,rows:Array(height).fill('.'.repeat(width)),boundaries,spawn:at(1,8),exit:at(1,8),objective:at(2,1),...compilePeople([husband,wife]),searchAreas:['Study','Kitchen','Lounge'].map((name,i)=>({name,lighting:'occupied',cells:Array.from({length:height},(_,y)=>Array.from({length:5},(_,x)=>at(i*5+x,y))).flat()})),fixtures:[
  ...[5,10].map(x=>({id:`door-${x}`,name:'Room door',kind:'door' as const,cell:at(x-1,5),edgeId:`partition-${x}-5`})),
  ...[2,7,12].map((x,i)=>({id:`light-${i}`,name:['Study','Kitchen','Lounge'][i]+' light',kind:'light' as const,mounting:'ceiling' as const,cell:at(x,3),radius:5})),
  ...[4,5,10].map((x,i)=>({id:`switch-${i}`,name:['Study','Kitchen','Lounge'][i]+' switch',kind:'switch' as const,cell:at(x,4),lightIds:[`light-${i}`]}))
 ]};
}
