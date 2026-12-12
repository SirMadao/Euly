# Athena · v3 polish

Scope: Athena.tsx and Quotes.tsx on main at afedba6. Library, Collections and Quotes are the existing top-level views.

## Panel order

**Wide (layout.wide).** View switcher and Quick add span the page. Library: Filter library left, matching items right. Collections: collection selector then its members. Quotes: collection sidebar left, search and current reading pane right.
**Compact.** View switcher → Quick add → active view. Library stacks filters before results. Quotes places the collection chooser before scoped search and cards. Item detail replaces the list; keep Back to list above the title.

## Panel contents

- **Library.** Use type, status, tag and linked-studio filters. Each row shows title followed by available type, author, status, progress and tags. Keep result count attached to the list.
- **Item detail.** Header holds title, edit and delete actions. Keep existing detail sections for metadata, source/file reference, notes and highlights, and links. Show a video timestamp only when recorded. Local file actions reflect the current handle state.
- **Collections.** Show saved collection names and membership; keep members as the same item rows used in Library.
- **Quotes.** Index shows Recently saved then Browse collections. In a collection, use the emoji and written name, then stacked cards: small author header → inset excerpt with a leading rule → available attribution and membership → Favourite and collection actions. Cockpit selection stays separate from Favourite.

## Token assignments

Resolve colour names below relative to the active theme group, e.g. `theme.cockpit.dark.surface`. Use the same suffixes for Minimal and light mode.
Page `canvas`; Panels and inputs `surface`; inset, hover and neutral selected rows `surface-raised`; essential outlines `border`. Headings, values and body `text`; dates, units and secondary labels `text-muted`.
Links and selected rules `accent`; primary button `on-accent` on `accent`; keyboard outline `focus` with `layout.ring` and `layout.ring-gap`. Feedback uses `warning` for uncertainty and `danger` for failure, with written status on `surface`.
Quote card `surface`, excerpt inset `surface-raised`, quotation `text`, author `text`, source `text-muted`, leading rule `accent` at `layout.stroke`. Keep the favourite state identifiable by its label and pressed state.

## States

**Empty.** Empty library points to Quick add; an empty filtered result retains filters and Clear filters. An empty quote theme offers its existing add action.
**Loading.** Retain heading, selected view and query. Wait for items and links before showing result counts or an empty collection.
**Error.** Keep unsaved quick-add or edit text. Show conflict choices for competing edits. A missing file offers Locate file; a missing source preserves the stored attribution.
