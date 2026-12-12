# Academy · v3 polish

Scope: Academy.tsx on main at afedba6. Preserve the Sheet read and confirmed write flows.

## Panel order

**Wide (layout.wide).** Tracker connection/sync and subject controls span the page. Pair subject summary with Exam papers; pair Revise next with Topics below. Records to check follows both columns when present.
**Compact.** Sync → subject, strand and paper controls → summary → Revise next → Exam papers → Topics → Records to check. Topic detail replaces the dashboard; Back returns to the selected subject.

## Panel contents

- **Sync and scope.** Show saved tracker state, last fetch and existing read/refresh action. Show strands for Further Maths and paper scope only where the route offers it. Keep unmapped paper options visibly disabled.
- **Subject summary and exams.** Lead with reviewed/total and Sanctuary study time this learning day. Label provisional roster counts. Keep whole-subject coverage labelled when scoped. Exams use saved paper, date, session, duration and countdown.
- **Revise next and Topics.** Keep ranked topic reference, name, days and difficulty together. Preserve the separate topic groups and taught state for never-reviewed topics. Rows needing Sheet repair stay in Records to check.
- **Detail.** Keep the stored topic fields and notes above Mark reviewed. Preserve the existing before/after confirmation and uncertain-write reconciliation.

## Token assignments

Resolve colour names below relative to the active theme group, e.g. `theme.cockpit.dark.surface`. Use the same suffixes for Minimal and light mode.
Page `canvas`; Panels and inputs `surface`; inset, hover and neutral selected rows `surface-raised`; essential outlines `border`. Headings, values and body `text`; dates, units and secondary labels `text-muted`.
Links and selected rules `accent`; primary button `on-accent` on `accent`; keyboard outline `focus` with `layout.ring` and `layout.ring-gap`. Feedback uses `warning` for uncertainty and `danger` for failure, with written status on `surface`.
Subject swatch uses the linked activity’s `subject` colour and the current subject uses its matching selected tint, e.g. `subject.violet` and `tint.selected.violet`. Without a linked activity use `surface-raised`. Numbers use `typography.family.clock`.

## States

**Empty.** Offer Connect your tracker or Read my Sheet according to configuration. For an empty paper shortlist offer Clear scope. Missing linked study time is a dash with its explanation.
**Loading.** Keep the saved snapshot and its timestamp visible during refresh. On first read, reserve panel space without showing zero coverage.
**Error.** Keep the prior readable snapshot on fetch failure. Invalid headers block only that subject. An unconfirmed write offers Check again before any repeat submission.
