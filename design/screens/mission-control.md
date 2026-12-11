# Mission Control

## Purpose

Help Dan turn a long-term goal into a choice about this week and today. Every milestone answers “What would count?” and “Where can I see it?” An A* ambition can guide preparation while the eventual grade remains unknown.

## Layout (ASCII wireframe)

```text
Cockpit / Mission Control                     [Add goal]
Daily top three · Friday                      [Choose priorities]
1  Review complex roots     Further Maths     [Open in Academy]
2  Practise rook endings    Chess             [Open in Forge]
3  Available                                  [Choose]

Goals                         This week · Monday to Sunday
A* in Further Maths           Calendar commitments       [Refresh]
2 of 3 milestones met         Planned learning blocks    [Open Chronos]
[View evidence]               Unscheduled intentions     [Plan a block]
1600 rapid · Chess
Latest rating 1512 / 1600
```

Illustrative data. Enter from Cockpit. At layout.wide, top three spans the page above goals and week panels. Selecting a goal opens its milestone list, evidence and linked plans at a stable address. On narrow screens stack top three, goals and week; use a dated Agenda list for the week. Back restores the selected date and goal.

## Components (map to shadcn/ui names where possible)

App frame and Action for navigation; Priority list for the ordered top three; Panel and Metric for goals and measured milestones; Agenda list for Calendar commitments and Chronos blocks; shell Label, Input and RadioGroup primitives for goal and source selection; Feedback for stale, missing or pending data. Use v2 surface, text, text-muted, accent, border and focus. Reserve warning for an actionable data problem. A quieter week uses ordinary text.

## States (empty, loading, error, offline, running)

| State | Behaviour |
| --- | --- |
| Empty | “What would you like to work towards?” offers Add goal. Today can contain zero to three priorities. A goal without a source reads “Choose a measure”. |
| Loading | Keep goals and local intentions visible. Give pending source metrics their own loading state. |
| Error | A removed criterion or ambiguous subject mapping shows its last known label, observation time and Reconnect. Mark the roll-up partial. |
| Offline | Local plans remain editable. Show Calendar’s last fetch and source observation dates. Unavailable Calendar time reads “Availability unknown”. |
| Running | A matching top-three item links to the Sanctuary readout. Provisional time is labelled separately; milestones update on settlement. |

## Interactions

**Define a goal.** Set a title, optional horizon and intended outcome. Add ordered milestones. For each choose a stable source identity, scope, measure, comparator, target and measurement window. Preview the current numerator, denominator or measured value before saving. Reordering affects presentation. Changing a source, threshold or period shows the before/after result for confirmation.

| Example milestone | Source and calculation | Display and drill-down |
| --- | --- | --- |
| Review every mapped Further Maths topic once | Academy distinct reviewed topics / valid subject roster. Preserve its strand scope and data-quality flags. | “31 of 49 reviewed · last synced Thursday”. Open the remaining topic list. Missing rows make the result provisional. |
| Record 8 hours of Further Maths in the selected term | Sanctuary settled Study spans mapped to that subject, overlap-resolved, split on 04:00 Europe/London. | “5 h 20 min of 8 h”. Open filtered History. Breaks and unresolved time have separate labels. |
| Demonstrate the rook-ending criterion | Forge studio, criterion identity, definition version and qualifying evidence. | “1 of 2 required positions demonstrated”. Open the takes. A revised criterion offers Keep original or explicitly switch with impact preview. |
| Reach 1600 rapid | Forge rating measurement for one provider and rapid pool. Use a dated verified-by-source or labelled self-recorded measurement. | “Highest recorded 1604 · 9 March; latest 1588”. A reach-once milestone retains its evidence; a maintain target must specify its own window. |

Show the goal summary as “2 of 3 milestones met” with their names. Different units remain separate. For “A* in Further Maths”, preparation milestones can all be met while the outcome reads “Result pending”. Show the grade only when a linked result record exists. Where no result source exists, retain the aspiration as written. Manual text, planned time and checking a plan item cannot supply a percentage or satisfy a milestone.

**Plan the week.** Use the London learning week from Monday 04:00. Show Google commitments read-only, with their original calendar dates and all-day labels. Dan picks a goal milestone, gives the intended action a name, and optionally schedules it in Chronos. Both screens reference the same plan ID. Scheduling or moving a local intention never edits Google by itself. Distinguish “Scheduled”, “Unscheduled” and “Source unavailable”. The weekly plan can remain intentionally sparse.

**Choose today’s three.** Select a date, choose up to three distinct actions from milestones, weekly intentions or Academy/Forge suggestions, and order with Move up/down. Selecting a fourth asks which entry to replace. Show why each suggestion appeared and its destination. Dan can mark the planning action done, defer it to a chosen date or remove it. A priority’s planning status and its linked evidence appear separately. One session supporting two milestones keeps its original duration and XP. At 04:00 the new day starts with its own list; offer yesterday’s open items for explicit rescheduling. Rest is a valid empty plan.

## Accessibility

Use one route heading, named landmarks, ordered priorities and text status before source links. Give reorder actions the priority title and restore focus to the moved row. Controls meet layout.target in both dimensions (44 × 44 CSS px). Use the shell focus ring, forced-colours indicators and motion.none. Announce a saved plan or source correction once. The list alternative exposes the complete week without dragging or interpreting colour.

## Open questions

Proposed roll-up is an unweighted count of evidenced milestones. The goal’s actual outcome has its own source. Chronos owns the shared scheduled block and its Google write confirmation. All views compose existing shell components and v2 tokens.
