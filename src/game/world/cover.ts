import {fixtureCells} from './fixture-footprint.ts';
import type { FixtureState } from './environment.ts';
import type { Cell } from './grid.ts';
/** Movement blockers become posture-aware sight blockers without changing collision. */
export function coverBlockers(blocked:ReadonlySet<Cell>,fixtures:readonly FixtureState[],crouched:boolean,width=1):ReadonlySet<Cell>{
 const result=new Set(blocked);
 for(const f of fixtures)if(f.kind==='furniture'&&(f.style==='car'?!crouched:(f.cover==='none'||f.cover==='low'&&!crouched)))for(const cell of fixtureCells(f,width,f.position))result.delete(cell);
 return result;
}
