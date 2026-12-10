# ADR 0002: Visual language v2

Date: 2026-12-11. Status: accepted (implementation of `design/visual-language.md` v2).

## Decision

- `design/tokens.json` `theme.<style>.<mode>` is resolved at build time by `app/scripts/tokens-to-css.mjs` into one CSS block per style and mode, selected by `data-style` and `data-theme` on `<html>`.
- **Default style is Futuristic cockpit**, not Minimal. Dan asked for more colour. Minimal is still available in Settings → Appearance.
- Icons come from `lucide-react` (Gauge, Timer, GraduationCap, Hammer, Library, Settings, Play, Pause, Square), per the design.

## Deviation from the design: stronger tints

The design mixes each subject colour into the surface at 3.5% / 5.5% for panels and 7.5% / 11.5% for selected rows. On a real screen those are close to invisible, so the generator recomputes tints at these strengths:

| Style · mode | Panel | Selected |
|---|---|---|
| minimal · dark | 8% | 16% |
| minimal · light | 6% | 12% |
| cockpit · dark | 16% | 26% |
| cockpit · light | 12% | 20% |

The generator checks every tint against `text`, `text-muted` and `accent` (at least 4.5:1) and against its own subject stroke (at least 3:1). The build fails if any pair falls short. Minimum results at the time of writing: text on tints is at least 4.75:1 (cockpit dark) and subject strokes on tints are at least 5.10:1. The precomputed tint hexes in tokens.json are ignored. ChatGPT may adopt these strengths in a later design pass.
