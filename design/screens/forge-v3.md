# Forge · v3 polish

Scope: Forge.tsx, Studio.tsx and ForgeEditor.tsx on main at afedba6. Use the selected studio’s stored sections, pages and definition.

## Panel order

**Wide (layout.wide).** Studio selector and header first; studio page navigator on the left, active pane on the right. Landing pane: Today’s practice beside Last opened page → Sections → Skill roadmap → Effort this learning day beside Practice log → Measurements, milestones and linked resources.
**Compact.** Selector and studio header → page-navigation controls → active pane. On landing, stack Today’s practice, Last opened page, Sections, roadmap, effort, log, measurements, milestones and resources. A selected page replaces landing content.

## Panel contents

- **Header and navigation.** Show studio name, linked activity, existing studio actions and conditional Review and apply. Keep Find page and graph access with the page navigator. Sections and page titles come from this studio.
- **Landing and page.** Link today’s practice note, the saved last-opened page and existing sections. In page detail place title and actions before Markdown, contextual session/definition information and Linked from.
- **Roadmap and evidence.** Order stages and skills by the published definition. Show prerequisite state, criteria, qualifying takes and original evidence version where supplied. Separate demonstrated competence from credited minutes.
- **Effort and records.** Use the linked Sanctuary activity for effort and dated practice log. Show measurement name, observed value, unit and context. Preserve the existing milestone placeholder and Athena resource links.

## Token assignments

Resolve colour names below relative to the active theme group, e.g. `theme.cockpit.dark.surface`. Use the same suffixes for Minimal and light mode.
Page `canvas`; Panels and inputs `surface`; inset, hover and neutral selected rows `surface-raised`; essential outlines `border`. Headings, values and body `text`; dates, units and secondary labels `text-muted`.
Links and selected rules `accent`; primary button `on-accent` on `accent`; keyboard outline `focus` with `layout.ring` and `layout.ring-gap`. Feedback uses `warning` for uncertainty and `danger` for failure, with written status on `surface`.
Swatches use the activity’s actual colour, e.g. `subject.amber`. Only effort for this studio’s currently focusing activity uses the matching `tint.panel.amber` and `active-elevation`. Demonstrated uses `success` plus its text label; blocked uses `text-muted`.

## States

**Empty.** With no studio show the existing creation flow. An empty section offers Add page where permitted. No evidence, linked resources or practice sessions each gets its own empty message.
**Loading.** Keep the selected studio and pane heading stable. Defer counts, skill states and measurement values until their source resolves.
**Error.** Keep a failed page or evidence draft editable. Use the existing conflict comparison for changed pages and re-review for a stale definition; never display a failed save as a demonstration.
