# Settings

## Purpose

Choose how Euly looks, make a recoverable local backup and see how the browser stores Euly's data. The Google account section explains its availability without suggesting that an account is connected.

## Layout (ASCII wireframe)

```text
Settings
+-----------------------+----------------------------------------+
| Appearance            | Backups                                |
| (o) Dark              | Folder: Euly backups                   |
| ( ) Light             | [Choose folder]                        |
| ( ) System            | Last backup: 10 Dec 2026, 18:42        |
|                       | [Back up now] [Restore from file]      |
+-----------------------+----------------------------------------+
| Storage               | Google account                         |
| Persistent: Granted   | Google account connection is planned.  |
| Space used: ~18 MB    |                                        |
+-----------------------+----------------------------------------+
```

At layout.wide, use two columns with Appearance and Backups first. On narrower displays, stack Appearance, Backups, Storage and Google account in that order. Keep restore review inside the Backups Panel directly below its actions.

## Components (map to shadcn/ui names where possible)

| Shell component | Use |
| --- | --- |
| App frame, Panel | Settings heading and four named Cards. Use the shell's labelled RadioGroup primitive for the three appearance choices. |
| Action | Choose folder, Back up now, Restore from file, confirm or cancel. Launch the platform's own folder and file pickers. |
| Metric | Persistent storage status and approximate local space used, each with a visible label. |
| Feedback | Busy, success, validation, permission and write failure messages within the affected Panel. |

## States (empty, loading, error, offline, running)

| State | Behaviour |
| --- | --- |
| Empty | Default appearance to Dark. Show “No folder chosen” and “No backup yet” when confirmed. Restore from file remains available independently of the chosen folder. |
| Loading | Resolve the saved theme promptly. Show placeholders for folder, last backup and storage until known. |
| Error | Explain the affected operation, such as lost folder permission, a full destination or an incompatible file. Preserve the last successful backup timestamp. Storage query failure reads “Unavailable”. |
| Offline | Appearance, local backup and restore work with files available on the device. If a provider needs a connection to fetch a file, retain the current data and show why the file could not be read. |
| Running | Theme and storage remain usable. Backup can capture a consistent snapshot. Require the running session to finish before applying a restore, with a link to Sanctuary. |

## Interactions

**Appearance.** Choose Dark, Light or System. Apply and persist the choice immediately. System follows changes to the device appearance while selected. Keep the selected label “System” and show the resolved theme, for example “Currently light”. Both themes use the existing colour groups and the same focus, type and layout tokens.

**Choose a folder.** Open the folder picker from a user action. A local folder inside iCloud Drive is a valid example if it is available to the OS. Show the selected folder name, and enough location context to distinguish it when available. Cancelling leaves the previous destination in place. Remember the choice where supported and recheck write access at backup time. If access was revoked, offer Choose folder again. Where the browser cannot grant folder access, explain that limitation and let Back up now export a file via the platform's save flow.

**Back up now.** With folder selection supported and no folder selected, Back up now opens the picker and continues after selection. Write a new dated backup without overwriting a previous good copy. Snapshot durable Euly records together, including activity identities and order, session intervals and their recorded kinds, Inbox contents and triage state, and preferences. A live session is captured through the snapshot instant. Store enough information to restore that snapshot as closed time without counting the gap until restore. Include the snapshot date and format version.

Show “Backing up…” during a write. Update Last backup only after a confirmed successful file write, using local date and time. If the platform only confirms handing a file to Downloads, report “Export requested” and keep the last verified write distinct. The app reports its local write result. Cloud upload progress belongs to the folder provider.

**Restore from file.** Pick a file, validate its format, supported version and record relationships, then show a read-only preview. Identify the file and backup date. Compare current and incoming counts of activities, recorded intervals and captures, plus total study and practice duration. Explain that restore replaces local Euly records and preferences, including changes made since the backup. A snapshot taken while timing restores recorded time through the snapshot instant; the timer opens idle.

Offer **Replace local data** and **Cancel**. Recheck for an active session and changes since preview in every open window. A changed snapshot of current data requires a fresh comparison. Apply the replacement as one operation. If validation, storage or replacement fails, preserve all current data and keep Restore from file available. On success, refresh all views and announce “Backup restored”. The destination folder and its access permission belong to this device. Restore must never import a permission grant or report the restore instant as a new backup.

**Storage and Google account.** Show Persistent storage as Granted, Not granted or Unavailable. Explain that this status describes browser-managed local data. Show the estimated space Euly uses for its origin, with an approximation label and units. Refresh when returning to Settings and after restore. The Google section contains only the placeholder sentence in the wireframe.

## Accessibility

Use platform pickers from keyboard-operable buttons. Return focus to the invoking action after picker cancellation. Label storage states in text. Focus the restore review heading after successful validation, keep Cancel easy to reach, and announce completion once. Choosing a file alone never confirms replacement.

## Open questions

The proposed restore policy closes a backed-up active session at the snapshot instant. This preserves credited work and prevents a backup restored weeks later from creating weeks of elapsed time.
