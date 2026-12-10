# Sanctuary history

## Purpose

Answer “What did I actually do?” for any learning day. Open History from the Sanctuary timer. Finishing a session can also lead directly to its intervals. Every correction is a draft until the user has seen its effect on recorded time.

## Layout (ASCII wireframe)

```text
Sanctuary / History                                  [Back to timer]
[Previous day]  [10 Dec 2026]  [Next day]  [Today]
Learning day: 10 Dec 04:00 to 11 Dec 04:00
+--------------------------------+-----------------------------------+
| Study 1h 10m   Practice 20m    | Trim focus interval               |
| [Day strip]                    | Maths / Study / 10 Dec            |
|                                | Start [09:00:00] End [09:35:00]   |
| Session 09:00-09:50            |                                   |
| Maths / Study                  |                         Before After|
| 09:00-09:40 Focus 40m   [Edit] | Maths focus                40m  35m|
| 09:40-09:50 Break 10m   [Edit] | Day study                  70m  65m|
|                                | Day practice               20m  20m|
|                                | All focus                  90m  85m|
|                                | [Apply trim] [Cancel]             |
+--------------------------------+-----------------------------------+
```

At layout.wide and above, keep the selected day's sessions beside the editor. Below it, expand the draft directly after its source row. Place the comparison above the commit action at every width. On narrow displays stack each metric label above its Before and After values. Keep the date and full subject name readable.

## Components (map to shadcn/ui names where possible)

| Shell component | Use |
| --- | --- |
| App frame, Action | Sanctuary remains current. Offer Back to timer, date navigation, Edit and operation-specific actions. |
| Day strip, Panel | Pair the visual record with a chronological text list grouped by session. Each row gives local dates/times, phase, activity, recorded kind and duration. Label overnight continuations. |
| Metric | Show Study and Practice for the selected day. Use ordinary labelled text in the editor for aligned Before and After comparisons. |
| Panel, Activity list | Compose the editor in a Card. Reuse the shell's labelled Input primitive for dates and times. For Move, use the single-select activity rows with name, kind and credited time for the selected day. |
| Feedback | Place validation beside its field and save or conflict messages beside the comparison. |

## States (empty, loading, error, offline, running)

| State | Behaviour |
| --- | --- |
| Empty | “No sessions on this learning day.” Show confirmed zero totals and keep the day controls available. |
| Loading | Preserve the chosen date and reserve list space. Wait for the intervals and totals from the same revision before enabling edits. |
| Error | Keep the draft and last confirmed totals. A failed write exposes Retry. A stale preview exposes Review updated totals and requires fresh confirmation. |
| Offline | Read and correct the local record. Confirm only after the correction has been saved on this device. |
| Running | Show the open session with its live phase and a link to the timer. Enable editing its intervals after Finish. Other completed sessions remain editable. |

## Interactions

**Find an interval.** Default to Today. Previous day, Next day and the labelled date field select a local 04:00-to-04:00 window. Disable navigation into future learning days. The strip clips a spanning interval for display. Edit opens the full stored interval with both dates visible. Repeated clock times carry their UTC offsets. Use actual elapsed seconds for durations.

| Action | Proposed change shown before applying |
| --- | --- |
| Trim | Adjust either or both ends inward, retaining a positive duration. Removed time becomes an untracked gap. Adjacent focus and break intervals retain their timestamps. |
| Split | Pick an instant strictly inside the interval. Show both resulting ranges and durations. Each inherits the original phase, activity and recorded kind. Display equal totals and “No change to credited time”. Either result can then be moved separately. |
| Move | Choose a different active activity. Show the source losing and the destination gaining the same duration. A moved focus interval adopts the destination's current kind. A moved break changes attribution and earns zero focus. |
| Delete | Identify the exact interval, phase and duration. The preview shows the gap and the affected totals. Use the explicit action Delete interval after review. A session with no remaining intervals disappears from the day list. |

**Compare and commit.** Show Before and After for the interval duration(s), affected activity subtotals and each affected learning day's study, practice and combined focus. Include break totals when break time changes. Show seconds whenever minute formatting would hide a difference. For a move across kinds, e.g. 20 minutes from Maths to Piano, show Study 70m → 50m, Practice 20m → 40m and combined focus 90m → 90m. For an interval spanning 04:00, render one comparison per day, including a day that would become empty. A running session elsewhere can advance the day's totals. Use the same “as at” instant on both sides of the preview.

Disable Apply for invalid or unchanged input. Cancel discards the draft. If the user navigates away from a changed draft, offer Continue editing and Discard changes in the same Panel. Save the interval changes together, then refresh the strip, History, Sanctuary and Cockpit from the committed record. Prevent double application and reject conflicting changes from another window before committing.

**Review on Finish.** Stop the clock at the Finish instant and durably record the original session first. If elapsed wall time from Start to Finish is strictly over three hours, or the session contains time on both sides of a local 04:00 boundary, show a review Panel in Sanctuary. Include start and finish, focus and break durations, and the reason or both reasons. Exactly three hours alone does not trigger it. A stopwatch continues to count through PC sleep.

Offer **Keep recorded time** and **Review and trim**. Review opens the just-finished session in History, including its intervals on either side of 04:00. Select the last interval initially and let the user choose another. Apply the ordinary trim preview and confirmation. Closing the prompt, cancelling the draft or restarting Euly preserves the full original record. Never infer how much of a sleeping PC's elapsed time was spent working.

## Accessibility

Give each Edit action a name such as “Edit Maths focus, 09:00 to 09:40”. Move focus to the draft heading on open and back to the row after cancel or save. After deletion use the next interval, then the day heading if none remains. Label Before and After in text for every amount. Announce the committed change once. All four corrections work with a keyboard, including entering a split time without pointing at the strip.

## Open questions

The proposed Finish threshold uses total elapsed session time, including breaks. This catches a session accidentally left open on a break. Focus and break amounts appear separately so the user can judge the record.
