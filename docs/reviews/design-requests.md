# Visual design requests for Claude

The visual branches use existing records and controls. These requests cover gaps between the v3 references and the current screens. They are independent of the styling patches.

| Screen | Feature needed before the next design pass |
| --- | --- |
| Cockpit | Expose widget visibility and order, plus a source and timestamp for each upcoming deadline. Keep empty slots honest when there is no feed. |
| Sanctuary | Supply session goals, optional audio controls and a fullscreen state. Keep the running clock and stop controls available in fullscreen. |
| Chronos | Provide day, month and year views, recurrence and move or resize actions with keyboard alternatives. Keep a calendar write separate from saving a local block. |
| Mission Control | Supply task identity, state, dependency and deadline fields for list, board and timeline views. Keep planning status separate from milestone evidence. |
| Global search | On XP history, search and two underlying filters can all be exposed as comboboxes. Check modal isolation and scope the keyboard test to the search dialog. |

## Screens awaiting implementation

Use the existing design/screens specifications and the v3 layout references. Mockup values are illustrative and should never become default records.

- Cortex needs a vault index, a selected revision, a rendered view and links to source notes. Keep draft text available if rendering fails.
- Chronicle needs dated entries, a lock state and related memories. Never preview a private entry in search or in a locked view.
- Athlete needs a drill history and pitch positions. Follow design/mockups-v3/athlete.png and provide a table equivalent for the radar.
- Treasury needs an account and period selection, signed transactions with currency, transfer pairing and budget targets. Derive totals from the filtered ledger.
