# Chronicle

## Purpose

Keep a private account of what mattered on a particular day, from a morning intention to a decision Dan wants to revisit.

## Layout

Development / Chronicle. Open a selected day with morning intentions before evening reflections. Keep decision and gratitude entries individually titled in date order. The optional memory panel shows only media belonging to the selected entry. The brief supplies no Chronicle image; use the quiet reading layout from Athena.

Wide: date index, entry editor, then a narrow related-memories panel. Daily, decision and gratitude entries share one editor. A life timeline, reviews, On this day and letters to future self open from the index. Compact: date list → entry → related memories.

## Components

App frame, Agenda list, Panel, Capture, Action and Feedback. Use typography.leading.body for the entry, typography.size.caption for its dated metadata and radius.panel for the editor. Private entries have a written lock state.

## States

Empty offers Write an entry. Loading keeps saved text separate from a draft. Save failure keeps the draft and Retry. Offline entry is available when the local store is writable. A running timer neither opens a journal nor records its subject in one. Locked entries show a neutral placeholder.

## Interactions

- Choose a journal type or start blank. Morning intentions and evening reflections are optional. Save confirms the local revision; reopening a past date never requires filling gaps. Show both versions on a conflicting edit.
- Attach a voice or photo memory after explicit selection or recording consent. Allow a caption/transcript and removal. A dated letter becomes available on its chosen date. On this day surfaces only entries Dan made eligible.
- Private encrypted entries require an available encrypted store and a successful unlock before reading. Keep titles, excerpts and attachments out of global search, reports and notification previews. If protection is unavailable, explain it before accepting private content.

## Accessibility

Label dates and editor controls, retain focus after Save, and announce the result without reading the entry aloud. Provide text alternatives to recordings, a list equivalent to the timeline and layout.target-sized controls.

## Open questions

How will Dan unlock and recover encrypted backups on a second device? Keep encrypted entry creation gated on a verified unlock and recovery design. Explain the consequence of losing access before first use.
