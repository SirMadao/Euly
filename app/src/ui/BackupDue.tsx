import { useEffect, useState } from 'react';
import { autoDue, autoState, backupToFolder, clearAutoState, onBackupChange } from '../files/backup';

/**
 * Shown when the weekly backup is due but Edge needs a click to allow the folder again (for
 * example after a restart). One click asks for permission and saves the backup.
 */
export function BackupDue() {
  const [due, setDue] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    const check = () => void autoDue().then((d) => setDue(d && autoState()?.ok === false));
    check();
    const id = setInterval(check, 600_000);
    const off = onBackupChange(check);
    return () => { clearInterval(id); off(); };
  }, []);
  if (!due && !msg) return null;
  if (msg) return <p role="status" className="m-0 text-text-muted">{msg}</p>;
  return (
    <button type="button" className="self-start rounded-control border border-warning text-warning bg-transparent px-[var(--space-md)] min-h-[var(--layout-target)] cursor-pointer"
      onClick={async () => {
        const r = await backupToFolder(true);
        if (r.ok) { clearAutoState(); setMsg(`Weekly backup saved: ${r.name}`); setTimeout(() => setMsg(null), 8000); }
        else setMsg(`${r.message} Open Settings to choose the folder again.`);
      }}>
      Your weekly backup is due. Back up now
    </button>
  );
}
