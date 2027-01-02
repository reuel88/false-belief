import type { Scenario } from '../scenarios/scenario.ts';
import { draftPreview } from './draft-preview.ts';

export const DRAFT_STORAGE_KEY = 'false-belief-editor-draft-v1';
export const MAX_DRAFT_BYTES = 2_000_000;
export type DraftBackup = { format: 'false-belief-editor-draft'; version: 1; savedAt: string; draft: Scenario };
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

export function createDraftBackup(draft: Scenario, now = new Date()): DraftBackup {
  return { format: 'false-belief-editor-draft', version: 1, savedAt: now.toISOString(), draft: structuredClone(draft) };
}

/** Drafts may be unplayable. Validate editor-safe structure without repairing authored data. */
export function parseDraftBackup(text: string): DraftBackup {
  if (text.length > MAX_DRAFT_BYTES) throw new Error('Draft backup is too large (maximum 2 MB).');
  const value = JSON.parse(text) as DraftBackup;
  const fail = () => { throw new Error('Invalid or unsupported editor draft backup.'); };
  if (!value || value.format !== 'false-belief-editor-draft' || value.version !== 1 || typeof value.savedAt !== 'string' || !Number.isFinite(Date.parse(value.savedAt))) fail();
  const s = value.draft;
  if (!s || ![1,2].includes(s.schemaVersion) || typeof s.name !== 'string' || s.name.length > 100 || !Number.isFinite(s.seed)) fail();
  if (!Array.isArray(s.rows) || s.rows.length < 5 || s.rows.length > 24 || typeof s.rows[0] !== 'string' || s.rows[0].length < 5 || s.rows[0].length > 32 || !s.rows.every(row => typeof row === 'string' && row.length === s.rows[0].length && /^[.# ]+$/.test(row))) fail();
  const cell = (n: unknown) => Number.isInteger(n) && Number(n) >= -1 && Number(n) < s.rows.length * s.rows[0].length;
  const named = (o: { id: string; name: string }) => o && typeof o.id === 'string' && typeof o.name === 'string';
  const facing = (v: {x: number; y: number}) => v && Number.isFinite(v.x) && Number.isFinite(v.y);
  if (![s.spawn,s.exit,s.objective].every(cell) || !Array.isArray(s.guards) || s.guards.length > 16 || !Array.isArray(s.fixtures) || s.fixtures.length > 100) fail();
  if (s.boundaries !== undefined && (!Array.isArray(s.boundaries) || s.boundaries.length > 2048)) fail();
  for (const g of s.guards) {
    if (!named(g) || !cell(g.spawn) || !facing(g.facing) || !Array.isArray(g.patrol) || g.patrol.length > 100 || !g.patrol.every(cell)) fail();
    if (g.patrolSettings !== undefined && (!Array.isArray(g.patrolSettings) || g.patrolSettings.length !== g.patrol.length || !g.patrolSettings.every(stop => stop === null || (stop && ['face','look-around'].includes(stop.behavior) && (stop.facing === undefined || facing(stop.facing)))))) fail();
  }
  if (s.civilians !== undefined && (!Array.isArray(s.civilians) || s.civilians.length > 16)) fail();
  for (const c of s.civilians ?? []) if (!named(c) || !cell(c.spawn) || !facing(c.facing) || !Array.isArray(c.routine) || c.routine.length > 100 || !c.routine.every((stop: {cell: number}) => stop && cell(stop.cell))) fail();
  for (const f of s.fixtures) {
    if (!named(f) || !cell(f.cell) || !['door','light','case','switch','furniture'].includes(f.kind)) fail();
    if (f.kind === 'switch' && (!Array.isArray(f.lightIds) || !f.lightIds.every(id => typeof id === 'string'))) fail();
    if (f.kind === 'light' && (!Number.isFinite(f.radius) || f.radius < 1 || f.radius > 15)) fail();
    if (f.kind === 'furniture' && !['chair','counter','desk','cabinet','car'].includes(f.style)) fail();
  }
  if (s.searchAreas !== undefined && (!Array.isArray(s.searchAreas) || s.searchAreas.length > 32 || !s.searchAreas.every(area => area && typeof area.name === 'string' && Array.isArray(area.cells) && area.cells.every(cell) && (area.entrances === undefined || Array.isArray(area.entrances) && area.entrances.every(cell)) && (area.viewpoints === undefined || Array.isArray(area.viewpoints) && area.viewpoints.every(cell))))) fail();
  if (s.floorAreas !== undefined && (!Array.isArray(s.floorAreas) || s.floorAreas.length > 768 || !s.floorAreas.every(area => area && typeof area.id === 'string' && [area.x,area.y,area.width,area.height].every(Number.isInteger)))) fail();
  if (s.floorBaseRows !== undefined && (!Array.isArray(s.floorBaseRows) || s.floorBaseRows.length !== s.rows.length || !s.floorBaseRows.every(row => typeof row === 'string' && row.length === s.rows[0].length))) fail();
  draftPreview(s);
  return structuredClone(value);
}

export function loadDraftBackup(storage: Storage): DraftBackup | null {
  const text = storage.getItem(DRAFT_STORAGE_KEY);
  return text === null ? null : parseDraftBackup(text);
}
export function saveDraftBackup(storage: Storage, draft: Scenario): DraftBackup {
  const backup = createDraftBackup(draft), text = JSON.stringify(backup);
  if (text.length > MAX_DRAFT_BYTES) throw new Error('Draft is too large for automatic saving.');
  storage.setItem(DRAFT_STORAGE_KEY, text);
  return backup;
}
