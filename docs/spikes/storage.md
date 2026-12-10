# Spike: storage on the Windows PC (V1, V2, V6)

Page: https://sirmadao.github.io/Euly/spikes/storage/

Validates SQLite WASM on OPFS (opfs-sahpool) in an installed Edge PWA before any feature depends on it. See amendment 1, section 5.

| Test | Pass criteria |
|---|---|
| Write 10,000 rows, then verify after app close, Edge close, sleep, restart, offline, 3+ days | Count and checksum unchanged, integrity ok |
| Migration v1 to v2 | Count and checksum unchanged; backup taken first |
| Export, wipe, restore | Restored count and checksum match the backup |
| Corruption | Damaged copy refused; live database still ok |
| Three windows, leader closed mid-burst | No lost or duplicated writes; slowest write under 2.5 s |
| Encryption | Argon2id 64 MiB/3 passes under 1 s; 1,000 x 1 KB encrypt under 1 s |

Headless Chrome run on 10 December 2026: all of the above passed except the 3-day, sleep, restart and offline checks, which need the real PC, and export/restore, which needs a file picker.

Not covered here: SQLite3 Multiple Ciphers (full-database encryption), which is a follow-up.
