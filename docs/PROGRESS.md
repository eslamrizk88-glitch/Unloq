# Handoff status · UNLOQ 3 local

| Area | Implemented here | Pending commercial integration |
| --- | --- | --- |
| Buyer | Local accounts, separate sessions, saves, requests, votes, caps, waitlist, withdrawals, held offers, receipts, shipment state and case history | Verified identity and addresses, full self-service and consumer policies |
| Merchant | Private tier offers, anonymized request groups of at least ten, own orders and manual tracking | Real supply authorization, stock systems, seller contracts and carrier |
| Creator | Local attribution links, signed-in opens and retained order value | Moderation and any separately approved compensation program |
| Admin | Approval with reason, group close, safety pause, settlement approval, journal, audit and calculator | Production controls, staff MFA, UI pagination, durable background workers |
| Finance | Integer-cent balanced allocations, CSV, manual reconciliation, maker and checker, reversal and seller debt | Actual provider events, bank imports, tax, processing fees, collection of balances |
| Risk | Mock merchant decision, complaint and return resolution, mismatch history, volume summary and pause | Actual KYB, sanctions screening, regulatory thresholds, evidence retention and operational controls |
| Analytics | Numeric summary and model adapter restricted to an optional local endpoint | Actual local model installation and model evaluation |
| Delivery | Bilingual web app on loopback, local media, SQLite, private credentials generated on first run | Hosted multi-device environment, PostgreSQL and native store apps |

## Evidence

Node 24.24.0 on Linux. The core suite exercises server routes through real loopback HTTP and temporary SQLite databases, projection templates in both languages, a local model stub, independent tier eligibility, waitlists, expiry, duplicated payment attempts, permissions, referral attribution, private bids, shipping, settlement and reversal. It includes parent and nested tests. The independent smoke check fetches the catalog, JS, CSS, WebP and MP4 files. A backup integrity check was performed.

A browser check inspected the guest home and Arabic reservation details, then English navigation through the managed preview. Its reverse proxy needed a second loopback port in the QA copy only. The packaged server only accepts its actual port. The optional full Playwright run could not start because the local Chromium launcher had no installed browser binary. That suite is included for the next environment. The template suite is not a replacement for that browser test. Windows, macOS, physical phones, Claude Code execution, external providers, live payments, true identity verification, legal review, load and production security have not been tested.

## Next work

Run the kickoff text. Reconfirm baseline, automate all browser flows, then implement M1 in docs/BUILD_PLAN.md. Document evidence as each acceptance criterion passes.
