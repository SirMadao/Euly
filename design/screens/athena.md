# Athena

## Purpose

Dan can save a source once, keep his notes with it and use it in several places. A research paper can belong to a collection, sit third on a reading list and appear under Resources in a Forge studio. All three open the same Athena item, with the same highlights and reading progress. Athena stores the catalogue and annotations locally. Referenced files stay in iCloud Drive.

## Layout (ASCII wireframe)

```text
Athena / Library                                      [Quick add]
[Library]  [Collections]  [Reading lists]  [Quotes]
+----------------------+-----------------------------------------+
| Filter library       | 2 matching items                        |
| Type          [All]  | Deep Learning                           |
| Status        [All]  | Book / Goodfellow, Bengio & Courville   |
| Tag           [All]  | In progress / p. 83 / Neural networks   |
| Linked studio [All]  |                                         |
| [Clear filters]      | Backpropagation walkthrough             |
|                      | Video / In progress / 18:42             |
+----------------------+-----------------------------------------+

Athena / Item                                      [Back to list]
Backpropagation walkthrough                  [Open source] [Edit]
Video / [Author or source]         In progress / 18:42 / Unrated
[Notes & highlights]       [Links & organisation]
18:42  Note       Why does this derivative use the chain rule?
                   [Open video at 18:42]
[Add note]  [Add highlight]
```

The sketch uses illustrative records. At layout.wide use the shell rail and a filter Panel beside a single results column. Make the title the row's primary link. Place attribution, type and status below it. Give secondary space to progress and the tags relevant to the current filter. On narrow screens, put Quick add and a Filters Action above the results. Filters expands an inline Panel summarising the current choices. Detail, Quick add and the Resources picker each use one reading column. Back restores the previous view, filters, list position and invoking link.

## Components (map to shadcn/ui names where possible)

| Shell component | Athena composition |
| --- | --- |
| App frame, Action | Library outline icon in the rail. Named links for the four views. Labelled buttons for adding, editing, linking and moving reading-list entries. |
| Panel | Cards hold semantic lists of items, quotes and annotations. Use a labelled group of the shell's RadioGroup choices for each filter and the existing Label, Input and Textarea primitives for forms. The picker uses the same Panel and selectable controls inside the calling route. |
| Metric | Optional Progress for a known fraction, accompanied by the exact value and unit. Use text alone for a page, chapter or timestamp whose total is unknown. |
| Capture | One plain-text note, highlight or quotation draft with explicit Save. The containing Panel supplies the location and attribution fields. |
| Feedback | Inline validation, save confirmation, missing references, loading and retry. Keep the nearest usable content visible. |

Use the shell's canvas and surface roles in both v2 styles. Use text for titles and quotation text, text-muted for attribution and location, accent for actions, and border and focus for their documented purposes. A mapped Academy subject or Forge activity may carry its named subject swatch. Mixed-subject resources use a neutral card. Reading progress uses accent on surface-raised with a visible fraction. Reserve XP colours and active-session elevation for their existing meanings. Use layout.icon.standard in the rail, size.page for the item title, size.body for excerpts and size.caption for metadata. Follow [visual-language.md](../visual-language.md) for theme resolution.

## States (empty, loading, error, offline, running)

| State | Behaviour |
| --- | --- |
| Empty | A new library offers Add from URL and Add manually. A filtered library with zero matches shows the applied choices and Clear filters. An empty collection or reading list offers Add existing items. An empty Quotes view explains how to save a quotation or select a highlight. |
| Loading | Reserve result rows while the catalogue opens. Keep the title and URL editable during metadata lookup. In the picker, wait for both catalogue and existing links before enabling Link item. |
| Error | A failed lookup offers manual completion. An unavailable source retains its catalogue record and annotations. Keep an unsaved draft or picker selection after a local write fails. A changed record in another window requires review before overwriting its notes. |
| Offline | Browse, filter, annotate, organise and link locally available records. Save a URL using typed metadata. Show when external media or an iCloud file needs a connection, permission or the original device. |
| Running | A Sanctuary timer continues across every Athena view. Watching a video, reaching the end of a book or opening a resource leaves Sanctuary time and Forge competencies under their own controls. |

## Interactions

**Library and filters.** Offer eight types: Book, Article (including Substack), Research paper, Video, Podcast, Course, Website and Quotation. Filters are Type, Status, Tag and Linked studio. Each defaults to All and accepts one choice; combine the four choices by intersection. Match a linked studio by its identity even after a rename. Reflect each change immediately in the count and results, without moving focus. Clear filters restores all items. Default library order is most recently added first, with a stable tie-break. Inside a reading list preserve its manual order.

**Quick add.** From URL accepts a web link, shows the source domain and offers a metadata preview before saving. Fill suggested title, author/source and type only where known. A lookup failure or paywall still permits a manually described item. Manual entry starts with title and type. Default status is Want, rating is Unrated and progress is unset. Other fields can wait. For a quotation require the quoted text as well as a title; keep unknown attribution visible. If a matching URL already exists, show the existing title with Open existing or an explicit Save separately. Preserve meaningful URL parameters, including video time and article identifiers. Save once, then return to the invoking list or picker. Cancelling leaves the catalogue unchanged.

**Item detail.** Put title, author/source, type, status, progress, rating and tags above annotations. Offer Want, In progress and Finished as explicit status choices. Use an optional one-to-five rating with Clear rating. Offer a progress unit suited to the source: pages or chapters for a book or paper, elapsed time for video or audio, lessons for a course, or a percentage when meaningful. Websites, articles and quotations may leave progress blank. Show “p. 83” when the page count is unknown and “83 of 240 pages” when known. Validate bounds and distinguish zero from unknown. Keep status independently editable; finishing an item should never invent a rating or a total. Edit saves only changed fields.

**Notes, highlights and video timestamps.** A note holds Dan's own words. A highlight keeps the source excerpt, its locator (page, section or timestamp) and an optional separate comment. Preserve wording and line breaks. A video note accepts an explicit timestamp such as 18:42 or 1:02:15 alongside the note. Sort timed notes by elapsed time, then creation order; keep untimed notes in a labelled group. Open video at 18:42 deep-links where supported. Otherwise show Open video plus a readable, copyable 18:42. Reject a position beyond a known duration. Adding a timestamped note leaves the saved viewing position unchanged.

**Links and iCloud references.** Links & organisation lists Forge studios, Academy subjects and goals by name, grouped by destination type. Add or remove a relationship using the existing choices and Actions. A link can coexist with collection and reading-list membership. Removing it changes only that relationship. If the target is unavailable, retain its last known label and offer to remove or reconnect the link. For an iCloud file, save a display name and a local reference selected by Dan. Show Open referenced file when available, or Locate file if it moved or access expired. Rebinding preserves item identity, highlights and links. Never copy file contents into the catalogue, fetch them for metadata, upload them, or include file bytes in an Athena backup.

**Collections and reading lists.** A collection groups items by purpose, for example “Neural networks”. A reading list records an intended sequence, for example “Before the Durham interview”. Create either with a name, then select existing items. Show type and status beside each title. A collection sorts members by title. A reading list shows positions and Move up / Move down actions with boundary states. Exclude duplicate membership within one group. An item may appear in several groups. Removing membership preserves the item everywhere else. Finishing an item keeps its place and marks the row Finished.

**Quotes and Cockpit.** Quotes includes standalone Quotation items and highlights Dan explicitly saves to Quotes. Preserve the source link, exact excerpt, attribution and locator where available. Keep Dan's private commentary outside the quotation. “Include in Cockpit rotation” is a separate opt-in, off initially. Cockpit draws only from eligible records, using the excerpt and attribution with Open in Athena. Choose one per Euly learning day and keep it steady across reloads; with multiple entries, advance through them before repeating. If the current quote is withdrawn, drop it immediately and choose the next eligible entry. With none eligible, omit the quote. Editing the source excerpt updates its linked quote without creating a duplicate.

**Resources picker in Forge and Academy.** Open Link resource inside a studio or subject. Keep its identity visible in the heading, for example “Link resource to Further Maths”. Present the library result rows and filters inside the caller's Panel. Select one item to preview its title, type and source. Mark existing relationships “Already linked”. Link item commits one relationship, confirms the named target and returns focus to the new resource row in the caller. Cancel restores focus to Link resource. Quick add retains the calling context: after saving, return with the new item selected and ask for the explicit link action. A cancelled link may leave a deliberately saved library item. Retrying a link never creates another membership. Open in Athena from the caller returns to the same resource row on Back.

## Accessibility

Keep one route heading, visible labels and normal list semantics for browsing, and an ordered list for reading order. Label controls with the affected title, such as “Move Deep Learning up” or “Open video at 18 minutes 42 seconds”. Expose filter selection and result count in words. Announce a settled result count or save outcome once. Keyboard users can add a timestamp, reorder a list, edit rating and complete the picker without dragging or hovering. Preserve the shell's focus gap, minimum action targets and reduced-motion rules. Reflow long URLs and quotations at zoom. Keep readable progress text, checked states and attribution in forced colours. Cockpit quote changes do not steal focus or interrupt screen-reader output.

## Open questions

Proposed defaults are an optional one-to-five rating, a single selection per filter category, and a daily Cockpit rotation limited to explicitly included quotes. Confirm the goal record source before enabling Add goal link. An unavailable goal source can be labelled in place. All specified views compose existing shell components and v2 tokens; no shared addition is proposed.
