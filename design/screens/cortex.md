# Cortex

## Purpose

Keep a note, its sources and the ideas that refer back to it together. Dan can record why a graph algorithm works, link a proof and find that explanation again through either page.

## Layout

Knowledge / Cortex. In split view, align the rendered heading with the source heading when switching panes. In graph view, selecting a note reveals its titled incoming and outgoing links beside the graph. For an orphan show “No links yet”. This follows the reference sequence from note clusters to source/preview and rendered maths.

Wide: vault and search results at left, tabs and split editor/preview in the centre, backlinks and outline at right. Switch the centre to graph, canvas, mind map or PDF. Compact: one pane at a time, with a labelled return to the previous result.

## Components

App frame, Panel, Action, Capture, Feedback and the shell Sheet. Use typography.family.ui for prose, typography.family.clock for code and theme.cockpit.dark.accent for links in Cockpit dark. Render Markdown, rich text, maths and highlighted code as views of one saved revision.

## States

Empty offers New note or Import vault. Loading preserves the active draft. A parse error leaves the source editable. Offline notes and local attachments remain readable; unavailable files show their saved name. A running Sanctuary session continues independently.

## Interactions

- Open a wikilink to its stable note identity. Backlinks, tags, metadata, full-text search and orphaned notes lead to the same detail. Graph 2D/3D, canvas and mind map have a searchable relationship list. Templates and Dataview-style queries show recognised fields and flag unsupported clauses.
- Switch Markdown/rich text or split preview without losing source syntax. Keep unsupported blocks verbatim. Anchor PDF annotations to the file version and page. Compare revisions before restoring or resolving a cross-window edit.
- Import a vault with a preview of proposed notes, attachments, unresolved links and name collisions. Select replacements explicitly. An unchanged re-import creates no duplicates.

## Accessibility

Provide labelled panes, keyboard tab and pane navigation, text representations of equations and relationships, and code that can be read without syntax colours. Keep layout.target on actions. At 320 px show source and preview sequentially.

## Open questions

Which rich-text, LaTeX and PDF capabilities can the existing runtime render faithfully? Preserve source and offer a readable fallback until each view is supported.
