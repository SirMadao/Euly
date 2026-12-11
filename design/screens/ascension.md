# Ascension

## Purpose

Show which kinds of learning Dan has recorded and how his mix changes over time. An attribute rank summarises mapped activity. It measures neither intelligence nor personal worth. Open Ascension from Odyssey’s attribute breakdown.

## Layout (ASCII wireframe)

```text
Odyssey / Ascension                 [Mappings] [History]
Attributes                          [Table] [Radar]
Attribute           Rank   Growth to next      Evidence
Mathematics           3     20 of 75 units     [View entries]
Computer Science      2      8 of 50 units     [View entries]
Creativity            1     12 of 25 units     [View entries]

Mathematics · History                [Choose period]
Date        Source       Earned units   Share    Rule    [Open record]
```

At layout.wide put the profile beside the selected attribute’s history. At compact widths stack the table, attribute detail and history. Radar is an optional view in the same Panel. Both views use the same cutoff and source revision. Example values illustrate the curve below.

## Components (map to shadcn/ui names where possible)

App frame and Actions provide navigation. Panels contain the radar figure, semantic table, mapping editor and history. Metric shows rank and progress to the next threshold. Use Agenda list for dated evidence, and the shell’s Label, Input and RadioGroup primitives for attribute names and mapping shares. Feedback handles exclusions and conflicts. Use the existing v2 accent, text, border, focus and surface roles. Label growth as attribute units throughout; reserve xp.fill and xp.track for actual Odyssey level XP.

## States (empty, loading, error, offline, running)

| State | Behaviour |
| --- | --- |
| Empty | Show starter attributes with “No mapped records yet”. Offer Preview mappings and one example source. Start each attribute at rank 1 with zero units. |
| Loading | Retain the previous confirmed profile with its timestamp until all rows agree. |
| Error | Label an unavailable source or unresolved record and show which units are pending. Preserve the last confirmed breakdown. |
| Offline | Local eligible facts and mappings can be viewed. A pending Sheet write cannot earn units. |
| Running | A running session links to Sanctuary with “Pending settlement”. Update the table and history together after settlement. With gamification off, hide the profile, history, growth and suggested mappings and link to Settings. |

## Interactions

**Choose what feeds each attribute.** Offer Intellect, Mathematics, Computer Science, Discipline and Creativity. Dan can rename an attribute, create one with a stable identity or retire it from new mappings. An unmapped source earns zero units and is listed under Unmapped. Preview defaults before activation. Example assignments: Further Maths study and reviews → Mathematics; programming study → Computer Science; a recorded piano demonstration → Creativity; a finished research paper → Intellect. Discipline can receive an explicit share of eligible practice, such as 25% Discipline and 75% Creativity for piano. No activity is automatically interpreted as proof of discipline.

**Count eligible events.** Proposed version 1 rates and caps below apply per London learning day, across all attributes, before splitting. Order events by credited time, then stable identity for ties. A cap applies once across a source family, regardless of how many subjects or mappings it contains.

| Source | Earning rule | Boundary and identity |
| --- | --- | --- |
| Sanctuary | 1 unit per 10 eligible focus minutes, up to 12 units/day. | Apply proportionally to overlap-resolved, settled focus, clipping to 04:00 boundaries and excluding breaks and off periods. Use exact duration until display; the first 120 eligible mapped minutes use the budget. |
| Academy | 2 units for a confirmed review, up to 6 units/day. | One per stable topic per learning day. Use a confirmed event instant; a last-reviewed snapshot without reliable event history supplies no historical events. |
| Forge | 5 units per newly demonstrated skill, up to 10 units/day. | Credit its first qualifying demonstration by studio and stable skill identity. Editing a note, reusing a take or carrying evidence into a new version does not earn it twice. |
| Athena | 3 units per first dated transition to Finished, up to 6 units/day. | One per stable eligible reading/course/media item. Reopening and finishing again yields zero. A first import already marked Finished has unknown completion time. Quotations, highlights and duplicate links supply no finishes. |

Choose a source family and a specific subject, studio or item scope. A specific mapping overrides the family default. Require shares totalling 100% across selected attributes and show the split before save. Example: 40 credited piano minutes earn 4 units, allocated as 3 Creativity and 1 Discipline. An eligible new skill demonstrated that day is a separate evidence event. A timer link inside that evidence cannot create another session. Save mapping versions with effective instants; apply changes prospectively. Editing or retiring an attribute keeps its history addressable.

**Growth curve and Odyssey.** Rank 1 begins at zero. Advancing from rank r needs 25 × r additional units. Cumulative thresholds for ranks 1–5 are 0, 25, 75, 150 and 250. At 95 Mathematics units show “Rank 3 · 20 of 75 towards rank 4”. Keep fractional contributions at full precision and display decimals only when useful. Use the same full-precision total for promotion and the meter. Ascension reads source facts and records attributed units. Only Odyssey’s existing XP ledger supplies player level; attribute ranks, splits and rank changes add zero entries to that ledger. From Odyssey link to the breakdown with “Attribute growth”; keep lifetime XP separately labelled.

**Read the radar and history.** Default to the table. The radar plots ranks on labelled axes with one common radial scale from zero to the highest displayed rank (minimum scale 5). Print the scale and the cutoff. When selecting a comparison period use the same scale for both snapshots. Offer a choice of up to eight axes for legibility; every custom attribute remains in the table. No combined score derives from polygon area. The table gives rank, lifetime units, next threshold and period change. History rows show event date, source, rule version, gross units, cap reduction, share, final units and evidence. Source corrections recompute affected days using the original mappings and show the before/after delta. Rest leaves totals unchanged. Off periods earn nothing; re-enabling resumes prospectively.

## Accessibility

The semantic table is a complete alternative to the radar and is available from the same heading. Distinguish compared series by label and line style. Provide named show/hide controls and per-row source links. Support keyboard operation, forced colours, narrow screens and motion.none. Every action has a 44 × 44 CSS px minimum target. Announce deliberate mapping saves; passive updates and rest days stay quiet.

## Open questions

The rates, caps, curve and eight-axis radar limit are proposed product defaults. Historical source availability determines the earliest reliable entry. No new visual token or shared component is required.
