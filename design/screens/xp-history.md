# XP history

## Purpose

Answer “Why did I get this amount?” for every confirmed XP award. Dan can trace a daily subtotal back to a specific interval, review or piece of evidence, see the rule that produced it and understand when a cap reduced it. A zero-credit calculation is inspectable too.

## Layout (ASCII wireframe)

```text
Cockpit / Odyssey / XP history                       [Back to Odyssey]
[Day: 10 Dec 2026]  [Source: All]  [Attribute: All]  [Clear filters]
Showing 2 entries / 13 XP credited
+-------------------------------------------------------------------+
| Date and source          Amount   Rule                Cap          |
| 10 Dec / 17:10           +10 XP   Focus minutes v1    Reduced rate |
| Maths / Sanctuary                 [View calculation]               |
| 10 Dec / 18:30            +3 XP   Topic review [v.]   None applied |
| Integration / Academy             [View calculation]               |
+-------------------------------------------------------------------+
Selected calculation
[Source and date]   [Open original record]
Eligible units       [quantity and unit]
Rule and cap         [version, scope, thresholds, prior usage]
Credited amount      [calculation and attribute allocation]
```

Amounts illustrate the layout. At layout.wide use aligned rows in a Panel and expand the calculation immediately below its row. At narrow widths use a single list with visible labels for date, source, amount, rule and cap. Keep those five fields on the summary at every width. The detail contains arithmetic and provenance. Use Back to restore the originating Odyssey attribute, quest or profile.

## Components (map to shadcn/ui names where possible)

| Existing shell component | Ledger use |
| --- | --- |
| App frame, Action | Back, Previous day, Next day, Clear filters, View calculation and Open original record. |
| Panel | Labelled date Input and source/attribute RadioGroups using the shell primitives. A semantic list holds rows and inline calculations. |
| Metric | Filtered credited XP and result count. Always label the scope, including when opened with an attribute already selected. |
| Feedback | Cached results, reconciliation, missing sources and failures. Preserve the last verified ledger revision during refresh. |

Keep rows neutral, with amount in text and rule metadata in text-muted. XP colour remains reserved for the shared progress bar elsewhere. Use a written + sign for a positive award, “0 XP” for a capped outcome and explicit Old / Revised labels for corrections. Preserve the original phase, subject or activity name as text even when a subject swatch is shown.

## States (empty, loading, error, offline, running)

| State | Presentation and behaviour |
| --- | --- |
| Empty | “No XP entries match these filters” with Clear filters. A rest day reads “No XP recorded. Rest days cost no XP.” Keep an actual zero-credit row visible. |
| Loading | Mark the list busy and keep its subtotal and rows at the same revision. Use Skeletons before the first read. |
| Error | Show Retry and retain any last verified rows with an as-at time. Mark unavailable source details explicitly. Unknown amounts never appear as zero. |
| Offline | Show locally confirmed calculations and the last refresh. If a remote record cannot open, retain the saved source label, identifier, rule and amount. |
| Running | A live timer has no final award row until settlement. Show “Session in progress” and Open Sanctuary separately from the subtotal when relevant. |
| Gamification off | Direct navigation shows “Gamification is off” and Open settings. The ledger stays saved and hidden. |

## Interactions

**Filter the list.** Default to the current learning day. Offer Today, Previous day, Next day, a specific date and All dates. Day runs from local 04:00 to the following 04:00 in the configured learning timezone. Show the full date, time and offset when a clock change makes times ambiguous. Sources include Sanctuary session, Academy review and Forge evidence. If enabled rules grant quest or chapter bonuses, expose those source types as well. Attributes include the profile's configured attributes and Unassigned. Combine filters by intersection. Clear filters returns to Today / All sources / All attributes. Preserve selection when returning from a source record.

**Read a row.** Show source type and descriptive title, effective activity date/time, credited amount, rule name and version, and a cap summary such as “None applied”, “Reduced rate” or “Daily limit reached”. Open its details for the source identity, recording time when different, raw eligible units, exclusions, pre-cap entitlement, applied limit, prior usage, final amount and attribute allocation. For a quest bonus link both the quest cycle and its qualifying underlying facts. Show the retry of a saved action as the original award, once.

**Explain the cap.** For the focus-minutes v1 rule, the first 240 credited minutes in a learning day earn full rate, the next 240 half rate and further minutes earn no additional XP. Apply the rule to the combined eligible daily focus, with overlaps counted once. Attribute each row the difference between the rounded daily totals before and after its contribution. Use effective time and stable fact identity for ties. The displayed rows must sum to the day's credited XP. Example: with 230 minutes already counted, a 20-minute session contributes 10 full-rate minutes and 10 half-rate minutes, earning 15 XP. At 480 minutes, a later 20-minute session earns 0 XP; its practice log still shows the credited practice time. Display the actual version's thresholds for other rules, including “No cap” where appropriate. Repeated imports, repeated taps and refreshing the ledger earn no additional XP.

**Allocate and reconcile.** Split a session spanning 04:00 into dated contributions linked to one source. Display whole-award XP without an attribute filter. With a filter, subtotal only the allocation to that attribute; label a split row, for example “6 XP Mathematics / 10 XP award”. The component allocations add to the original amount once. Lifetime XP, Odyssey and history use the same confirmed ledger revision. If a source is trimmed, removed or corrected, show its previous and revised contribution, reason and affected day. If the shared daily cap redistributes XP to a later row, mark that row as recalculated too. Sum only the current awards. A change to a source record may correct a total; inactivity, missed quests and rest generate no deductions. Preserve a minimal correction reference without reproducing deleted private content.

**Recognise rest and choice.** No streak counter or missed-quest entry belongs in the ledger. A welcome-back milestone with no XP stays in Odyssey's hall of fame. Keep Game settings reachable from the history view. Off pauses new awards and hides the game UI throughout Euly; re-enabling retains history without crediting the disabled interval. A correction or restore never replays a gain animation.

## Accessibility

Use a labelled list or equivalent row semantics in the Panel. Read each amount with its source and unit, such as “15 XP credited for Maths, reduced daily rate”. Give each expanded calculation a labelled heading and its trigger an expanded state. Keyboard users can reach every filter, detail and source. Restore focus to the originating row on return; if it disappeared, use the results heading. Announce one filtered subtotal after selection settles. Preserve exact numeric text, cap explanations and visible focus in both v2 styles, at zoom and in forced colours. Use motion.none for reduced motion.

## Open questions

The focus cap example assumes the current v1 rule. Review and evidence awards, caps, allocation rules and rounding must come from the active ruleset. The proposed settlement policy finalises a session on Finish or its timed deadline; a Pomodoro focus deadline settles only the completed focus block. Confirm the retained correction summary and rule-version metadata needed to explain historical recalculations. No new shared component or token is proposed.
