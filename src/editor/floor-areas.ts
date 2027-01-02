import type { Scenario } from '../scenarios/scenario.ts';
import { reserved } from './object-commands.ts';

import { floorAreaRows, type FloorArea } from '../scenarios/floor-area.ts';
export type { FloorArea } from '../scenarios/floor-area.ts';
export function changeFloorArea(s:Scenario,area:FloorArea):Scenario {
  const width=s.rows[0].length,height=s.rows.length;
  if(![area.x,area.y,area.width,area.height].every(Number.isInteger)||area.width<1||area.height<1||area.x<0||area.y<0||area.x+area.width>width||area.y+area.height>height)throw new Error('Keep the floor rectangle inside the canvas.');
  const base=s.floorBaseRows??s.rows;
  const areas=[...(s.floorAreas??[]).filter(a=>a.id!==area.id),area];
  const rows=floorAreaRows(base,areas);
  for(const cell of reserved(s))if(cell>=0&&s.rows[Math.floor(cell/width)]?.[cell%width]==='.'&&rows[Math.floor(cell/width)][cell%width]!=='.')throw new Error('Move the object or route before shrinking the floor here.');
  return {...s,rows,floorBaseRows:[...base],floorAreas:areas,searchAreas:undefined};
}
