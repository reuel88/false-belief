import type { Scenario } from '../scenarios/scenario.ts';
import { createDraftBackup, parseDraftBackup } from './draft-backup.ts';

export const DRAFT_LIBRARY_KEY = 'false-belief-draft-library-v1';
export const MAX_SAVED_DRAFTS = 20;
const MAX_LIBRARY_LENGTH = 4_000_000;
export type SavedDraft = { id: string; name: string; savedAt: string; backup: string };
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;
const validName = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0 && value.length <= 100;

/** Read metadata only; construct a simulation preview only when opening a draft. */
export function loadDraftLibrary(storage: Storage): SavedDraft[] {
  const raw = storage.getItem(DRAFT_LIBRARY_KEY);
  if (raw === null) return [];
  if (raw.length > MAX_LIBRARY_LENGTH) throw new Error('Saved draft library is too large.');
  const data = JSON.parse(raw);
  if (!data || data.version !== 1 || !Array.isArray(data.entries) || data.entries.length > MAX_SAVED_DRAFTS) throw new Error('Saved draft library is unreadable. Existing data has been preserved.');
  const ids = new Set<string>();
  for (const entry of data.entries) {
    if (!entry || !validName(entry.id) || ids.has(entry.id) || !validName(entry.name) || typeof entry.savedAt !== 'string' || !Number.isFinite(Date.parse(entry.savedAt)) || typeof entry.backup !== 'string') throw new Error('Saved draft library is unreadable. Existing data has been preserved.');
    ids.add(entry.id);
  }
  return data.entries;
}
function write(storage: Storage, entries: SavedDraft[]): SavedDraft[] {
  const text = JSON.stringify({ version: 1, entries });
  if (text.length > MAX_LIBRARY_LENGTH) throw new Error('Saved drafts are too large. Download backups and remove an older save first.');
  storage.setItem(DRAFT_LIBRARY_KEY, text);
  return entries;
}
function checkedName(name: string): string {
  const trimmed = name.trim();
  if (!validName(trimmed)) throw new Error('Use a save name with 1–100 characters.');
  return trimmed;
}
export function saveLibraryDraft(storage: Storage, draft: Scenario, name: string, replaceId?: string, id: string = crypto.randomUUID(), now = new Date()): SavedDraft[] {
  const entries = loadDraftLibrary(storage), label = checkedName(name);
  if (replaceId && !entries.some(entry => entry.id === replaceId)) throw new Error('That saved draft no longer exists. Save a new copy instead.');
  if (!replaceId && entries.length >= MAX_SAVED_DRAFTS) throw new Error(`Keep at most ${MAX_SAVED_DRAFTS} saved drafts. Download a backup before removing an older save.`);
  if (!replaceId && entries.some(entry => entry.id === id)) throw new Error('Save ID already exists. Try saving again.');
  if (entries.some(entry => entry.id !== replaceId && entry.name.toLocaleLowerCase() === label.toLocaleLowerCase())) throw new Error('A saved draft already uses that name. Choose another name or update that save.');
  const backup = createDraftBackup(draft, now), entry = { id: replaceId ?? id, name: label, savedAt: backup.savedAt, backup: JSON.stringify(backup) };
  return write(storage, replaceId ? entries.map(old => old.id === replaceId ? entry : old) : [...entries, entry]);
}
export function renameLibraryDraft(storage: Storage, id: string, name: string): SavedDraft[] {
  const entries = loadDraftLibrary(storage), label = checkedName(name);
  if (!entries.some(entry => entry.id === id)) throw new Error('That saved draft no longer exists.');
  if (entries.some(entry => entry.id !== id && entry.name.toLocaleLowerCase() === label.toLocaleLowerCase())) throw new Error('A saved draft already uses that name.');
  return write(storage, entries.map(entry => entry.id === id ? { ...entry, name: label } : entry));
}
export function deleteLibraryDraft(storage: Storage, id: string): SavedDraft[] {
  const entries = loadDraftLibrary(storage);
  return write(storage, entries.filter(entry => entry.id !== id));
}
export function openLibraryDraft(storage: Storage, id: string): Scenario {
  const entry = loadDraftLibrary(storage).find(entry => entry.id === id);
  if (!entry) throw new Error('That saved draft no longer exists.');
  return parseDraftBackup(entry.backup).draft;
}
