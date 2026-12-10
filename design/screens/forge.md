# Forge

## Purpose

Give every discipline the same studio home. A learner should be able to answer “What have I practised?”, “What can I demonstrate?” and “What should I try next?” independently. Practice time and XP measure effort. Mastery requires evidence against a stated competency criterion.

## Layout (ASCII wireframe)

```text
Forge       [Piano] [Chess] [Software development] [Create studio]
Piano                                                [Practise]
+-------------------------------------+--------------------------+
| Skill roadmap                       | Effort this learning day |
| Stage 1 / Foundations               | Practice 45 min          |
| Scales / Ready to demonstrate       | Earned XP [amount]       |
| Criterion: [condition and target]   +--------------------------+
| Evidence: [dated attempt]    [Open] | Practice log             |
| Stage 2 / [Stage name]              | [Date] [Time] [Duration] |
| Requires: [Skill]            [View] | [Open in Sanctuary]      |
+-------------------------------------+--------------------------+
| Measurements                        | Resources from Athena    |
| Scale tempo   84 BPM   [date]       | [Title] [Type] [Open]    |
|                         [Record]    +--------------------------+
|                                     | Milestones & achievements|
|                                     | [Criterion] [Evidence]   |
+-------------------------------------+--------------------------+

Create studio
[Choose template]  >  [Define studio]  >  [Review]
Piano / Chess / Software development / Blank
[Studio name]   [Stages and criteria]   [Measurements and units]
[Back]                                             [Continue]
```

Wireframe values are illustrative. At layout.wide put the roadmap first, with effort and log alongside. Measurements, linked resources and milestones follow. Below layout.wide stack studio selection, Practise, roadmap, effort, log, measurements, resources and milestones. Keep each form step in a single Panel. The shell rail keeps Forge current throughout.

## Components (map to shadcn/ui names where possible)

| Existing shell component | Forge use |
| --- | --- |
| App frame, Action | Hammer in navigation. Studio links, Create studio, Practise, View prerequisite and Open in Athena retain explicit labels. Use text plus a current marker for the selected studio. |
| Panel | Stages and skills as nested semantic lists. Criteria and evidence use labelled rows. Compose creation and measurement forms from the shell's Label, Input and RadioGroup primitives inside Panels. |
| Metric | Separate Practice and Earned XP values with named periods. A measurement displays its name, value, unit, observation date and context. |
| Session readout, Agenda list | The current studio's active session uses the compact readout linked to Sanctuary. Dated log rows show credited focus and excluded breaks. |
| Priority list | Optional next practice suggestions from ready skills with unmet criteria, each linked to its skill. Cockpit takes its Forge suggestions from the same list. |
| Panel, Action, Feedback | Linked Athena resources, milestone conditions and dated achievements. Inline save, validation and retry messages remain scoped to the relevant Panel. |

The studio definition supplies labels, unit, precision, measurement context and criteria. Render all studios using the same slots above. A new discipline needs no new layout. Resolve surfaces and typography through v2. Use a mapped activity's subject swatch beside its name; reserve tint.panel and active-elevation for its running Session readout. Reserve xp.fill/xp.track for a known XP progress fraction and level.ink/level.surface for an actual level. Use rarity.{tier} only beside an achievement with a supplied tier and print the tier name. Keep mastery statuses in ordinary text.

## States (empty, loading, error, offline, running)

| State | What appears and what remains possible |
| --- | --- |
| Empty | With no studio, show the template choices behind Create studio. In a new studio, show its configured roadmap with “No evidence yet”, “No practice recorded” and “No linked resources”. Show an unmeasured value as “No measurement yet”. |
| Loading | Restore studio identity and definition version before drawing the roadmap. Load practice, evidence and Athena records independently. Preserve the selected studio and show scoped Skeletons. |
| Error | Show the failing section and Retry. An unrecognised definition version keeps saved entries intact and disables incompatible edits. A missing resource reference displays its saved title and “Unavailable”. Keep an unsaved measurement or creation draft after a failed save. |
| Offline | Browse saved studios, logs and cached Athena references. Allow local creation, evidence and measurement entry when storage is writable. A remote resource can show “Requires connection”. Keep committed records distinct from unsubmitted drafts. |
| Running | Only the matching studio shows its live compact readout. Show focusing, break or waiting from Sanctuary. For a session elsewhere, Practise offers Open current session and identifies it. Keep studio browsing available without silently switching the active timer. |

## Interactions

**Create studio.** Choose Piano, Chess, Software development or Blank. Show a preview of the template's stages and measurement definitions. Blank uses the same fields with no example progress. In Define studio enter a name, choose or create a linked Sanctuary Practice activity, then review or edit the stage names, prerequisites, competency criteria, measurement names and units. Dated evidence can be added after creation. A criterion states an observable result and how it will be judged. A measurement declares a unit and accepts a scoped context, such as piece, rating pool or project. Leave optional sections empty without blocking first use.

Review shows the exact studio name, activity mapping, stage order, criteria, measures and any activity that will be created. Reject missing names, duplicate measurement keys within the studio, unknown prerequisites, self-dependencies and cycles, with links back to the affected field. Back retains the draft. Cancel offers discard or continue if changed. Create studio saves the definition, initial version and any new activity mapping together. Prevent duplicate studios on a retried save. Then open its home and focus its heading. Store a version reference on later entries so old evidence retains its original units and criteria.

**Follow a roadmap.** Show each stage's ordered skills, named prerequisites and testable criteria. A blocked skill exposes a link to each unmet prerequisite and remains readable. A ready skill says “Ready to demonstrate”. Opening it shows the criterion, expected evidence, current evidence and date. Record evidence by selecting a dated measurement or attaching a reference and a short observation about a demonstration. A self-assessment is explicitly labelled. A completed timer alone is insufficient. Mark a criterion met only when its stated evidence condition is satisfied or the named manual assessment is confirmed. Show the supporting record. A skill becomes Demonstrated once all required criteria are met; a downstream skill becomes Ready when its prerequisites are demonstrated.

**Log practice.** Practise opens Sanctuary with the mapped Practice activity preselected. The timer starts on explicit Start. Return to Forge to see one log entry per session, with timestamp, activity, credited duration and any break duration separately labelled. Use Sanctuary's allocation across overlaps and its local 04:00 boundary. A session spanning the boundary stays one historical session with day-specific contributions to effort. A correction in History refreshes Forge's log and hours. Show studio XP only when attributable to that studio and period; otherwise say “Studio XP unavailable”. Never substitute global XP. Link to evidence for a competency change separately.

**Record measurements.** Choose the configured measure, enter the value, unit-specific context and observation date, then review and save. Validate against the measure definition. Show the latest observation and previous comparable value with both dates, when available. Compare like units and contexts. A higher number only marks a competency when the declared criterion explicitly uses that measure and its required conditions have been evidenced.

| Example studio | Measurement on its home | Example evidence for a competency |
| --- | --- | --- |
| Piano | Scale tempo in BPM with scale and hand pattern; pieces learned as a count with a defined completion criterion | A dated observation records a clean two-octave C-major scale at the specified tempo with both hands. A BPM entry alone lacks the accuracy observation. |
| Chess | Rapid rating with provider, pool and observation date | An annotated position demonstrates the targeted tactic and explains the continuation. Rating remains contextual unless a criterion names that exact rating pool. |
| Software development | Passing acceptance checks out of a stated total, linked to a project revision | A linked revision and result demonstrate the specified behaviour against the named acceptance criteria. |
| New in-app discipline | A user-defined measure with name, unit and context | A dated demonstration meets the criterion written during setup. |

**Use resources, milestones and achievements.** Show Athena's linked resource title, type and destination. Return from Athena to the same studio and section. A milestone displays its condition, whether it is effort-based or competency-based, and its contributing records. An achievement shows its earned date and source milestone. A practice-hours milestone may award an achievement while every skill remains undemonstrated. If corrected evidence no longer supports a competency, flag it for reassessment and visibly update dependent statuses. Preserve the history of what was originally recorded.

## Accessibility

Expose the roadmap as ordered stages with nested skills and prerequisite links. It must remain usable without a diagram or pointer. Label blocked prerequisites and evidence states in words. A measurement's accessible name includes its unit and context. Name every input, show errors beside the relevant field and move focus to the first invalid field after submission. Announce stage changes in creation, confirmed saves and session phase changes once. Use the shell's focus gap, target size, compact reflow, forced-colours and reduced-motion rules. Keep changing clock seconds out of live regions.

## Open questions

The proposed default allows evidence-based self-assessment with a visible “Self-assessed” label. Confirm any template that requires independent verification and the source for studio-attributable XP. Example template criteria are editable starting points. No new shared component or token is proposed.
