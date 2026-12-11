# Forge · The studio as a linked knowledge space

## Purpose

Let Dan open Chess, find the line he intends to practise, start a Sanctuary session and return to his analysis in the same studio. His opening notes, games, resources and demonstrations have stable addresses. A link can connect a game to a repertoire line and its underlying opening without copying any of those pages. Piano uses the same space with different sections and page types.

## Layout (ASCII wireframe)

```text
Forge / Chess                            [Find page] [Studio graph]
Studio pages                  Openings / Caro-Kann
[Today's practice]            Opening                         [Edit]
Openings                      Ideas after 1.e4 c6
  Caro-Kann · current         [Advance variation]  [My Black repertoire]
  Italian
  London                      Resource · [Open in Athena]
  Queen's Gambit Declined
Repertoire                    Linked from
Tactics + Patterns            My Black repertoire · Repertoire line
Endgames                      Round 4 analysis · Game
Game Log
Resources                     [Practise]                [Add page]
Roadmap
Chess x AI
```

At layout.wide, the shell rail remains visible. Inside Forge, give the studio its own labelled section-and-page navigation beside one reading pane. Expand only the selected section initially. The studio landing page provides Today’s practice, the last opened page, the roadmap and the section directory. Under layout.wide, “Studio pages” opens the directory in the shell Sheet, separately from the global Menu. Choosing a page closes the Sheet and focuses the page heading. At 320 CSS px, render the page, embedded records and backlinks in one column. Browser Back restores the previous page and reading position.

## Components (map to shadcn/ui names where possible)

| Shell component | Use |
| --- | --- |
| App frame, Sheet, Panel and Action | Studio navigation, labelled page links, editor, quick switcher, local relationship diagram and its equivalent connection list. The diagram is a rendering inside a Panel; its selectable nodes are existing Actions. |
| Existing Label, Input, Textarea and RadioGroup primitives | Markdown draft, search, section/type choices and import decisions. Compose a page picker from a labelled input and result links. |
| Session readout, Agenda list, Metric | Current Sanctuary phase, dated practice sessions, and measured values with unit, context and observation date. |
| Panel, Priority list and Feedback | Roadmap stages and criteria, recommended practice, resource embeds, backlinks, scoped errors and confirmations. |

Follow v2 panel, control and typography roles in both visual styles and colour modes. Mark the current page with text and selection semantics on surface-raised. Use accent for links and border for graph edges. Reserve active-elevation and the activity tint for the running Session readout. A game analysis and a demonstrated skill each retain their written type and status. A section is a named studio view; each page has one home section, a type and any number of incoming links or tags.

## States (empty, loading, error, offline, running)

| State | Behaviour |
| --- | --- |
| Empty | Offer Chess, Piano, another existing template or Blank, plus Import Markdown. An empty section offers Add page with its usual type selected. A page with no incoming links says “No backlinks yet”. |
| Loading | Show the selected page as soon as its text is available. Label pending backlinks, embedded records or practice totals individually. Keep an unsaved draft visible if another panel reloads. |
| Error | A broken link shows the authored label and Choose target. A missing Athena item shows its last known title and Reconnect. Import or publish errors retain the mapping or draft and give Retry. |
| Offline | Local Markdown pages, search, graph, drafts and Sanctuary links work from saved records. For an unavailable resource show cached attribution and its Athena destination. Import local Markdown and save when storage is writable. |
| Running | The studio’s compact readout links to the active timer. Opening a page or graph preserves its phase. If another activity is running, Practise identifies it and offers Open current session. |

## Interactions

**Template and import share a vocabulary.** The following are suggested destinations for Dan’s existing vault and the initial contents of a fresh Chess template. Template pages contain writing prompts and links. Personal games, ratings, evidence and practice history start empty.

| Source in Dan’s vault | Studio section and page type | Fresh Chess template |
| --- | --- | --- |
| Openings and its notes | Openings · Opening | Caro-Kann, Italian, London and Queen’s Gambit Declined pages, each with prompts for ideas, key positions and related lines. |
| Opening Repertoire | Repertoire · Repertoire line or index | White repertoire and Black repertoire starter pages. Link the Black repertoire to Caro-Kann; editing that opening updates one shared destination. |
| Tactics + Patterns | Tactics + Patterns · Pattern | Pattern index with prompts for a cue, candidate move and example game. |
| Endgames | Endgames · Endgame | Endgame index with space for positions and practice notes. |
| Game Log | Game Log · Game analysis | Empty dated game list and Add game action. A game page links opponent, result and analysis text to relevant opening or pattern pages where supplied. |
| Chess Resources | Resources · Resource index | Athena picker and space for annotated recommendations. |
| Chess Roadmap | Roadmap · Roadmap, criterion and measurement pages | Starter stages for foundations and applied play, an observable analysis criterion, and a rating measurement with pool and provider context. |
| Chess x AI | Chess x AI · Study note | An index for evaluation comparisons, questions and linked game analyses. |

Piano substitutes Pieces (piece page with score reference and passages), Techniques (technique page with demonstration criteria) and Exercises (exercise page with tempo and take context). It retains daily practice, resources and roadmap pages. Blank allows named sections and ordinary Markdown pages before any criteria or measures exist.

**Writing and finding pages.** Add page asks for title, section and type, then opens a labelled Markdown editor with Edit, Preview and Save. Preserve headings, lists, blockquotes and ordinary links. Tags in metadata and recognised inline tags share a tag index. Selecting a tag lists distinct matching pages in this studio. Unsaved edits retain a draft on internal navigation, with explicit Save or Discard. If another window saved the same page meanwhile, keep both versions visible for conflict resolution.

Typing a wikilink such as [[Caro-Kann]] offers matching pages in this studio. A display alias such as [[Caro-Kann|my defence]] keeps its authored wording. Each resolved link binds to a stable page identity. Rename or move updates the destination and backlinks; a deliberate alias survives. Before retiring a page, list referring pages and offer to redirect their links or leave named unresolved references. Backlinks show source title, section and a short context excerpt. Opening a backlink returns to the referring passage. A missing target offers Create page or Choose existing; equally named targets require a choice.

**Quick switcher and graph.** “Find page” opens a labelled search Panel in the shell Sheet with initial focus in the query. Match titles, aliases and tags; show section and type for every match. Empty search shows recent pages. Tab and Enter open a result, Escape returns focus to Find page. “Studio graph” opens the whole studio grouped by section. Nodes are pages; directed edges mean “links to”. Selecting a node shows incoming and outgoing names with Open page and Show neighbours. Filter by section or focus on one page and its neighbours; Reset shows the studio again. Display isolated pages and label unresolved links separately. A wrapping connections list gives the same directions and actions without pan, zoom or pointer input. For a dense graph, show section counts first and expand the chosen section so targets never overlap.

**Daily practice and Athena embeds.** Today’s practice opens one editable note per studio and learning day, beginning 04:00 Europe/London. First practice on that day makes the note available automatically; opening it repeatedly reuses the same identity. Its session list is derived from Sanctuary’s credited intervals for the studio’s mapped activity. A 03:50–04:10 session appears in both notes, with ten minutes on each day and links to the same original session. Show the open portion as provisional. Pauses contribute break time separately. Correcting or reassigning an interval refreshes both notes while preserving Dan’s prose. Linking a session again in prose adds no minutes or XP.

“Embed Athena resource” opens the existing resource picker, then inserts a reference at the chosen point. Reading view shows title, type, source, optional locator and Open in Athena. Keep the Athena identity on rename; an iCloud file continues to use Athena’s local reference. Removing an embed removes that occurrence. A missing source remains identifiable and offers reconnect or removal.

**Roadmap pages and definition editor.** Roadmap is an ordered view of stages and skills. A skill page names its prerequisites, criteria and supporting evidence. Criterion pages show the observable result and qualifying takes; measurement pages show name, unit, precision, preferred direction and dated observations with context. These pages read the published Forge definition and evidence. Markdown around them can supply explanation; a sentence pasted into a roadmap cannot publish a threshold or award mastery.

“Edit definition” opens the existing studio editor with stage ordering, named prerequisites, qualitative and measured criteria, custom measures and live preview. Retiring a measure first identifies dependent criteria. Review compares current and proposed versions with the effect on each skill and its downstream prerequisites. Historic evidence opens with its original wording, unit, observation date and achievement date. For a changed criterion, explicitly choose new evidence or select eligible historical records before publishing. An old recording carried from one clean take to a three-take criterion contributes at most one qualifying take and keeps its date. Publishing saves the definition and carry decisions together. The full editor contract is in [forge-studio-editor.md](forge-studio-editor.md).

**Import an Obsidian folder.**

1. **Choose and inspect.** Choose a local folder and the destination studio. Scan Markdown files locally, showing relative path, title, aliases, tags and recognised links. Inventory unsupported attachments and embeds separately. Leave source files untouched. For an existing studio show which template pages could overlap with imports.
2. **Map notes.** Use the mapping table above as suggested defaults, then preview each source → section → page type → title. Bulk-apply a section mapping or override a note. A folder index can become an editable section overview. Preserve prose in roadmap and resource notes; offer separate actions to define criteria or link Athena items. An imported checklist tick supplies no achievement.
3. **Resolve links before writing.** Build a map across the entire selection first. Match path-qualified and relative links using their source location, then unambiguous titles and aliases. Preserve display aliases, heading targets, raw text for unsupported block references, and ordinary external URLs. For example, a Black repertoire note linking to [[Openings/Caro-Kann|my defence]] becomes a link labelled “my defence” to the Caro-Kann opening page. If two source notes are called London, show both relative paths and excerpts. Choose a destination or explicitly keep the link unresolved. Missing embeds retain their source reference and can later be linked to Athena.
4. **Review and commit.** Show new pages, pages matched to existing ones, memberships by section, resolved links, unresolved links and skipped files. Preview representative pages with backlinks. A same-named template page requires an explicit choice to keep both, use the existing destination or review a replacement. Cancel leaves the studio intact. Apply the reviewed batch as one recoverable operation. Re-import of an unchanged source proposes zero duplicate pages or links. For changed source text, show the difference against the last import and current studio edits before applying it. Summary links go directly to unresolved items.

## Accessibility

Every action occupies at least layout.target × layout.target (44 × 44 CSS px), including graph nodes, wikilinks, tags, sidebar disclosures and search results. When links sit close together in prose, allow them to wrap onto separate target-sized lines. In the graph, switch to section groups or the equivalent list before targets collide. Label global and studio navigation separately, expose selected pages and expanded sections, and keep page heading and landmark order consistent. Use the shell focus ring and gap, visible labels in forced colours and motion.none for reduced motion. Save, import and deliberate filter changes receive one concise announcement. Keep typing, graph layout and timer ticks quiet.

## Open questions

No new shared component or token is required. The switcher composes the shell Sheet, form input and Actions; the graph composes a Panel, Actions and a semantic connection list. Proposed import default: unsupported Obsidian block references and plugin embeds remain readable in the original Markdown until Dan chooses a supported destination.
