# Euly

Euly is a personal operating system for learning, skill development and exploration. It is local-first: data lives on the device, encrypted where sensitive, and nothing here is a hosted service.

**Status:** Phase 1 (week 1): foundation, Sanctuary and Cockpit. App: https://sirmadao.github.io/Euly/

## Documents

- [Architecture proposal](https://claude.ai/artifact/LCuYZ8ZnfCppsZA1TnweFT)
- [Architecture amendment 1](https://claude.ai/artifact/GzmVRtw1CGZxPkDeMb97uR): supersedes the proposal where they differ
- [docs/](docs/): decisions, reviews and runbooks

## Layout

| Folder | Owner | Contents |
|---|---|---|
| `spikes/` | Claude | Throwaway validation pages |
| `app/` | Claude | The Euly PWA |
| `shared/` | Claude | Schema, migrations and engines (pure TypeScript, tested) |
| `design/` | ChatGPT | `tokens.json` and `screens/*.md` |
| `docs/adr/` | Claude | Architecture decision records |
| `docs/reviews/` | ChatGPT | Design, security and algorithm reviews |

One issue is one branch and one pull request. Dan merges.

## Rules for this public repository

- Never commit personal data, exports, backups, keys or tokens. CI runs gitleaks on every push.
- Google OAuth client ids are public identifiers and may be committed. Client secrets may not.

## Development

```
pnpm install
pnpm dev           # app at http://localhost:5173/Euly/
pnpm test          # engine tests
pnpm dev:storage   # storage test page at http://localhost:5173/Euly/spikes/storage/
pnpm typecheck
pnpm build
```
