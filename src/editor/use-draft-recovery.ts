import { useEffect, useRef, useState } from 'react';
import type { Scenario } from '../scenarios/scenario.ts';
import { loadDraftBackup, saveDraftBackup } from './draft-backup.ts';

export function useDraftRecovery(draft: Scenario, onRestore: (draft: Scenario) => void) {
  const [recovery, setRecovery] = useState(() => {
    try { return { backup: loadDraftBackup(localStorage), error: '' }; }
    catch { return { backup: null, error: 'The saved draft could not be read. Automatic saving is paused to preserve it. Open a backup or choose to replace it.' }; }
  });
  const [enabled, setEnabled] = useState(!recovery.backup && !recovery.error);
  const [status, setStatus] = useState('Automatic draft saving is ready.');
  const latest = useRef(draft), saved = useRef<Scenario | undefined>(draft);
  const hasSaved = useRef(false);
  latest.current = draft;
  useEffect(() => {
    if (!enabled) return;
    if (saved.current === draft) {
      setStatus(hasSaved.current ? 'Draft saved in this browser.' : 'Automatic draft saving is ready.');
      return;
    }
    const save = () => {
      if (saved.current === latest.current) return;
      try { saveDraftBackup(localStorage, latest.current); saved.current = latest.current; hasSaved.current = true; setStatus('Draft saved in this browser.'); }
      catch { setStatus('Could not save automatically. Download a draft backup to keep your work.'); }
    };
    setStatus('Saving draft…');
    const timer = window.setTimeout(save, 500);
    const hidden = () => { if (document.visibilityState === 'hidden') save(); };
    window.addEventListener('pagehide', save); document.addEventListener('visibilitychange', hidden);
    return () => { clearTimeout(timer); window.removeEventListener('pagehide', save); document.removeEventListener('visibilitychange', hidden); };
  }, [draft, enabled]);
  return {
    recovery, status, enabled,
    restore: () => { saved.current=undefined; if (recovery.backup) onRestore(recovery.backup.draft); setRecovery({backup:null,error:''}); setEnabled(true); },
    useCurrent: () => { saved.current=undefined; setRecovery({backup:null,error:''}); setEnabled(true); },
  };
}
