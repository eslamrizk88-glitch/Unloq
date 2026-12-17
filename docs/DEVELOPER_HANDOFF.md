# UNLOQ: developer handoff for launch

> **للمالك:** ابعت الملف ده للمطوّر مع ملف الكود (UNLOQ-source-clean.zip) وملف التاريخ (UNLOQ-history.bundle). أي مفاتيح أو كلمات سر تدخلها بنفسك في لوحة التحكم بتاعة الخدمة أو في مدير الأسرار. متبعتهاش في شات أو إيميل.

Last updated 17 Dec 2026. The engineering baseline is complete and tested. Nothing is live: no hosting, no real payments, no real email, no store apps.

## 1. What you receive

| Item | What it is |
|---|---|
| `UNLOQ-source-clean.zip` | Clean source (git archive of `main`) |
| `UNLOQ-history.bundle` | Full git history: `git clone UNLOQ-history.bundle unloq` |
| Private preview link (owner's account) | `web/dist`: the real `src/` modules running in the browser with a demo-accounts panel. For review only |
| `docs/PROGRESS.md` | Completion matrix: implemented / tested / simulated / blocked |
| `docs/DEPLOYMENT_PLAN.md`, `docs/NATIVE_APPS.md` | Staging plan, Android TWA and iOS Capacitor path |
| `CLAUDE.md` | Product invariants. Treat them as acceptance criteria |

## 2. Architecture today

- **App:** vanilla JS single-page app (`public/`), bilingual Arabic RTL / English LTR, mobile-first, installable (manifest, icons, service worker that never caches `/api`).
- **API:** one `POST /api` endpoint. `server.js` handles HTTP, origin and host checks. `src/api.js` handles session, rate limits, staff step-up and role-filtered snapshots. Business logic lives in `src/market.js`, `src/identity.js`, `src/operations.js` and `src/rules.js` (money).
- **Local storage:** SQLite (`node:sqlite`, WAL), Node 24.
- **Production track:** `prod/` (TypeScript + PostgreSQL 16) with migrations and rollback, least-privilege roles, row security, serializable retries and idempotent events. Tested on a real cluster. **The HTTP server is not yet wired to it.**
- **Providers:** `src/providers.js` defines interfaces and deterministic fakes (KYB, checkout, signed webhooks over raw bytes, tax placeholder, carrier, messaging disabled). There are no real adapters.
- **Money:** integer cents. `allocation(total, refund, fee)` in `src/rules.js` is the single source of truth. Postings are append-only.

## 3. Business rules you must keep (tests enforce them)

- Reservations are free and revocable. Saves, follows and votes never count. Nothing is bought automatically.
- Each tier counts caps independently. The lowest qualifying tier is frozen at close and never repriced. One order per buyer per campaign.
- Platform participation fee: **$0.99 once per completed order**. No commission is charged to customers. **UNLOQ Plus** members pay a $0 fee; the fee is frozen on the order (`orders.fee` is 99 or 0).
- Seller commission: 5% of the item price (excluding the fee), integer half-up. Shown only to sellers and staff. The full refund reverses the fee and commission.
- Plus never changes prices, tier counts, stock or eligibility. Merchants never see membership.
- Merchants never see other buyers' identities or caps. All access decisions are made on the server. Audit and postings are append-only. Seller debt after a reversal stays visible.
- No lotteries, chain referrals or creator rewards. Terms v1.0 apply (`public/app.js` TERMS).

## 4. Run and test

```
node -v            # 24.x
npm run check && npm test && npm run smoke && npm run mobile:test
npm run ui && npm run mobile:ui && npm run web       # Playwright + Chromium
cd prod && npm install && npm run typecheck && npm test   # PostgreSQL 16 binaries
npm start          # http://127.0.0.1:4174, test logins in data/local-accounts.txt
```

Last run: 41/41 unit and HTTP tests, smoke, mobile engine, three browser suites, the web preview test and 8/8 PostgreSQL tests. All passed.

## 5. Owner decisions needed before launch (blockers)

1. Legal entity, launch country or countries, and governing law.
2. Merchant of record, which decides the payment architecture. Then the payment provider: for example Stripe Connect, or a local provider for Egypt or the Gulf.
3. Plus price and billing: the placeholder is $1.99 per 30 days. Web billing, plus Apple and Google in-app purchase rules if Plus is sold inside the store apps.
4. Hosting, domain and budget for staging and production.
5. Lawyer review of the Terms and the Privacy Policy, plus a refund policy and seller agreement.
6. Email provider and sender domain.

## 6. Engineering work to launch (suggested order)

**Phase A: production backend**
- Wire `src/api.js` to the `prod/` PostgreSQL store. Port the M1–M4 tables, **`orders.fee` and `subscriptions`**, which are not yet in `prod/migrations`. Run the same test cases against PostgreSQL.
- Durable scheduler for close and expiry (today it is `tick()` on request or interval).
- Real email: verification, recovery and notifications through the provider. Keep the outbox pattern and idempotency.
- Shared rate limiting (Redis or the database) instead of the in-memory maps. Production config must refuse demo or fake modes (already enforced for providers).

**Phase B: payments**
- Implement the checkout and webhook adapters behind `src/providers.js`, test mode first. Verify signatures over raw bytes. Send amount, currency or account mismatches to the review queue (already modelled).
- Refunds and chargebacks through the provider, mapped to `allocation()`.
- Plus billing: provider subscriptions, with webhooks that set `subscriptions.until`. Never trust the client.
- Reconciliation import from provider reports.

**Phase C: hardening and launch**
- HTTPS hosting, secrets manager, backups with tested restore, monitoring and alerting, error tracking without personal data.
- **Remove test aids from production builds:** the demo-accounts panel and the `web/` preview, the mobile role picker, local mailbox views and seeded accounts.
- Policy pages (privacy, cookies where required), accessibility audit, cross-browser and real-device QA (iOS Safari, Samsung Internet), load testing and an external penetration test.
- Android: Trusted Web Activity (Bubblewrap) plus `assetlinks.json`. iOS: Capacitor with native value. See `docs/NATIVE_APPS.md`.

## 7. Known gaps (honest list)

- The server runs on SQLite. PostgreSQL is the storage layer only, and Plus and the fee column are not yet ported.
- No real providers, email, tax engine or carrier.
- No seller evidence uploads or returns-address self-service.
- No moderation or search.
- Tested in Chromium only, with no real devices.
- The Terms text is a product draft and not legal advice.

## 8. Access and security

- Work in a **private** Git repository. Never commit `.env`, `data/`, keys or the `local-accounts.txt` file.
- The owner creates every provider account and grants the developer **role-based access** (test mode first). Keys go into the secret manager or CI secrets, never into chat, email or code.
- No public release, real charges or outbound messages without the owner's written approval.
