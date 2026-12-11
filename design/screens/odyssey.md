# Odyssey

## Purpose

Give Dan one place to answer “What level am I, what earned it, and where can I check?” The profile and XP history read the same settled ledger. A level describes recorded activity. Forge holds demonstrations of skill, Academy holds subject progress, and Ascension explains how activity contributes to attributes.

## Layout (ASCII wireframe)

```text
Cockpit / Odyssey                              [Game settings]
Dan · Level 2                         Lifetime XP         170
[XP bar]   50 of 306 XP towards level 3     [How levels work]
[XP history]                          [View attribute growth]

Recent XP                              Daily and weekly quests
+10 XP  Sanctuary · Maths              Finish a credited session
+10 XP  Quest · Daily session          1 of 1 · Award recorded
[View calculation]                     [See qualifying session]

Practice streak · optional             Achievements
3 active days · rest days preserved    First step · Common · [date]
[View days] [Hide streak]               [View evidence]

[Campaigns]        [Exam bosses]        [Hall of fame]
```

Illustrative profile: 170 lifetime XP clears the first 120-XP threshold and leaves 50 XP in level 2. Enter from Cockpit’s level Metric. At layout.wide use paired Panels with the profile first. Below layout.wide stack profile, ledger, quests, optional streak, achievements and other Odyssey records. Put Settings and XP history near the top in both layouts. Selecting a source or quest opens history with that filter and a return path.

## Components (map to shadcn/ui names where possible)

| Existing shell component | Use |
| --- | --- |
| App frame, Panel and Action | Profile, rule explanations, history filters, quest details, Settings and the Ascension link. Compose the source choices from shell Label and RadioGroup primitives. |
| Metric and Progress | Lifetime XP and within-level progress. Print numerator, denominator and next level beside the bar. Use v2 xp.fill / xp.track and level.ink / level.surface. |
| Priority list and Agenda list | Quest criteria, ledger rows, streak days and dated unlocks. Expand a calculation with a labelled Action. |
| Feedback and Session readout | Loading, unavailable sources and a running session awaiting Finish. Rarity tokens accompany a written tier. |

Use ordinary text and neutral surfaces for rest days and incomplete quests. Reserve motion.reward for a newly confirmed milestone while Dan is present. Restore and rebuild remain quiet.

## States (empty, loading, error, offline, running)

| State | Behaviour |
| --- | --- |
| Empty | A verified empty ledger shows “Level 1 · 0 of 120 XP” and “No XP recorded yet”. Explain one available source. An unconnected subject tracker reads “Source unavailable”. |
| Loading | Retain the last confirmed profile with its timestamp while loading a coherent revision. Avoid zeroing a known balance or announcing a temporary new level. |
| Error | Keep confirmed awards readable. Identify the failed source, unknown rule or unavailable calculation. Offer Retry and show a missing source record by its last known label. |
| Offline | Show settled local XP and dated cached facts. An unconfirmed Sheet write remains pending. Reconnect and rebuild without duplicating awards. |
| Running | Show “In progress · provisional” and Open Sanctuary. Sleep follows Sanctuary’s stopwatch rules. Breaks add no focus. Long or uncertain sessions awaiting review stay outside the settled profile and ledger. |
| Gamification off | Direct entry shows a quiet Settings link. Hide level, XP, streak, quests, rewards, bosses and attribute growth. Re-enable prospectively using existing off periods. Learning records remain available in their source modules. |

## Interactions

**Read the level curve.** Level 1 starts at zero. Advancing from level L costs 120 × L raised to 1.35, rounded to the nearest whole XP (the exponent applies to L only). Thresholds accumulate: level 2 starts at 120 lifetime XP; level 3 at 426. The profile shows lifetime XP, the current level’s earned/required fraction and the ledger revision. Open “How levels work” for the next threshold and the arithmetic. A rest day leaves the balance and level unchanged.

**Trace an award.** XP history opens on the current London learning day, 04:00 to 04:00. Offer previous/next day, All dates, activity and source. Each row gives learning day, effective time if known, award source, linked evidence, signed XP, rule/version, cap and expandable calculation. Keep filtered subtotal distinct from lifetime XP. Use one canonical row per award identity; link to the same row from every qualifying view.

| Source filter | What Dan sees |
| --- | --- |
| Sanctuary | Settled focus-time awards, with credited minutes, effective activity, daily rate bands and any capped minutes. |
| Academy | Quest awards supported by confirmed reviews, labelled “Quest · Academy reviews”. Show the contributing topics. An individual review has no standalone XP rule. |
| Forge | Quest awards supported by eligible criterion evidence, labelled “Quest · Forge evidence”. A measurement or demonstration can have an achievement or attribute effect without a direct XP award. |
| Athena | “No direct Athena XP rule is active.” Offer Open Athena and View attribute mapping in Ascension. A finished book creates no player XP by itself. |
| Quests | All earned daily and weekly quest awards, including Sanctuary-backed quests. Show the quest name and cycle. The same award found through Forge and Quests counts once in All sources. |

**Explain focus and prevent farming.** Use focus-time v2. Allocate eligible non-overlapping, break-excluded focus and split at local 04:00 before calculating XP. Pool durations across the learning day, floor to whole minutes once and round the daily XP once. First 240 minutes earn 1 XP/min; the next 240 earn 0.5 XP/min; further minutes earn zero. The daily focus maximum is 360 XP. Each chronological contribution displays its share of the daily total; ending and restarting a timer never restarts the cap. For example, advancing a day from 230 to 250 minutes changes focus XP from 230 to 245. Show “10 full-rate minutes + 10 half-rate minutes · +15 XP”. Quest bonuses use their own rule and are listed separately.

**Quests.** Name the action, progress, qualifying period and existing quest-v1 award. Daily cycles start at 04:00 Europe/London; weekly cycles begin Monday at 04:00. Link each completion to its source. Show “Complete · award pending” until a ledger entry exists, then its amount and history link.

| Cycle | Existing qualifying action | Ledger bonus |
| --- | --- | --- |
| Daily | Finish one session with at least 10 eligible credited minutes in its finishing learning day. | 10 XP once |
| Daily | Record eligible evidence for a Forge criterion. Use the recording instant for reward eligibility. | 10 XP once |
| Weekly | Record at least 10 credited minutes on each of three distinct learning days. | 30 XP once |
| Weekly | Review two distinct eligible Academy topics. A date-only review on a learning day overlapping a gamification-off period cannot establish eligibility. | 30 XP once |

The source and cycle determine the award identity. Re-syncing the Sheet, attaching the same evidence again, restoring a backup, resuming the app or opening a completed quest never adds another award for that cycle. A session may legitimately earn focus XP and complete a named quest: show the two rules on separate rows. Unfinished cycles close quietly. Corrections show the before/after and reason. A revised balance carries a correction label, with no celebration or loss message.

**Optional rest-safe practice streak.** “Show practice streak” reveals a count of qualifying active days across pauses. Use the existing weekly focus-day predicate (10 eligible settled focus minutes) for each learning day. A day can count once. A rest day preserves the count, requires no check-in and earns no XP. Days with some focus below the threshold retain their actual minutes. Other days without qualifying evidence also carry the count forward; leave the reason unstated unless Dan calls it rest. Keep an incomplete current day open until 04:00. A hidden streak or gamification-off interval incurs no penalty. There are no resets for inactivity, freezes to buy, countdowns or streak bonuses.

Example: Monday 25 min, Tuesday rest, Wednesday 12 min, Thursday 6 min → “2 active days”. Thursday’s detail shows 6 min. A later qualifying Friday becomes day 3. History names each counted day and its records. If an underlying record is corrected, explain the affected day and rebuild the count. Hide streak removes the display at any time.

**Achievements and related records.** Show criterion, rarity, original unlock date and Open evidence. A locked achievement shows its requirement; a dated unlock can appear in the hall of fame once. Titles link to the achievement that earned them. Campaign chapters, paper-specific exam bosses and return milestones keep their existing source links. Use confirmed Academy paper dates; a passed exam date records no result by itself. A quiet “Welcome back” may recognise renewed activity. Achievements, visits, streak milestones and return messages generate no extra XP.

**Ascension.** “View attribute growth” opens the attribute table with its own units, mappings and evidence. When the transition starts from a specific activity, carry that filter across. Lifetime player XP always reconciles to XP history. Mapping 40 minutes of piano across Creativity and Discipline changes the attribute breakdown only.

## Accessibility

Keep a semantic heading for the profile and a text equivalent for the XP bar. Give filters and calculations accessible names, including source and date. Use ordered, dated rows and written status for rest, provisional credit, cap and rarity. Restore focus to the originating row after a drill-down. Keep all interactive targets at least layout.target × layout.target (44 × 44 CSS px). Support narrow layouts, visible shell focus, Windows forced colours and motion.none. Announce a confirmed award or filter result once; passive clock ticks stay quiet.

## Open questions

Proposed default: hide the streak until Dan enables it. Its label “active days” explains that rest can occur between counted days. This design uses the focus-time v2 and quest v1 rules checked at main f231295. A future direct Academy, Forge or Athena award requires a versioned ledger rule before Odyssey displays it. All views use existing shell components and v2 tokens.
