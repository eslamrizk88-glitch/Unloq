# Handoff status · UNLOQ 3.2 local (17 Dec 2026)

Work done in a phone-only cloud session (Linux container, Node 24.24.0, Chromium via Playwright, PostgreSQL 16). Everything below is **simulation or local test evidence**. Nothing is live, deployed, charged or sent.

## Completion matrix

| Item | State | Evidence |
| --- | --- | --- |
| Baseline check, unit/HTTP tests, smoke, mobile engine | ✅ passed before any change | baseline commit, 17/17 tests |
| Six roles · Arabic RTL + English LTR · 360/390/768 touch | ✅ tested | `tests/roles.cjs` (guest + 6 roles × 2 languages × 3 widths, overflow, direction, broken text, touch-target size, accessibility gate) |
| Full flow: reserve → close → pay → ship → deliver → reconcile → settle → release → return → refund → seller debt | ✅ tested by taps | `tests/roles.cjs`, `tests/ui.cjs`, `mobile/ui.cjs` |
| Private mobile walkthrough (`mobile/dist`) | ✅ tested | `mobile/test.cjs` (engine) + `mobile/ui.cjs` (browser, 6 roles × AR/EN × 3 widths, reset) |
| **Defects fixed** | ✅ | negative seller balance shown as `$-114.00` → "Seller owes $114.00"; English specs scrambled inside Arabic lines (bidi isolation); every button threw when the app had no data (offline/start-up failure) |
| M1 email verification, local outbox, hashed single-use expiring tokens | ✅ implemented + tested | `src/identity.js`, `tests/identity.test.js` |
| M1 recovery (no account discovery, revokes all sessions) | ✅ | same |
| M1 staff TOTP enrollment + password+code step-up (15 min), replay and skew handling | ✅ | RFC 6238 vector test; browser step-up with auto-retry |
| M1 unverified buyers cannot reserve, pay, request or apply | ✅ | HTTP + browser tests |
| M1 expired session keeps the draft | ✅ request and reservation forms | browser test |
| M1 immutable offer evidence (version, hash, disclosures, approver, reason) and buyer consent to exact terms hash | ✅ | append-only trigger, `TERMS` rejection test |
| M1 notice preferences, data export, risk-reviewed erasure (no self-review, open orders block, ledger kept) | ✅ | `tests/identity.test.js` |
| M1 schema upgrade v1 → v2 | ✅ | upgrade test |
| M1 seller evidence upload, stock guarantee signing, returns/addresses self-service, policy pages | ⏳ not done | needs owner decisions and expert-reviewed policy text |
| M2 TypeScript + PostgreSQL track: migrations with rollback, least-privilege roles, row security, serializable retries, lock ordering, idempotent events | ✅ | `prod/`, typecheck clean, 7 tests on a real disposable cluster |
| M2 exit: last unit bought concurrently by 8 OS processes → exactly 1 order | ✅ | `prod/test/store.test.ts` |
| M2 exit: database crash during close → atomic; backup restored to isolated DB with equal ledger | ✅ | same |
| M2 per-account write throttle | ✅ | HTTP test |
| M2 React UI, HTTP server on PostgreSQL, durable scheduler worker | ⏳ not done | the local server still runs on SQLite; `prod/` is the storage layer only |
| M3 provider interfaces + deterministic fakes (KYB, hosted checkout, tax placeholder, carrier, messaging disabled) | ✅ | `src/providers.js` |
| M3 signed events over raw bytes, stale/tampered rejection, duplicates, out-of-order refunds, wrong amount/account/order/currency → review queue, refund+chargeback double reimbursement blocked | ✅ | `tests/providers.test.js` |
| M3 double-entry ledger; brief's 70-order example ($8,469.30 / $69.30 / $420 / $489.30 / $7,980 → $482.31 after one refund); tax/shipping separate; seller-borne processing; debt after payout | ✅ | same |
| M3 real provider adapters, bank imports | ⛔ blocked | needs merchant-of-record decision, provider accounts, test credentials |
| M4 versioned rules with independent reviewer and explicit activation (no auto-enable); cohort suppression for seller exports | ✅ | `src/compliance.js`, `tests/compliance.test.js` |
| M4 fraud signals for risk (reservation velocity, referral concentration, refund rate, repeated reconciliation mismatch, many open cases): review only, nothing blocked automatically | ✅ | `src/operations.js`, `tests/operations.test.js`, role view in `tests/roles.cjs` |
| M4 admin business analytics (ledger totals, funnel, conversion, per-deal) | ✅ | same |
| Merchant inventory (own deals only, sold/remaining/reserved, waitlist suppressed `<10`, no buyer data) | ✅ | same |
| Shipment tracking status for buyer and seller (manual when providers off; fake test carrier) | ✅ | `tests/providers.test.js`, `tests/market.test.js` |
| M4 moderation, search, cross-browser QA | ⏳ not done | Chromium only |
| M5 offline read-only shell, no API caching, safe cache invalidation | ✅ | `public/sw.js`, `tests/offline.cjs` |
| M5 installability: manifest, PNG + maskable icons, apple-touch-icon, iOS meta | ✅ | `tests/offline.cjs`, `docs/NATIVE_APPS.md` |
| M5 native Android/iOS packages, store submission | ⛔ blocked | needs developer accounts and signing keys (owner) |
| Private full-site preview on the phone: the real `src/` server modules (via `src/api.js`) on SQLite compiled to JavaScript inside the page; demo-accounts panel as a test aid | ✅ tested | `web/`, `web/test.cjs` (strict CSP, no outbound requests, 6 roles × AR/EN, reserve → close with step-up → pay) |
| Seller commission shown only to sellers and staff; buyers see the price they pay incl. the one-time 99¢ fee | ✅ | `tests/roles.cjs`, `web/test.cjs` |
| UNLOQ Plus (optional membership, simulated billing): fee waived on completed orders, frozen per order; cancel keeps benefits to period end; merchants never see membership | ✅ tested | `tests/plus.test.js`, `web/test.cjs` |
| Terms and conditions v1.0 page, 'terms apply' notices, participation-fee wording | ✅ tested | `tests/roles.cjs`, `web/test.cjs` |
| Developer launch handoff | 📝 | `docs/DEVELOPER_HANDOFF.md` |
| Private staging deployment | 📝 plan only | `docs/DEPLOYMENT_PLAN.md` |

## How to rerun

```
npm run check && npm test && npm run smoke && npm run mobile:test   # no dependencies
npm run ui && npm run mobile:ui && npm run web                      # needs Playwright + Chromium
cd prod && npm install && npm run typecheck && npm test             # needs PostgreSQL 16 binaries
```

## Not tested

Real phones, iOS Safari, Firefox, Windows/macOS, load, penetration testing, real providers, real email, legal/tax/Sharia review. The mobile walkthrough is a simulation with a role picker; it is not a security boundary and must not ship in an authenticated build.

## Preview limits (web/)

The phone preview is a private test build, not production. Data stays in that browser only (localStorage, cleared by "Reset all data"). Password hashing uses a lower scrypt cost there so phones stay fast, and the session is held in page storage rather than an HttpOnly cookie. The demo-accounts panel shows test passwords and live staff codes; it must never ship in an authenticated build.
