# Euly shell · v3

## Purpose

Give every available workspace a stable address, a searchable name and a route back to the current session. The proposed six groups extend the grouped hash navigation in app/src/App.tsx at aba5c47.

## Layout

At layout.wide, place a layout.rail sidebar beside a main region capped at layout.reading. Put the Euly wordmark and Search · Ctrl+K above the scrollable groups, and Settings at the foot. Top bar order is group breadcrumb, one route heading, applicable period and route action. Show the active group expanded. Below layout.wide use a labelled Menu button and the same grouped links in a Sheet. The Sheet returns focus to Menu. Use space.xxl desktop page padding, space.lg compact padding and space.xl between panels.

| Group | Destinations |
| --- | --- |
| Command | Cockpit, Chronos, Mission Control, Sanctuary |
| Knowledge | Cortex, Academy, Athena |
| Development | Ascension, Forge, Bushido, Chronicle |
| Lifestyle | Athlete, Rhythm, Pulse, Treasury |
| Progression | Odyssey with its settled level when gamification is enabled |
| Intelligence | Oracle, Observatory, Nexus, Genesis |

## Components

| Shared component | Existing composition and contract |
| --- | --- |
| App frame | Sidebar, Sheet, Button, Separator, skip link and main landmark. Search composes Sheet, Label, Input and a semantic result list. |
| Panel · Action | Card and Button or native link. Use radius.panel, radius.control, layout.stroke and space.lg. |
| Activity list · Mode control | RadioGroup, Label and optional Input. Keep the checked indicator, subject name and written mode. |
| Session readout · Metric | Card, Badge, Button and optional Progress. Keep phase, duration, value and unit readable independently of colour. |
| Agenda list · Priority list | Semantic lists inside Panel; each actionable row names its destination or source. |
| Capture · Day strip · Feedback | Label/Textarea/Button for drafts; Card/Collapsible/list for exact intervals; Skeleton/Alert/Button for loading and recovery. |

Exact role examples for the default cockpit dark preview: theme.cockpit.dark.canvas for page, theme.cockpit.dark.surface for rail and panels, theme.cockpit.dark.surface-raised for the current link, theme.cockpit.dark.text for labels, theme.cockpit.dark.text-muted for metadata, theme.cockpit.dark.accent for the current-link rule and theme.cockpit.dark.on-accent on filled actions. Use theme.cockpit.dark.border for essential outlines and shadow.overlay for the Sheet. Resolve matching roles under the selected style and mode.

Use typography.family.ui, typography.size.page, typography.size.section, typography.size.body and typography.size.caption for heading and label hierarchy. Use typography.weight.semibold for headings, typography.leading.body for prose and typography.family.clock for elapsed time. Icons follow layout.icon.standard and layout.icon.stroke.

## States

Empty routes retain navigation and a named first action. Loading marks only pending regions busy. Errors expose scoped Retry. Offline identifies locally available content and unavailable integrations. A running timer survives every route transition and Sheet dismissal. Advertise a module in search and navigation when its route exists.

## Interactions

Ctrl+K or Search opens the same labelled palette. Arrow keys traverse results, Enter opens the chosen record, Escape restores invoking focus. Tab reaches all visible actions. Group toggles expose expanded state. Preserve hash URLs, browser Back and current-location cues for nested routes. Navigation moves focus to the new primary heading. Keep text-entry shortcuts native.

## Accessibility

Use layout.target in both dimensions, theme.cockpit.dark.focus with layout.ring and layout.ring-gap, and an explicit current-page or current-location state. Contain focus inside an open Sheet. At 320 CSS px keep every action reachable without horizontal page scrolling. Use motion.state, motion.sheet and motion.none for reduced motion. Preserve system outlines in forced colours. Announce save and phase changes once and keep ticking clocks silent.

## Open questions

None blocking. The [visual specification](../visual-v3.md) defines module placement and the tested palette pairings.
