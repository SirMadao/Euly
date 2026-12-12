# Treasury

## Purpose

Help Dan trace a monthly total back to what he entered, see upcoming subscriptions and decide what he can set aside for a purchase.

## Layout

Lifestyle / Treasury. Place the selected period and currency beside the totals. A budget row reads “Food · £32 spent of £80 planned”; selecting it filters the same ledger to Food and that period. Present account transfers as paired entries. The brief supplies no Treasury image; use Observatory’s summary-to-source layout.

Wide: period and accounts above income, expenses and net cash flow. Transaction table in the main pane; category budget, savings goal and next subscriptions alongside. Inventory, wishlist, purchase plans and reports use secondary views. Compact: totals, ledger rows, then selected detail.

## Components

App frame, Metric, Panel, Agenda list, Capture, Action and Feedback. Right-align amounts with tabular numerals, include currency and explicit Income, Expense or Transfer text. Use theme.cockpit.dark.text-muted for dates in Cockpit dark and layout.target for actions.

## States

Empty offers Add transaction or Import CSV. Loading retains account and period. Errors keep the draft and identify the row or field. Offline manual records save locally. A running Sanctuary session has no effect on money or budgets. A period with no entries says No transactions recorded.

## Interactions

- Enter date, account, amount, currency, category and direction. Store amounts at currency precision and show corrections before/after. Paired transfers change each account balance once and contribute zero to income and spending. Present currencies separately unless a dated conversion rate exists.
- Preview CSV columns, date format, sign convention and possible duplicates before confirming. Keep two genuine identical purchases distinguishable. A retried import of the same accepted rows changes totals once.
- Set category budgets and savings targets in currency. Distinguish scheduled subscriptions from posted transactions. A wishlist or inventory entry affects spending only when Dan links or records an actual purchase. Every report opens the filtered ledger behind it.

## Accessibility

Each chart has a dated table with the same totals. Give amounts spoken currency and direction; negative signs and colour have text equivalents. Allow filters and transaction details to reflow and support full keyboard entry.

## Open questions

Start with GBP and manual/CSV entry. Which statement formats should receive named presets after Dan supplies examples? Offer explicit column mapping in the meantime.
