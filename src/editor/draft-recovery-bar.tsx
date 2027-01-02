import {DraftLibraryPanel} from './draft-library-panel.tsx';
import { useState } from 'react';
import type { Scenario } from '../scenarios/scenario.ts';
import { createDraftBackup, MAX_DRAFT_BYTES, parseDraftBackup } from './draft-backup.ts';
import { useDraftRecovery } from './use-draft-recovery.ts';

export function DraftRecoveryBar({draft,onRestore}:{draft:Scenario;onRestore:(draft:Scenario)=>void}) {
  const {recovery,status,enabled,restore,useCurrent} = useDraftRecovery(draft,onRestore);
  const [error,setError] = useState('');
  function download() {
    const url=URL.createObjectURL(new Blob([JSON.stringify(createDraftBackup(draft),null,2)],{type:'application/json'}));
    const link=document.createElement('a'); link.href=url; link.download='false-belief-draft.json'; link.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="draft-recovery-bar" aria-label="Draft saving">
    {recovery.backup ? <><strong>Saved draft: {recovery.backup.draft.name || 'Untitled'}</strong><span>{new Date(recovery.backup.savedAt).toLocaleString()}</span><button onClick={restore}>Restore saved draft</button><button onClick={useCurrent}>Use current draft instead</button><p>Automatic saving is paused until you choose. Restoring is undoable.</p></> : recovery.error ? <><p role="alert">{recovery.error}</p><button onClick={useCurrent}>Replace saved draft with current</button></> : <span role="status">{status}</span>}
    <button onClick={download}>Download draft backup</button>
    <label className="file-control">Open draft backup<input type="file" accept=".json,application/json" onChange={async e=>{
      const file=e.target.files?.[0]; e.target.value=''; if(!file)return;
      try { if(file.size>MAX_DRAFT_BYTES)throw new Error('Choose a draft backup smaller than 2 MB.');const backup=parseDraftBackup(await file.text());onRestore(backup.draft);useCurrent();setError(''); }
      catch(err) {setError(`Could not open draft: ${(err as Error).message}`);}
    }}/></label>
    <small>Draft backups include unfinished layouts. Play/export still require a valid level. Undo history and recorded takes are session-only.{!enabled&&' Your existing saved draft has not been replaced.'}</small>
    {error&&<p role="alert">{error}</p>}
    <DraftLibraryPanel draft={draft} onOpen={next=>{onRestore(next);useCurrent();setError('');}}/>
  </section>;
}
