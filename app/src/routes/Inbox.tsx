import { deleteCapture, listCaptures } from '../db/repo';
import { useLive } from '../ui/hooks';
import { Button, Panel } from '../ui/kit';

export function Inbox() {
  const captures = useLive(listCaptures);
  const list = captures.data ?? [];
  return (
    <Panel title="Inbox" description="Quick captures. Sending them to Athena, Forge or Academy comes later.">
      {list.length === 0 && <p className="m-0 text-text-muted">Nothing captured yet.</p>}
      <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-md)]">
        {list.map((c) => (
          <li key={c.id} className="rounded-control bg-surface-raised p-[var(--space-md)] flex flex-col gap-[var(--space-sm)]">
            <p className="m-0 whitespace-pre-wrap">{c.text}</p>
            <div className="flex items-center gap-[var(--space-sm)] text-text-muted text-[length:var(--size-caption)]">
              <span className="flex-1">{new Date(c.createdAt).toLocaleString('en-GB')}</span>
              <Button variant="secondary" disabled title="Arrives with Athena, Forge and Academy">Send to…</Button>
              <Button variant="secondary" onClick={() => deleteCapture(c.id)} aria-label={`Delete note: ${c.text.slice(0, 40)}`}>Delete</Button>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
