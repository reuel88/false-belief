export type FloorArea = {id:string;x:number;y:number;width:number;height:number};
export function floorAreaRows(base:readonly string[],areas:readonly FloorArea[]):string[] {
  const rows=base.map(row=>[...row]);
  for(const a of areas)for(let y=a.y;y<a.y+a.height;y++)for(let x=a.x;x<a.x+a.width;x++)rows[y][x]='.';
  return rows.map(row=>row.join(''));
}
