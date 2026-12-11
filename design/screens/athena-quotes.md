# Athena · Quotes

## Purpose

Give Dan one place to revisit words he saved, whether he remembers the author, a phrase or the theme. A quotation has one identity and can belong to several themed collections. Favourites is a personal shortlist. Cockpit rotation has its own explicit selection.

## Layout (ASCII wireframe)

```text
Athena / Quotes                                    [Quick add]
[Find a quote]  Search text, author or source     [Cockpit selection]

Collections                  Quotes Index
Quotes Index                 Recently saved                 [View all]
⭐ Favourites                 Unknown author
🔥 Discipline                  │ [Exact quotation, wrapping naturally]
🌊 Calm                       Source · [Open in Athena]
…                            [Favourite] [Collections]

                             Browse collections
                             🔥 Discipline · 12 quotes
                             🌊 Calm · 7 quotes
```

At layout.wide, put the collection list beside the reading pane within Athena. Index opens with a short recently saved list and a directory showing each collection’s name, icon and unique quote count. Opening a collection replaces the index with its heading, count, search and cards. Back restores the previous collection, search and position. Below layout.wide, a “Collections” action opens the same list in the shell Sheet. At 320 CSS px, cards and actions stack in reading order.

## Components (map to shadcn/ui names where possible)

| Shell component | Use |
| --- | --- |
| App frame, Panel, Action | Section navigation, collection links with current-page semantics, index directory and cards. Compose each card from a heading, a semantic quotation block, attribution, membership links and labelled actions. |
| Shell Label, Input, Textarea and RadioGroup primitives | Search, quick add, collection names and emoji, source picker query, import decisions and Cockpit preferences. Multiple collection membership uses independent Add / Remove actions or labelled toggle buttons with pressed state. |
| Feedback | Scoped loading, save confirmation, inline errors and import review. |

Use v2 surface for the card, surface-raised for the inset quotation, text for the quotation and text-muted for source metadata. A narrow accent leading rule uses layout.stroke. Place the author above the excerpt, preserving paragraph breaks; place source title, locator and “Open source item” beneath it. An unknown author reads “Unknown author”. The card can show the same author repeatedly so that each result makes sense on its own. Emoji accompany visible collection names. Apply these pairings across both styles and colour modes.

## States (empty, loading, error, offline, running)

| State | Behaviour |
| --- | --- |
| Empty | A new index offers Quick add and Import Markdown. An empty theme offers “Add a quote to Calm”. Empty Favourites explains the Favourite action. A search with no match retains scope and query and offers Clear search. |
| Loading | Keep the selected collection and heading in place. Show a Feedback skeleton while reading its quotes; avoid announcing a zero count until it resolves. |
| Error | Keep the quick-add or import draft. Identify the failed record or field; offer Retry. A missing linked item shows the saved attribution and “Source unavailable”, with Locate source. |
| Offline | Browse, search, favourite, edit memberships, import local Markdown and configure rotation when local storage is writable. Show stored source details if an external link cannot be opened. |
| Running | An active Sanctuary timer continues through browsing and import. Cockpit’s running session remains the prominent element; its quote changes quietly. |

## Interactions

**Collections and index.** Offer Dan’s initial structure below. Names and emoji for ordinary collections are editable. Counts on the index count distinct quotes within each view; the “All quotes” total counts each quote once.

| Entry | Entry | Entry |
| --- | --- | --- |
| 💬 Quotes Index | 🌗 Bittersweet | 🌊 Calm |
| 🎬 Dead Poets Society | 🔥 Discipline | ⭐ Favourites |
| ⚽ Football | 💡 Genius | 🏛️ Latin Phrases |
| 🌱 Life | 🧠 Mindset | 🦁 Self-Belief |

Quotes Index is the directory. Favourites lists records Dan has starred. All other entries are ordinary collections. “Manage collections” on a card lists current memberships first and allows several selections. Moving a quote from Life to Discipline removes only the chosen membership. Removing a collection previews how many memberships and Cockpit candidates will be affected; each quote remains in All quotes. Favouriting and unfavouriting update the shortlist wherever the same quote appears.

**Quick add and source.** Start with the excerpt field focused. Require non-blank quote text. Accept author, written source, optional source URL or locator and an optional link to an existing Athena item. Search saved items by title or source and confirm the match. Linked source attribution remains distinct from the speaker. Use an editable title suggestion from the first line to satisfy Athena’s Quotation item contract. Preselect the current ordinary collection; show any extra selections before saving. In Favourites, show the selected Favourite toggle. An explicit “Save to Quotes” on an Athena highlight uses its existing identity, source item and excerpt. Private comments stay in the item detail. When the excerpt and attribution resemble an existing quote, offer “Use existing and add collections” or “Save separately”. Preserve exact punctuation and line breaks when saving.

**Search.** From the index, search all quotes. In a collection, default to that collection and offer “Search all quotes”. Match excerpt, author, source title and linked Athena item title, case-insensitively. State the scope and distinct result count. Selecting a result retains a return path to that query. A card shows membership labels even if reached through another collection.

**Cockpit selection.** Show each collection, including Favourites, with an explicit selection action. The confirmation previews the number of distinct eligible quotes and discloses that future additions to selected collections will also rotate. Existing per-quote opt-ins survive. Each card offers “Follow collection selection”, “Always include” and “Exclude from Cockpit”. Exclude takes precedence across every collection. New collections begin unselected. A previous explicit opt-in maps to Always include; previously unselected quotes remain outside rotation until Dan selects a containing collection or includes them individually.

For example, one quotation in Calm and Discipline has one place in rotation even if both collections are selected. Unfavouriting removes it from a selected Favourites feed only if no other selection qualifies it. Explicit exclusion withdraws it immediately. Choose one eligible excerpt per learning day beginning 04:00 Europe/London, retain it across reloads, and cycle through eligible identities before repeating. If withdrawn or deleted, replace it immediately. With none eligible, omit the Cockpit quote. Show attribution and Open in Athena; editing membership never reveals private commentary.

**Import from Obsidian.** Choose a local Markdown folder and preview a mapping from source notes to collections. For Dan’s vault, map Discipline.md to Discipline and Calm.md to Calm. Map Favourites.md to the starred state. Treat Quotes Index.md as navigation by default; offer review if it contains actual quotations. Show suggested mappings, quoted blocks found, unresolved blocks and skipped files before writing. Dan can rename a destination, select an existing collection, create one or skip a note.

Preview parsed cards beside the source text. An author heading above two separate quotation callouts produces two candidate cards with the same author. Preserve multiline quotations, source links and locators. “Unknown” or a missing author remains unknown. An unrecognised callout, mixed personal commentary or ambiguous author stays in review; Dan selects the excerpt and author or skips it. A Markdown link to a book can be matched to an Athena item with confirmation. A shared author, filename or URL alone cannot identify the same quotation.

If the same excerpt and attribution occurs in Discipline.md and Favourites.md, preview one candidate with Discipline membership and Favourite selected. Allow separate records for distinct sources or translations. Summarise new quotes, existing matches, memberships, favourites and skipped blocks. Import creates no Cockpit opt-ins; if the destination collection already feeds Cockpit, preview the resulting eligibility and offer exclusion before confirming. Confirm saves the reviewed batch locally; cancellation and failed commits leave the catalogue intact. Re-importing unchanged material proposes no duplicate records. Changed or ambiguous source blocks require explicit review before replacing an edited quote.

## Accessibility

Use the shell’s layout.target for every interactive surface, at least 44 × 44 CSS px, including stars, collection links and source actions. Give the star a spoken action and state, such as “Remove from Favourites, quote by Bruce Lee”. Hide decorative emoji from assistive technology. Use headings for collections and author headers, blockquote semantics for excerpts, and the shell focus ring and gap on all controls. Announce a settled search count, import result or save once. Maintain forced-colours selection outlines, natural text wrapping and motion.none for reduced motion. Long quotations remain available in full.

## Open questions

Proposed default: selecting a collection gives consent for its future members as well as its present ones. Show that consequence in the selection preview and retain the per-quote exclusion. All views use existing v2 tokens and shell components.
