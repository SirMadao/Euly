# Sanctuary · Session review

## Purpose

Let Dan decide which time to keep when a stopwatch may have run longer than intended. Finish stops the clock and saves the original record. Keeping or applying a correction settles the XP. In between, Cockpit and Sanctuary both say **“Saved · awaiting review”**.

## Layout (ASCII wireframe)

```text
Sanctuary / Review session                           [Back to timer]
Maths / Study                   11 Dec 03:40-04:20 GMT / 40m focus
Review requested: this session crossed 04:00.

Learning day     Recorded focus    Already settled*    If kept*
10 Dec                    20m              230 XP        245 XP
11 Dec                    20m                0 XP         20 XP
* Day totals. This session would add 35 XP across the two days.

[Keep recorded time]  [Review and trim]  [Review later]

Cockpit / Current session (while running)
Maths / Focusing   00:40:00                          [Open Sanctuary]
Provisional session XP   +35 if finished now
Lifetime XP              [settled total]
```

At layout.wide, put the original record and its dated intervals beside the day-by-day impact. In a correction draft put Before and After in the same Panel, above Apply. At compact widths stack one learning day at a time and repeat the metric labels. Keep the reason for review and the confirmation action in normal reading order. Rows above illustrate a single valid stopwatch with no breaks or overlaps.

## Components (map to shadcn/ui names where possible)

| Shell component | Use |
| --- | --- |
| App frame, Panel | Sanctuary stays current. Show the activity, kind, recorded start/finish, focus, breaks and review reason. An inline Panel holds the draft and its comparison. |
| Session readout, Metric | Cockpit shows the existing live clock and one text estimate. Level Badge, level fraction and XP Progress consume settled XP only. |
| Day strip, Activity list | List exact intervals behind the strip. Reuse History's single-selection activity rows for a move. Include written kind beside each destination. |
| Action, Feedback | Keep recorded time, Review and trim, Review later, Apply correction, Cancel and scoped recovery actions. Use the shell's labelled date/time Input in the editor. |

Resolve roles against v2. Only a running readout uses tint.panel.{subject} and active-elevation. Use neutral surface, text and text-muted for the comparison. An unresolved time uses warning with explicit text. Reserve xp.fill and xp.track for confirmed progress. Signed numbers and labels distinguish additions and reductions without colour.

## States (empty, loading, error, offline, running)

| State | Presentation and available action |
| --- | --- |
| Empty | With no pending review, show “All sessions reviewed” and Open history. If a saved link points to a settled review, show the confirmed result. |
| Loading | Restore the original intervals, review state and settled ledger at one revision. Keep placeholders for unknown values. Enable confirmation once the preview is complete. |
| Error | A failed Finish save retains the recorded Finish instant for Retry and shows “Finish time not yet saved”. A failed settlement retains the original and draft. Unresolved timestamps show their own diagnostic below. |
| Offline | Review and settle from durable local facts. If information needed for the comparison is unavailable, keep the pending record and offer Review later. |
| Running | Cockpit displays “Provisional session XP · +N if finished now” below the compact readout. Breaks freeze the estimate; a reached daily cap may yield +0 with a cap explanation. |
| Pending / settled | Pending has a Review session link in Cockpit and History, even after restart. Settled shows the actual credited amount and View XP history. |

## Interactions

**1. Stop and decide whether to prompt.** Validate the captured timestamps first. For a valid stopwatch, review when elapsed time from Start to Finish, including breaks and sleep, exceeds three hours or when it contains time on both sides of a Europe/London 04:00 boundary. Display both reasons if both apply. Exactly three hours alone does not trigger review. A finish exactly at 04:00 belongs to the preceding day for elapsed-time credit; a start exactly there belongs to the new day. Midnight alone leaves the day intact. Short valid sessions outside the trigger settle normally. For a pending session, Review later or closing the window keeps the clock stopped, original intervals saved and XP pending.

**2. Explain the estimate.** Use eligible focus milliseconds, exclude breaks and overlap already credited elsewhere, and round to whole minutes once per learning day. Use actual elapsed time on clock-change days. If local times repeat, include BST/GMT offsets. Show a row for every affected day, including intervening days in a multi-day session. Use the difference between cumulative day awards before and after applying the session: first 240 minutes at full rate, next 240 at half rate, then no further focus XP. Show a zero-cap result as “0 XP · daily limit reached”. A running countdown estimates no further than its deadline; a Pomodoro shows provisional credit for the current focus block only, with completed awards in settled totals. With gamification off, show the same time review and omit XP amounts and reward messages. Honour any off period inside a session.

**3. Keep or trim.** Keep recorded time accepts the displayed impact. Review and trim opens the original interval list with both dates visible. Move either end inward and preview every affected day before Apply. Removed time becomes an untracked gap. Cancel returns to the intact pending record. In the sketch, trimming the finish to 04:05 leaves the old day at 20 session minutes and cuts the new day from 20 to 5. Candidate awards go from +35 to +20: old day +15 in both previews, new day +20 → +5. The previously settled baseline stays at 230 and 0 until commit. Show exactly that distinction between “If kept”, “If trimmed” and “Already settled”.

**4. Preview attribution.** From an interval, use History's Move action. If only part changes activity, preview a split first. A split with identical attribution preserves overlap precedence and adds zero credited time. Example: with 40 minutes of Maths study and 10 of Piano practice on a day, moving 15 credited minutes from Maths to Piano gives Maths 40 → 25, Piano 10 → 25, Study 40 → 25, Practice 10 → 25 and combined focus 50 → 50. With all 50 minutes eligible at full rate, day XP is 50 → 50. List any changed source or attribute allocations separately when mapped. For a break, show the changed break attribution with zero focus credit. If overlap, a cap or a crossed boundary affects other entries, include them in the same comparison. A move requires explicit Apply even when day XP is unchanged.

**5. Resolve uncertain time.** Show “Time needs checking · XP pending” ahead of normal review. State the actual contradiction, for example “Recorded finish 12 Dec 09:00 GMT is later than the current time, 11 Dec 10:00 GMT” or “Finish 10:05 GMT is earlier than start 10:15 GMT”. Preserve the observed timestamps and any known-good segments. For the disputed span use “Duration unknown” and “XP unavailable”. Exclude it from settled totals and never turn it into zero-length focus, an absolute difference or an inferred sleep interval. Disable Keep while the contradiction remains. Offer Check device clock and recheck, Enter corrected times, or Review later. Enter corrected times requires explicit dated inputs for the affected boundary, an ordered, non-future result and a fresh preview. Retain the original observations with the correction. Ordinary PC sleep with consistent instants counts as elapsed stopwatch time.

**6. Publish once.** Preview against a named local revision and common as-at instant. If facts change before Apply, show the difference and ask for confirmation again. Save the chosen intervals, review decision and ledger revision consistently. A repeated click, retry or second window sees one settled result. Refresh Cockpit, History and XP history from that revision. Corrections to an already-settled session show old and revised awards, including cap redistribution, through the same preview.

## Accessibility

Read comparison values with their day, metric and state, such as “10 December, settled 230 XP, 245 XP if kept”. Use semantic rows or labelled groups. Keep all intervals available as text. Focus the review heading after Finish, the invalid field after validation and the receipt after settlement. Restoring a pending review must not steal focus on launch. Announce phase and save outcomes once; keep clock ticks and changing projections out of live regions. Respect forced colours, shell focus outlines, target sizes and reduced motion.

## Open questions

Proposed default: delayed review preserves the original session indefinitely until Dan makes a decision. A corrected-clock record retains both observed and accepted times. No new shared component or v2 token is proposed.
