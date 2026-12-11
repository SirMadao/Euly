# Euly · Visual v3

The active session gets the light. Reading, planning and reflection use quieter surfaces. The cockpit references inform the layered dashboard, Athlete’s drill profile and pitch, and Observatory’s aligned time tracks. Keep the existing shell components, local system fonts and installed Lucide icons.

## Shell

At layout.wide (1280 px), use a scrollable layout.rail (224 px) sidebar with the Euly wordmark, Search · Ctrl+K, six labelled groups and Settings at the foot. A group button expands its links and exposes its expanded state. Open the current group on arrival. Preserve the current route’s hash and its parent highlight for XP history, weekly review and session review. Below layout.wide use the labelled Menu button and shell Sheet. The top bar holds breadcrumb, one page heading, date or period where relevant and the route’s primary action. Offline and backup messages retain their existing positions.

| Group | Destinations in order |
| --- | --- |
| Command | Cockpit · Chronos · Mission Control · Sanctuary |
| Knowledge | Cortex · Academy · Athena |
| Development | Ascension · Forge · Bushido · Chronicle |
| Lifestyle | Athlete · Rhythm · Pulse · Treasury |
| Progression | Odyssey, with settled level when enabled |
| Intelligence | Oracle · Observatory · Nexus · Genesis |

Ctrl+K and the Search button open the same labelled search Sheet. Start with available routes, then matching local records grouped by module. Arrows move, Enter opens, Escape returns focus. Keep private Chronicle text outside global results. A new route enters navigation when it has a working destination. Preserve the skip link, current-page semantics, main-heading focus and browser Back. The proposal extends the four groups in App.tsx at revision aba5c47.

## Token contract

Example exact dark paths are theme.cockpit.dark.canvas, theme.cockpit.dark.surface, theme.cockpit.dark.surface-raised, theme.cockpit.dark.text-muted and theme.cockpit.dark.accent. Resolve the same suffix under theme.cockpit.light, theme.minimal.dark or theme.minimal.light. System follows the OS mode within the chosen style. Preserve saved style and mode. The full JSON retains v2’s token paths.

| Element | v3 treatment |
| --- | --- |
| Foundation | Cockpit dark canvas/surface/raised/accent **#101822 / #182431 / #243343 / #9AC9FF**. Light **#EFF3F6 / #FCFDFE / #E7EEF4 / #235B91**. Minimal retains the neutral and mint palettes. Use opaque surfaces to keep text contrast stable over images. |
| Panels and cards | radius.panel moves 16 → 18 px. Use layout.stroke edges, space.xl padding on wide panels, space.lg on compact, space.md between rows. Use theme.cockpit.dark.border for essential outlines. Only the live session uses theme.cockpit.dark.active-elevation. Its blur moves 20 → 16 px. shadow.overlay belongs to the Sheet. |
| Hierarchy | typography.family.ui uses Segoe UI and system fallbacks. typography.family.clock uses Cascadia Mono or Consolas. typography.size.caption/body/section/page correspond to 14/16/20/36 px (page previously 32). Use typography.size.clock at 72 px and typography.size.clock-compact at 40 px. Use typography.leading.body for prose, tabular numerals for time and money. |
| Sidebar and actions | space.xxl moves 32 → 40 px for wide page margins. Current row uses theme.cockpit.dark.surface-raised, a leading accent rule and current-page semantics. Lucide Gauge, Timer, GraduationCap, Hammer, Library and Telescope retain familiar meanings. Use layout.icon.standard for nav, layout.icon.small beside labels, layout.icon.feature for a panel lead, layout.icon.stroke for all. Actions use radius.control and layout.target (44 px minimum in both axes). |
| Focus and motion | theme.cockpit.dark.focus with layout.ring and layout.ring-gap. motion.state moves 120 → 100 ms for local state. motion.sheet stays 180 ms. motion.reward moves 320 → 240 ms for one optional level-up edge. Use motion.none for reduced motion. Clocks change digits without animation. Forced colours uses system outlines, labels and checked states. |
| Subject and RPG | Use theme.cockpit.dark.subject.violet with theme.cockpit.dark.tint.panel.violet or theme.cockpit.dark.tint.selected.violet for a violet subject; apply the matching named pair for each of the twelve identities. theme.cockpit.dark.xp.fill and theme.cockpit.dark.xp.track accompany a numeric settled fraction. theme.cockpit.dark.level.ink sits on theme.cockpit.dark.level.surface. Pair theme.cockpit.dark.rarity.rare and its sibling tiers with written tier names. theme.cockpit.dark.accent-gradient is a decorative edge only. |

**Contrast.** Minimum calculated sRGB ratios over canvas, surface, raised and all 24 subject tints per palette. Text includes muted copy, status, subjects and rarity. Ratios rounded down. Rendered zoom, Windows forced colours and keyboard focus still require browser checks.

| Palette | Text | Border/focus | Filled button text | XP bar/track | Level text |
| --- | ---: | ---: | ---: | ---: | ---: |
| Minimal dark | 7.00 | 4.35 | 9.82 | 8.88 | 12.60 |
| Minimal light | 6.02 | 4.10 | 7.89 | 6.79 | 13.74 |
| Cockpit dark | 6.36 | 3.95 | 9.32 | 8.19 | 6.93 |
| Cockpit light | 5.85 | 3.99 | 7.05 | 6.44 | 6.82 |

## Screen composition

Every chart has a visible table action with the same filters, units, dates and source. Label missing observations, add shapes or line patterns for series and allow keyboard inspection. Aggregate credited time once per instant. Learning days start at 04:00 Europe/London. Use the actual duration of a clock-change week (167 or 169 hours) for its allocation chart.

| Module | Layout note |
| --- | --- |
| Cockpit | Lead with clock, timeline, current session and next countdown. Below, place priorities, deadlines, settled XP, quests and Inbox capture. Customise widgets supports keyboard reorder, saved layouts and optional weekly briefing, goals, constellation, quote and available health metrics. Name the source and time window for any trend. |
| Chronos | Period switcher above calendar, with suggestions and planned/actual detail alongside. Offer keyboard placement for blocks, surface conflicts and confirm Google writes. |
| Mission Control | Goals and milestones above daily top three. Kanban, Gantt and list share tasks, dependencies, deadlines and linked project records. |
| Sanctuary | A central timer and phase sit between context/goals and support panels for audio, distraction pad, totals and recent sessions. Fullscreen retains phase, Pause/Resume, Finish and exit. |
| Cortex | Tabs above a note editor, with backlinks, outline or graph beside it. Source and rendered preview stay linked to the same note. |
| Academy | Subject overview above ranked review cards and separate never-reviewed group. Open Sheet evidence before confirming writes. |
| Athena | Covers for browsing, list for lookup. Quotes use themed collections, a small author header, inset excerpt with a leading rule, source then favourite action. |
| Ascension | Skill grid opens a branching roadmap and evidence detail. Display competency counts separately from hours or XP. |
| Forge | Discipline sections and page switcher beside a readable studio page, with criteria, observations, backlinks and resources in context. |
| Bushido | Principles alongside active commitments. Keep reflections private to their detail and unscored. |
| Chronicle | Dated journal index beside a private editor. Morning, evening and decision prompts are optional. |
| Athlete | Football profile and drill radar above the tactical board, programme and dated training log. Show measured units and test conditions. |
| Rhythm | Sleep/wake entries alongside ordered routines. Rest and unrecorded days have separate neutral labels. |
| Pulse | Group measures by available source, with date and provenance. Offer manual/Shortcuts import and explicit unavailable states. |
| Treasury | Period totals above the transaction ledger. Budgets, subscriptions, savings and inventory open in detail panels. |
| Odyssey | Profile and settled XP anchor quests, campaigns, exam encounters and achievements. Skill tree links to evidence; inventory, titles, reward shop and hall of fame sit in secondary views. Respect gamification off. |
| Oracle | Assistant choice above conversation and saved reports. Indicate local or external processing before sending content. Paid access stays optional. |
| Observatory | Align life tracks on one time axis. Show weekly allocation including untracked time, monthly series, focus heatmap, session table and review. Show sample size and coverage for correlations. |
| Nexus | Integrations list beside trigger → condition → actions. Provide an ordered text equivalent and show connection state. |
| Genesis | Workspace index beside database, relation, view and template settings. Preview structural changes before applying them. |

**Mockups:** [Cockpit](mockups-v3/cockpit.png) · [Sanctuary](mockups-v3/sanctuary.png) · [Odyssey](mockups-v3/odyssey.png) · [Athlete](mockups-v3/athlete.png) · [Observatory](mockups-v3/observatory.png). These are layout references with illustrative records. Use the existing quest rule (10 credited minutes), source-derived chart geometry and the token values above for implementation. All records, icons, colours and control states should resolve from the chosen theme and source data.
