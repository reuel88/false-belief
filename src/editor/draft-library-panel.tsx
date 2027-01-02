import { useEffect, useState } from 'react';
import type { Scenario } from '../scenarios/scenario.ts';
import { deleteLibraryDraft, DRAFT_LIBRARY_KEY, loadDraftLibrary, MAX_SAVED_DRAFTS, openLibraryDraft, renameLibraryDraft, saveLibraryDraft, type SavedDraft } from './draft-library.ts';

export function DraftLibraryPanel({ draft, onOpen }: { draft: Scenario; onOpen: (draft: Scenario) => void }) {
  const [entries, setEntries] = useState<SavedDraft[]>([]), [error, setError] = useState('');
  const [name, setName] = useState(''), [selectedId, setSelectedId] = useState('');
  const [message, setMessage] = useState(''), [deleteId, setDeleteId] = useState('');
  const selected = entries.find(entry => entry.id === selectedId);
  useEffect(() => {
    const refresh = () => { try { setEntries(loadDraftLibrary(localStorage)); setError(''); } catch (e) { setError((e as Error).message); } };
    refresh();
    const changed = (e: StorageEvent) => { if (e.key === DRAFT_LIBRARY_KEY || e.key === null) refresh(); };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, []);
  function change(action: () => SavedDraft[], success: string) {
    try { const next = action(); setEntries(next); setError(''); setMessage(success); setDeleteId(''); return next; }
    catch(e) { setError(`Could not change saved drafts: ${(e as Error).message}`); setMessage(''); return undefined; }
  }
  const label = name.trim() || draft.name.trim() || 'Untitled house';
  return <details className="draft-library">
    <summary>Saved drafts · {entries.length}</summary>
    <p>Keep up to {MAX_SAVED_DRAFTS} named copies in this browser. These saves change only when you update them. Download draft backups for a portable copy.</p>
    <label>Save name<input value={name} maxLength={100} placeholder={draft.name || 'Untitled house'} onChange={e=>setName(e.target.value)}/></label>
    <button onClick={()=>{const next=change(()=>saveLibraryDraft(localStorage,draft,label),`Saved “${label}”.`);if(next)setSelectedId(next.at(-1)!.id);}}>Save new copy</button>
    {entries.length > 0 ? <>
      <label>Saved draft<select value={selected?.id ?? ''} onChange={e=>{setSelectedId(e.target.value);setDeleteId('');setName(entries.find(entry=>entry.id===e.target.value)?.name??'');setMessage('');}}>
        <option value="">Choose a saved draft…</option>{entries.map(entry=><option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </select></label>
      {selected&&<>
        <p>Saved {new Date(selected.savedAt).toLocaleString()}</p>
        <div className="lab-actions">
          <button onClick={()=>{try {onOpen(openLibraryDraft(localStorage,selected.id));setError('');setMessage(`Opened “${selected.name}”. Undo returns to your previous layout.`);setDeleteId('');}catch(e){setError(`Could not open draft: ${(e as Error).message}`);setMessage('');}}}>Open saved draft</button>
          <button onClick={()=>{const url=URL.createObjectURL(new Blob([selected.backup],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='false-belief-saved-draft.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}}>Download selected save</button>
          <button onClick={()=>change(()=>saveLibraryDraft(localStorage,draft,selected.name,selected.id),`Updated “${selected.name}” with the current layout.`)}>Update selected save</button>
          <button disabled={!name.trim()} onClick={()=>change(()=>renameLibraryDraft(localStorage,selected.id,name),`Renamed save to “${name.trim()}”.`)}>Rename save</button>
          <button onClick={()=>setDeleteId(selected.id)}>Delete save</button>
        </div>
        {deleteId===selected.id&&<div className="draft-delete-confirm"><p>Delete “{selected.name}” from this browser? Your current layout stays open. Download a backup first if you need this save.</p><button onClick={()=>{if(change(()=>deleteLibraryDraft(localStorage,selected.id),`Deleted “${selected.name}”.`))setSelectedId('');}}>Confirm delete save</button><button onClick={()=>setDeleteId('')}>Keep save</button></div>}
      </>}
    </> : <p>No named drafts yet. Save a copy before trying a different layout.</p>}
    {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
  </details>;
}
