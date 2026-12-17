# Android and iOS preparation

Status: **prepared, not built, not submitted.** Nothing here creates a store account, signing key, charge or public listing.

## What is ready in the source

| Item | Where | Verified by |
|---|---|---|
| Web app manifest: name, standalone display, relative start URL and scope, portrait, theme colours | `public/app.webmanifest` | `tests/offline.cjs` |
| PNG icons 192 and 512, maskable 512 (logo inside the 80% safe zone), apple-touch-icon 180 | `public/icon-*.png`, `public/apple-touch-icon.png` | `tests/offline.cjs` loads each one and checks its size |
| iOS home-screen meta tags | `public/index.html`, `mobile/dist/index.html` | manual review |
| Service worker: network-first, versioned shell cache, never caches `/api` or video | `public/sw.js` | `tests/offline.cjs` |
| Touch targets, RTL/LTR, 360/390/768 widths, reduced motion | `public/style.css`, `public/app.js` | `tests/roles.cjs`, `mobile/ui.cjs` |

The icons are rendered from the existing `icon.svg`: a charcoal tile with a lime ring. The brand is unchanged.

## Recommended path

1. **Android first, as a Trusted Web Activity (TWA).** The Play Store package wraps the same web app, so there is one code base and updates need no store review.
   Needs: a private HTTPS staging host (see `docs/DEPLOYMENT_PLAN.md`), a Google Play developer account (one-time fee, owner approval), an upload key kept by the owner, and `/.well-known/assetlinks.json` with the key's SHA-256 fingerprint.
   Tooling: Bubblewrap CLI (`@bubblewrap/cli`) can generate the Android project from the manifest above.
2. **iOS second, with Capacitor.** Apple does not accept a plain web wrapper without native value. Plan for native push notifications and share-sheet support before submission.
   Needs: an Apple Developer Program membership (yearly fee, owner approval), a Mac build host or cloud Mac CI, App Store Connect, and a privacy nutrition label.
3. **Before either store:** real authentication over HTTPS, a production database (`prod/`), the policy pages (terms, privacy, refunds), the payment provider's mobile rules (digital goods vs physical goods: UNLOQ sells physical goods, so store in-app purchase rules should not apply, but this needs confirmation at review time), and data-safety forms.

## Blocked on the owner

- Choice of host and domain for staging and production, and the cost.
- Google Play and Apple developer accounts, which are paid and must be in the company's name.
- Signing keys, generated and held by the owner and never committed.
- Legal entity, merchant of record, and policy text.

No store build has been produced or tested on a real device. Android installability was checked in headless Chromium only: manifest, icons and service worker.
