# Cockpit Today

## Purpose

Answer three questions on arrival. What am I working on? What is due today? What should I tackle next? Keep quick capture within reach while a session is running.

## Layout (ASCII wireframe)

```text
Cockpit / Today                         Thu 10 Dec
+--------------------------------+------------------------------+
| Maths                 Focusing | Today's totals               |
| Stopwatch             00:45:12 | Study  1h 05m  Practice  15m |
| [Open Sanctuary]               | Level 6    180 / 300 XP      |
+--------------------------------+------------------------------+
| Calendar                       | Academy revision priorities   |
| 09:00-10:00  Maths             | 1. Integration by parts       |
| 13:30-14:00  Piano             | 2. Graph traversal            |
|                                +------------------------------+
|                                | Forge practice suggestions    |
|                                | 1. Left-hand scales           |
+--------------------------------+------------------------------+
| Quick capture                                                 |
| [Write a note...                                       ]      |
| [Save]                                                        |
+---------------------------------------------------------------+
```

Use App frame wide and compact layouts. Give the readout and totals equal shares of the first row. Below, put Calendar on the left and Academy then Forge on the right. Quick capture spans both. On narrow displays, stack in this reading order: timer, totals, level, calendar, Academy, Forge, capture. Keep calendar titles wrappable and use the compact clock size.

## Components (map to shadcn/ui names where possible)

| Shell component | Cockpit use |
| --- | --- |
| App frame, Panel | Route heading “Today”, learning-day date and section headings. |
| Session readout, Action | Compact Sanctuary mirror with subject, mode, phase, clock and Open Sanctuary. When idle, show “No active session” and Choose an activity. Both links open Sanctuary. |
| Metric | Separate study and practice values. Level with current-level XP earned / XP needed to advance, as supplied by the level data. Draw Progress only when the denominator is known and positive. |
| Agenda list | All-day events first, then timed events in start-time order. Display a local time range and title. |
| Priority list | Up to three Academy priorities and up to three Forge suggestions in their source ranking. Include a short reason if supplied. Rows open the corresponding item when addressable, otherwise its workspace. |
| Capture | Persistent visible label “Quick capture”, plain-text input and Save. |
| Feedback | Per-panel placeholders, stale or unavailable data labels and retry actions. |

**V2 appearance.** Resolve roles through [visual-language.md](../visual-language.md). Preserve the shell's panel order and all existing loading and offline behaviour.

| Existing region | Placement and resolved tokens |
| --- | --- |
| Compact Session readout | Put a subject.{key} swatch immediately before the named activity, with written phase alongside. Focusing alone uses tint.panel.{key} and active-elevation. Keep size.clock-compact in text. On a break use surface, text-muted phase and no glow. Idle, error and unavailable subjects use neutral surface. Reserve the large arc for Sanctuary. |
| Today's totals | Neutral Metric surface. Use typography.size.page for tabular study and practice amounts and size.body for units. Explicit kind labels identify each total. |
| XP and level | Inside the existing Metric place a Badge above Progress: “Level 6” in level.ink on level.surface. Below it place the current-level XP fraction in text-muted. Use xp.fill over xp.track with a border outline. During an earned level-up show the accent-gradient as a layout.ring-thick leading-to-trailing line on the neutral surface below the badge for motion.reward; preserve the slot's height so the card stays still. |
| Agenda and priorities | Keep Cards on surface. A row linked to exactly one known Euly activity may use its subject.{key} swatch before the text. Leave all-day categories, calendar-provider colours and multi-subject suggestions neutral unless there is an explicit activity match. |
| Quick capture | Ordinary surface, border field, text and focused outline. Save uses accent with on-accent. Keep “Saved to Inbox” as a brief written status. |

On narrow displays the badge, numeric fraction and track travel with the totals. The strip, badge and XP bar are decorative or supplementary to the accessible values. Avoid duplicate XP and level announcements. A reduced-motion preference changes the badge and bar immediately and suppresses the level-up line. Rarity colours are reserved for achievement records; this screen introduces no achievement feed.

## States (empty, loading, error, offline, running)

| State | Presentation and recovery |
| --- | --- |
| Empty | Show verified zero totals. Empty sections read “No events today”, “No revision priorities” or “No practice suggestions”. Missing level data reads “Level unavailable”. |
| Loading | Load sections independently. Skeletons stand in for unknown values. Restore session state before declaring the timer idle. Capture stays usable when its own storage is ready. |
| Error | Retain confirmed values with a status label. Place Retry within the affected panel. A failed save preserves the capture text and focus. |
| Offline | Use locally saved data. Mark cached calendar, rankings and XP with “Last updated” and their known time. If age is unknown, say “Saved copy”. Show “Unavailable offline” for missing data. Save captures locally when possible and confirm “Saved on this device”. |
| Running | Reflect Sanctuary transitions immediately. Only the active study or practice total advances. A break displays its own clock and freezes both totals. Show “Ready for next block” when a Pomodoro is waiting. |

## Interactions

- Use Sanctuary's 04:00 learning day for the date, timer and totals. Sum focus intervals by their activity's study or practice classification, exclude breaks and apply Sanctuary's duration formatting. Recalculate on wake, route return and day rollover. A calendar event or a recommended item alone earns no time.
- Include timed events overlapping the learning-day window. A 01:00 event after midnight appears with “next day” beside its time. Mark a clipped event “Continues from earlier” or “Continues later”. For all-day events, use the calendar date naming the learning day and respect the source's exclusive end date. Keep all-day and timed entries distinct.
- Academy and Forge own ranking. Preserve their order and any ties as supplied. On return from a destination, restore the invoking link's focus when it still exists.
- Open Sanctuary shows the current session or idle selector. Starting or changing a session happens there. Opening another panel or saving a capture leaves timing intact.
- Save becomes available for non-blank capture text. Enter inserts a line break. During save, prevent duplicate submission. Clear the field only after confirmed persistence, announce the result and return focus to the field. Retry the same pending save after an uncertain response without creating a second note.

## Accessibility

Use a labelled section for each panel, lists for events and priorities, and distinct accessible link names including the item title. Keep timer seconds and derived totals out of live announcements. Expose XP as a readable fraction with its level. Preserve the document order shown for the compact layout at all widths. Users can reach Save and each destination by keyboard at browser zoom.

## Open questions

V2 proposal: adopt the theme, instrument, icon and reward tokens in the change table in [visual-language.md](../visual-language.md). All placements reuse existing shell components.

The proposed ranking limit is three entries per source. Confirm whether Academy and Forge already supply a shorter curated list. Confirm the existing quick-capture destination and XP field semantics before binding real data.
