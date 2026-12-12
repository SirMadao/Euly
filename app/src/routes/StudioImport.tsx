// Import an Obsidian folder into a studio (design/screens/forge-studio-v2.md, "Import an Obsidian
// folder"). Files are read locally in the browser and never leave the PC. Folders only suggest a
// section; nothing is written until the reviewed batch is applied in one transaction.
import { useEffect, useMemo, useState } from 'react';
import {
  PAGE_TYPE_LABEL, PRACTICE_SECTION, STUDIO_KINDS, backlinks, derivedId, imageRefs, isImageName, lineDiff, planImport, prepareImport, spaceFor,
  type ImportPlan, type LinkChoice, type NoteDecision, type PageType, type Prepared, type Section, type SourceFile, type Space
} from '@euly/shared';
import { applyImport, editedSinceImport, getMedia, undoImport, type Page, type Studio, type StudioSection } from '../db/repo';
import { Alert, Button, Field, Panel, inputClass } from '../ui/kit';
import { Markdown, type MdContext } from '../ui/Markdown';
import { studioHref } from './Studio';
import { attachImage } from '../files/media';

type Step = 'choose' | 'map' | 'links' | 'review' | 'done';
const MAX_BYTES = 2_000_000;
const dirOf = (p: string) => p.split('/').slice(0, -1).join('/') || '(top level)';

export function StudioImport({ studio, pages, sections }: { studio: Studio; pages: Page[]; sections: StudioSection[] }) {
  const [step, setStep] = useState<Step>('choose');
  const [vocab, setVocab] = useState(studio.template);
  const [files, setFiles] = useState<SourceFile[] | null>(null);
  // Image files in the chosen folder, by file name (Obsidian embeds by name). Kept in memory only.
  const [images, setImages] = useState<Map<string, File>>(new Map());
  const [imgNote, setImgNote] = useState<string | null>(null);
  const [decisions, setDecisions] = useState<Record<string, NoteDecision>>({});
  const [links, setLinks] = useState<LinkChoice>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ batch: string; created: number; replaced: number; unresolved: Array<{ id: string; title: string }> } | null>(null);
  const [undoNote, setUndoNote] = useState<string | null>(null);
  // Pages the import would replace that Dan edited in Euly since they were imported: replace or keep both.
  const [edited, setEdited] = useState<Set<string>>(new Set());
  const [overwrite, setOverwrite] = useState<Set<string>>(new Set());

  const space: Space = useMemo(() => {
    const v = spaceFor(vocab);
    const have = sections.map((s): Section => ({ key: s.key, name: s.name, type: s.type }));
    return { sections: [...have, ...v.sections.filter((x) => !have.some((h) => h.key === x.key))], pages: [], rules: v.rules };
  }, [vocab, sections]);
  const existing = useMemo(() => pages.filter((p) => p.section !== PRACTICE_SECTION.key).map((p) => ({ ...p, template: p.template })), [pages]);
  const plan: ImportPlan | null = useMemo(() => (files ? planImport(files, space, existing) : null), [files, space, existing]);
  const prepared = useMemo(() => (plan ? prepareImport(plan, decisions, links, existing) : null), [plan, decisions, links, existing]);
  useEffect(() => {
    if (!prepared?.replace.length) { setEdited(new Set()); return; }
    let live = true;
    void editedSinceImport(prepared.replace.map((r) => pages.find((p) => p.id === r.id)).filter((x): x is Page => !!x)).then((e) => { if (live) setEdited(e); });
    return () => { live = false; };
  }, [prepared, pages]);
  const final = useMemo(() => (prepared ? keepBoth(prepared, pages, edited, overwrite) : null), [prepared, pages, edited, overwrite]);
  const set = (path: string, d: NoteDecision) => setDecisions((all) => ({ ...all, [path]: { ...all[path], ...d } }));
  const cancel = () => { location.hash = studioHref(studio.id); };

  async function choose(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true); setErr(null);
    try {
      const out: SourceFile[] = [];
      const unreadable: string[] = [];
      const imgs = new Map<string, File>();
      for (const f of Array.from(list)) {
        if (isImageName(f.name) && !/(^|\/)\.(obsidian|trash|git)\//.test(f.webkitRelativePath)) imgs.set(f.name.toLowerCase(), f);
        const rel = (f.webkitRelativePath || f.name).split('/').slice(1).join('/') || f.name;
        let text = '';
        if (/\.md$/i.test(f.name) && f.size <= MAX_BYTES) { try { text = await f.text(); } catch { unreadable.push(rel); continue; } }
        out.push({ path: rel, text });
      }
      setFiles(out); setImages(imgs); setImgNote(null); setDecisions({}); setLinks({}); setStep('map');
      if (unreadable.length) setErr(`Couldn't read ${unreadable.join(', ')}. Those notes are left out; choose the folder again to retry.`);
    } catch (e) { setErr(`Couldn't read the folder: ${(e as Error).message}. Choose it again.`); }
    finally { setBusy(false); }
  }

  // Images the selected notes embed: found in the folder, or not.
  const wanted = useMemo(() => {
    const names = new Set<string>();
    for (const f of files ?? []) for (const n of imageRefs(f.text)) names.add(n.toLowerCase());
    return { found: [...names].filter((n) => images.has(n)), missing: [...names].filter((n) => !images.has(n)) };
  }, [files, images]);
  async function importImages(): Promise<string> {
    let added = 0, kept = 0;
    const failed: string[] = [];
    for (const n of wanted.found) {
      const f = images.get(n)!;
      const before = await getMedia(f.name);
      const r = await attachImage(f, { name: f.name, keepExisting: true }).catch((e: Error) => ({ ok: false as const, reason: e.message }));
      if (!r.ok) failed.push(r.reason); else if (before) kept++; else added++;
    }
    const parts = [`${added} image${added === 1 ? '' : 's'} added`];
    if (kept) parts.push(`${kept} already in Euly`);
    if (wanted.missing.length) parts.push(`${wanted.missing.length} not found in the folder`);
    return `${parts.join(', ')}.${failed.length ? ` ${failed.join(' ')}` : ''}`;
  }

  async function commit() {
    if (!final || !plan) return;
    const prepared = final;
    setBusy(true); setErr(null);
    try {
      const used = new Set([...prepared.create.map((c) => c.section), ...prepared.replace.map((r) => r.section)]);
      const newSections = space.sections.filter((s) => used.has(s.key) && !sections.some((h) => h.key === s.key));
      const r = await applyImport(studio, prepared, newSections, pages);
      if (!r.ok) { setErr(`Nothing was imported: ${r.changed.join(', ')} changed since this review. Go Back and Next again to review the latest version.`); return; }
      const batch = r.batch;
      const unresolvedPaths = new Set(prepared.unresolved.filter((u) => u.reason !== 'unsupported').map((u) => u.path));
      const unresolved = [
        ...prepared.create.filter((c) => unresolvedPaths.has(c.path)).map((c) => ({ id: derivedId('forge-import', studio.id, c.path, c.hash), title: c.title })),
        ...prepared.replace.filter((r) => unresolvedPaths.has(r.path)).map((r) => ({ id: r.id, title: r.title }))
      ];
      if (wanted.found.length) setImgNote(await importImages());
      setDone({ batch, created: prepared.create.length, replaced: prepared.replace.length, unresolved });
      setStep('done');
    } catch (e) { setErr(`The import wasn't saved: ${(e as Error).message}. Your mapping is kept; try again.`); }
    finally { setBusy(false); }
  }

  const header = (
    <div className="flex flex-col gap-[var(--space-xs)]">
      <h2 className="m-0">Import Markdown into {studio.name}</h2>
      <ol aria-label="Steps" className="m-0 p-0 list-none flex flex-wrap gap-[var(--space-md)] text-[length:var(--size-caption)]">
        {(['choose', 'map', 'links', 'review'] as const).map((s, i) => <li key={s} aria-current={step === s ? 'step' : undefined} className={step === s ? 'text-text font-[number:var(--weight-medium)]' : 'text-text-muted'}>{i + 1}. {{ choose: 'Choose and inspect', map: 'Map notes', links: 'Resolve links', review: 'Review and apply' }[s]}</li>)}
      </ol>
    </div>
  );

  if (step === 'done' && done) {
    return (
      <div className="flex flex-col gap-[var(--space-lg)]">
        {header}
        <Alert tone="success">Imported: {done.created} new page{done.created === 1 ? '' : 's'}{done.replaced ? `, ${done.replaced} updated` : ''}. Your source files were not changed.</Alert>
        {imgNote && <Alert tone="success">Images: {imgNote}</Alert>}
        {err && <Alert>{err}</Alert>}
        {done.unresolved.length > 0 && (
          <Panel title="Pages with links that have no page yet">
            <ul className="m-0 pl-[var(--space-lg)]">{done.unresolved.map((u) => <li key={u.id}><a href={studioHref(studio.id, `page:${u.id}`)}>{u.title}</a></li>)}</ul>
          </Panel>
        )}
        <div className="flex flex-wrap gap-[var(--space-sm)]">
          <a className="btn-link" href={studioHref(studio.id)}>Studio home</a>
          <Button onClick={() => { setDone(null); setFiles(null); setStep('choose'); }}>Import again</Button>
          <Button onClick={async () => {
            try {
              const u = await undoImport(done.batch);
              setUndoNote(u.kept.length ? `Undone, except pages you edited after the import, which are kept as they are: ${u.kept.join(', ')}.` : 'Import undone.');
              setDone(null); setStep('choose'); setFiles(null);
            } catch (e) { setErr((e as Error).message); }
          }}>Undo this import</Button>
        </div>
      </div>
    );
  }

  if (step === 'choose' || !plan || !prepared) {
    return (
      <div className="flex flex-col gap-[var(--space-lg)]">
        {header}
        {undoNote && <Alert tone="success">{undoNote}</Alert>}
        <Panel title="Choose a folder" description="Choose your Obsidian vault or one folder of it. Notes are read on this PC only; source files are never changed. Folders aren't kept: each note gets a section in this studio.">
          <Field label="Suggest sections using">
            <select className={inputClass} value={vocab} onChange={(e) => setVocab(e.target.value)}>
              {STUDIO_KINDS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
          <label className="btn-link self-start cursor-pointer">
            {busy ? 'Reading…' : 'Choose folder'}
            <input type="file" multiple className="sr-only" {...{ webkitdirectory: '' }} onChange={(e) => void choose(e.target.files)} />
          </label>
          {err && <Alert>{err}</Alert>}
        </Panel>
        <Button className="self-start" onClick={cancel}>Cancel</Button>
      </div>
    );
  }

  const folders = [...new Set(plan.notes.map((n) => dirOf(n.path)))];
  const writable = space.sections.filter((s) => s.key !== PRACTICE_SECTION.key);
  const counts = { new: plan.notes.filter((n) => n.status === 'new').length, unchanged: plan.notes.filter((n) => n.status === 'unchanged').length, changed: plan.notes.filter((n) => n.status === 'changed').length, overlap: plan.notes.filter((n) => n.status === 'overlap').length };

  if (step === 'map') {
    return (
      <div className="flex flex-col gap-[var(--space-lg)]">
        {header}
        {err && <Alert tone="warning">{err}</Alert>}
        <Panel title="What was found">
          <p className="m-0">{plan.notes.length} Markdown note{plan.notes.length === 1 ? '' : 's'}: {counts.new} new, {counts.overlap} matching template pages, {counts.changed} changed since the last import, {counts.unchanged} unchanged (will be skipped).</p>
          {(wanted.found.length > 0 || wanted.missing.length > 0) && (
            <div className="flex flex-col gap-[var(--space-xs)]">
              <p className="m-0">These notes show {wanted.found.length + wanted.missing.length} image{wanted.found.length + wanted.missing.length === 1 ? '' : 's'}: {wanted.found.length} found in the folder{wanted.missing.length ? `, ${wanted.missing.length} not found (choose the whole vault to include its attachments folder)` : ''}. Found images are added when you apply the import, kept on this PC inside Euly's data and included in backups.</p>
              {wanted.found.length > 0 && <Button className="self-start" disabled={busy} onClick={async () => { setBusy(true); try { setImgNote(await importImages()); } finally { setBusy(false); } }}>Add images now (for notes already imported)</Button>}
              {imgNote && <p role="status" className="m-0">{imgNote}</p>}
            </div>
          )}
          {plan.attachments.length > 0 && <details><summary className="cursor-pointer min-h-[var(--layout-target)] flex items-center">{plan.attachments.length} other file{plan.attachments.length === 1 ? '' : 's'} not imported as pages (images, PDFs and so on)</summary><ul className="m-0 pl-[var(--space-lg)]">{plan.attachments.map((a) => <li key={a}>{a}</li>)}</ul></details>}
          {plan.skipped.length > 0 && <p className="m-0 text-text-muted">Skipped {plan.skipped.length} Obsidian settings file{plan.skipped.length === 1 ? '' : 's'}.</p>}
        </Panel>
        {counts.overlap > 0 && (
          <Panel title="Starter pages" description={`${counts.overlap} of your notes match pages the ${studio.name} template started with. Your notes can replace them; the starter prompts are then gone (Undo this import brings them back).`}>
            <Button className="self-start" onClick={() => {
              const claimed = new Set<string>();
              // A note from the same section as the starter page claims it first (Openings/London, not Game Log/London).
              const home = (n: (typeof plan.notes)[number]) => (pages.find((p) => p.id === n.existingId)?.section === n.section ? 0 : 1);
              for (const n of plan.notes.filter((x) => x.status === 'overlap').sort((a, b) => home(a) - home(b))) {
                if (claimed.has(n.existingId!)) set(n.path, { overlap: 'both', title: decisions[n.path]?.title ?? `${n.title} (imported)` });
                else { claimed.add(n.existingId!); set(n.path, { overlap: 'replace' }); }
              }
            }}>Use my notes for every matching starter page</Button>
          </Panel>
        )}
        <BulkMap folders={folders} sections={writable} onApply={(folder, section) => plan.notes.filter((n) => dirOf(n.path) === folder).forEach((n) => set(n.path, { section, type: writable.find((s) => s.key === section)?.type }))} />
        <Panel title="Notes">
          <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-lg)]">
            {plan.notes.map((n) => {
              const d = decisions[n.path] ?? {};
              const current = n.existingId ? pages.find((p) => p.id === n.existingId) : null;
              const label = n.status === 'unchanged' ? 'Unchanged, skipped' : n.status === 'changed' ? 'Changed since last import' : n.status === 'overlap' ? 'Matches a template page' : 'New';
              return (
                <li key={n.path} className="flex flex-col gap-[var(--space-sm)] border-b border-border pb-[var(--space-md)]">
                  <p className="m-0 text-text-muted text-[length:var(--size-caption)]">{n.path} · {label}{!n.suggested && n.status === 'new' ? ' · no suggested section' : ''}</p>
                  {n.status === 'unchanged' ? <p className="m-0">{current?.title}</p> : (
                    <>
                      <div className="grid gap-[var(--space-sm)] md:grid-cols-3">
                        <Field label="Title" error={n.duplicateOf.length && !d.skip ? `Another note is also called “${n.title}” (${n.duplicateOf.join(', ')}). Give one a different title.` : null}>
                          <input className={inputClass} value={d.title ?? n.title} disabled={d.skip} onChange={(e) => set(n.path, { title: e.target.value })} />
                        </Field>
                        <Field label="Section">
                          <select className={inputClass} value={d.section ?? n.section} disabled={d.skip} onChange={(e) => set(n.path, { section: e.target.value, type: writable.find((s) => s.key === e.target.value)?.type })}>
                            {writable.map((s) => <option key={s.key} value={s.key}>{s.name}{sections.some((h) => h.key === s.key) ? '' : ' (new section)'}</option>)}
                          </select>
                        </Field>
                        <Field label="Page type">
                          <select className={inputClass} value={d.type ?? n.type} disabled={d.skip} onChange={(e) => set(n.path, { type: e.target.value as PageType })}>
                            {(Object.keys(PAGE_TYPE_LABEL) as PageType[]).filter((t) => t !== 'daily').map((t) => <option key={t} value={t}>{PAGE_TYPE_LABEL[t]}</option>)}
                          </select>
                        </Field>
                      </div>
                      <label className="flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)]"><input type="checkbox" checked={!!d.skip} onChange={(e) => set(n.path, { skip: e.target.checked })} />Skip this note</label>
                      {n.status === 'overlap' && !d.skip && (
                        <fieldset className="border-0 p-0 m-0 flex flex-col">
                          <legend>Your Studio already has a template page called “{current?.title}”.</legend>
                          {([['replace', 'Replace the template page with this note'], ['existing', 'Keep the template page; links go to it'], ['both', 'Keep both (rename this note above)']] as const).map(([v, t]) => (
                            <label key={v} className="flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)]"><input type="radio" name={`ov-${n.path}`} checked={d.overlap === v} onChange={() => set(n.path, { overlap: v, title: v === 'both' && !d.title ? `${n.title} (imported)` : d.title })} />{t}</label>
                          ))}
                        </fieldset>
                      )}
                      {n.status === 'changed' && !d.skip && current && (
                        <details>
                          <summary className="cursor-pointer min-h-[var(--layout-target)] flex items-center">Show the difference with the page in your studio</summary>
                          <pre className="m-0 whitespace-pre-wrap text-[length:var(--size-caption)]">{lineDiff(current.body, n.body).map((l, i) => <span key={i} style={{ color: l.op === '+' ? 'var(--success)' : l.op === '-' ? 'var(--danger)' : undefined }}>{l.op === ' ' ? '  ' : `${l.op === '+' ? 'Added' : 'Removed'}: `}{l.text}{'\n'}</span>)}</pre>
                          <fieldset className="border-0 p-0 m-0 flex flex-col">
                            <legend className="sr-only">Changed note</legend>
                            <label className="flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)]"><input type="radio" name={`ch-${n.path}`} checked={(d.changed ?? 'skip') === 'skip'} onChange={() => set(n.path, { changed: 'skip' })} />Keep the studio page as it is</label>
                            <label className="flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)]"><input type="radio" name={`ch-${n.path}`} checked={d.changed === 'update'} onChange={() => set(n.path, { changed: 'update' })} />Replace it with the new source text</label>
                          </fieldset>
                        </details>
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>
        <div className="flex flex-wrap gap-[var(--space-sm)]">
          <Button variant="primary" onClick={() => setStep('links')}>Next: resolve links</Button>
          <Button onClick={() => setStep('choose')}>Choose another folder</Button>
          <Button onClick={cancel}>Cancel</Button>
        </div>
      </div>
    );
  }

  const titles = [...new Set([...prepared.create.map((c) => c.title), ...prepared.replace.map((r) => r.title), ...existing.map((p) => p.title)])].sort();
  const choosable = prepared.unresolved.filter((u) => u.reason !== 'unsupported');
  const unsupported = prepared.unresolved.filter((u) => u.reason === 'unsupported');

  if (step === 'links') {
    return (
      <div className="flex flex-col gap-[var(--space-lg)]">
        {header}
        <Panel title="Links" description={`${prepared.resolved} link${prepared.resolved === 1 ? '' : 's'} resolved across the selection. Display wording and heading targets are kept.`}>
          {choosable.length === 0 ? <p className="m-0">Every page link resolved.</p> : (
            <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-md)]">
              {choosable.map((u, i) => {
                const k = `${u.path}>${u.raw}`;
                return (
                  <li key={`${k}-${i}`}>
                    <Field label={`${u.raw} in ${u.path}${u.reason === 'ambiguous' ? ' (more than one match)' : ' (no matching note)'}`}>
                      <select className={inputClass} value={links[k] ?? ''} onChange={(e) => setLinks((l) => ({ ...l, [k]: e.target.value || null }))}>
                        <option value="">Keep as a link with no page</option>
                        {(u.options.length ? u.options : titles).map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </Field>
                  </li>
                );
              })}
            </ul>
          )}
          {unsupported.length > 0 && <p className="m-0 text-text-muted">{unsupported.length} embed{unsupported.length === 1 ? '' : 's'} or block reference{unsupported.length === 1 ? '' : 's'} stay as written and readable (for example {unsupported[0]!.raw}); you can link them to Athena later.</p>}
        </Panel>
        <div className="flex flex-wrap gap-[var(--space-sm)]">
          <Button variant="primary" onClick={() => setStep('review')}>Next: review</Button>
          <Button onClick={() => setStep('map')}>Back</Button>
          <Button onClick={cancel}>Cancel</Button>
        </div>
      </div>
    );
  }

  const fin = final ?? prepared;
  const clashes = prepared.replace.filter((r) => edited.has(r.id));
  const sample = fin.create.find((c) => /\[\[/.test(c.body)) ?? fin.create[0] ?? null;
  const after = [...existing.filter((p) => !fin.replace.some((r) => r.id === p.id)), ...fin.create.map((c, i) => ({ id: `new-${i}`, title: c.title, aliases: c.aliases, section: c.section, type: c.type, body: c.body })), ...fin.replace.map((r) => ({ ...existing.find((p) => p.id === r.id)!, title: r.title, body: r.body }))];
  const sampleBack = sample ? backlinks(`new-${fin.create.indexOf(sample)}`, after) : [];
  const previewCtx: MdContext = { link: (l, k) => <span key={k} className="text-accent">{l.alias ?? l.target}</span>, embed: (l, k) => <span key={k} className="text-text-muted">{l.raw}</span> };
  const bySection = writable.map((s) => [s.name, fin.create.filter((c) => c.section === s.key).length] as const).filter(([, n]) => n > 0);

  return (
    <div className="flex flex-col gap-[var(--space-lg)]">
      {header}
      <Panel title="Review">
        <ul className="m-0 pl-[var(--space-lg)]">
          <li>{fin.create.length} new page{fin.create.length === 1 ? '' : 's'}{bySection.length ? `: ${bySection.map(([n, c]) => `${n} ${c}`).join(', ')}` : ''}</li>
          <li>{fin.replace.length} existing page{fin.replace.length === 1 ? '' : 's'} updated</li>
          <li>{fin.resolved} link{fin.resolved === 1 ? '' : 's'} resolved; {choosable.length} left with no page; {unsupported.length} embed{unsupported.length === 1 ? '' : 's'} kept as written</li>
          <li>{fin.unchanged} unchanged and {fin.skipped} skipped note{fin.skipped === 1 ? '' : 's'}</li>
        </ul>
        <p className="m-0 text-text-muted">Checklists and ticks are imported as text; they don't count as evidence for any skill.</p>
        {fin.problems.length > 0 && <Alert>{fin.problems.map((p) => <span key={p} className="block">{p}</span>)}</Alert>}
      </Panel>
      {clashes.length > 0 && (
        <Panel title="Edited in Euly since the last import" description="These pages have changes made in Euly that the new version of the note doesn't have. Keep both adds the note as a separate page; Replace overwrites your changes (Undo this import brings them back).">
          <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-md)]">
            {clashes.map((r) => {
              const current = pages.find((p) => p.id === r.id);
              const replace = overwrite.has(r.id);
              return (
                <li key={r.id} className="flex flex-col gap-[var(--space-xs)]">
                  <strong>{current?.title ?? r.title}</strong>
                  {current && (
                    <details>
                      <summary>Compare your page with the note</summary>
                      <pre className="m-0 whitespace-pre-wrap text-[length:var(--size-caption)]">{lineDiff(current.body, r.body).map((l, i) => <span key={i} style={{ color: l.op === '+' ? 'var(--success)' : l.op === '-' ? 'var(--danger)' : undefined }}>{l.op === ' ' ? '  ' : `${l.op === '+' ? 'Note adds' : 'Your page has'}: `}{l.text}{'\n'}</span>)}</pre>
                    </details>
                  )}
                  <fieldset className="m-0 p-0 border-0 flex flex-wrap gap-[var(--space-md)]">
                    <legend className="sr-only">What to do with {current?.title ?? r.title}</legend>
                    <label className="flex items-center gap-[var(--space-xs)]"><input type="radio" name={`clash-${r.id}`} checked={!replace} onChange={() => setOverwrite((o) => { const n = new Set(o); n.delete(r.id); return n; })} /> Keep both</label>
                    <label className="flex items-center gap-[var(--space-xs)]"><input type="radio" name={`clash-${r.id}`} checked={replace} onChange={() => setOverwrite((o) => new Set(o).add(r.id))} /> Replace my page</label>
                  </fieldset>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
      {sample && (
        <Panel title={`Preview: ${sample.title}`} description={`${PAGE_TYPE_LABEL[sample.type]} · linked from ${sampleBack.length} page${sampleBack.length === 1 ? '' : 's'} after import`}>
          <Markdown source={sample.body} ctx={previewCtx} />
        </Panel>
      )}
      {err && <Alert>{err}</Alert>}
      <div className="flex flex-wrap gap-[var(--space-sm)]">
        <Button variant="primary" disabled={busy || fin.problems.length > 0 || fin.create.length + fin.replace.length === 0} onClick={commit}>{busy ? 'Importing…' : 'Apply import'}</Button>
        <Button onClick={() => setStep('links')}>Back</Button>
        <Button onClick={cancel}>Cancel</Button>
      </div>
    </div>
  );
}

function BulkMap({ folders, sections, onApply }: { folders: string[]; sections: Section[]; onApply: (folder: string, section: string) => void }) {
  const [folder, setFolder] = useState(folders[0] ?? '');
  const [section, setSection] = useState(sections[0]?.key ?? '');
  const [done, setDone] = useState<string | null>(null);
  if (folders.length < 2) return null;
  return (
    <Panel title="Map a whole folder" description="Send every note from one source folder to a section. You can still change single notes below.">
      <div className="flex flex-wrap gap-[var(--space-md)] items-end">
        <Field label="Source folder"><select className={inputClass} value={folder} onChange={(e) => setFolder(e.target.value)}>{folders.map((f) => <option key={f} value={f}>{f}</option>)}</select></Field>
        <Field label="Section"><select className={inputClass} value={section} onChange={(e) => setSection(e.target.value)}>{sections.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}</select></Field>
        <Button onClick={() => { onApply(folder, section); setDone(`Notes from ${folder} go to ${sections.find((s) => s.key === section)?.name}.`); }}>Apply</Button>
      </div>
      {done && <p role="status" className="m-0">{done}</p>}
    </Panel>
  );
}

/**
 * Turn replacements of pages edited since their import into separate new pages ("Keep both"),
 * unless Dan chose Replace. The copy goes in the same section as the page, titled "… (imported)".
 */
function keepBoth(p: Prepared, pages: Page[], edited: Set<string>, overwrite: Set<string>): Prepared {
  const moved = p.replace.filter((r) => edited.has(r.id) && !overwrite.has(r.id));
  if (!moved.length) return p;
  const taken = new Set([...pages.map((x) => x.title.toLowerCase()), ...p.create.map((c) => c.title.toLowerCase())]);
  const create = moved.map((r) => {
    const page = pages.find((x) => x.id === r.id);
    let title = `${r.title} (imported)`;
    for (let i = 2; taken.has(title.toLowerCase()); i++) title = `${r.title} (imported ${i})`;
    taken.add(title.toLowerCase());
    return { path: r.path, title, section: page?.section ?? '', type: page?.type ?? ('note' as PageType), aliases: [], tags: r.tags, body: r.body, hash: r.hash };
  });
  return { ...p, replace: p.replace.filter((r) => !moved.includes(r)), create: [...p.create, ...create] };
}
