# Inventory feature preview

Both repositories use `feature/inventory-management`. The backend adds Express routes at `/api/inventory` and `/api/inventory/commands`. The frontend offers Local demo (no backend), Shared preview (same session code on multiple devices), and optional Live inventory (future opt-in).

## Vercel testing

The backend feature preview is protected by Vercel Authentication. The frontend server-only proxy forwards inventory requests to the verified backend branch URL, not the existing production API. Existing Business Manager endpoints remain unchanged; do not edit real event data during inventory preview testing.

To enable shared preview:
1. On the backend Vercel project, generate an Automation Bypass Secret under Deployment Protection if supported by your plan. Do not disable protection globally.
2. Add the secret to the frontend project's **Preview** environment as `INVENTORY_VERCEL_BYPASS_SECRET` (not a VITE_ variable). Optionally set `INVENTORY_BACKEND_URL` to the backend feature preview origin.
3. Redeploy the frontend branch. Open Inventory, select Connect shared preview, and use the same generated session code on both devices. This uses sample events and isolated MongoDB inventory records. Do not enter actual equipment or customer details in the sample preview.

Local development: run backend with MongoDB and `INVENTORY_PREVIEW_ENABLED=true`; Vite proxies requests to port 4000. Backend may optionally require `INVENTORY_PREVIEW_TOKEN`.

## Production rollout (not enabled)

Live API requires explicit `INVENTORY_LIVE_ENABLED=true` and server-only `INVENTORY_API_TOKEN` (at least 24 characters). It is blocked on Vercel previews and uses a separate live inventory collection. `VITE_INVENTORY_LIVE_UI=true` reveals the live connection option; the privileged token is entered at runtime, not bundled. The API reads current event IDs, names, dates and cancellation status; cancellations release allocations and past movements remain returnable. This is an MVP access gate, not per-crew authentication. Replace it with server-verified user identity/roles before operational deployment. Never use a shared token as a substitute for role-based permissions.

Atomic MongoDB compare-and-swap state updates prevent concurrently oversubscribing stock. Duplicate request IDs are replay-safe; the server also detects rapid equivalent movements. Offline/uncertain delivery is queued as one pending preview command with an explicit retry preserving its ID. Local demo is separate and cannot be uploaded as real inventory.

The state aggregate is deliberately capped at 1,000 catalogue items, 5,000 movements and 8,000 command IDs; migrate to a normalized multi-collection ledger with transactional stock counters before scaling. Condition transitions currently apply to an entire catalogue entry: track repair-sensitive equipment individually. Package presets, kit component counts, direct event transfers, supervisor-approved reversal, individual crew accounts/permissions, and full offline queueing are future steps. Existing events are not mutated by inventory code.

## Automated tests

Use Node.js 24 and install the test browser once:

```sh
npm ci
npx playwright install --with-deps chromium
npm run test:unit
npm run test:e2e
npx playwright show-report
```

Run `npm run test:e2e:ui` for interactive debugging. The suite starts a separate local Vite server with test-only credentials, exercises desktop and iPhone-sized Chromium sessions, and isolates local demo data. The shared preview retry scenario uses a mocked API; camera decoding uses a generated QR video stream. Tests do not access production event data, a real MongoDB instance, or a physical phone camera.
