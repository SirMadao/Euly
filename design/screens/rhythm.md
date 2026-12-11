# Rhythm

## Purpose

Help Dan answer “What was my morning like, and what would I like to do next?” Rhythm brings sleep, wake times and repeatable routines into one daily view. A record always says how Euly knows it happened. Dan can leave a day blank or choose rest without creating a debt to clear tomorrow.

## Layout

Open Rhythm from a secondary link in Cockpit. Keep the five primary destinations in their existing order. The page header shows Rhythm, the selected learning date, Previous day, Today and Next day.

| Region, in reading order | Example for Friday 11 December |
| --- | --- |
| Day plan | Friday 11 December · Routine day · Choose rest day |
| Sleep and wake | Bedtime Thu 23:15 · Woke Fri 07:05 · 7 h 50 min between entries · Entered by Dan · Edit times |
| Morning routine | “Have breakfast” · Mark as done. “Practise piano for 10 minutes” · 12 min recorded in Sanctuary · View session |
| Evening routine | “Choose tomorrow’s first task” · Open · Mark as done |
| Recent days | Thu 10 Dec · Rest day. Wed 9 Dec · Morning routine, 2 of 3 steps recorded. Tue 8 Dec · No entries. Select a date to open its record. |

At layout.wide, place the routines in the main column and sleep and recent days alongside. At compact widths, follow the table’s reading order. Wrap the day controls. Manage routines opens a separate Panel within the same frame and returns Dan to the selected day.

## Components

Use App frame, Panel and Action for navigation and editing. Agenda list presents routine steps and recent days. Metric displays the interval between bedtime and waking when both are known. Compose labelled native date and time inputs, RadioGroup and Label from the shell catalogue inside Panel. Feedback handles pending saves, unavailable sources and errors.

Use the v2 theme’s canvas, surface, text, text-muted and accent roles in both visual styles. On a rest day use ordinary body text on surface. A source link carries the activity name in text. Use the shell’s tabular numerals for times and its existing focus and target tokens.

## States

| State | Screen behaviour |
| --- | --- |
| Empty | “What belongs in your morning?” Offer Create routine and Record sleep or wake. A day with no scheduled steps says “Nothing planned”. A scheduled day without entries says “No entries yet”. |
| Loading | Keep the date and saved manual entries visible while linked records load. Show “Checking Sanctuary” on the affected step. |
| Error | Keep unsaved times or step text in place. A source error shows “Couldn’t check this step” with Retry. It leaves completion unknown. |
| Offline | Saved routines, manual entries and settled local sessions remain usable. Identify any unavailable source beside its step. Confirm a manual entry once its local save succeeds. |
| Running | A matching live timer shows “Piano session running · Open Sanctuary”. Completion is assessed after settlement. Navigating or marking rest leaves the timer under Sanctuary’s control. |
| Rest | Show “Rest day” and Resume routine day. Keep any recorded times or activities readable. Omit planned steps from completion summaries for that day. |

## Interactions

1. **Define a routine.** In Manage routines, give a morning or evening routine a name, select weekdays and add ordered steps. Each step uses either Dan’s check-in or a named Sanctuary activity with a positive whole-minute target. Show the rule before Save, for example “At least 10 credited minutes of Piano on this learning day”. Morning and evening are ordering labels. A step that needs a particular time of day uses a manual check-in in this design. Move up and Move down work without dragging. Schedule edits apply from the selected effective day forward, preserving earlier records.
2. **Record sleep and wake.** Accept either timestamp on its own. Ask for actual civil date and Europe/London time at both ends. Group an overnight pair under the learning day of waking, with both civil dates visible. An unpaired bedtime remains a pending entry that Dan can complete the next day. A Friday 03:30 wake belongs to Thursday’s learning day. A 04:00 wake starts Friday’s. Earlier-than-bedtime wakes require a date correction. At an autumn clock repeat ask which occurrence Dan meant. Explain a nonexistent spring time beside the field. Calculate elapsed time from the confirmed instants. Call it “time between entries” because bedtime alone cannot establish sleep duration.
3. **Read the evidence.** Sum settled, credited Sanctuary intervals for the selected activity inside the 04:00–04:00 Europe/London learning day. Exclude breaks and unresolved time, split at the boundary, and follow Sanctuary’s allocation when intervals overlap. A stopwatch through PC sleep follows Sanctuary’s credited-time rule. Device suspension, first app use and timer activity never supply sleep or wake entries. View sessions lists the exact contributions.
4. **Correct a record.** Dan can undo a manual check-in or edit sleep and wake times. For a linked step, open the source for correction. If a session trim changes Piano from 12 to 8 minutes, show “8 of 10 min · updated after session edit” with its source. Refreshes replace the derived total. Repeated saves of one check-in leave one record.
5. **Choose rest.** Choose rest day previews which routines will be set aside. Existing entries stay visible. Resume routine day reapplies that date’s saved plan. Recent days uses dated descriptions instead of a streak or success percentage. A rest day or an unrecorded day never becomes a failed day.

## Accessibility

Use visible date, time zone, provenance and units. Give repeated controls specific names such as “Mark Have breakfast as done”. All actions meet layout.target (44 CSS px) in both dimensions. Preserve keyboard focus on the moved step after reordering. Announce a saved entry or rest change once. Keep timer updates out of live regions. At 320 CSS px and 200% zoom, allow every date, step and source label to wrap. Use shell focus treatment, forced-colour outlines and reduced-motion behaviour.

## Open questions

Should Dan’s first morning and evening routines start blank or include editable suggestions? Default to blank. Is a separate “Fell asleep” entry useful? Until Dan chooses to record one, the interval label stays “time between entries”. The design requires no new tokens or shared components.
