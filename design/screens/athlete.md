# Athlete

## Purpose

Let Dan review his football training through repeatable tests and match evidence. A sprint time, a passing drill and a self-reported recovery note each retain their own meaning.

## Layout

Lifestyle / Athlete. Use the profile, drill radar and half-pitch as three distinct panels, following the football references. Selecting a radar axis opens the underlying test and date. Selecting a match marker opens its event and video position. On narrow screens put the measured results list before the radar and offer the board’s position list alongside its opener.

Wide: profile and latest dated drill battery beside a tactical half-pitch. Below sit the current programme, drill/gym log and personal records. Match detail hosts video and annotations. Compact: programme and Log training first, then profile, board, measurements and recovery.

## Components

App frame, Panel, Metric, Agenda list, Action and Feedback. Pair a radar with its table of axes, units, protocol, date and source. Use theme.cockpit.dark.subject.teal and distinct marker shapes for the example dark pitch. Use layout.target for pitch controls.

## States

Empty offers Log a drill. Loading retains the chosen session. A failed save preserves sets, notes and video timestamps. Offline logs save locally; unavailable video keeps its reference. A running linked session shows provisional duration until settled. Rest days stay neutral.

## Interactions

- Log a programme or drill, sets/reps/load in kg, sprint distance/time, or a dated match event. Record protocol and context. Compare personal records only for compatible tests, units and conditions. A corrected result recalculates the chart and record from evidence.
- Move players or passing arrows using the board or ordered position editor. Link a match event to a timestamp in referenced video. Keep the annotation accessible when the video is unavailable.
- Show training load with its formula and inputs, for example session minutes × entered exertion. Show recovery, mobility, injury notes, hydration and nutrition as dated entries. Missing information stays unknown. An achievement links to the test or record that earned it; linking a timer twice contributes once.

## Accessibility

Show raw drill results beside the radar (passing 8/10, finishing 6/10, first touch 7/10 in the example). Omit an unmeasured axis and explain the gap. Provide keyboard board editing, captioned media, text markers and layout.target-sized actions.

## Open questions

Which test protocols does Dan actually repeat? Start with a named ten-attempt drill and a timed 10 m sprint. Add comparisons once enough comparable records exist.
