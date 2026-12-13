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

## Athlete (functional build, Claude, 2026-12-12)

Built: tests with protocols, dated results with correction and delete, last drill battery (radar with three or more score tests, bars below three, table twin, unmeasured axes listed), personal records per test, half-pitch tactics board (drag, arrow keys, list editor, pass arrows; circles = teammates, squares = opponents), current programme, dated recovery entries, profile sport and photo (stored with Euly's images). No XP by design.

Open for design or Dan:
- Match events with a video timestamp, and the match detail view, are not built yet. Which video source would Dan use (a local file or a link)?
- Training load (session minutes × exertion) needs a place to enter exertion. Should it go on a Sanctuary session or on the Athlete log?
- The board keeps a single saved layout. Should there be several named boards, for example a set piece or a pressing shape?
- Gym sets, reps and load are currently a "Load" test plus a free-text context ("3 × 5"). Should there be a structured sets editor?

## Cortex (functional build, Claude, 2026-12-12)

Built:
- A vault of linked notes, separate from Forge studios, with full-text search, an orphaned-notes filter and New note.
- Tabs with a Split / Source / Preview editor that has line numbers. Ctrl+S saves.
- When the same note is saved in two windows, the editor shows both versions and lets you choose.
- Renaming a note rewrites links to it in other notes.
- A missing [[link]] offers to create that note.
- The right rail shows Linked from (with excerpts), Links to, a local graph with a text list of relationships, and an outline.
- A vault graph view with a searchable list of every link.
- The Inbox gathers Cockpit quick capture and the Sanctuary distraction pad. Each capture can be made a note, added to the open note, or deleted. The Cockpit "Open Inbox" link now goes to the Cortex Inbox.
- Import vault previews new, unchanged and colliding notes, never overwrites, and brings in embedded images.
- Images can be pasted into notes.

Open for design or Dan:
- Rich-text editing, LaTeX maths, canvas, mind map and PDF annotation are not built. Maths stays as its source text, readable.
- The 3D graph is not built. The graph is a simple circle layout that ChatGPT can restyle; it draws up to 60 notes, and the list below it has every link.
- Revision history with compare-before-restore is not built. Only the cross-window conflict choice exists.
- Should the Forge studios and Cortex share links, so a note can point to a studio page?

## Cockpit HUD data requests

- Expose the existing optional Odyssey streak to Cockpit with the same visibility preferences and rest-day rules. Keep it hidden when gamification or streak display is off.
- Define velocity with Dan before implementing it. Agree on the measure, comparison period and treatment of missing history. Show no trend when the comparison is unavailable.
- A 3D note graph would need interaction design and keyboard navigation. Keep the existing Cortex graph and accessible link list.

## Athlete football radar

- Offer a seven-test football preset in this order — Pace, Dribbling, Shooting, Passing, Defense, Physicality, First touch. Preserve existing drills and history. Agree on scoring protocols before making it the default. Never infer Pace from sprint seconds or fill missing results with zero. The current radar already supports these as custom same-day scores.

## Ascension attribute preset

Offer these ten attributes and suggested mappings in the order shown in the guide. Preserve existing attributes, mappings and history. Ask for confirmation before applying suggestions. Only Sanctuary, Academy, Forge and Athena currently supply eligible events. Add other sources only once available, with rules to prevent duplicate credit.

- **Strength** — Gym and football · Athlete
- **Agility / Dexterity** — Sprints and piano technique
- **Vitality / Endurance** — Sleep, recovery and running · Rhythm, Pulse
- **Intellect** — Maths, Further Maths and Computer Science · Academy
- **Wisdom** — Reading, quotes and reflections · Athena, Bushido
- **Charisma** — Social time and speaking practice
- **Discipline / Willpower** — Streaks, routines completed and focus hours
- **Creativity** — Piano, writing and projects · Forge
- **Focus** — Session time · Sanctuary
- **Strategy / Tactics** — Chess

The radar currently caps selections at eight. Support ten simultaneous attributes for this preset, with readable labels, table parity and keyboard selection.
