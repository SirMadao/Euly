# Bushido

## Purpose

Give Dan a place to choose how he wants to act and reflect on a particular decision. A principle expresses a value, a commitment turns it into an observable action, and a reflection records what Dan noticed. Each can stand alone. Dan decides what an experience meant.

## Layout

Open Bushido from a secondary link in Mission Control. Keep the five primary destinations in their existing order. The header offers New commitment and Write reflection.

| Region, in reading order | Example |
| --- | --- |
| Current commitments | “After my next rapid game, write down the first position where I felt unsure.” Principle · Curiosity. Review on Sunday 13 December. Open commitment. |
| Principles | “Curiosity” · “Look at my own idea before checking the engine.” Open principle. |
| Selected commitment | The promise in Dan’s words, linked principle, optional review date, and supporting record such as a Forge game log. Actions · Mark kept, Revisit, Release. |
| Reflections | “Friday 11 December · Reviewing a loss” opens the full entry. Write reflection also works with no commitment selected. |

At layout.wide, place the commitments and principles beside the selected detail. Reflections follow the detail. On compact screens, selecting a row opens its detail in the same frame with Back to commitments or Back to principles. Return to the invoking row. Show reflection titles and dates in the list and keep the body inside the opened entry.

## Components

Use App frame, Panel and Agenda list for the commitment list, principles and dated reflections. Actions open details and confirm decisions. Capture supplies the labelled reflection textarea and explicit Save. Use the shell’s Label, Input and Button primitives for short titles, optional dates and inline editing. Feedback handles local saves and source availability.

Use theme-resolved surface and text for the written commitment, text-muted for dates, and accent for links. Status words remain visible in Minimal and Futuristic cockpit, in dark and light modes. The existing shell heading hierarchy gives the commitment itself more prominence than its status.

## States

| State | Screen behaviour |
| --- | --- |
| Empty | “What’s one thing you’d like to follow through on?” Offer Write a commitment and Add a principle. An empty reflection list offers a blank page with an optional prompt. |
| Loading | Keep the selected heading and actions stable as entries load. Show Feedback only for the pending region. |
| Error | Keep an unsaved reflection in its editor with Retry. If a linked record was deleted, show “Source unavailable” alongside the saved title. Dan can remove or replace the link. |
| Offline | Local commitments, principles and reflections can be opened and saved. A link requiring connectivity keeps its label and destination. Confirm only successful local writes. |
| Running | A Sanctuary session can continue while Dan writes. A running session linked for context is labelled “In progress”. Its duration and eventual finish do not decide a commitment’s outcome. |
| Rest or time away | Keep open commitments available. Past review dates read “Review date was 9 December” with Revisit. Returning opens the same list, without a catch-up queue or an explanation to fill in. |

## Interactions

1. **Write a principle.** Save a short name and an optional sentence in Dan’s words. From its detail, create a linked commitment or open earlier reflections. Renaming the principle keeps links intact. Archiving it removes it from new choices and leaves it readable on older entries.
2. **Make a commitment.** Ask “What will you do?” Accept one concrete action, an optional principle, optional review date and optional reference to an existing Euly record. The review date is an invitation to reconsider. On that date the commitment stays Open until Dan chooses an outcome.
3. **Review the outcome.** Mark kept records Dan’s own acknowledgement. Revisit offers Edit this commitment or Choose another review date, with the previous wording and date visible in its history. Release closes it with the neutral label “Released”. A note is optional for every action. Undo an accidental outcome from its detail. A retried save records the same decision once.
4. **Reflect.** Offer “What happened?”, “What mattered to you?” and “What would you try next?” as optional prompts above one free-text field. A single sentence is enough. Dan can save without selecting a prompt, rating himself, linking evidence or making another commitment. Show the saved date and allow later edits. Leaving an unsaved draft offers Keep editing or Discard draft. If another window has saved a newer version, retain both texts for comparison before replacing either.
5. **Link real activity without scoring character.** A linked Forge game log can help Dan recall the position he reviewed. It cannot establish whether he acted with curiosity. Source corrections update the reference and leave Dan’s judgement intact. Creating, editing, linking, marking kept, releasing or reopening a commitment emits **zero XP** and contributes no quest completion, streak, achievement or Ascension growth. The linked activity keeps its own ledger identity and eligibility. The full screen remains available with gamification off.

## Accessibility

Use descriptive action names such as “Release post-game review commitment”. Maintain a logical heading and focus order from list to detail to editor. Return focus to the opening action after Save or Cancel. Associate prompts and validation with their field, and announce save results once without reading the reflection aloud. Give every action the shell’s 44 CSS px target. Allow long prose to reflow at 320 CSS px and 200% zoom. Keep status text legible in forced colours, preserve shell focus outlines, and honour reduced motion.

## Open questions

Would Dan prefer to see all open commitments first, or those with a review date first? Start with dated commitments in date order, followed by undated ones. Should the list show reflection excerpts? Default to title and date so Dan chooses when to open the text. The design requires no new tokens or shared components.
