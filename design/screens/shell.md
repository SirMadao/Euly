# Euly shell

## Purpose

Give each workspace a stable address and keep the current focus session alive across navigation. Cockpit opens Today, Sanctuary owns the timer, Academy owns revision, Forge owns practice and Athena is the fifth destination. Settings sits apart from the five.

## Layout (ASCII wireframe)

```text
+-----------------+------------------------------------------+
| Euly            | Cockpit                                  |
| > Cockpit       | Today                                    |
|   Sanctuary     |                                          |
|   Academy       | [Route content]                          |
|   Forge         |                                          |
|   Athena        |                                          |
|                 |                                          |
|   Settings      |                                          |
+-----------------+------------------------------------------+

Compact
+--------------------------------+
| [Menu]  Cockpit                |
| Today                          |
| [Route content]                |
+--------------------------------+
```

At layout.wide (1280 CSS pixels) and above, reserve layout.rail for a labelled left navigation. Keep Settings at the foot when space permits. Centre the remaining content within layout.reading. Use space.xxl page padding and space.xl section gaps. Keep the rail independently scrollable on short displays.

Below layout.wide, use the compact header and a left Sheet with the same links in the same order. Page padding and section gaps become space.lg. Stack route panels in reading order. Allow vertical scrolling, text wrapping and native iPhone safe-area insets. Test the installed Edge window resized and at browser zoom, down to a 320 CSS pixel content width.

## Components (map to shadcn/ui names where possible)

This catalogue owns the components available to Sanctuary and Cockpit. Later screens compose these by name. The shadcn/ui names identify primitives for implementation.

| Shared component | Primitive | Contract |
| --- | --- | --- |
| App frame | Sidebar, Sheet, Button, Separator | Brand text, skip link, labelled navigation links, current route header, main landmark. Active link uses an accent leading rule and current-page semantics. |
| Panel | Card | Heading and optional description, body and actions. Single column by default. |
| Action | Button or native link styled as Button | Filled accent for the primary action, outlined for secondary, text link for navigation. Hover underlines links or strengthens a control border. Pressed controls keep their label visible. |
| Activity list | RadioGroup, Label | Single selection. Rows contain a subject swatch, wrapping name and end-aligned duration. Selected row shows a checked radio. |
| Mode control | RadioGroup, Label, Input | Select Stopwatch, Timer or Pomodoro. Label editable minute fields and place validation beside the field. |
| Session readout | Card, Badge, Button | Subject, mode, written phase, tabular clock and labelled actions. Compact variant links to Sanctuary. |
| Metric | Card, Progress (optional) | Named quantity with unit. Level progress uses visible numeric text and an accessible value. |
| Agenda list | Semantic list in Card | A title plus time or all-day label per row, with a continuation label for spanning events. |
| Priority list | Semantic list in Card, Button | Ordered Academy or Forge entries, source-supplied context and a destination link. |
| Capture | Label, Textarea, Button | One plain-text draft, explicit Save and inline confirmation or error. |
| Day strip | Card, Collapsible, semantic list | Proportional segments on a neutral track. Its expandable interval list gives exact times, names and phases. |
| Feedback | Skeleton, Alert, Button | Reserve content space while loading. Show scoped status text and a retry action for recoverable failures. |

**Visual contract.** Paths below refer to tokens.json. Colour roles resolve inside colour.dark or colour.light. Dark is the initial theme. Use canvas for the page, surface for panels, surface-raised for selected or hovered rows. Use text for headings, text-muted for secondary labels and accent for links. Filled actions use on-accent on accent. Success, warning and danger are foregrounds on neutral surfaces and always accompany explicit status text. Subject colours are swatches, timeline marks or text on neutral surfaces. Separate touching marks with a canvas gutter. Keep text outside coloured marks.

Use border on any neutral surface for essential control outlines. Use a focus outline in focus with layout.ring thickness and layout.ring-gap of the surrounding neutral surface, including around filled controls. Use layout.stroke for borders. Controls use radius.control and panels radius.panel. Use shadow.overlay only for the Sheet. Use space.sm between inline items, space.md between rows and space.lg inside panels. Controls have at least layout.target height and icon buttons at least that width.

Use typography.family.ui throughout and typography.family.clock for elapsed and remaining time, with tabular numerals. Use size.caption for metadata, size.body for controls and copy, size.section for panel headings, size.page for route titles and size.clock or size.clock-compact for clocks. Sizes inherit the typography prefix. Body copy uses weight.regular and leading.body, controls weight.medium, headings weight.semibold and leading.tight. Animate state colours with motion.state and the Sheet with motion.sheet. Reduced motion uses motion.none, including static loading placeholders.

**Extension rule.** If a later screen requires a missing token, propose its path, type, purpose, theme values and contrast pairings in Open questions. Adopt it centrally before use. Register any new shared component here before specifying it on another screen.

## States (empty, loading, error, offline, running)

| State | Shell behaviour |
| --- | --- |
| Empty | Keep the destination heading and navigation available. The route owns its empty content. |
| Loading | Render the frame immediately. Place Skeletons in pending panels and mark their regions busy. |
| Error | Keep navigation usable. Scope Feedback and Retry to the failed region. |
| Offline | Show one compact offline Alert in the frame. Panels indicate which data is saved locally or unavailable. |
| Running | Route changes and Sheet dismissal preserve the session. Sanctuary and Cockpit read the same phase and timestamps. |

## Interactions

Navigation links support browser Back and Forward. On route change, close the Sheet and move focus to the route heading. Dismissing the Sheet with Escape returns focus to Menu. Opening it moves focus to the current link and contains focus until dismissed.

| Keyboard shortcut | Result |
| --- | --- |
| Tab, then Enter on the first skip link | Move directly to main content. |
| Tab / Shift+Tab | Move through visible links, fields and actions in reading order. |
| Enter on a navigation link | Open its destination. |
| Enter / Space on a focused button | Activate it once. Space on the focused timer action pauses or resumes according to its label. |
| Arrow keys in a radio group | Move selection within the enabled group. |
| Escape | Dismiss the open navigation Sheet. |

Keep shortcuts scoped to the focused element. Text entry, Windows shortcuts and Edge navigation retain their native behaviour.

## Accessibility

Give every route one primary heading. Keep focus visible and unobscured after navigation and reflow. Pair colour with checked states, text or shape. In Windows forced colours, preserve system focus, selection and control outlines. Announce phase changes and save results politely, and actionable failures once. Keep ticking clocks out of live regions.

Contrast was calculated in sRGB against canvas, surface and surface-raised in each theme. Across text, text-muted, accent, semantic and subject foregrounds on those surfaces, including the separate on-accent/ accent button pairing, the minimum exceeds 7.08:1 in dark and 6.02:1 in light. For border and focus against the three neutral surfaces the minima exceed 4.40:1 and 4.10:1 respectively. Preserve opaque foregrounds in interactive states.

## Open questions

None blocking. The shell uses native, focus-scoped keyboard shortcuts throughout.
