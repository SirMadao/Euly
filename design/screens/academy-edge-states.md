# Academy · Tracker edge states

## Purpose

Give each Sheet row one understandable interpretation across the subject dashboard, topic detail and Cockpit. Dan should be able to see which input put a topic in Revise next, distinguish a data problem from a learning priority, and focus on an upcoming paper without changing the ranking formula.

## Layout (ASCII wireframe)

```text
Academy / Further Maths                      Saved copy / [Refresh]
Paper scope: [All papers] [Further Mechanics 1 / 25 May]
Revise next / All papers
+-----------------------------------------------------------------+
| [Topic A]                                              Score 39 |
| 27 days since review + 3 x (difficulty 5 - 1) = 39               |
| Stale                                                           |
| [Topic B]                                              Score 28 |
| 28 days since review + 3 x (difficulty 1 - 1) = 28               |
| Due for review · 28 days since review                            |
| [Topic N]                                  Reserved discovery   |
| Never reviewed / Taught / Days: none / Difficulty: unrated       |
+-----------------------------------------------------------------+
Records to check / [Open row]
[Topic C] / Check Sheet record / Review date is in the future
```

Use the ordinary Academy layout. The status line and calculation stay on every scored card at compact widths. In detail, place the written state and reason beside the underlying fields, with the source tab, spec ref and last sync visible. Paper scope sits above Revise next and its topic list. Counts that remain subject-wide say “Whole subject”.

## Components (map to shadcn/ui names where possible)

| Shell component | Use |
| --- | --- |
| App frame, Priority list | Reuse Academy's ranked list and Cockpit's three suggestion slots. Each scored row exposes its inputs and final score. The discovery row gets a separate written label. |
| Panel, Metric | Detail contains Sheet values, eligibility, coverage treatment and local teaching status. Use the existing labelled RadioGroup primitive for Taught / Not yet taught. |
| Agenda list, Action | Show available Academy paper identities, dates and sessions. Use All papers, a named paper, Clear scope, Open row in Sheet and Refresh. |
| Feedback | Identify conflicting facts in place. A dashboard summary links to affected rows even if the ordinary list filter hides them. |

Use v2 text for topic and score, text-muted for terms and dates, and warning plus a written label for records needing attention. Keep Due for review in ordinary text. Preserve the shell subject swatch and labelled selection. Avoid reward colours for academic need. Render all states in Minimal and Futuristic cockpit, dark and light.

## States (empty, loading, error, offline, running)

| State | Behaviour |
| --- | --- |
| Empty | “No eligible topics for this paper” offers Clear scope. A separate count identifies unmapped topics or records to check. If no taught discovery candidate exists, fill available slots with scored topics. |
| Loading | Keep the last coherent snapshot labelled until the next one is ready. Preserve current paper and local teaching choices. |
| Error | Classify an individual bad row without hiding the rest of the tab. A changed header or ambiguous whole-tab mapping disables ranking for that tab and gives the last successful sync time. |
| Offline | Rank from the saved snapshot using today's London calendar date. State both “Sheet data as at [time]” and “Age calculated for [date]”. Local teaching changes may be saved on-device; Sheet correction needs access to the source. |
| Running | A Sanctuary session can update subject study hours. Timer completion alone changes no topic's review date, score or teaching state. |

## Interactions

**Classify before ranking.** Evaluate records in the order below. An unresolved contradiction takes precedence over an otherwise valid difficulty, age or teaching flag. Keep bad and unknown records visible in All topics. An unresolved record appears in the provisional coverage breakdown and contributes no verified review. Expose both conflicting values as received, with locators where available.

| Evidence in Sheet or local data | What Dan sees | Coverage and Revise next behaviour |
| --- | --- | --- |
| A future Last reviewed date, date with zero reviews, zero reviews with positive Days Since, invalid non-blank difficulty, or duplicate stable identity with conflicting values | **Check Sheet record** plus the reason. Example: “Last reviewed 12 Dec; today's date is 11 Dec.” For conflicting records show the tab and row references of both. | Exclude from scored and discovery pools. Do not count both copies as distinct topics. Mark affected coverage provisional. Never pick the last imported row as the winner. A shared spec ref alone is insufficient to declare a conflict. |
| Positive review count, blank Last reviewed, no independent contradiction | **Reviewed, date unknown**. Show review count and “Days since: unknown”. | Count as reviewed in coverage. Exclude from age bands, score and discovery. Any cached Days Since value may be shown as a Sheet value with its snapshot time; it cannot establish the missing date. |
| Valid review date, blank difficulty | Show the normal age state plus **Difficulty unrated**. | Count as reviewed. Rank using age only and explicitly show “Difficulty unrated (+0)”. A recorded difficulty 1 instead reads “Difficulty 1/5 (+0)”. |
| Blank review date and known zero reviews, with no conflicting evidence | **Never reviewed** and the local teaching choice. | Count as never reviewed. Only Taught can qualify for the one discovery slot. It has no numeric priority score. |
| Blank date and blank review count | **Check Sheet record · review history missing**. | Unresolved coverage. Keep out of both recommendation pools. |
| Valid dated review, difficulty 1–5 and no contradiction | Show age state, both score inputs and final score. | Count as reviewed. Age 0–13 is Recent, 14–27 Stale, 28+ Overdue. |

**Explain a ranked card.** Use “Days since review + difficulty adjustment = score”; the adjustment is three times (difficulty minus one). Difficulty 1 is strongest and 5 weakest. For day 28, use **“Due for review · 28 days since review”** in both card and detail, and count the row in the Overdue filter. At day 29 use “Overdue by 1 day · 29 days since review”. Never show “Overdue by 0 days”. A 27-day difficulty-5 topic (27 + 12 = 39) ranks ahead of a 28-day difficulty-1 topic (28 + 0 = 28). For equal scores prefer greater age, then stable subject/spec order and topic identity. A topic reviewed 20 days ago with no rating reads “20 days + difficulty unrated (+0) = 20”. On discovery cards show “Days: no prior review”, the recorded difficulty or “Unrated”, and “Reserved slot · unscored”.

**Manage the taught toggle.** Put Taught / Not yet taught on never-reviewed topic detail, labelled “Has this topic been taught?” Teaching status is local metadata attached to the stable topic identity. An unset choice reads “Teaching status unknown” with neither option selected; Dan must choose Taught to opt it in. Not yet taught leaves the topic in Never reviewed and removes it from discovery immediately. It does not decrement coverage or write to the Sheet. An identity conflict disables the choice until resolved. A confirmed first review moves the topic into normal ranking. Preserve the local choice across a refresh or a row move.

**Reserve one Cockpit slot.** For three slots and at least one eligible taught never-reviewed candidate, show the two highest scored topics followed by one unscored discovery card. If there is no eligible candidate, show up to three scored topics. If only discovery candidates exist, show one. Rotate among eligible candidates in deterministic identity order by Europe/London learning day, stable across reloads and Sheet row reordering. Recalculate if the selected candidate becomes ineligible. The Sheet's date-only ages change at London midnight; the discovery rotation changes at London 04:00.

**Scope to an upcoming paper.** Default to All papers. As a proposed threshold, when a scheduled paper is today or within the next 28 London calendar days, offer “Focus on [paper] · [date]” next to its exam row. Applying it explicitly filters the subject's candidates to confirmed paper mappings before ranking and before reserving a discovery slot, using the same score. Show the active paper above the results, including its code and date. A topic mapped to several papers is eligible in each. An unmapped topic stays in All papers, with the count omitted from this scope stated beside results. If no mapping exists for the paper, say “Topic mapping unavailable” and retain All papers. Do not infer a mapping from a topic name. Keep Cockpit global and label it “All papers”; returning to the subject route restores its active scope. Past or removed papers clear the scope with an explanation. Exam countdowns use calendar dates independently of the 04:00 study-day boundary.

**Correct a Sheet record.** Open the affected source row from its detail. For an ambiguous identity, offer each labelled candidate rather than an arbitrary edit target. After Dan fixes the Sheet, Refresh recomputes the classification, counts and both lists from the same snapshot. Preserve the selected topic when its identity is still known. Keep direct Mark reviewed unavailable for unresolved or ambiguous rows. A local teaching choice and a Sheet correction are separate actions with distinct success messages.

## Accessibility

Expose the age label, both score inputs and score as a readable sentence. Associate the taught group and paper scope with their labels and current selection. Use named Sheet links including subject, topic and row. Report the new scoped count once without pulling focus away from the choice. Maintain the shell's focus outline, minimum target size, reflow and reduced-motion behaviour. Status, teaching state and current scope remain legible in forced colours.

## Open questions

The 28-calendar-day paper shortcut, subject-local scope and initially unset teaching choice are proposed defaults. Confirm the source of stable topic-to-paper mappings before enabling a paper scope. This design uses only existing shell components and v2 tokens.
