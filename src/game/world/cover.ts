import type { FixtureState } from './environment.ts';
import type { Cell } from './grid.ts';
/** Movement blockers become posture-aware sight blockers without changing collision. */
export function coverBlockers(blocked:ReadonlySet<Cell>,fixtures:readonly FixtureState[],crouched:boolean):ReadonlySet<Cell>{
 const result=new Set(blocked);
 for(const f of fixtures)if(f.kind==='furniture'&&(f.cover==='none'||f.cover==='low'&&!crouched))result.delete(f.position);
 return result;
}
