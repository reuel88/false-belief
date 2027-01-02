import {restoreDoorWall} from './door-commands.ts';
import {fixtureCells} from '../game/world/fixture-footprint.ts';
import {validateCarPlacement} from './validate-car-placement.ts';
import type { Fixture } from '../game/world/environment.ts';
import type { Scenario } from '../scenarios/scenario.ts';
import { OBJECT_CATALOG, type ObjectTool } from './object-catalog.ts';

export const floor = (s: Scenario, cell: number) => Number.isInteger(cell) && cell >= 0 &&
  s.rows[Math.floor(cell / s.rows[0].length)]?.[cell % s.rows[0].length] === '.';
export function reserved(s: Scenario): Set<number> {
  return new Set([s.spawn, s.exit, s.objective, ...s.guards.flatMap(g => [g.spawn, ...g.patrol]),
    ...(s.civilians ?? []).flatMap(c => [c.spawn, c.safeCell, c.reportPost, ...c.routine.map(r => r.cell)]),
    ...s.fixtures.flatMap(f => f.kind === 'case' ? [f.cell, f.movedCell] : fixtureCells(f,s.rows[0].length))]);
}
/** Atomic, immutable command. Never silently replaces another object. */
export function placeObject(s: Scenario, tool: ObjectTool, cell: number, rotation:0|90|180|270=0): Scenario {
  if(s.fixtures.length>=100)throw new Error('Use at most 100 objects.');
  if (!floor(s, cell)) throw new Error('Choose a floor tile.');
  if (reserved(s).has(cell)) throw new Error('That tile is reserved. Move or remove the existing object first.');
  const preset = OBJECT_CATALOG[tool];
  let suffix = 1;
  const ids = new Set(s.fixtures.map(f => f.id));
  while (ids.has(`${tool}-${suffix}`)) suffix++;
  let fixture: Fixture = { ...structuredClone(preset.defaults), id: `${tool}-${suffix}`, name: preset.label, cell };
  if (fixture.kind === 'case') {
    const width = s.rows[0].length, occupied = reserved(s);
    const neighbour = [cell - 1, cell + 1, cell - width, cell + width].find(c =>
      floor(s, c) && !occupied.has(c) && Math.abs(c % width - cell % width) + Math.abs(Math.floor(c / width) - Math.floor(cell / width)) === 1);
    if (neighbour === undefined) throw new Error('A supply case needs an unoccupied adjacent floor tile.');
    fixture = {...fixture, movedCell: neighbour};
  }
  if(fixture.kind==='furniture'&&fixture.style==='car')fixture={...fixture,rotation};
  const next={ ...s, fixtures: [...s.fixtures, fixture] };validateCarPlacement(next);return next;
}
/** Remove dependent links in the same undoable operation. */
export function removeObjects(s: Scenario, ids: readonly string[]): Scenario {
  const removed = new Set(ids);
  for(const f of s.fixtures)if(removed.has(f.id)&&f.kind==='door'&&f.edgeId&&s.boundaries?.some(e=>e.id===f.edgeId&&(e.door||(e.length??1)>1)))s=restoreDoorWall(s,f.edgeId);
  const edges = new Set(s.fixtures.flatMap(f => removed.has(f.id) && f.kind === 'door' && f.edgeId ? [f.edgeId] : []));
  return { ...s,
    fixtures: s.fixtures.filter(f => !removed.has(f.id)).map(f => f.kind === 'switch' ? { ...f, lightIds: f.lightIds.filter(id => !removed.has(id)) } : f),
    ...(edges.size ? { boundaries: s.boundaries?.filter(e => !edges.has(e.id)), searchAreas: undefined } : {}),
  };
}
