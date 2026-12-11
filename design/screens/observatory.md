# Observatory

## Purpose

Help Dan answer “Where did my time go?”, “What changed?” and “Which records support that observation?” Sanctuary supplies credited time, Academy supplies topic records and exam dates, Forge supplies measurements and demonstrations, Athena supplies reading records, and Odyssey supplies settled XP when enabled. Each panel names its source, period and unit. Each figure opens the records behind it.

## Layout (ASCII wireframe)

```text
Observatory                         [Overview] [Weekly review]
[Day] [Week] [Term]         [Previous] [2–8 November 2026] [Next]
Learning days begin at 04:00 · Europe/London

Time recorded                                      [View table]
Study 4 h 20 min       Practice 1 h 10 min       Total 5 h 30 min
Mon 2   Study 50 min     Practice 20 min
Tue 3   Study  0 min     Practice  0 min
…                                       [Breakdown by activity]

Academy · Maths AQA                  Forge · Piano
Coverage and review dates            Scale tempo · C major, both hands
[Choose subject] [View table]        [Choose measure] [View table]

Athena · Reading                     Odyssey · Settled XP
[Choose item] [View table]           [Open XP history]

Weekly review · 2–8 November             [Previous week] [Next week]
What was recorded
  4 h 20 min of study across three subjects.     [View sessions]
  Two topics gained their first recorded review. [View topics]
```

Figures above illustrate layout. Enter from **View Observatory** on Cockpit, using the existing Action and route frame. Preserve the shell’s core navigation. At layout.wide, give time the full reading width, then pair Academy with Forge and Athena with optional Odyssey. The weekly review has its own address and single reading column. Below layout.wide, stack panels in the order shown and wrap controls. At 320 CSS px, keep date, units, values and the table action visible without horizontal page scrolling.

## Components (map to shadcn/ui names where possible)

| Existing shell component | Observatory use |
| --- | --- |
| App frame, Panel (Card), Action (Button or link) | Route, period navigation, module sections, Chart / Table controls and links to source records. Each chart and its semantic HTML table are two renderings of one panel dataset. |
| Shell RadioGroup, Label and Input primitives | Single-choice period, subject, studio, measurement or item scope. Use labelled local-date inputs for term boundaries. |
| Metric, Agenda list | Named amount with unit; verified paper dates and dated observations. Use Progress only for a known numerator and denominator. |
| Feedback | Partial data, pending records, loading and retry. Keep explanations next to the affected value. |

Use v2 canvas, surface, text, text-muted, border, focus and accent roles in Minimal and Futuristic cockpit, dark and light. Use subject colours for identified subjects or activities, with labels and distinct point shapes or line styles. The two time series always say “Study” and “Practice”. Use neutral text for zero, a gap for an unknown value, and a written status for either. Reserve XP styling for actual XP. All controls and drill-down links meet layout.target in both dimensions (44 × 44 CSS px).

## States (empty, loading, error, offline, running)

| State | What Dan sees |
| --- | --- |
| Empty · new user | “Your first finished session will appear here” with Open Sanctuary. Academy offers Open Academy to connect the tracker. Forge offers Open studio to record a measurement. Athena offers Add a reading item. Weekly review says “No records available for this week yet”. Omit empty plots and comparisons. |
| Empty · known period | A learning day within a known recording period with zero credited time reads “0 min recorded”. A missing snapshot reads “No observation”. A rest day gets the same neutral surface as any other day. No activity alone cannot establish why Dan rested. |
| Loading | On first load show scoped Skeletons. During refresh retain the last coherent result, its period and its “as of” time. Never relabel old figures with a newly selected period. |
| Error or partial | A failed Academy sync leaves the other panels usable. Show last successful sync, missing scope and Retry. Conflicting records appear as “Check Sheet record”. Totals with unresolved inputs are explicitly partial. |
| Offline | Use locally available records with their source timestamps. Cached exam dates and Sheet data retain their confirmation status. A missing remote baseline leaves a gap. |
| Running | Show the compact Session readout and “Provisional · still running” separately from settled totals. An interval awaiting clock or Finish review reads “Awaiting review”. Settlement or a later correction refreshes the affected periods and their tables together. |

## Interactions

**Choose a reporting period.** Day runs from 04:00 London time on the selected date to the next local 04:00. Week starts Monday at 04:00. Use calendar boundaries in Europe/London, including 23- and 25-hour days; duration uses elapsed instants. Show a named term’s inclusive first and last learning dates. If term dates are absent, offer “Set term dates”, with name, first date and last date; the end boundary is 04:00 after the final date. Mark the current period “So far” with its cutoff. A past period ends at its own boundary. Date-only Sheet reviews, Forge observations and exams keep their source calendar dates; timed records use learning-day allocation. State the distinction where they appear together.

**Read a chart or inspect its records.** Every chart opens with a plain-language summary and a visible View table action. Both views share scope, cutoffs, filters, precision and source snapshot. Table-only users can choose a series, identify missing data and open the same contributing records. Use these chart/table pairs:

| Panel | Chart and interpretation | Equivalent table columns |
| --- | --- | --- |
| Sanctuary · Focus time | Day shows study and practice by mapped subject or studio. Week shows daily bars; term shows weekly bars clipped to the selected dates. Selecting a bar opens its activity breakdown. | Period start/end, subject or studio, activity, study duration, practice duration, total, status, source sessions. Include period subtotals and overall total. |
| Academy · Coverage | Dated points per selected subject. Each point uses confirmed distinct topics ever reviewed over the valid mapped roster at that snapshot. Mark roster changes and missing snapshots. | Snapshot date, subject/strand, reviewed, roster, percentage, unresolved records, import completeness, source. |
| Academy · Review cadence | Show confirmed review events per observed day where history exists. Otherwise show the distribution of topics by **latest known review date**, explicitly labelled. Place each confirmed paper date on the same date axis or immediately below it. | Date, subject, metric (review events or topics last reviewed), count, history status, paper/date when applicable, source topics. Include undated records separately. |
| Forge · Measurements and skills | Plot dated values within one comparable series, such as rapid rating for one provider and pool, or C major tempo with both hands. List first demonstrations beneath the plot on their recorded dates. | Date, studio, measure, context, value, unit, definition version and source; separate skill rows give criterion, demonstration date, original version and evidence link. |
| Athena · Reading | For a selected book or paper show dated progress observations in its native unit when available. With only current progress, give the current value and date if known. | Item, observation date or “Date unknown”, status, value, unit, known total, source. A dated finish is a separate event. |
| Odyssey · XP, when enabled | A compact settled-period total and Open XP history suffice. If shown by day, use dated bars with the ledger’s cap treatment. | Learning day, source activity, settled XP, cap applied, ledger link. Omit reward figures and observations everywhere when gamification is off. |

**Reconcile focus time.** Use Sanctuary’s overlap-resolved, break-excluded focus intervals and the effective activity and kind after corrections. A stopwatch through PC sleep follows Sanctuary’s settlement decision. Split at each 04:00 boundary before aggregation. A settled practice session from Sunday 03:50 to 04:10 contributes ten minutes to Saturday and ten to Sunday; opening either row reaches the same session. Retain unassigned or archived activity under its recorded identity. A missing or ambiguous studio mapping appears once under “Unassigned practice” with its activity name. Subject and studio breakdowns partition the same time. Adding a daily-note link, evidence link or XP entry cannot create more focus time.

**Interpret Academy.** Maths AQA, Further Maths Edexcel and Computer Science OCR use their own rosters; filter Further Maths by Core Pure, FM1 or FM2 where mapped. For an incomplete import show, for example, “20 of 48 mapped topics reviewed · 49 expected”. A confirmed positive count with an unknown date can support coverage but supplies no date for cadence. Never-reviewed, date unknown and conflicting records stay distinguishable. A first Sheet sync establishes a baseline. Later reviews can overwrite the last-reviewed field, so it cannot reconstruct all historic events, average review intervals or a pre-sync coverage curve. Show a gap before the baseline. A paper marker carries board, paper, date and confirmation. Keep undated papers in the list as “Date unconfirmed”. Proximity to an exam does not support a grade prediction.

**Interpret Forge and Athena.** For Forge, two observations support a difference only when unit, meaning and context match. Show both dates, report increase or decrease, and preserve the defined higher/lower preference. A tempo change alone establishes no mastery. Distinguish first demonstrations from evidence entries; carrying a take into revised criteria keeps the historic achievement date. For Athena, “83 of 240 pages” is progress through one item. With an unknown total, show “Page 83”. Filter the reading panel to the declared reading types and label them. Do not sum pages with chapters or percentages. A newly observed page position, backwards correction or first import does not prove pages read that week. Count finishes for a period only with a dated transition to Finished.

**Weekly review page.** Default to the latest completed Monday–Sunday learning week, with an explicit “This week so far” option. Print the range and data cutoff. Lead with recorded study and practice, then up to one specific observation per module with enough evidence. Each sentence opens the filtered source or equivalent table. Examples of suitable copy:

| Available records | Observation |
| --- | --- |
| Two confirmed Maths snapshots with the same roster and identifiable first reviews | “Two Maths topics received their first recorded review this week.” Open the two topics. |
| Comparable piano observations of 72 and 80 BPM | “Your recorded C major tempo went from 72 to 80 BPM, both hands.” Open both takes. |
| An Athena book has a current page and no prior observation | “Your latest saved position in this book is page 83.” Link to the item and label the date if known. |
| Known week with practice and no recorded study | “You recorded 45 minutes of practice this week.” The time table includes the study zero. |
| Only partial Academy data | “Academy last synced on Wednesday. Later reviews may be missing.” Keep confirmed Sanctuary totals visible. |

Compare weeks only across the same scope and comparable observation windows. If a comparison would mix a partial week with a full one, show absolute values and their dates instead. Avoid causal claims, streaks, ratings of productivity or a warning colour for a quieter week. Historical reviews reflect corrections; when data changes after the week closed, label the revised source and update time.

## Accessibility

Each chart has a visible title, units, date range, source and short text summary. Its equivalent table uses a caption, column and row headers, and explicit zeros, unknowns and partial-period labels. Chart / Table actions expose their selected state and retain focus on switching. Defaulting to a table on compact screens is acceptable; both views remain reachable. Give dense plots an adjacent list of target-sized series and period controls instead of tiny interactive marks. On narrow screens, split wide tables into named groups with repeated period and source labels. All details available on hover are also available by keyboard, touch and in the table.

Use the existing shell focus ring and gap, system outlines in forced colours and motion.none for reduced motion. Selecting a period announces its label and the settled result once. Passive timer updates do not interrupt reading. Reading order follows the panel and table headings.

## Open questions

Proposed defaults are Dan-defined term dates and a weekly review that opens on the last completed week. Confirm whether Academy and Athena retain dated event history or snapshots for each metric before enabling its historical chart. The design includes a current-state view for sources that retain only the latest value. Charts and semantic tables compose within the shell Panel using v2 tokens; no shared component or token addition is proposed.
