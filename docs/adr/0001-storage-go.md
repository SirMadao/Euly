# ADR 0001: SQLite WASM on OPFS for the Windows PC

Date: 10 December 2026. Status: accepted.

## Decision

Euly stores its data in SQLite WASM using the opfs-sahpool VFS, in a dedicated worker run by the window holding the `euly-db` Web Lock. Other windows forward requests over a BroadcastChannel. The IndexedDB VFS fallback is not needed on the PC.

## Evidence

Storage spike (amendment 1, V1, V2, V6) on Dan's PC, Edge 158, installed PWA:

- Persistent storage granted; quota about 10 GB.
- 10,000 rows written in 191 ms and verified after reopening the app.
- Migration v1 to v2 kept count and checksum.
- Export, wipe and restore gave identical count and checksum.
- A damaged copy was refused; the live database stayed intact.
- Argon2id (64 MiB, 3 passes) about 115 ms; 1,000 x 1 KB XChaCha20 encryptions about 60 ms.

Headless Chrome also confirmed leader takeover when the leader window closes mid-write, with no lost or duplicated writes.

Still to observe on the PC: offline, after sleep, after restart and after 3 days. Any failure reopens this decision.

## Consequences

- The iPhone needs its own validation run before it relies on this.
- Database writes from the UI go through `app/src/db/client.ts`; nothing else opens the file.
