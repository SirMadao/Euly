# Chronos

## Purpose

Give Dan a realistic place in the week for the next topic or studio practice. Google Calendar supplies commitments, Academy supplies revision reasons, and Sanctuary supplies actual focus time. A planned hour is an intention until the timer records it.

## Layout (ASCII wireframe)

```text
Mission Control / Chronos             [Previous week] [This week] [Next]
[Week] [Agenda]               Europe/London           [Refresh calendar]
Suggested study                           Selected day · Wednesday
FM1 · Topic from Revise next               09:00–10:00  Calendar commitment
28 days since review · difficulty 4        10:15–11:10  Local study block
[Find a slot]                              2 × 25 min focus · 5 min break
                                           [Edit block] [Open Sanctuary]
Week comparison                            [Review Google Calendar write]
Planned focus   50 min    Credited focus   41 min    [View sessions]
```

Enter via Mission Control’s weekly plan. At layout.wide, show suggestions beside the seven-day week; selecting a block opens its details below the day heading. Narrow widths default to the dated Agenda list. Both views expose identical commitments, suggested slots, local plans and conflicts. Offer date, time and duration fields wherever moving or resizing a block would otherwise require dragging.

## Components (map to shadcn/ui names where possible)

Use App frame, Action, Panel, Agenda list for time-ordered rows, Priority list for suggestions, Metric for planned/actual figures, Session readout for the active session and Feedback for conflicts. Reuse Mode control’s RadioGroup, Label and Input primitives for stopwatch, timer and Pomodoro settings. Compose the calendar-write preview from a Panel with named confirm and cancel Actions. V2 text, text-muted, accent, border and focus identify controls. Use subject swatches plus written labels. Reserve active-elevation for the real running session.

## States (empty, loading, error, offline, running)

| State | Behaviour |
| --- | --- |
| Empty | New users can create a local block immediately. Offer Connect calendar and Open Academy. Show “Availability unknown” until calendar selection is loaded; a verified empty day reads “No calendar commitments”. |
| Loading | Preserve the selected week, previous fetch time and existing local plans. Fetch the visible week, including recurring instances and all selected calendars. |
| Error | A failed calendar read marks affected availability unknown. A denied write leaves the local plan available and shows its publication state. An unconfirmed API result offers Check calendar before retrying. |
| Offline | Create or edit local plans alongside the last cached agenda. Label its age and calendar selection. Keep proposed writes local until an online preview and fresh confirmation. |
| Running | Start is explicit. If Sanctuary already has a session, show its readout and Open current session. Rescheduling a plan never moves, pauses or closes the real timer. |

## Interactions

**Place a block.** Select subject or practice activity, optional Academy topic or Forge skill, local date, start, timing mode and duration. Present exact start/end, planned focus and planned breaks. Working week is Monday 04:00 to Monday 04:00 Europe/London. Place all-day events on their Google calendar dates. Label events crossing midnight with both dates. Split planned/actual contributions at local 04:00, retaining one block identity. Handle clock changes explicitly: reject nonexistent spring clock times and ask which occurrence of a repeated autumn clock time Dan means, showing BST/GMT.

“Find a slot” offers gaps inside the learner’s chosen availability that fit the entire elapsed block, including breaks. Treat busy and out-of-office entries as occupied, free entries as available, and show all-day busy commitments. Explain an overlap and allow an explicit local override. Re-fetch before publishing a slot. Calendar time is read-only by default. Saving a local block also updates Mission Control’s week through the shared plan ID.

**Use Academy suggestions.** During the supplied exam window, **12 May to 21 June 2027 inclusive**, use the next confirmed relevant paper date from Academy. The window alone supplies no individual paper dates. Show board, paper, date, countdown, topic and both Revise-next inputs. Example: “28 days since review + 3 × (4 − 1) = 37”. Keep Academy’s ordering within the selected paper scope; exam proximity narrows relevance without silently changing the score. Further Mechanics 1 and 2 use their own mappings. Offer taught, never-reviewed topics separately, with the reserved discovery choice when available. Unknown or conflicting records link to Check Sheet record. For a missing paper date offer ordinary revision suggestions. Retire a past paper from upcoming suggestions. A suggestion becomes a local plan only when Dan selects a slot and saves.

**Pomodoro settings.** Choose focus length, short break, number of focus rounds and, optionally, a longer break after a named round. Require positive whole minutes for focus and rounds; show the break length and allow zero for a continuous block. Include breaks between rounds only. Example: 10:15 start, two 25-minute focus rounds with one 5-minute break → 50 minutes planned focus, 55 minutes occupied, finish 11:10. Preview each segment before saving. Open Sanctuary with the chosen activity and settings; pressing Start creates the session. Pauses and actual breaks follow Sanctuary’s records.

**Google writes require a separate decision.** “Save local plan” touches only Euly. “Add to Google Calendar” opens a preview naming account, writable calendar, event title, date, start/end, timezone, visibility and fields to send. Omit private learning notes by default. Request the necessary write permission only on this path. A final action names the operation and destination. Updating or removing an Euly-published event requires its own before/after preview and confirmation. Other commitments open read-only. Removing a local plan offers an explicit, separate decision about its published event.

Keep the remote event ID and calendar identity. Reconcile an uncertain response with that identity before retrying so a timeout cannot duplicate the event. If the remote event changed, show both versions, re-read availability and ask for a new decision. If access expired, preserve the local plan and offer reconnect. A published block appearing in the Google feed occupies the week once.

**Compare planned and actual.** Keep planned focus and occupied time separately. For a linked Sanctuary session, use overlap-resolved, settled focus of the intended activity with breaks removed. Show credited minutes within the scheduled interval and linked focus outside it separately. If launched elsewhere, offer candidate sessions matching activity and time for Dan to confirm. When plans overlap, allocate each credited instant to at most one plan; show ambiguity until resolved. Distinguish “No linked session”, a true zero, and “Awaiting settlement”. Unscheduled practice remains visible in its own row. A 50-minute focus plan with 41 settled minutes inside and 6 outside reads “41 of 50 planned minutes · 6 additional minutes”. Corrections refresh the comparison and source links. Completed blocks retain their original plan for comparison; rescheduling a future block updates its plan version. Use neutral wording for unused blocks and allow explicit rescheduling.

## Accessibility

Every block has a keyboard-accessible agenda entry with date, time, timezone, subject, source, conflict status and actions. Give duplicate event titles distinct accessible names using date and calendar. Preserve focus on the edited block or write result. Use labelled controls, 44 × 44 CSS px targets, text with subject colours, forced-colours outlines and motion.none. Announce one save or conflict; elapsed seconds stay outside live regions.

## Open questions

Proposed defaults are explicit matching for independently started sessions and counting only in-window credited minutes towards the scheduled target. The supplied exam window frames planning; verified individual dates come from Academy. Calendar write support requires optional write authorisation and remote revision checks. No new token or shared component is proposed.
