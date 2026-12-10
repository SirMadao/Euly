# Activities

## Purpose

Manage the subjects and activities available to Sanctuary. Each has one name, one subject colour and one kind, Study or Practice. Open Activities from Sanctuary. The order chosen here is the order used by the timer.

## Layout (ASCII wireframe)

```text
Sanctuary / Activities                          [Back to timer]
+------------------------------+--------------------------------+
| Active activities      [Add] | Edit activity                  |
| 1. Maths           Study     | Name [Maths                  ] |
|    Rose               [Edit] | Kind  (o) Study  ( ) Practice  |
| 2. Piano           Practice  | Colour                         |
|    Blue               [Edit] | (o) Rose   ( ) Coral  ( ) Amber|
|                              | ... all twelve named swatches  |
| Archived                     | [Save changes] [Cancel]        |
| French             Study     |                                |
|    Archived                  | [Move up] [Move down] [Archive]|
+------------------------------+--------------------------------+
```

At layout.wide, use adjacent list and editor Panels. Below it, show Add's editor below the Add action and an existing editor immediately after the chosen row. Swatches and actions wrap. Archived entries follow the active list in a separately labelled section.

## Components (map to shadcn/ui names where possible)

| Shell component | Use |
| --- | --- |
| App frame, Panel | Sanctuary navigation, ordered active rows, archived rows and one inline editor. |
| Panel | Compose its fields from the shell's Label, Input and RadioGroup primitives. Use a text input for the name and two single-selection groups for kind and colour. |
| Action | Add, Edit, Save changes, Cancel, Move up, Move down and Archive. Use labelled buttons in the current Panel for archive confirmation. |
| Feedback | Name validation, save errors, archive consequences and short reorder confirmations. |

Use the existing subject keys in this order: rose, coral, amber, olive, lime, forest, teal, cyan, blue, indigo, violet, magenta. Render each with its active theme's subject token, a visible colour name and a checked indicator when selected. Use the shell control radius, focus outline and target size. Colours may be reused across activities.

## States (empty, loading, error, offline, running)

| State | Behaviour |
| --- | --- |
| Empty | “No active activities.” Offer Add activity. Keep archived records visible if present. |
| Loading | Reserve the list and editor areas. Load the persisted order and active session before enabling management actions. |
| Error | Field errors stay beside the input. Keep drafts intact on save failure. If an item changed elsewhere, show its current values and let the user review before saving again. |
| Offline | Add, edit, reorder and archive use local storage. Confirm after the write succeeds. |
| Running | Identify the current activity with “In session”. It can be renamed, recoloured or reordered. Explain beside Archive that its session must finish first. A changed kind applies from the next session. |

## Interactions

- **Add.** Start with a blank name, an unselected kind and a labelled palette selection. Choose the first unused palette key as a suggestion, cycling back to rose when all twelve are used. Require a non-blank trimmed name, kind and colour before Save. Append the new activity to the active order. Save once per activation.
- **Rename or recolour.** Preview the proposed name and swatch in the editor. Save updates the same activity identity wherever displayed, including History. Durations and interval attribution stay attached to that identity. Cancel returns to the saved presentation.
- **Set kind.** Show “Applies to new sessions. Previously recorded time keeps its kind.” Record the kind when a session starts, including for intervals resumed after a break. For example, reclassifying Guitar from Study to Practice leaves yesterday's study total intact. Moving a recorded interval to a different activity in History separately previews any change to its credited kind.
- **Reorder.** With the editor showing saved values, Move up or Move down swaps the selected activity with its active neighbour and saves that order immediately. Disable the action at its respective end. Keep focus with the moved activity and announce its new position, for example “Piano, 1 of 4”. With unsaved field edits, ask the user to save or cancel them before reordering or archiving.
- **Archive.** Show the affected name and the consequence: “Hide Piano from timer choices. Its sessions and totals stay in History.” Offer Archive activity and Cancel. On confirmation, remove it from active choices, including History move destinations. Show its name, swatch, kind and Archived label in the archived section. Existing intervals remain viewable, trimmable, splittable, movable to an active activity and deletable through History. Check the running-session restriction again when applying the archive.
- Permit one draft at a time. When leaving a changed draft, offer Continue editing or Discard changes. Persist activity changes and order together where needed. A failed or conflicting write leaves the previously confirmed order and history intact.

## Accessibility

Use an ordered list with explicit row names. Give each group a visible label, support arrow-key choice and keep the checked state visible in forced colours. The twelve names let a user choose a colour without recognising the swatch. Reordering works entirely with buttons. On successful archive, move focus to the next active activity or Add activity when the last one was archived.

## Open questions

Proposed naming rule: require unique active names after trimming and case-insensitive comparison, so the timer can distinguish choices. Allow reuse of an archived name because archived records retain their own identity and label.
