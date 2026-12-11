# Odyssey

## Purpose

Let Dan look back at what he has done and see how it contributes to a longer story. A level summarises recorded activity under Euly's XP rules. Skill assessments belong to their source, such as the competency evidence in Forge. Place this line beside the profile: **“Your level records activity. It says nothing about your worth.”**

## Layout (ASCII wireframe)

```text
Cockpit / Odyssey                      [XP history]  [Game settings]
+-----------------------------------+-------------------------------+
| Dan                    [Level 6]  | Attribute XP                  |
| Title: [earned title]             | Intellect                [XP] |
| Lifetime XP               [XP]    | Mathematics              [XP] |
| This level    [earned / needed]   | Computer Science         [XP] |
| [XP bar]                          | Discipline               [XP] |
| [Profile explanation]             | Creativity               [XP] |
+-----------------------------------+-------------------------------+
| Daily quests                      | Weekly quests                 |
| [Action and criterion]     1 of 2 | [Action and criterion] 2 of 3 |
| [Qualifying source]               | [Qualifying sources]          |
| Rest days cost no XP. There is no streak to maintain.             |
+-----------------------------------+-------------------------------+
| Campaigns                         | Exam bosses                   |
| The Scholar / [chapter]           | [Paper name] / [date]         |
| The Return  / [chapter]           | [Preparation]  [Open Academy] |
+-----------------------------------+-------------------------------+
| Achievements                      | Hall of fame                  |
| [Name] / Rare / [unlock date]     | [Date] / [milestone]  [View]  |
+-----------------------------------+-------------------------------+
```

Enter from the Cockpit level Metric. Keep the core-five rail unchanged. At layout.wide use the paired Panels shown above. At compact widths use profile, attributes, daily quests, weekly quests, campaigns, exam bosses, achievements and hall of fame in that order. Place Game settings next to XP history near the top at both sizes. Examples illustrate structure; real values come from confirmed activity.

## Components (map to shadcn/ui names where possible)

| Existing shell component | Odyssey use |
| --- | --- |
| App frame, Action | Cockpit remains the current workspace. Open XP history, inspect evidence, open Academy and reach the gamification setting through named links. |
| Panel, Metric | Profile uses the shell Badge and Progress primitives inside a Card. Lifetime XP is a separate labelled value. Attribute rows show the attributed XP and link to their filtered history. |
| Priority list | Daily and weekly quest entries each show the criterion, progress, period and qualifying sources. The same list pattern shows chapters in narrative order. |
| Agenda list | Exam bosses use scheduled paper dates. Hall of fame uses dated, newest-first entries. |
| Panel, Feedback | Achievement criteria, rarity and unlock date. Show cap explanations and source availability here. Game settings uses a Panel with the shell's labelled RadioGroup choices. |

Use level.ink on level.surface, xp.fill on xp.track and visible numbers for the level fraction. Use rarity.common, uncommon, rare, epic and legendary only beside their written tier names. Use neutral surface, text and text-muted for attributes and chapters. The boss Panel has the same visual weight as the campaign Panel. Reserve danger for actionable errors. All roles follow the active Minimal or Futuristic cockpit palette in light or dark mode.

## States (empty, loading, error, offline, running)

| State | Presentation and behaviour |
| --- | --- |
| Empty | A verified empty profile shows zero lifetime XP, the ruleset's starting level and “No title earned”. Empty hall: “Your first recorded milestone will appear here.” A quest dependent on an unconnected source says “Source unavailable”. |
| Loading | Load profile and attributes from the same confirmed ledger revision. Keep cached values labelled while refreshing. Reserve space for list sections independently. |
| Error | Scope Retry to the failed source. Preserve the last confirmed amounts. If a rule or attribution cannot be resolved, show “Calculation unavailable” with a history link. Do not substitute zero. |
| Offline | Use confirmed local facts and cached exam dates, showing the last update. A pending Academy Sheet write remains ineligible until confirmed. Local Sanctuary and Forge records can qualify once durably saved. |
| Running | An open Sanctuary session may appear as “In progress” with Open Sanctuary. Keep projected time separate from earned XP. Finalise its reward once under the ledger's settlement rule. A break adds no focus time. |
| Gamification off | Opening this route directly shows a quiet explanation and a Settings link. No profile, quests, boss framing, celebration or reward totals appear. |

## Interactions

**Read the profile.** Show Dan's name, current level, lifetime XP, title and XP within this level. Explain the title's unlock condition on request. Each attribute shows XP attributed by an explicit rule. For example, a Maths session only contributes to Mathematics if its activity is mapped. Show Unassigned for the remainder. Attribute allocations must sum to the award once. If the engine only provides tags, label them as tags and omit additive attribute totals. Attribute XP never stands in for competency, intelligence or a grade.

**Daily and weekly quests.** A quest names an observable action, time window, completion rule and any reward. Examples include “Finish one credited Sanctuary session”, “Review two distinct Academy topics” and “Record evidence for a Forge criterion”. Show what has counted so far and link to those facts. A confirmed event updates progress automatically. There is no Claim button. Count a source once per quest cycle; retries, reopening a topic or attaching the same evidence twice leave progress unchanged. Daily cycles use Euly's 04:00 learning day. Proposed weekly cycles run Monday 04:00 to the next Monday 04:00 in the same configured timezone. Show the period dates in the detail view.

Place **“Rest days cost no XP. There is no streak to maintain.”** beneath the quests. An unfinished cycle closes quietly. Past earned rewards stay visible. A single activity may satisfy two different stated criteria; show any distinct quest bonuses separately in history. Do not issue XP just for opening Odyssey or returning to the app.

**Campaigns and chapters.** Expand a campaign inside its Panel to see chapters, criteria, current progress and contributing records. For *The Scholar*, a chapter might ask for confirmed reviews across two named subjects. For *The Return*, recognise the first qualifying session, review or evidence after a break with “Welcome back” and its date. Make this a quiet, optional-to-view milestone. Award no absence bonus and show no missed-day counter. Pausing between chapters preserves progress. Completing a chapter reveals its dated record in the hall of fame.

**Exam bosses.** Create one encounter per Academy paper identity. Show the real board, paper name, verified date and session, preparation criteria and Open in Academy. FM1 and FM2 each retain their own date. The preparation status can read “Two of three planned topics reviewed”. It makes no prediction about marks. On exam day display “Exam today”. After the date, archive as “Exam date passed”; only a confirmed source may mark an attendance or result milestone. A rescheduled paper updates the existing encounter. Missing dates suppress the countdown. Exams remain available as ordinary Academy dates when gamification is off.

**Achievements and hall of fame.** An earned achievement shows its name, written rarity, exact unlock date, criterion and source. A preview of an unearned achievement shows its criterion with “Not yet unlocked” and no invented date. The hall of fame lists dated level milestones, chapters, returns and achievements with a link to the supporting fact or ledger calculation. Reopening the app never duplicates entries or replays celebrations. A genuine level-up may use the single motion.reward accent from the visual guide.

**Turn gamification off entirely.** Settings → Gamification offers On / Off. Explain before selection: “Off hides game features across Euly and pauses new rewards. Your learning records and previously earned XP stay saved.” Apply the choice locally at once, including Cockpit's XP Metric, Forge's effort XP, Odyssey, XP history, quest processing and reward announcements. Keep Sanctuary timing, Academy exams and reviews, Forge practice and competency evidence available. Store the effective change time so a later rebuild respects off periods. On re-enable resume prospectively, without awarding backlog, showing missed quests or treating the disabled period as a return challenge. On a running session, credit only eligible enabled portions under the usual cap.

## Accessibility

Use one route heading, ordered chapter lists and explicit names, amounts and dates. Give progress a readable numerator, denominator and period. Announce one earned milestone after a completed action and keep passive refreshes quiet. Use motion.none for reduced motion and preserve textual rarity, readiness and current selection in forced colours. Make source links and the Off choice keyboard-accessible with the shell's focus outline and layout.target. After disabling from Odyssey, place focus on the Settings status confirming the change.

## Open questions

Proposed defaults are a Monday 04:00 weekly reset and recognition after seven complete learning days away. The recognition interval is optional product policy and carries no XP. Confirm quest amounts, title thresholds and attribute mappings against the versioned rules before displaying them. This spec proposes a Settings preference and cross-screen behaviour using existing components. It adds no shared component or token.
