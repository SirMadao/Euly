# Sanctuary timer

## Purpose

Start a focused block against one subject or activity. See the current phase, time credited today and when the work happened. A break keeps the session open and contributes zero study or practice time.

## Layout (ASCII wireframe)

```text
Sanctuary / Focus timer
+------------------------+------------------------------------------+
| Subjects & activities  | [Stopwatch] [Timer] [Pomodoro]           |
| (o) Maths       45m    | Maths                         Focusing   |
| ( ) Computing   20m    |                00:45:12                  |
| ( ) Piano       15m    |             [Pause] [Finish]             |
+------------------------+------------------------------------------+
| Today's focus                                           1h 20m    |
| 04:00 |    aa   --  b    ccc                    | 04:00 next day  |
| [Show intervals]                                                  |
+-------------------------------------------------------------------+
```

Letters represent subject-coloured focus intervals, dashes a break and spaces untracked time. Under App frame, give Activity list one share and the timer two shares of the wide row. The total and strip span both. In compact layout put the readout and its controls first, followed by the list, total and strip. While idle, the readout prompts “Choose a subject below” if no subject is selected. Use the shell clock sizes and panel spacing.

## Components (map to shadcn/ui names where possible)

| Shell component | Sanctuary use |
| --- | --- |
| App frame, Panel | Sanctuary heading and responsive regions. |
| Activity list | Each RadioGroup row shows the stable subject/activity name, its assigned theme swatch and credited focus today. Include zero-time rows. |
| Mode control | Stopwatch counts up. Timer counts down from entered minutes. Pomodoro alternates a fixed-duration focus block and a timed break. |
| Session readout, Action | Dominant clock, selected name, mode, phase and available controls. Use hours, minutes and seconds for the clock. |
| Metric | Today's focus is the sum of credited study and practice intervals. Sum precise durations before displaying whole minutes. Show “<1 min” for positive totals below one minute. |
| Day strip | Use layout.strip height. Focus uses the subject swatch, breaks use a dashed border mark, gaps reveal the neutral track. Show local 04:00 endpoints. |
| Feedback | Loading, local-save failure and phase completion messages. |

## States (empty, loading, error, offline, running)

| State | What the user sees and can do |
| --- | --- |
| Empty | With subjects available, show zero totals, idle readout and an empty strip labelled “No focus recorded today”. Enable Start after selection and valid mode settings. If the list itself is empty, show “No subjects or activities available” and keep Start unavailable. |
| Loading | Restore the authoritative session before enabling Start. Use placeholders for unknown totals. |
| Error | Preserve the last confirmed phase. If a transition cannot be saved, show the attempted action and Retry. Allow a failed totals read to retry independently. |
| Offline | Restore locally recorded intervals and continue timing. A successful action requires a durable local write. Label unavailable subject data and retain any known active subject. |
| Running | Show Focusing with Pause and Finish. During a manual break show On a break, break elapsed, frozen focus amount and Resume / Finish. The strip extends the current interval. |
| Complete | Timer completion freezes at zero and credits work only up to the target. Show “Timer complete” with the credited duration and a fresh Start action. |

## Interactions

- Select a subject, choose a mode and start. Stopwatch begins at zero. Timer proposes 25 minutes. Pomodoro proposes 25 minutes of focus and 5 minutes of break. Accept positive whole minutes, show a labelled error for blank or invalid input and keep Start unavailable until corrected. Lock the selected subject, mode and durations from Start until Finish or countdown completion.
- Pause closes the focus interval and opens a break at the same instant. Resume closes that break and continues from the previous elapsed or remaining focus amount. Finish closes whichever interval is open. Switching pages, losing focus or minimising the PWA leaves the phase intact.
- At a Pomodoro focus deadline, end focus and begin the scheduled break at the deadline. At its end show “Ready for next block” with Start next block and Finish. The waiting gap earns no focus or break time. During a scheduled break show Break remaining with Start next block and Finish. Starting early ends that break immediately. A manual pause during a focus block freezes its countdown until Resume.
- Persist transitions against one shared session. Repeated clicks or a second window acting on the same phase must produce one transition. Derive the clock from persisted timestamps each time the page becomes visible. After sleep, count an open stopwatch or manual break through wake-up. Bound timed phases at their deadlines. A sleeping Pomodoro can complete its scheduled break and wait for an explicit next start.
- “Today” runs from local 04:00 inclusive to the next local 04:00 exclusive. Before 04:00 use the previous date's boundary. Split focus and break contributions at the boundary for display while preserving the original session. For example, studying 03:50–04:10 earns ten minutes on each day and leaves the stopwatch at twenty minutes. Midnight alone changes nothing.
- Use actual elapsed time between the two local boundaries, including clock-change days. Position and size strip segments by their share of that interval. The interval list clips times to the displayed day, identifies continuations, distinguishes repeated local times by offset and retains entries too short to form a visible mark.

## Accessibility

Follow App frame focus, contrast and reduced-motion rules. Keep the same primary button focused when Pause becomes Resume. After a timed transition removes the focused control, focus the next available phase action within the readout. Give each clock a phase-specific accessible name. Announce starts, breaks and completions once. The interval list gives each range, phase, subject and duration in chronological order and remains keyboard accessible. Users never need to point at a narrow strip segment.

## Open questions

Should a stopwatch left running through sleep count towards study or practice? The proposed default treats it as an explicit running session, allowing work away from the PC. Timed focus always ends at its deadline.
