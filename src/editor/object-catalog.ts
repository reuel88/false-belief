import type { Fixture } from '../game/world/environment.ts';

type Defaults<T> = T extends unknown ? Omit<T, 'id' | 'name' | 'cell'> : never;

/** Authored presets, not runtime behaviours. New presets automatically enter the palette. */
export const OBJECT_CATALOG = {
  car: { label: 'Car', defaults: { kind: 'furniture', style: 'car', cover: 'low' } },
  chair: { label: 'Chair', defaults: { kind: 'furniture', style: 'chair', cover: 'none' } },
  counter: { label: 'Counter', defaults: { kind: 'furniture', style: 'counter', cover: 'low' } },
  desk: { label: 'Desk', defaults: { kind: 'furniture', style: 'desk', cover: 'low' } },
  cabinet: { label: 'Cabinet', defaults: { kind: 'furniture', style: 'cabinet', cover: 'tall' } },
  light: { label: 'Ceiling light', defaults: { kind: 'light', mounting: 'ceiling', radius: 3 } },
  lamp: { label: 'Floor lamp', defaults: { kind: 'light', mounting: 'lamp', radius: 3 } },
  switch: { label: 'Light switch', defaults: { kind: 'switch', lightIds: [] } },
  case: { label: 'Supply case', defaults: { kind: 'case', movedCell: 0 } },
  door: { label: 'Tile door', defaults: { kind: 'door' } },
} as const satisfies Record<string, { label: string; defaults: Defaults<Fixture> }>;
export type ObjectTool = keyof typeof OBJECT_CATALOG;
export const objectTools = Object.keys(OBJECT_CATALOG) as ObjectTool[];
export function isObjectTool(tool: string): tool is ObjectTool {
  return Object.hasOwn(OBJECT_CATALOG, tool);
}
