# Forge studio definition editor

## Purpose

Let Dan build a roadmap for any discipline, starting with an empty studio or an existing definition. The editor answers three questions before a save: what will I practise, what will count as a demonstration, and which evidence will support the new version? A practice session contributes effort. A skill earns Demonstrated when its prerequisites and competency criteria are satisfied.

## Layout (ASCII wireframe)

```text
Forge / Piano / Edit definition
Editing version 2 · Draft for version 3                 [Cancel]
[Definition]   [Roadmap preview]   [Review changes]

Definition                              Roadmap preview · Draft
Stage 1 · Foundations                   1  Foundations
[Move up] [Move down] [Add skill]          Hand position · Demonstrated
  C major scale                            C major scale · Needs evidence
  [Edit skill] [Move to stage]               Requires Hand position
                                             Three clean takes at 80 BPM
Criterion · C major scale               2  Repertoire
Tempo       At least   80 BPM              Opening piece · Blocked
Takes       3 distinct takes                 Requires C major scale
Observe     Both hands, no slips
[Edit criterion] [Add criterion]        [View current roadmap]

Measurements
Scale tempo · BPM · 0 decimal places · Higher is better
[Edit measurement] [Retire measurement] [Add measurement]

[Back to studio]                                 [Review changes]
```

At layout.wide, place the editing Panel beside the draft roadmap Panel. The three actions below the heading move focus to their named sections. Below layout.wide, stack the panels in that order. “Roadmap preview” jumps straight to the result; “Return to editing” restores focus to the last edited field. The review step replaces the form with a full-width Panel. Back restores the draft and selection. Keep the shell rail or compact header and Forge’s current-route indicator.

## Components (map to shadcn/ui names where possible)

| Existing shell component | Use in the editor |
| --- | --- |
| App frame and Panel (Card) | One route heading. Use headed Panels for the definition, roadmap preview and review. Use nested ordered lists for stages and skills. |
| Action (Button or styled link) | Add, edit, duplicate, retire, reorder, inspect evidence and publish. Use labelled Move up / Move down actions. Use in-panel confirmation for discard and retirement. |
| Shell form primitives (Label, Input, Textarea, RadioGroup) | Names, numeric targets, units, written conditions and single-choice decisions. To choose several prerequisites or evidence records, list candidates with individually named Add / Remove actions and a selected list. |
| Feedback (Skeleton, Alert, Button) | Scoped loading, validation with links to affected fields, version conflicts, local save confirmation and retry. |

Use the shell’s v2 canvas, surface, surface-raised, text, text-muted, border, focus and action pairings in Minimal and Futuristic cockpit, dark and light. Use the shell’s page, section, body and caption typography. Show “Added”, “Changed”, “Retired” and “Needs evidence” in words. Preview is a draft and uses ordinary panel styling. Reserve active-session elevation for the running session itself.

## States (empty, loading, error, offline, running)

| State | Behaviour |
| --- | --- |
| Empty | Blank starts with an editable first stage and actions to add a skill or measurement. A studio may be saved with an empty roadmap. A skill without criteria reads “No criteria yet” and cannot become Demonstrated. |
| Loading | Load the current definition, original versions referenced by evidence, and their evidence counts. Keep unresolved counts labelled “Checking evidence”. Publishing waits for an accurate impact preview. |
| Error | Keep all field values after an invalid change or failed save. Name the problem, for example “Opening piece requires C major scale, which already requires Opening piece”. Link to both skills. If a historical version cannot be read, identify its version and block publication until its impact can be checked. |
| Offline | Local definitions and evidence support editing, preview and publishing when local storage is writable. Confirm “Version 3 saved on this device” only after the write succeeds. If storage becomes unavailable, preserve the open draft and offer Retry. |
| Running | Editing, duplicating and publishing leave the current Sanctuary timer attached to its original activity. The shell’s compact Session readout remains available. An unfinished session supplies no competency evidence to the preview. |

## Interactions

**Enter the editor.** Create studio offers Piano, Chess, Software development and Blank, with the template’s stages, skills and units visible before selection. Name the studio and choose or create its Sanctuary Practice activity using the existing Forge flow. “Edit definition” opens the current published version as a draft. “Duplicate studio” copies the chosen version’s structure into a separately named studio with fresh identities and internally remapped prerequisites and criteria. The duplicate starts at version 1 with empty evidence, measurements, practice history and achievements. Create a fresh Practice activity for the duplicate on confirmation so its log starts empty. Changing template or leaving a modified draft offers “Keep editing” and “Discard draft”.

**Stages, skills and prerequisites.** Add, rename and reorder stages. Within a stage, add, rename and reorder skills or move a skill to another stage. Show the destination and position after each move. Stage order is presentation order. Only a named prerequisite blocks a skill. Select prerequisites by stage and skill name; show the selected names beside Remove. Preserve identities through renames and moves. Reject a missing prerequisite, self-reference or cycle. To remove a stage, first move or explicitly retire its skills. Before removing a referenced skill, list the dependent skills and require the learner to replace or remove those dependencies. Published history retains retired entries.

**Measurements.** Add a name, unit, whole number of decimal places, comparison direction (“Higher is better”, “Lower is better” or “No preferred direction”) and an optional context prompt such as “Scale and hand pattern”. Preview a sample formatted value with its unit. Require a non-negative precision supported by the formatter, a name and a unit; show precision errors beside the field. Precision controls display. Evaluate thresholds using the recorded value before display rounding. Direction describes improvement; each criterion separately specifies its comparator, such as “at least 80 BPM” or “at most 30 seconds”. A unit or meaning change creates a replacement measure with its own identity. Keep previous observations in their recorded unit. **Retire measurement** lists every active criterion that uses it. Replace the reference, revise the criterion or retire it before publishing. The retired measure remains available when reading previous versions and is excluded from new entries.

**Competency criteria.** Each skill has an ordered set of required criteria. For each, enter an observable result, expected evidence, and how to judge it. Support a dated qualitative observation alone or a measurement with an explicit comparator and threshold. Enter the required number of distinct takes (positive whole number, initially one), their context and any quality condition to confirm per take. Show self-assessment as such. A missing observation, incomparable context or repeated link to one take leaves the criterion incomplete.

For example, “Play the two-octave C major scale with both hands at 80 BPM or faster, cleanly for three takes” requires three distinct dated takes. Each needs a tempo meeting the threshold and confirmation of no slips. Two clean takes at 82 BPM plus one at 79 BPM show **2 of 3 qualifying takes**. Recording 30 minutes of practice or attaching the same take twice leaves that result unchanged.

**Live roadmap preview.** Update names, order, requirements, criteria and readiness as the draft changes. Show each skill’s stage, named prerequisites, criterion progress and the reason for its status. “Blocked · requires C major scale” links to that skill. “Ready to demonstrate · 2 of 3 clean takes” links to the missing requirement. For invalid drafts, show the affected branch as “Cannot calculate · prerequisite loop” and keep other branches readable. “View current roadmap” shows the published state alongside its version label; returning to Draft preserves the edit. Preview never writes evidence or unlocks an achievement.

**Review and publish.** Show the base and proposed version numbers, ordered changes, old and new wording or units, affected records, and before/after readiness of dependent skills. The learner can open each original record with its definition, value, unit, observation date and achievement date. Group the impact as follows.

| Change | What Review shows | Decision |
| --- | --- | --- |
| Stage reorder or name-only skill change | “C major scale moved to Stage 2. Criterion unchanged. Three supporting takes.” | Stable identities retain the same criterion and evidence. |
| New or revised criterion | Old and new requirements side by side, each candidate record, and why it qualifies or falls short. The draft initially counts zero old records towards the revised criterion. | Explicitly choose “Start with new evidence” or “Select existing evidence” for each affected criterion with candidates. Neither choice is preselected. With no candidates, show “New evidence required”. |
| Removed criterion, retired measure or changed unit | Count and link the records remaining under their original version. Show any current skill that will lose support and any downstream skill that will become blocked. | Resolve active references before publishing. Incompatible units or missing observations cannot be carried. |

**Worked version change.** On 8 December Dan earned a v2 achievement for one clean take at 80 BPM. On 11 December he proposes v3 requiring three. Review shows “v2 · Demonstrated on 8 December” and “v3 · 0 of 3”. Selecting the original qualifying take changes the preview to “v3 · 1 of 3”; choosing new evidence leaves it at zero. If the old record contains only a tempo, explain “Missing clean-take observation” and keep it historical. A carried take links back to its original record and version. It counts once per criterion, keeps its observation date and earns no extra XP. A new-version demonstration can first take effect on publication or later; the original achievement keeps 8 December.

“Publish version 3” saves the definition, active-version change and explicit carry decisions together. Repeated activation creates one version. A save with no changes returns to the current definition. If another window published a newer version or changed the evidence since Review, retain the draft, show what changed and require a refreshed impact review before publishing. On success focus the studio heading with “Version 3 published”. “View previous version” opens the read-only roadmap and evidence as recorded then.

## Accessibility

Every interactive target, including inline prerequisite links, radio labels, reorder controls, evidence selectors and narrow-screen actions, occupies at least **layout.target × layout.target (44 × 44 CSS px)**. Wrap or stack actions at 320 CSS px and at browser zoom. Use the shell focus colour, ring and ring gap in both themes; preserve system outlines in Windows forced colours. Text accompanies every status and selection.

Use one page heading, labelled field groups and ordered lists. Name repeated actions with their item, such as “Move Foundations up”. After a move, keep focus with the item and announce “Foundations, stage 2 of 3”. After removal, focus the next item or its Add action. Link inline errors to their fields and focus the first unresolved field on Review. Preview updates keep typing focus and stay quiet during keystrokes. Announce an explicit preview request, completed reorder, validation failure or save once. Honour motion.none.

## Open questions

No token or shared component addition is needed. Two product defaults are proposed for confirmation: “No preferred direction” for measures such as repertoire size where larger need not mean better, and a fresh practice activity for a duplicated studio. The editor requires the definition and evidence model to retain measurement direction, distinct takes, original versions and explicit carry decisions. These are data requirements for the existing shell controls.
