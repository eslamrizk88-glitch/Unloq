# Private test deployment plan · not activated

Status: **plan only**. No hosting, domain, paid service, provider account, outbound messaging or public access has been created. Each step below needs the owner's explicit approval first.

## Target

An owner-only staging copy of the authenticated backend for phone testing.

| Concern | Plan |
| --- | --- |
| Access | Single owner account plus fixture staff accounts. Put the whole site behind an identity-aware proxy or VPN that admits only the owner's identity. No public sign-up. `noindex` header. |
| Runtime | Node 24 LTS container, the `prod/` track's PostgreSQL adapter, the same API contract as the local sandbox. `UNLOQ_PROVIDERS=off` (or `fake` in staging only). |
| Database | Managed PostgreSQL 16 with automated daily backups, point-in-time recovery, encryption at rest, private network only. Migrations via `node prod/src/migrate.ts up` as the owner role; the app connects as a login role in `unloq_app`. |
| Credentials | Stored in the host's secret manager, never in Git, chat, images or archives. Separate secrets per environment. Rotate on every staff change. |
| Transport | HTTPS only, HSTS, `Secure; HttpOnly; SameSite=Strict` cookies, CSRF origin check bound to the final origin. |
| Logging | Request id, route, status and latency only. No bodies, emails, caps, tokens or secrets. 30-day retention. |
| Monitoring | Uptime check, error rate, failed jobs, reconciliation exceptions, backup age. Alerts to the owner only. |

## Steps (each gated)

1. Owner chooses a host and region and approves cost. **Blocked: needs owner decision and billing approval.**
2. Create the isolated database; run migrations; create the app login role with a generated secret in the secret manager.
3. Deploy the container with the access proxy enabled before any route is reachable.
4. Restore drill: restore the latest backup into a separate database and run `prod` tests against it.
5. Owner signs in from the phone; run the role checklist in docs/SCENARIOS_AR.md.

## Rollback

Disable the proxy route (site unreachable), stop the container, keep the database snapshot. Migration rollback (`down`) only on a restored copy, never on the primary.

## Explicitly out of scope until separately approved

Live payments, seller onboarding with a real provider, real email/SMS, public domain, app-store submission, contacting suppliers, any legal, tax or Sharia conclusions.
