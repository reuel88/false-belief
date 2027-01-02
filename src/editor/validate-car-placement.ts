import {Grid} from '../game/world/grid.ts';
import {assertCarFootprints} from '../game/world/fixture-footprint.ts';
import type {Scenario} from '../scenarios/scenario.ts';
export function validateCarPlacement(s:Scenario):void{
  if(!s.fixtures.some(f=>f.kind==='furniture'&&f.style==='car'))return;
  assertCarFootprints(new Grid(s.rows,s.boundaries),s.fixtures,new Set([s.spawn,s.exit,s.objective,...s.guards.flatMap(g=>[g.spawn,...g.patrol]),...(s.civilians??[]).flatMap(c=>[c.spawn,c.safeCell,c.reportPost,...c.routine.map(r=>r.cell)])]));
}
