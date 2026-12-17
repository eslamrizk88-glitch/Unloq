# UNLOQ 3 · local multi-user sandbox

Start with START_HERE_AR.md for the guided Arabic walkthrough. This independent project reuses the original UNLOQ product renders, reels, bilingual layouts and tier scenarios. It does not depend on a hosted preview. The repository is the editable app.

## Quick start

Use Node 24.14+ in the Node 24 family, tested on 24.24.0. No package installation is needed for normal use. From the folder containing package.json run the following.

```sh
npm run check
npm test
npm run smoke
npm start
```

Open http://127.0.0.1:4174 on the same machine. The first start writes eight local accounts to data/local-accounts.txt with random passwords. Staff lines (admin, finance, risk) carry a fourth column: a TOTP secret for an authenticator app. Staff actions ask for the password and a current 6-digit code, valid for 15 minutes. New signups must confirm their email from the local mailbox in Account before reserving; nothing is ever sent. Recovery codes are written to data/outbox.log on the machine running the server. Use test identities only. Keep that file private. CLI options include `node server.js --port 5180`. Environment variables are read from the current shell. No automatic .env loading. The runtime refuses production mode. The optional AI integration is off unless UNLOQ_LOCAL_MODEL names a preinstalled local model on 127.0.0.1 port 11434.

## Structure

- server.js serves a loopback HTTP app, cookies, input boundaries and the JSON action endpoint.
- src/store.js opens SQLite, sets up local identities and creates the fixture market. src/schema.sql defines schema v1.
- src/market.js handles role policies, workflow transitions, projections, journal posting, notes, audit and simulated settlement.
- src/rules.js is the independent server price and fee engine. Cents are integers. The browser receives an authoritative quote, never a list of private customer ceilings.
- public/ contains the application shell, browser logic, locally hosted licensed fonts and product media. art/ contains the original Blender and clip generation scripts for optional rebuilding. No rendering step is required.
- scripts/ contains checks, independent HTTP smoke testing and a SQLite backup command. tests/ contains executable business, HTTP, privacy, rendering and optional browser tests.
- docs/ORIGINAL_BRIEF.md preserves the supplied product brief as historical scope. docs/BUILD_PLAN.md tracks outstanding work. CLAUDE.md contains coding conventions. No cloud project identity or credentials are bundled.

## Local verification and recovery

Run `npm run backup` after initialization. This produces a timestamped SQLite backup, clears copied sessions and checks integrity and foreign keys. Preserve the original credential file separately. To restore, extract the source into an empty directory, create data/ there and copy a verified backup there as market.sqlite before first startup. Keep the corresponding password list in a safe place. Do not replace an active database or copy live WAL files by hand. Test access from the new instance on an unused port.

The core checks use temporary databases. The optional tests/ui.cjs harness requires separately installed Playwright and its Chromium. Use `node tests/ui.cjs` in a development environment with that dependency available. Set CHROMIUM_PATH only to an installed Chromium executable. This optional harness is separate from npm test.

## Important boundaries

Single-process local development only. The seeded numbers are synthetic baseline counts. Individual reservations after startup are persisted, cancellable and subject to one active record per buyer and deal. Every simulated order requires a separate confirmation with the locked total. No credit card, bank, identity, real supplier, customer data, live order or legal approval is represented by these examples. The new app and the original hosted demo have separate storage. Run the tests and review the implementation plan before extending this to any shared environment.

## Milestone work (December 2026)

- M1 identity and consumer controls: `src/identity.js`, `src/security.js`, schema version 2 with automatic upgrade from version 1 (existing accounts stay usable and count as verified). Rollback: restore a pre-upgrade backup made with `npm run backup`.
- M2 production track: `prod/` (TypeScript, PostgreSQL migrations with rollback, roles, row security). `cd prod && npm install && npm run typecheck && npm test` starts a disposable PostgreSQL 16 cluster. Nothing is deployed.
- M3 provider sandbox: `src/providers.js` (fakes only, off by default; `UNLOQ_PROVIDERS=fake` for tests) and `src/ledger.js` (double-entry, the brief's 70-order example as a test).
- M4 compliance tooling: `src/compliance.js`. M5 offline shell: `public/sw.js`.
- Browser suites: `npm run ui` (needs Playwright + Chromium) and `npm run mobile:ui`.
- See docs/PROGRESS.md for evidence and gaps, docs/DEPLOYMENT_PLAN.md for the private staging plan.
