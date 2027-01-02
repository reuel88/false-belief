import {OBJECT_DIMENSIONS,WORLD_SCALE} from '../game/config/world-scale.ts';
/** A solid 2 × 4 tile parked car, aligned with fixtureOffsets around its anchor. */
export function CarPiece({isometric=false,rotation=0}:{isometric?:boolean;rotation?:0|90|180|270}) {
  if(!isometric)return <g transform={`translate(16 16) rotate(${rotation})`} aria-label="Car · 2 by 4 tiles" pointerEvents="none">
    <rect x="-32" y="-64" width="64" height="128" rx="12" fill="#477c91" stroke="#aac5ce" strokeWidth="2"/>
    <rect x="-24" y="-24" width="48" height="52" rx="6" fill="#233b47" stroke="#86aebb"/>
    <path d="M-23 -12H23M-23 17H23" stroke="#6ba0b3" strokeWidth="3"/>
    <path d="M-29 -52H-16M16 -52H29" stroke="#ffe7aa" strokeWidth="5"/>
    <path d="M-29 53H-18M18 53H29" stroke="#e97d72" strokeWidth="4"/>
    {[-40,36].map(y=><g key={y} fill="#121b22"><rect x="-35" y={y} width="7" height="20"/><rect x="28" y={y} width="7" height="20"/></g>)}
  </g>;
  // Rotate in world space before projecting, keeping height vertical in every view.
  const dimensions=OBJECT_DIMENSIONS.car;
  const angle=rotation*Math.PI/180;
  const rotate=(x:number,y:number)=>({x:x*Math.cos(angle)-y*Math.sin(angle),y:x*Math.sin(angle)+y*Math.cos(angle)});
  type Vertex=[number,number,number];
  const faces:{vertices:Vertex[];fill:string;depth:number}[]=[];
  function face(vertices:Vertex[],fill:string){
    const depth=vertices.reduce((sum,[x,y])=>{const p=rotate(x,y);return sum+p.x+p.y;},0)/vertices.length;
    faces.push({vertices,fill,depth});
  }
  function box(x:number,y:number,w:number,l:number,z:number,h:number,colour:string){
    face([[x,y,z+h],[x+w,y,z+h],[x+w,y+l,z+h],[x,y+l,z+h]],colour);
    const corners=[[x,y],[x+w,y],[x+w,y+l],[x,y+l]];
    for(let i=0;i<4;i++){
      const a=corners[i],b=corners[(i+1)%4],mid=rotate((a[0]+b[0])/2-x-w/2,(a[1]+b[1])/2-y-l/2);
      if(mid.x+mid.y>0)face([[...a,z] as Vertex,[...b,z] as Vertex,[...b,z+h] as Vertex,[...a,z+h] as Vertex],colour==='#548ca1'?'#305363':colour);
    }
  }
  box(-30,-62,60,124,7,15,'#548ca1');
  for(const x of [-34,26])for(const y of [-43,32])box(x,y,8,20,0,13,'#141e26');
  box(-24,-25,48,52,22,16,'#294857');
  face([[-24,-25,38],[24,-25,38],[24,27,38],[-24,27,38]],'#689caf');
  for(const x of [-27,16])face([[x,-62,12],[x+11,-62,12],[x+11,-62,19],[x,-62,19]],'#ffe7aa');
  for(const x of [-27,16])face([[x,62,12],[x+11,62,12],[x+11,62,19],[x,62,19]],'#e97d72');
  return <g transform="translate(0 16)" aria-label={`Car · 2 by 4 tiles · ${rotation}°`} pointerEvents="none" strokeLinejoin="round">
    {faces.sort((a,b)=>a.depth-b.depth).map((f,i)=><polygon key={i} points={f.vertices.map(([x,y,z])=>{const p=rotate(x*dimensions.width/2,y*dimensions.length/4);return `${p.x-p.y},${(p.x+p.y)/2-z/38*dimensions.height*WORLD_SCALE.pixelsPerMetre}`;}).join(' ')} fill={f.fill} stroke="#88a5b0" strokeWidth=".7"/>)}
  </g>;
}
