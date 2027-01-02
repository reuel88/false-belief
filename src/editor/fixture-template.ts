import type { Fixture } from '../game/world/environment.ts';
import type { Scenario } from '../scenarios/scenario.ts';
import { validateCarPlacement } from './validate-car-placement.ts';
import { placeObject } from './object-commands.ts';
import type { ObjectTool } from './object-catalog.ts';

export function fixtureTool(source:Fixture):ObjectTool {
  return source.kind==='furniture'?source.style:source.kind==='light'?(source.mounting==='lamp'?'lamp':'light'):source.kind;
}

/** Copy properties, never identity or links into the source level. */
export function placeFixtureTemplate(s:Scenario,source:Fixture,cell:number):Scenario {
  if(source.kind==='door'&&source.edgeId)throw new Error('Draw boundary doors with the edge tool.');
  const tool=fixtureTool(source);
  const next=placeObject(s,tool,cell,source.kind==='furniture'?(source.rotation??0):0),created=next.fixtures.at(-1)!;
  const fixture:Fixture={...structuredClone(source),id:created.id,cell,
    ...(source.kind==='switch'?{lightIds:[]}:{}),
    ...(source.kind==='case'&&created.kind==='case'?{movedCell:created.movedCell}:{})};
  const result={...next,fixtures:[...next.fixtures.slice(0,-1),fixture]};
  validateCarPlacement(result);return result;
}
