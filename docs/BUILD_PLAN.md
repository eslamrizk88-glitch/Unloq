# UNLOQ engineering and launch plan

## Current contract

This is a private local sandbox with real per-account persistence and simulated commerce. The server binds to loopback. Use the setup in START_HERE_AR.md. The historical brief contains a wider commercial target. The six role experiences should remain runnable throughout the work below. Use API parity tests and migrations instead of throwing away existing code.

### API map

The browser calls same-origin POST /api with JSON, a matching Origin, X-Unloq set to local, and its HttpOnly session cookie. A body contains an action and action-specific fields. For mutations include as equal to the signed-in email as a stale-session guard. The session determines identity. Responses are role-filtered snapshots with an optional result or an error code. See tests/market.test.js for concrete requests. All currency fields except forecast inputs are integer USD cents.

| Role | Actions |
| --- | --- |
| Guest | state, login, signup, logout |
| Buyer | watch, request, delete, vote, reserve, undo, pay, deliver, case, apply |
| Merchant | bid, ship |
| Creator | link |
| Any signed-in role | visit |
| Administration | simulateInterest, approve, close, pause, release, summary |
| Risk | verify, pause, resolve |
| Finance | reconcile, settle, summary |

### Delivery discipline

For each milestone provide an executable increment, upgrade and rollback notes, acceptance tests, operator instructions in Arabic and a short gap list. Test with synthetic records and isolated namespaces. Keep every integration off by default. Publish only after explicit authorization. Separate the prototype audience, test keys, fixtures and databases from all production systems.

## M1 · Identity, audit and consumer controls

- Introduce a local mail outbox and single-use hashed tokens for verified email, recovery, expiry and invalidation. Disable new unverified reservations. Handle expired sessions without losing drafts. Require MFA and fresh reauthentication for privileged actions. Separate enrollment, recovery and deprovisioning from trial signups. Prohibit self-review and conflicted parties.
- Add seller evidence and authorization, expiry review, revision history, signing of stock guarantee and immutable pricing schedule. Capture version, timestamps, actual seller, fee disclosures, geographic limits, order consent and terms. Model held, expired, delayed, canceled, returned, blocked and rejected cases. Preserve history on every retry. Add time-bound stock offers, waitlist expiry and safe notifications. Do not increase the locked price if fewer users pay.
- Expand customer self-service for receipts, addresses in test mode, returns, notification preferences, support, privacy export/deletion requests and verified purchase reviews. Add accessible draft policy pages subject to expert review. Distinguish mock identity fields from signed provider attestations.
- Exit tests include duplicate identities, revoked sessions, staff MFA, late reservations, stock boundaries, clock skew, expired offers, changing terms and simultaneous edits. Verify no merchant can infer an individual ceiling from a private field or filter.

## M2 · Data, availability and deployment engineering

- Use TypeScript on the server and React for incremental UI components. Introduce a storage adapter and PostgreSQL migrations with foreign keys, least privilege roles, row policies, lock ordering and serializable retries. Keep SQLite support for local tests. Replace synthetic counts with individual fixture records on the production track. Use events, immutable versioned terms, per-unit stock holds, a durable scheduler, transactional notifications and idempotent workers. Do not copy test identities to production.
- Add request validation, per-user throttling, secure cookie handling behind HTTPS, CSRF controls for the final origin, privileged access auditing and redacted incident logging. Separate UI budgets and case records by role. Include retention policies, encryption, backups, restore drills, monitored jobs, pagination and reconciliation alerts.
- Exit tests include concurrent purchases for a final unit from multiple processes, repeated event processing, database restart during close, no cross-account leakage, CI restore to an isolated database, and role-specific mobile flows. Document deployment and recovery without publishing.

## M3 · Provider sandbox and fulfillment

- Implement explicit interfaces for KYB, checkout, signed provider events, tax, carrier, transactional messaging and refund status. Start with contract tests against deterministic fakes. Select the real adapters only after merchant-of-record and payment responsibilities, geography, test credentials and settlement terms are established. Keep mode names visible and reject missing or unsupported configuration.
- Never collect card data. Use provider-hosted seller onboarding and payment, verify signatures against raw event bytes, store unique event keys and validate account, currency, amount and order. Verify the event on the server before posting. Resolve out-of-order events, duplicate attempts, incorrect totals, reversals and late failures without double benefit.
- Add double-entry account postings for separate shipping, taxes, payment costs, platform fees, seller liability, reversals, chargebacks and payouts. Reconcile provider activity and bank settlement imports to internal records. Use separate operator approval for payment configuration and releases. Model debts and recovery after post-payout reversals. Track disputes, delay consent and cancellation deadlines.
- Exit tests include the full 70-order example in the historical brief, zero and partial returns, reversal after settlement, ignored browser redirects, wrong merchant reference, duplicate disputes, delayed fulfillment and a declined purchase. No live money moves.

## M4 · Trust, operations and demand

- Complete seller disclosure and monitoring workflows with dates, rolling periods, exception evidence and independent tax thresholds. Support versioned rules with source, effective date, owner and reviewer. Treat the thresholds in the historical brief as test cases pending current professional review. Do not auto-enable a state. Separate eligibility review from sanctions, fraud signals, safety recalls and customer complaints.
- Add verified product assets, search, share previews, authenticated support, consent-based alerts, moderated creator content and aggregated analytics. Keep all creator compensation off unless a separately approved program has rules and budget. Do not invent comparison pricing. Add cohort suppression to all seller-facing exports. Keep the assistant analytical only.
- Test internal data export, account deletion workflow, limited evidence access, unapproved merchant, product pause, complaint escalation, manipulated referral traffic and an unauthorized catalog edit. Run accessibility checks and cross-browser QA. Remove seeded demos from release builds.

## M5 · Mobile and approval gates

- Finish installable web app support, offline read-only shell and safe cache invalidation. Do not cache private responses or retry financial writes blindly. Prepare native Android and iOS packages with tests for deep links, sessions, consent and checkout behavior. Store signing and submissions need separate accounts and permission.
- Before a commercial release obtain actual inventory, merchant contracts, valid business and jurisdiction decisions, current legal, tax and Sharia reviews as appropriate, payment approval, domain control, security review, load results, incident contacts and verified disaster recovery. Keep proof of approval outside source control.
- Prepare a private staging release with an explicit rollback plan. Give the owner the final readiness matrix. Do not send notifications, publish externally, sign agreements, buy services or switch on live credentials without authorization.
