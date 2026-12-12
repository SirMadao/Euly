import { captureTitle } from '@euly/shared';
import { createCortexNote, deleteCapture, listCaptures } from '../db/repo';
import { cortexHref } from './Cortex';
import { useLive } from '../ui/hooks';
import { Button, Panel } from '../ui/kit';

export function Inbox() {
  const captures = useLive(listCaptures);
  const list = captures.data ?? [];
  return (
    <Panel className="euly-view euly-night hud" title="Inbox" description="Quick captures. Make one a Cortex note, or work through them in Cortex.">
      {list.length === 0 && <p className="m-0 text-text-muted">Nothing captured yet.</p>}
      <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-md)]">
        {list.map((c) => (
          <li key={c.id} className="rounded-control bg-surface-raised p-[var(--space-md)] flex flex-col gap-[var(--space-sm)]">
            <p className="m-0 whitespace-pre-wrap">{c.text}</p>
            <div className="flex items-center gap-[var(--space-sm)] text-text-muted text-[length:var(--size-caption)]">
              <span className="flex-1">{new Date(c.createdAt).toLocaleString('en-GB')}</span>
              <Button variant="secondary" onClick={async () => {
                const t = captureTitle(c.text); let r = await createCortexNote(t, c.text, { fromCapture: c.id });
                for (let i = 1; !r.ok && /already uses/.test(r.reason) && i < 50; i++) r = await createCortexNote(`${t} ${i}`, c.text, { fromCapture: c.id });
                if (r.ok) location.hash = cortexHref(r.id);
              }} aria-label={`Make a Cortex note from: ${c.text.slice(0, 40)}`}>Make note</Button>
              <Button variant="secondary" onClick={() => deleteCapture(c.id)} aria-label={`Delete note: ${c.text.slice(0, 40)}`}>Delete</Button>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
