import { useState } from 'react';
import { OBJECT_CATALOG,type ObjectTool } from './object-catalog.ts';
import {PALETTE_CATEGORIES,searchObjects,objectDetails,parseFavorites,FAVORITES_KEY,type PaletteCategory} from './palette-search.ts';
export const OBJECT_DRAG_TYPE='application/x-false-belief-object';
export function ObjectPalette({tool,onChoose}:{tool:string;onChoose:(tool:ObjectTool)=>void}){
 const [query,setQuery]=useState(''),[category,setCategory]=useState<PaletteCategory>('All');
 const [favorites,setFavorites]=useState<ObjectTool[]>(()=>{try{return parseFavorites(localStorage.getItem(FAVORITES_KEY));}catch{return [];}});
 const [warning,setWarning]=useState('');
 const visible=searchObjects(query,category,favorites);
 function favorite(t:ObjectTool){
  const next=favorites.includes(t)?favorites.filter(f=>f!==t):[...favorites,t];setFavorites(next);
  try{localStorage.setItem(FAVORITES_KEY,JSON.stringify(next));setWarning('');}catch{setWarning('Favorites work for this session, but could not be saved in this browser.');}
 }
 return <section className="object-palette" aria-label="Object library"><h2>Objects</h2>
  <label>Search objects<input type="search" placeholder="Try table, garage, low cover…" value={query} onChange={e=>setQuery(e.target.value)}/></label>
  <div className="palette-categories">{PALETTE_CATEGORIES.map(c=><button key={c} aria-pressed={c===category} onClick={()=>setCategory(c)}>{c}</button>)}</div>
  <p className="palette-help">Click or drag to place. Sizes describe the object; placement snaps to 1 m tiles.</p>
  <p role="status">{visible.length} {visible.length===1?'object':'objects'}</p>
  <div className="object-cards">{visible.map(t=>{const details=objectDetails(t);return <div className="palette-card" key={t}>
   <button className="palette-place" draggable onDragStart={e=>{e.dataTransfer.setData(OBJECT_DRAG_TYPE,t);e.dataTransfer.effectAllowed='copy';}} aria-pressed={tool===t} onClick={()=>onChoose(t)}><ObjectThumbnail tool={t}/><span>{OBJECT_CATALOG[t].label}</span><small>{details.size}</small><small>{details.behavior}</small></button>
   <button className="palette-favorite" aria-label={`${favorites.includes(t)?'Unfavorite':'Favorite'} ${OBJECT_CATALOG[t].label}`} aria-pressed={favorites.includes(t)} onClick={()=>favorite(t)}>{favorites.includes(t)?'★':'☆'}</button>
  </div>;})}</div>
  {!visible.length&&<div><p>{category==='Favorites'&&!favorites.length?'Star objects to keep them here.':'No objects match these filters.'}</p><button onClick={()=>{setCategory('All');setQuery('');}}>Show all objects</button></div>}
  {warning&&<p role="alert">{warning}</p>}
 </section>;
}

function ObjectThumbnail({tool}:{tool:ObjectTool}){
 return <svg viewBox="0 0 80 60" aria-hidden="true"><ellipse cx="40" cy="50" rx="26" ry="5" fill="#0a1418"/>{['light','lamp'].includes(tool)?<g stroke="#dfbd78" strokeWidth="3"><path d={tool==='lamp'?'M40 20V49M29 49H51':'M40 4V21'}/><path d="M27 20H53L58 34H22Z" fill="#f5d992"/><ellipse cx="40" cy="36" rx="20" ry="5" fill="#f5d992" opacity=".15"/></g>:tool==='switch'?<g><rect x="28" y="10" width="24" height="36" rx="3" fill="#aec4c3"/><rect x="35" y="17" width="10" height="20" fill="#52e0aa"/></g>:<g stroke="#b6a086" strokeWidth="2" fill="#655847">{tool==='car'?<g><rect x='24' y='5' width='32' height='49' rx='7' fill='#548ca1'/><rect x='29' y='19' width='22' height='21' rx='3' fill='#233b47'/><path d='M27 10H34M46 10H53' stroke='#ffe7aa'/></g>:tool==='chair'?<path d="M25 9H50V33H56V40H23V32H25ZM25 40V50M53 40V50"/>:tool==='cabinet'?<path d="M21 9H59V49H21ZM40 9V49M34 27V32M46 27V32"/>:<path d="M16 22L40 12L65 23L40 34ZM16 22V40L40 51L65 40V23M40 34V51"/>}</g>}</svg>;
}
