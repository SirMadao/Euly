# Inbox

## Purpose

Cockpit quick capture saves a plain-text note to the local Inbox. Return here to decide whether to keep or delete it. Open Inbox from the Cockpit quick-capture Panel. After saving a capture, leave focus in the entry field and offer Open Inbox alongside the confirmation.

## Layout (ASCII wireframe)

```text
Cockpit / Inbox                                     [Back to Today]
+-----------------------------------------------------------------+
| To triage (2)                                                   |
| 10 Dec 2026, 17:42                                              |
| Revisit the sign change in today's integration question.        |
| [Keep] [Delete] [Send to... (unavailable)]                      |
|                                                                 |
| 10 Dec 2026, 16:10                                              |
| Try the left-hand passage slowly before the next practice.      |
| [Keep] [Delete] [Send to... (unavailable)]                      |
|                                                                 |
| Sending to Athena, Forge and Academy is planned.                |
+-----------------------------------------------------------------+
| Kept (1)                                                        |
| 9 Dec 2026, 12:08                                               |
| Ask about the graph traversal example.                          |
| [Delete] [Send to... (unavailable)]                             |
+-----------------------------------------------------------------+
```

Use one reading column within the shell content area. Show To triage above Kept. Put each action group directly after its capture text. At narrow widths wrap actions in the same order and retain the full text, including intentional line breaks.

## Components (map to shadcn/ui names where possible)

| Shell component | Use |
| --- | --- |
| App frame, Action | Cockpit stays current. Back to Today returns to the quick-capture Panel. |
| Panel | Use headed Cards containing ordinary semantic lists for To triage and Kept. Each row contains its saved time, plain text and actions. |
| Action | Keep, Delete and disabled Send to... . Inline deletion review uses Delete capture and Cancel. |
| Feedback | Save results, empty messages and a scoped Retry. Visible supporting text names the future destinations. |

## States (empty, loading, error, offline, running)

| State | Behaviour |
| --- | --- |
| Empty | If both groups are empty, show “Your Inbox is empty” and a link to quick capture. If only To triage is empty, show “All captures triaged” above Kept. If only Kept is empty, show “No kept captures yet”. |
| Loading | Reserve list space and mark it busy. Wait for confirmed local data before showing counts or an empty message. |
| Error | On read failure, show Retry. On action failure, keep the row, its text and its previous group. Retry the same action without creating a duplicate capture. |
| Offline | Quick captures and triage are local. Keep and Delete remain available when local storage is writable. Send to... stays unavailable regardless of connectivity. |
| Running | An active study, practice or break session continues while the user triages. Opening Inbox or acting on a capture leaves timer controls in Sanctuary. |

## Interactions

- New captures enter To triage. Order both groups by original capture time, newest first, with a stable order for equal times. Show the full local date and time. Unlike timer totals, the Inbox spans all dates and does not reset at 04:00.
- **Keep** moves the existing capture into Kept, keeping its identity, original text and timestamp. Update both counts after the local write. Confirm “Capture kept”. The row in Kept offers Delete and the same unavailable Send to... action.
- **Delete** opens a confirmation within the selected row, showing its text and “Delete this capture from this device?” Offer Delete capture and Cancel. Keep the row visible until confirmed deletion succeeds. Cancel restores focus to its Delete button.
- **Send to...** is visibly disabled in both groups. Place “Sending to Athena, Forge and Academy is planned” beside the list, available to every reader. The control does not open a menu, queue a transfer or create a destination item.
- Disable repeated submission while a row's action is being saved. Reflect local changes from other windows. If another window has triaged or deleted the selected capture, dismiss the stale confirmation, refresh the counts and explain the current state.
- Keep focus in the source group after a successful action: move to the next available row action, the previous row if it was last, or the group heading when empty. Returning to Today restores focus to quick capture.

## Accessibility

Give both lists visible headings and counts. Include a short excerpt or timestamp in each action's accessible name so repeated buttons are distinguishable. Render captured text literally. Associate the disabled action with its visible explanation and keep the explanation readable without hover or keyboard focus on a disabled button. Use a polite status announcement for a completed action and the number of captures left to triage.

## Open questions

Proposed meaning of Keep: mark the capture as reviewed and retain it in the Inbox's Kept section. This keeps reviewed notes accessible and clears them from the triage queue.
