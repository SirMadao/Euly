import './attribute-table.css';
import './attribute-guide.css';
import { dialMarks } from '../ui/DialMarks';
// Ascension (design/screens/ascension.md): attribute ranks from mapped, eligible learning records.
// Units are derived here and never written to Odyssey's XP ledger.
import { ChartNoAxesColumn, GitBranch, Settings2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FAMILIES, FAMILY_LABEL, RULES, RULE_VERSION, SUBJECT_TABS, attribute, dateLabel, mappingFor, rankOf, rankThreshold, sharesProblem, suggestedMappings,
  totals, unitsText, weekStart, type Attributed, type Attribute, type Family, type Mapping, type SourceEvent
} from '@euly/shared';
import { ascensionSources, gameOn, listActivities, listAttributes, listMappings, listStudios, saveAttribute, saveMappings, setAttributeRetired } from '../db/repo';
import { useLive, useNow } from '../ui/hooks';
import { Alert, Button, Field, Panel, inputClass } from '../ui/kit';
import { GameOff } from './Odyssey';
import { Table } from './Observatory';

const DAY = 86_400_000;
type Source = { family: Family; scope: string | null; name: string };

export function Ascension() {
  const on = useLive(gameOn);
  const now = useNow(60000);
  const attrs = useLive(listAttributes);
  const maps = useLive(listMappings);
  const src = useLive(() => ascensionSources(Date.now()), [Math.floor(now / 60000)]);
  const acts = useLive(() => listActivities(true));
  const studios = useLive(listStudios);
  const [view, setView] = useState<'profile' | 'mappings' | 'attributes'>(() => (location.hash.includes('mappings') ? 'mappings' : 'profile'));
  const [autoSuggest, setAutoSuggest] = useState(false);
  const [confirmed, setConfirmed] = useState<{ at: number; t: ReturnType<typeof attribute> } | null>(null);
  const result = useMemo(() => (src.data && maps.data ? attribute(src.data.events, maps.data, src.data.off) : null), [src.data, maps.data]);
  // Keep the last confirmed profile while sources reload, with its time (design: Loading).
  if (result && confirmed?.t !== result) setConfirmed({ at: Date.now(), t: result });

  if (on.data === false) return <GameOff />;
  if (!attrs.data || !maps.data || !acts.data || !studios.data || (!result && !confirmed)) return <p className="text-text-muted">{src.error ? `Couldn't read your records: ${src.error}` : 'Loading…'}</p>;
  const shown = result ?? confirmed!.t;

  const sources: Source[] = [
    ...FAMILIES.map((f) => ({ family: f, scope: null, name: `All ${FAMILY_LABEL[f].toLowerCase()} (default)` })),
    ...acts.data.map((a) => ({ family: 'sanctuary' as const, scope: a.id, name: `${a.name}${a.archived ? ' (archived)' : ''}` })),
    ...SUBJECT_TABS.map((s) => ({ family: 'academy' as const, scope: s.key, name: s.title })),
    ...studios.data.map((s) => ({ family: 'forge' as const, scope: s.id, name: s.name }))
  ];

  return (
    <div className="euly-view euly-night hud ascension-view flex flex-col gap-[var(--space-xl)]">
      <div className="flex flex-wrap items-center justify-between gap-[var(--space-md)]">
        <a href="#/odyssey" className="btn-link self-start gap-2"><span aria-hidden="true">←</span>Back to Odyssey</a>
        <div role="group" aria-label="Ascension view" className="flex flex-wrap gap-[var(--space-xs)]">
          {([['profile', 'Attributes'], ['mappings', 'Mappings'], ['attributes', 'Manage attributes']] as const).map(([k, t]) => (
            <Button key={k} aria-pressed={view === k} variant={view === k ? 'primary' : 'secondary'} onClick={() => setView(k)}>{t}</Button>
          ))}
        </div>
      </div>
      {src.data?.running && <p className="m-0"><a href="#/sanctuary">A session is running or awaiting review · Pending settlement</a></p>}
      {view === 'profile' && <Profile attrs={attrs.data} shown={shown} now={now} asOf={confirmed?.at ?? now} unmapped={shown.unmapped} onMap={() => { setAutoSuggest(true); setView('mappings'); }} names={src.data?.names ?? new Map()} />}
      {view === 'mappings' && <Mappings autoSuggest={autoSuggest} attrs={attrs.data} mappings={maps.data} sources={sources} now={now} acts={acts.data} studios={studios.data} />}
      {view === 'attributes' && <ManageAttributes attrs={attrs.data} />}
    </div>
  );
}

// ---------------- profile ----------------

function Profile({ attrs, shown, now, asOf, unmapped, onMap, names }: { attrs: Attribute[]; shown: ReturnType<typeof attribute>; now: number; asOf: number; unmapped: SourceEvent[]; onMap: () => void; names: Map<string, string> }) {
  const [radar, setRadar] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const life = totals(shown.attributed);
  const wk = weekStart(now);
  const week = totals(shown.attributed, wk, now + 1);
  const visible = attrs.filter((a) => !a.retired || (life.get(a.id) ?? 0) > 0);
  const history = useRef<HTMLHeadingElement>(null);
  const anyMapped = shown.attributed.length > 0;
  return (
    <div className="ascension-profile grid gap-[var(--space-xl)] xl:grid-cols-2">
      <Panel icon={<ChartNoAxesColumn aria-hidden className="icon text-accent" />} className="attribute-ranks euly-lead xl:col-span-full min-w-0 tabular-nums" title="Attributes" description={`An attribute rank summarises mapped activity. It measures neither intelligence nor personal worth. Units as of ${new Date(asOf).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}.`}>
        <div role="group" aria-label="Attributes view" className="flex self-start rounded-control bg-canvas p-[var(--space-xs)] gap-[var(--space-xs)]">
          <Button aria-pressed={!radar} variant={radar ? 'secondary' : 'primary'} onClick={() => setRadar(false)}>Table</Button>
          <Button aria-pressed={radar} variant={radar ? 'primary' : 'secondary'} onClick={() => setRadar(true)}>Radar</Button>
        </div>
        {!anyMapped && <p className="euly-tile m-0 text-text-muted rounded-control bg-surface-raised p-[var(--space-md)]">No mapped records yet. Every attribute starts at rank 1 with 0 units. <Button variant="link" onClick={onMap}>Preview mappings</Button></p>}
        {radar ? <Radar attrs={visible} life={life} /> : (
          <Table caption="Attribute ranks" head={['Attribute', 'Rank', 'Growth to next', 'Lifetime units', 'This week', 'Evidence']} rows={visible.map((a) => {
            const u = life.get(a.id) ?? 0; const r = rankOf(u);
            return [
              `${a.name}${a.retired ? ' (retired)' : ''}`, String(r.rank), `${unitsText(r.into)} of ${r.need} units towards rank ${r.rank + 1}`, unitsText(u), `+${unitsText(week.get(a.id) ?? 0)}`,
              <Button key="v" variant="link" aria-label={`View entries for ${a.name}`} onClick={() => { setSel(a.id); setTimeout(() => history.current?.focus()); }}>View entries</Button>
            ];
          })} />
        )}
        <p className="sr-only">Advancing from rank r takes 25 × r more units (rank thresholds 0, 25, 75, 150, 250 …). Attribute units are not XP: your Odyssey level comes only from the XP ledger.</p>
        {unmapped.length > 0 && <Unmapped list={unmapped} onMap={onMap} names={names} />}
      </Panel>
      <section className="attribute-guide hud-tile xl:col-span-full" aria-labelledby="attribute-guide-title">
        <h2 id="attribute-guide-title" className="hud-label m-0">Attribute guide</h2>
        <p className="text-text-muted">Use these ideas to plan your attributes. Only sources you connect in Mappings count towards ranks.</p>
        <dl>
          <div><dt>Strength</dt><dd>Gym and football · Athlete</dd></div>
          <div><dt>Agility / Dexterity</dt><dd>Sprints and piano technique</dd></div>
          <div><dt>Vitality / Endurance</dt><dd>Sleep, recovery and running · Rhythm, Pulse</dd></div>
          <div><dt>Intellect</dt><dd>Maths, Further Maths and Computer Science · Academy</dd></div>
          <div><dt>Wisdom</dt><dd>Reading, quotes and reflections · Athena, Bushido</dd></div>
          <div><dt>Charisma</dt><dd>Social time and speaking practice</dd></div>
          <div><dt>Discipline / Willpower</dt><dd>Streaks, routines completed and focus hours</dd></div>
          <div><dt>Creativity</dt><dd>Piano, writing and projects · Forge</dd></div>
          <div><dt>Focus</dt><dd>Session time · Sanctuary</dd></div>
          <div><dt>Strategy / Tactics</dt><dd>Chess</dd></div>
        </dl>
      </section>
      {sel && <History attr={attrs.find((a) => a.id === sel)!} rows={shown.attributed.filter((x) => (x.split[sel] ?? 0) > 0 || (x.mapping?.shares[sel] ?? 0) > 0)} attrs={attrs} now={now} heading={history} />}
    </div>
  );
}

function Unmapped({ list, onMap, names }: { list: SourceEvent[]; onMap: () => void; names: Map<string, string> }) {
  const groups = new Map<string, { family: Family; scope: string; n: number }>();
  for (const e of list) { const k = `${e.family}:${e.scope}`; const g = groups.get(k) ?? { family: e.family, scope: e.scope, n: 0 }; g.n++; groups.set(k, g); }
  return (
    <details open>
      <summary>Unmapped · {list.length} record{list.length === 1 ? '' : 's'} earn 0 units</summary>
      <ul className="m-0 pl-[var(--space-lg)]">{[...groups.values()].map((g) => <li key={`${g.family}:${g.scope}`}>{FAMILY_LABEL[g.family]} · {names.get(g.scope) ?? SUBJECT_TABS.find((s) => s.key === g.scope)?.title ?? g.scope} · {g.n}</li>)}</ul>
      <Button onClick={onMap}>Review suggested mappings</Button>
    </details>
  );
}

/** Ranks on labelled axes with one radial scale from 0 to the highest rank shown (at least 5). Up to eight axes. */
function Radar({ attrs, life }: { attrs: Attribute[]; life: Map<string, number> }) {
  const [picked, setPicked] = useState<string[]>(() => attrs.slice(0, 8).map((a) => a.id));
  const axes = attrs.filter((a) => picked.includes(a.id));
  const ranks = axes.map((a) => rankOf(life.get(a.id) ?? 0).rank);
  const scale = Math.max(5, ...ranks);
  const R = 110, C = 150;
  const pt = (i: number, v: number) => { const ang = (Math.PI * 2 * i) / Math.max(axes.length, 1) - Math.PI / 2; return [C + Math.cos(ang) * R * (v / scale), C + Math.sin(ang) * R * (v / scale)] as const; };
  return (
    <div className="radar-layout flex flex-col gap-[var(--space-sm)]">
      <fieldset className="border-0 p-0 m-0 flex flex-wrap gap-[var(--space-sm)]">
        <legend className="text-text-muted text-[length:var(--size-caption)]">Show on radar (up to 8)</legend>
        {attrs.map((a) => (
          <label key={a.id} className="flex items-center gap-[var(--space-xs)] min-h-[var(--layout-target)]">
            <input type="checkbox" checked={picked.includes(a.id)} disabled={!picked.includes(a.id) && picked.length >= 8} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, a.id] : p.filter((x) => x !== a.id)))} />{a.name}
          </label>
        ))}
      </fieldset>
      {axes.length < 3 ? <p className="m-0 text-text-muted">Choose at least three attributes for the radar, or use the table.</p> : (
        <div className="radar-scope">
          {dialMarks}
          <svg viewBox="-30 -10 360 320" role="img" aria-label={`Radar of ranks: ${axes.map((a, i) => `${a.name} rank ${ranks[i]}`).join(', ')}. Scale 0 to ${scale}.`} className="hud-radar max-w-[360px] w-full">
          {Array.from({ length: scale }, (_, k) => k + 1).map((ring) => <polygon key={ring} points={axes.map((_, i) => pt(i, ring).join(',')).join(' ')} fill="none" stroke="var(--border)" strokeWidth="1" />)}
          {axes.map((a, i) => { const [x, y] = pt(i, scale); const [lx, ly] = pt(i, scale * 1.18); return <g key={a.id}><line x1={C} y1={C} x2={x} y2={y} stroke="var(--border)" /><text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize="10" fill="var(--text)">{a.name}</text></g>; })}
          <polygon points={axes.map((_, i) => pt(i, ranks[i]!).join(',')).join(' ')} fill="none" stroke="var(--accent)" strokeWidth="2" />
          </svg>
        </div>
      )}
      <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Scale: rank 0 at the centre to rank {scale} at the edge. The area of the shape is not a score.</p>
    </div>
  );
}

function History({ attr, rows, attrs, now, heading }: { attr: Attribute; rows: Attributed[]; attrs: Attribute[]; now: number; heading: React.RefObject<HTMLHeadingElement | null> }) {
  const [period, setPeriod] = useState<'week' | '30' | 'all'>('all');
  const from = period === 'week' ? weekStart(now) : period === '30' ? now - 30 * DAY : -Infinity;
  const list = rows.filter((r) => r.at >= from).sort((a, b) => b.at - a.at);
  const name = (id: string) => attrs.find((a) => a.id === id)?.name ?? 'Retired attribute';
  return (
    <section aria-labelledby="asc-h" className="flex flex-col gap-[var(--space-md)]">
      <h2 id="asc-h" ref={heading} tabIndex={-1} className="m-0">{attr.name} · History</h2>
      <Field label="Period">
        <select className={inputClass} value={period} onChange={(e) => setPeriod(e.target.value as typeof period)}>
          <option value="week">This week</option><option value="30">Last 30 days</option><option value="all">All time</option>
        </select>
      </Field>
      {list.length === 0 ? <p className="m-0 text-text-muted">No mapped records in this period.</p> : (
        <Table caption={`${attr.name} entries`} head={['Date', 'Source', 'Final units', 'Record']} rows={list.map((r) => {
          const share = r.mapping?.shares[attr.id] ?? 0;
          const others = Object.keys(r.mapping?.shares ?? {}).filter((k) => k !== attr.id).map((k) => `${r.mapping!.shares[k]}% ${name(k)}`);
          return [dateLabel(r.day), `${FAMILY_LABEL[r.family]} · ${r.label}`, <span key="units">{unitsText(r.split[attr.id] ?? 0)}<span className="sr-only"> · Rule v{RULE_VERSION}, gross {unitsText(r.gross)}, cap reduction {unitsText(r.capped)}, share {share}%{others.length ? ` (also ${others.join(', ')})` : ''}</span></span>, r.href ? <a key="o" href={r.href}>Open record</a> : '—'];
        })} />
      )}
    </section>
  );
}

// ---------------- mappings ----------------

function Mappings({ autoSuggest, attrs, mappings, sources, now, acts, studios }: { autoSuggest?: boolean; attrs: Attribute[]; mappings: Mapping[]; sources: Source[]; now: number; acts: Array<{ id: string; name: string; kind: string }>; studios: Array<{ id: string; name: string }> }) {
  const key = (s: { family: Family; scope: string | null }) => `${s.family}:${s.scope ?? ''}`;
  const current = (s: Source) => { const m = mappings.filter((x) => x.family === s.family && x.scope === s.scope).sort((a, b) => b.effectiveFrom - a.effectiveFrom)[0]; return m ? m.shares : {}; };
  const [draft, setDraft] = useState<Record<string, Record<string, number>>>({});
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [preview, setPreview] = useState(false);
  const live = attrs.filter((a) => !a.retired);
  const sharesOf = (s: Source) => draft[key(s)] ?? current(s);
  const changed = sources.filter((s) => draft[key(s)] && JSON.stringify(draft[key(s)]) !== JSON.stringify(current(s)));
  const problems = changed.flatMap((s) => { const sh = draft[key(s)]!; const p = Object.keys(sh).length ? sharesProblem(sh) : null; return p ? [`${s.name}: ${p}`] : []; });

  function suggest() {
    const sug = suggestedMappings(attrs, { activities: acts, subjects: SUBJECT_TABS.map((s) => s.key), studios });
    const d: Record<string, Record<string, number>> = {};
    for (const m of sug) if (!Object.keys(current({ ...m, name: '' })).length) d[key(m)] = m.shares;
    setDraft((x) => ({ ...d, ...x }));
    setPreview(true);
  }
  // Opened from "Unmapped" or "Preview mappings": fill in the suggestions straight away (nothing saves until Save).
  useEffect(() => { if (autoSuggest) suggest(); }, []);
  async function save() {
    if (problems.length) return;
    await saveMappings(changed.map((s) => ({ family: s.family, scope: s.scope, shares: draft[key(s)]! })));
    setDraft({}); setPreview(false);
    setMsg({ tone: 'success', text: `Saved ${changed.length} mapping${changed.length === 1 ? '' : 's'}. They apply from now; earlier records keep the mappings they had.` });
  }
  return (
    <Panel icon={<GitBranch aria-hidden className="icon text-accent" />} title="Mappings" description="Choose what feeds each attribute. An unmapped source earns 0 units. A specific activity, subject or studio overrides its family default. Changes apply from the moment you save.">
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <div className="flex flex-wrap gap-[var(--space-sm)]">
        <Button onClick={suggest}>Preview suggested mappings</Button>
      </div>
      {preview && <p className="m-0">Suggestions are filled in below for sources that have no mapping yet. Nothing is active until you save. No activity is counted as discipline unless you give it a Discipline share.</p>}
      <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-md)]">
        {FAMILIES.map((f) => (
          <li key={f}>
            <h3 className="m-0">{FAMILY_LABEL[f]}</h3>
            <p className="sr-only">Rule v{RULE_VERSION}: {RULES[f].text}. The cap applies before splitting.</p>
            <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)] mt-[var(--space-sm)]">
              {sources.filter((s) => s.family === f).map((s) => {
                const sh = sharesOf(s);
                const sum = Object.values(sh).reduce((a, b) => a + b, 0);
                const inForce = mappingFor(mappings, s.family, s.scope ?? '\u0000', now);
                return (
                  <li key={key(s)} className="rounded-control border border-border p-[var(--space-sm)] flex flex-col gap-[var(--space-xs)]">
                    <span>{s.name}{!Object.keys(sh).length && <span className="text-text-muted">{s.scope && inForce ? ' · uses the family default' : ' · unmapped'}</span>}</span>
                    <div className="flex flex-wrap gap-[var(--space-sm)]">
                      {live.map((a) => (
                        <label key={a.id} className="flex items-center gap-[var(--space-xs)]">
                          <span className="text-[length:var(--size-caption)]">{a.name}</span>
                          <input aria-label={`${a.name} share for ${s.name}, percent`} className={`${inputClass} w-[5.5rem]`} inputMode="numeric" value={sh[a.id] ?? ''} placeholder="0"
                            onChange={(e) => { const v = e.target.value.trim(); const next = { ...sh }; if (v === '' || v === '0') delete next[a.id]; else next[a.id] = Number(v); setDraft((d) => ({ ...d, [key(s)]: next })); }} />
                        </label>
                      ))}
                    </div>
                    {Object.keys(sh).length > 0 && <span className={`text-[length:var(--size-caption)] ${sum === 100 ? 'text-text-muted' : 'text-[var(--danger)]'}`}>Total {sum}%{f === 'sanctuary' && sum === 100 ? ` · 40 minutes would give ${Object.entries(sh).map(([k, v]) => `${unitsText((4 * v) / 100)} ${attrs.find((a) => a.id === k)?.name}`).join(', ')}` : ''}</span>}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
      {problems.length > 0 && <Alert>{problems.map((p) => <p key={p} className="m-0">{p}</p>)}</Alert>}
      <div className="flex flex-wrap gap-[var(--space-sm)]">
        <Button variant="primary" disabled={!changed.length || problems.length > 0} onClick={() => void save()}>Save {changed.length || ''} mapping{changed.length === 1 ? '' : 's'}</Button>
        {changed.length > 0 && <Button onClick={() => { setDraft({}); setPreview(false); }}>Discard changes</Button>}
      </div>
    </Panel>
  );
}

// ---------------- attributes ----------------

function ManageAttributes({ attrs }: { attrs: Attribute[] }) {
  const [names, setNames] = useState<Record<string, string>>({});
  const [add, setAdd] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const taken = (n: string, id?: string) => attrs.some((a) => a.id !== id && a.name.trim().toLowerCase() === n.trim().toLowerCase());
  return (
    <Panel icon={<Settings2 aria-hidden className="icon text-accent" />} title="Manage attributes" description="Rename an attribute, add one, or retire it from new mappings. Its history and units stay.">
      {msg && <Alert tone="success">{msg}</Alert>}
      <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]">
        {attrs.map((a) => {
          const v = names[a.id] ?? a.name;
          return (
            <li key={a.id} className="flex flex-wrap items-end gap-[var(--space-sm)]">
              <Field label={`Name${a.retired ? ' (retired)' : ''}`} error={v.trim() && taken(v, a.id) ? 'Another attribute has this name.' : null}>
                <input className={inputClass} value={v} onChange={(e) => setNames((n) => ({ ...n, [a.id]: e.target.value }))} />
              </Field>
              <Button disabled={!v.trim() || v === a.name || taken(v, a.id)} onClick={async () => { const ok = await saveAttribute({ id: a.id, name: v, before: a.name }); setMsg(ok ? `Renamed to ${v.trim()}.` : 'Changed in another window. Showing the current name.'); setNames((n) => { const x = { ...n }; delete x[a.id]; return x; }); }}>Save name</Button>
              <Button onClick={async () => { await setAttributeRetired(a.id, !a.retired); setMsg(a.retired ? `${a.name} can be mapped again.` : `${a.name} retired from new mappings.`); }}>{a.retired ? 'Bring back' : 'Retire'}</Button>
            </li>
          );
        })}
      </ul>
      <form className="flex flex-wrap items-end gap-[var(--space-sm)]" onSubmit={async (e) => { e.preventDefault(); if (!add.trim() || taken(add)) return; await saveAttribute({ name: add }); setMsg(`Added ${add.trim()}.`); setAdd(''); }}>
        <Field label="New attribute" error={add.trim() && taken(add) ? 'An attribute with this name exists.' : null}><input className={inputClass} value={add} onChange={(e) => setAdd(e.target.value)} /></Field>
        <Button type="submit" disabled={!add.trim() || taken(add)}>Add attribute</Button>
      </form>
      <p className="sr-only">Rank thresholds: {[1, 2, 3, 4, 5].map((r) => rankThreshold(r)).join(', ')} units for ranks 1 to 5.</p>
    </Panel>
  );
}
