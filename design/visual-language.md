# Euly visual language · v2

## Identity

A running session is the brightest, most legible object on the dashboard. Read the subject first, the clock second and the available action third. Euly's instrument details belong to the work itself: the timer arc shows remaining time, the timeline shows elapsed work, and the XP bar shows progress within a level. Leave the surrounding calendar, lists and capture field quiet.

**Minimal** carries forward the original palette, restrained tints and a flat active panel. **Futuristic cockpit** uses blue-black or cool porcelain surfaces, an ice-blue accent and one elevated active session. Appearance has two independent choices: visual style (Minimal / Futuristic cockpit) and colour mode (Dark / Light / System). System selects the matching light or dark palette. Preserve existing users' mode and default their style to Minimal. Preview both styles in Settings using its existing Appearance Panel and labelled RadioGroup. No new shell component is required.

## Proposed token changes

This table is the approval record for v2. Paths beginning with a role are relative to `theme.<style>.<mode>`. Style keys are `minimal` and `cockpit`. The four groups expose the same keys. Existing shell components should consume the resolved group's role, including for focus and status. The v1 paths remain valid for existing callers. DTCG gradient stops supply colours and positions; render the accent line from leading to trailing edge in sRGB.

| Old → new | Value or rule | Reason | Contrast requirement / result |
| --- | --- | --- | --- |
| colour.{dark,light} → theme.{minimal,cockpit}.{dark,light} | Minimal aliases v1. Cockpit overrides the five roles below. Text, status, border, focus and the 12 subject identities share their v1 sources. | Style and system mode can change independently. | Four measured palettes below. |
| canvas → Cockpit canvas | Dark #10151C → #0B101A; light #F4F6F7 → #EFF3F7 | Separate rail and work area through value. | Included in text and outline checks. |
| surface → Cockpit surface | Dark #19212A → #121C2A; light #FFFFFF → #FBFCFE | Cool foundation for instruments. | Included in all neutral-surface checks. |
| surface-raised → Cockpit surface-raised | Dark #232E39 → #1B2939; light #E9EFF1 → #E8EEF4 | Recessed XP track and level badge field. | See XP and level pairs. |
| accent / on-accent → Cockpit accent / on-accent | Dark #94DEC6 / #102A22 → #9EEBED / #10262D; light #165C49 / #FFFFFF → #125B69 / #FFFFFF | Action colour stays independent of subject identity. | Filled button ≥7.70:1 across styles. |
| Flat accent → accent-gradient | Minimal uses two identical accent stops. Cockpit runs accent to subject.violet. | One fine line for a confirmed level-up on neutral surface. | No overlaid text. Conservative worst-case ≥5.99:1 on surface. |
| Sheet-only shadow → active-elevation | Preserve shadow.overlay for Sheet. Minimal uses transparent shadow. Cockpit uses a cool shadow with 4 px vertical offset and 20 px blur, dark/light opacity 18%/16%. | Elevate the live session only. | Decorative. The phase label and instrument carry state. |
| Neutral panel → tint.panel.{subject} | Opaque surface mixed with subject in sRGB by 3.5% Minimal or 5.5% Cockpit, rounded to 8-bit channels. All 12 resolved colours per palette are in JSON. | Low chroma over a large area. | Text ≥5.67:1 on all approved surfaces. |
| Selected surface-raised → tint.selected.{subject} | Opaque surface mixed with subject by 7.5% Minimal or 11.5% Cockpit. | Distinguish a selected subject within the list. | Check, text and outline retain independent contrast. |
| Generic Progress → xp.fill / xp.track | Minimal accent or Cockpit subject.cyan over surface-raised. | Identifies earned progress on a stable scale. | Fill against track ≥6.46:1. |
| Generic Badge → level.ink / level.surface | Minimal text or Cockpit subject.violet over surface-raised. | Keep “Level 6” readable at caption size. | Label ≥6.84:1. |
| No rarity role → rarity.{common,uncommon,rare,epic,legendary} | text-muted, subject.forest, subject.blue, subject.violet, subject.amber respectively. | Pair an explicit tier name with an existing achievement. | Tier text ≥5.74:1 on approved surfaces. |
| Ad hoc icon sizing → layout.icon.{small,standard,feature,stroke} | 16 / 20 / 24 px, 2 px outline. | Consistent optical weight and baseline. | Meaningful icons use text-muted or stronger. Hit area remains layout.target. |
| No timer ring → layout.instrument.{diameter,arc} | 144 px maximum diameter, 3 px stroke. | Timed mode can show remaining fraction without a second progress widget. | Subject stroke on surface/tint ≥5.74:1. |
| motion.state alone → motion.reward | Existing state transition 120 ms; one 320 ms level-up accent. | Distinguish a level change from routine clock updates. | Static content carries meaning. Reduced motion uses motion.none. |

## Measured contrast

Minimum ratios rounded down to two decimals. “Surfaces” covers canvas, surface, surface-raised and all 24 opaque tints in the corresponding palette. Text covers normal, muted, accent and the three status roles. Outline covers border and focus. Subjects and tiers were also checked as normal-size text. The gradient column uses a conservative per-channel luminance bound across the entire sRGB ramp on surface. These are pairing checks for WCAG AA; rendered keyboard focus, zoom and forced colours still need testing.

| Style and mode | Text / surfaces | Subject / surfaces | Outline / surfaces | Button label / accent | XP fill / track | Level pair | Rarity / surfaces | Gradient / surface |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| minimal · dark | 7.00:1 | 7.34:1 | 4.35:1 | 9.82:1 | 8.88:1 | 12.60:1 | 7.34:1 | 10.46:1 |
| minimal · light | 6.02:1 | 6.10:1 | 4.10:1 | 7.89:1 | 6.79:1 | 13.74:1 | 6.10:1 | 7.89:1 |
| cockpit · dark | 6.72:1 | 7.04:1 | 4.18:1 | 11.63:1 | 9.38:1 | 7.94:1 | 7.04:1 | 8.06:1 |
| cockpit · light | 5.67:1 | 5.74:1 | 3.86:1 | 7.70:1 | 6.46:1 | 6.84:1 | 5.74:1 | 5.99:1 |

Keep fills opaque. Keyboard focus keeps the shell outline and neutral gap, including around a subject-tinted row. Use border around essential track or control edges. Render disabled controls with a visible explanation. In forced colours use system text, highlight and outlines, retain the checked radio, phase word and XP fraction, and drop glow, tints and gradient. The clock remains operable if every decorative layer is hidden.

## Colour, type and iconography

| Element | Treatment |
| --- | --- |
| Subject row | One subject swatch beside its written name. Only the selected row receives tint.selected and the checked radio. Hover on an unselected row uses surface-raised; hover on the selected row preserves its tint. |
| Timer | Large tabular clock in text, phase in text-muted. Place the subject instrument beside the digits so long hours can expand. Stopwatch uses a static open arc with a fixed gap at twelve o'clock. Timer and Pomodoro focus use a subject arc proportional to remaining / original block duration, measured clockwise from twelve. Leave the unfilled portion as panel background. |
| Timeline | Subject-coloured focus bars, dashed break marks, canvas gutters and the shell interval list. The line represents time at its true proportion; the accessible list exposes very short intervals. |
| Cockpit | The active timer is the only fully tinted card. Use a small subject mark on a known subject-specific priority or event. Unknown or mixed subjects stay neutral. Study and practice totals use text, independent of whichever subject is active. |
| XP and achievements | Keep XP colour within Progress and level colour within Badge. Tier names appear only beside achievements that already have rarity data. Common, Uncommon, Rare, Epic and Legendary are printed in full. Status messages keep success, warning and danger colours. |

Use Lucide outline icons: Gauge for Cockpit, Timer for Sanctuary, GraduationCap for Academy, Hammer for Forge, Library for Athena and Settings for Settings. Rail icons use layout.icon.standard. Play, Pause and Square use layout.icon.small beside Start, Pause and Finish. Use layout.icon.feature for a standalone Timer glyph inside the large instrument. Preserve existing control labels. Repeated decorative icons are hidden from assistive technology. Icon-only Menu retains its accessible name and layout.target hit area.

Use the existing type scale: route title at typography.size.page, section heading at size.section, controls at size.body and metadata at size.caption. The Sanctuary clock uses family.clock, size.clock and weight.medium; the Cockpit clock uses size.clock-compact. Use lining tabular numerals and leading.tight. Study/practice totals use size.page, units use size.body, and the XP fraction uses size.caption. Keep the unit beside its number at zoom. Keep headings in family.ui and sentence case. Avoid letter-spaced microcopy and a second display font.

## Motion and the RPG layer

| Moment | Visible response | Reduced motion and announcements |
| --- | --- | --- |
| Session start or resume | Clock starts immediately. Tint and active-elevation settle once over motion.state. The instrument appears at its current value. | Apply final styles immediately. Announce the phase once. |
| Break | Remove elevation; use neutral surface and dashed static arc. Show the break type and readable clock. | Immediate change. Announce the break once. No ticking live region. |
| Confirmed XP gain | Update the existing fraction and interpolate the bar once over motion.state. Batch a group of earned points into one update. | Set the new fraction immediately. Announce once after an explicit completed action; background recalculations stay quiet. |
| Level-up | Change the level badge text and show one accent-gradient line on the surrounding neutral Metric surface for motion.reward. Then return to the steady badge and bar. | Show the new level as static text. One polite “Level 7 reached” announcement replaces a separate XP announcement. |

No looping pulse, sound, confetti, reward queue or loss warning. Render the initial saved level silently on reopen. A resync, restore or historical correction updates the number without replaying celebration. A missing or zero threshold produces readable XP text without an indeterminate bar. Progress describes known earned XP and never prompts the user to keep a timer running.
