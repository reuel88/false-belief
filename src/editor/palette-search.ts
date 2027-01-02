import {OBJECT_CATALOG,objectTools,type ObjectTool} from './object-catalog.ts';
import {OBJECT_DIMENSIONS} from '../game/config/world-scale.ts';
export const PALETTE_CATEGORIES=['All','Favorites','Furniture','Lights','Utility'] as const;
export type PaletteCategory=typeof PALETTE_CATEGORIES[number];
export const FAVORITES_KEY='false-belief-object-favorites-v1';
const aliases:Record<ObjectTool,string>={car:'vehicle garage sedan',chair:'seat seating dining',counter:'table kitchen bench low cover',desk:'table office study work low cover',cabinet:'shelf shelves cupboard storage tall cover',light:'ceiling room illumination',lamp:'floor standing illumination',switch:'wall lighting control',case:'supplies box evidence',door:'entrance opening'};
export function objectDetails(tool:ObjectTool):{size:string;behavior:string} {
 const f=OBJECT_CATALOG[tool].defaults;
 if(f.kind==='furniture'){
  const d=OBJECT_DIMENSIONS[f.style];
  return {size:`${d.width} × ${d.length} m · ${d.height} m high`,behavior:f.cover==='tall'?'Tall cover':f.cover==='low'?'Crouching cover':'No hiding cover'};
 }
 return {size:'1 tile placement',behavior:f.kind==='light'?(tool==='lamp'?'Operated at lamp':'Link to a wall switch'):tool==='switch'?'Controls linked lights':tool==='case'?'Movable evidence':'Use Layout for wall doors'};
}
export function searchObjects(query:string,category:PaletteCategory,favorites:readonly ObjectTool[]):ObjectTool[]{
 const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 return objectTools.filter(tool=>tool!=='door').filter(tool=>{
  const kind=OBJECT_CATALOG[tool].defaults.kind;
  if(category==='Favorites'&&!favorites.includes(tool)||category==='Furniture'&&kind!=='furniture'||category==='Lights'&&!['light','lamp','switch'].includes(tool)||category==='Utility'&&tool!=='case')return false;
  const detail=objectDetails(tool),text=`${OBJECT_CATALOG[tool].label} ${aliases[tool]} ${detail.behavior}`.toLowerCase();
  return words.every(word=>text.includes(word));
 });
}
export function parseFavorites(raw:string|null):ObjectTool[]{
 if(raw===null)return [];
 const value:unknown=JSON.parse(raw);
 if(!Array.isArray(value)||value.length>100||value.some(t=>typeof t!=='string'))throw new Error('Invalid favorite list.');
 return [...new Set(value)].filter((t):t is ObjectTool=>objectTools.includes(t as ObjectTool)&&t!=='door');
}
