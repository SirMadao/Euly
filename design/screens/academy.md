# Academy

## Purpose

Help Dan choose a topic to revise, understand why it ranks highly and record the review against the correct topic in his Google Sheet. The Sheet owns topic records. Sanctuary owns credited study time. A completed timer and a recorded topic review are separate facts.

## Layout (ASCII wireframe)

```text
Academy                              Sheet synced 09:42  [Refresh]
[Maths / AQA]  [Further Maths / Edexcel]  [Computer Science / OCR]
+----------------------------------+-----------------------------+
| Further Maths / Edexcel          | Exam papers                 |
| Coverage: 21 of 49 reviewed      | [Paper]  [date]  [days left]|
| Study this learning day: 45 min  | [Paper]  [date]  [days left]|
+----------------------------------+-----------------------------+
| Revise next                      | Topics                      |
| 1. [Spec ref] [Topic name]       | [All] [Never] [Stale] [Due*]|
|    [Reason from ranking]  [Open] | Core Pure / FM1 / FM2       |
| 2. [Spec ref] [Topic name]       | [Ref] [Name] [Last review]  |
|    [Reason from ranking]  [Open] | [Ref] [Name] [Last review]  |
+----------------------------------+-----------------------------+
Topic detail (opened from either list)
[Back to Further Maths]     [Spec ref]  [Topic name]
Last reviewed    Days since    Difficulty (1 strongest)    Reviews
[Date]           [Days]        [1-5]                       [Count]
Progress  [Sheet value]        Notes  [Sheet text]
[Mark reviewed]
```

The screen uses “Never reviewed” and “Overdue” in full; the sketch abbreviates them for space. Values in the sketch illustrate layout. At layout.wide, give the linked subject summary and papers the first row, then Revise next and Topics. Below it use subject, sync status, summary, Revise next, exam papers and Topics in one column. Topic detail is its own shell view at both widths. Back restores the subject, Further Maths strand, selected list, scroll position and invoking topic.

## Components (map to shadcn/ui names where possible)

| Existing shell component | Academy use |
| --- | --- |
| App frame, Action | GraduationCap in the rail. Labelled subject and strand links retain the current selection. Refresh, Open topic and Mark reviewed use the existing Action. |
| Panel, Metric | Coverage fraction with visible numerator and denominator. Separate Metric for Sanctuary time. Use study subject swatches from subject.{key} beside the subject names. Keep figures in text and metadata in text-muted. |
| Agenda list | Each exam row shows board, paper, verified calendar date and countdown. Include the year. |
| Priority list | Ranked topics with spec ref, name, reason and destination. The same ordering and reasons feed Cockpit's Academy list. |
| Panel | Topic index as a semantic list grouped by strand where available. Detail as labelled values, wrapping notes and an inline write review using existing Actions. |
| Feedback | Last successful read, refresh/error states, column-mapping warnings and write outcome. Use written status with the existing warning, danger and success roles. |

Use the selected subject's tint.selected.{key} for its selected control, with a visible current marker. Use neutral surfaces for lists. Use tabular numerals and the existing size.page for headline amounts. The XP palette is reserved for XP. All roles resolve through the active v2 style and mode.

## States (empty, loading, error, offline, running)

| State | What appears and what remains possible |
| --- | --- |
| Empty | Before connection, show “Connect your tracker” with the configured connection action when available. After a successful read, distinguish an empty tab, no topics matching a list, and a tab whose rows could not be mapped. Show “No exam date recorded” or “No Sanctuary activity linked” independently. |
| Loading | Reserve dashboard space with Skeletons on first read. On refresh retain the last confirmed data and its timestamp. Replace each subject snapshot coherently so its counts match its list. |
| Error | Identify the affected tab or topic and the last successful read. A renamed header, duplicate identity or unsupported formula disables write-back for affected records. Preserve other verified tabs and local study hours. |
| Offline | Show “Saved copy · last synced [date/time]”. Allow browsing. Disable Mark reviewed with “Reconnect to confirm a Sheet update”. No deferred write on reconnection. |
| Running | A mapped study session advances that subject's credited time. Breaks freeze it. Opening a topic or writing a review leaves the Sanctuary session intact. An unresolved Sheet write displays “Checking update” and prevents repeat submission. |

## Interactions

**Select a dashboard.** Expect Maths (AQA, 86 topics), Further Maths (Edexcel, 49 including Core Pure, FM1 and FM2) and Computer Science (OCR, 54). Use the tab mapping and stable topic identity. Further Maths strand selection narrows both lists and labels the scope; “All strands” returns to the full subject. Keep subject-wide metrics explicitly labelled. Treat the expected counts as import checks. If 48 of 49 expected topics are identifiable, show “48 imported · 49 expected” and mark coverage provisional. Exclude headings, totals and blank rows. Never silently treat a missing row as an unreviewed topic.

**Read the metrics.** Coverage means distinct topics reviewed at least once divided by the valid mapped topic roster. A positive review count or valid review date provides evidence; contradictory fields receive “Check Sheet record” and are identified in the coverage breakdown as unresolved. A known zero count and empty date means never reviewed. Missing or invalid values remain unknown. Per-topic progress retains its Sheet meaning and native display, including a genuine zero. Study time means credited Study intervals mapped to this subject since local 04:00, excluding breaks and using Sanctuary's overlap accounting. Link to the corresponding history. Exam countdowns use calendar dates in the exam's timezone, including “Today” and “Finished” for past dates. Present each known paper separately. Omit a numeric countdown until its date is confirmed.

**Choose what to revise.** All topics remains available alongside Never reviewed, Stale and Overdue. Apply the tracker's agreed priority formula and configured cut-offs. Use its overdue condition first, then stale, so a reviewed topic appears in one age-based list. Never reviewed is separate. Missing rules produce “Priority rules unavailable” and leave the topic index usable. Missing dates on previously reviewed rows are labelled “Review date unknown”. Use the Sheet's days-since value if mapped. If expressly derived locally, label it and use the workbook's calendar date and timezone. Explain whether cached age is as of the last sync.

Show the highest-ranked topic first. Each entry gives the strongest one or two actual inputs behind its rank, e.g. “Overdue by 6 days · difficulty 5/5” only when those values affected its position. Difficulty 1 means strongest and 5 weakest. Never imply that a value of 1 indicates urgent revision. Break equal scores by stable spec order, then topic identity. A narrow layout preserves reason text. Opening an item reveals subject/strand, spec ref, name, last reviewed, days since, difficulty, review count, progress and notes. Preserve line breaks and render notes as plain text.

**Mark reviewed.** Reading topics needs read access. Enable writing only for an authorised, audited mapping to writable input cells. In the topic Panel, show the workbook/tab, spec ref and topic name, dated action, and an exact Before → After row for every input that will change. Typical targets are last-reviewed date and review count only when both are writable inputs. Identify formula-derived values as “Recalculated by Sheet”; retain the formula. Preserve notes, difficulty, progress, headers, validation and unrelated cells. Offer **Confirm Sheet update** and **Cancel**. Cancel makes no write.

At confirmation, resolve the topic again by stable identity, verify the target inputs, formulas and permissions against the preview and write the approved batch only. Changed values, a moved ambiguous row or an unsafe mapping require a fresh preview. Where the integration cannot protect against a concurrent edit between check and write, keep direct write-back unavailable for that mapping and offer Open in Sheet. After an uncertain response, re-read the row and reconcile the original action before offering Retry. Confirm only once the Sheet shows the expected update. Refresh the dashboard, detail and Cockpit from that read. A second review on the same date must be an explicit new action with its own preview.

## Accessibility

Preserve the shell's focus outline, target sizes, semantic headings, zoom, forced-colours and reduced-motion behaviour. Subject and list selections expose their current state in text and to assistive technology. Use ordered markup for ranking, date plus countdown in each exam label, and labelled values for details. Announce one sync or write outcome. Move focus to the comparison heading on Mark reviewed, then back to the action on cancellation or to the updated review summary on success. Unknown and zero remain distinguishable in speech.

## Open questions

Confirm the workbook's stable topic key, approved writable columns, progress scale, stale/overdue rules, ranking formula and exam-date source before connecting production data. These are mapping decisions; the design intentionally supplies no invented priorities or exam dates. No new shared component or design token is proposed.
