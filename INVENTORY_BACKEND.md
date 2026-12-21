# Inventory feature preview

Inventory code is merged into `main` in both repositories. The backend adds Express routes at `/api/inventory` and `/api/inventory/commands`. The frontend offers Local demo (no backend), Shared preview (same session code on multiple devices), and optional Live inventory (future opt-in).

## Vercel testing

The backend feature preview is protected by Vercel Authentication. The frontend server-only proxy forwards inventory requests to the verified backend branch URL, not the existing production API. Existing Business Manager endpoints remain unchanged; do not edit real event data during inventory preview testing.

To enable shared preview:
1. On the backend Vercel project, generate an Automation Bypass Secret under Deployment Protection if supported by your plan. Do not disable protection globally.
2. Add the secret to the frontend project's **Preview** environment as `INVENTORY_VERCEL_BYPASS_SECRET` (not a VITE_ variable). Optionally set `INVENTORY_BACKEND_URL` to the backend feature preview origin.
3. Redeploy the frontend branch. Open Inventory, select Connect shared preview, and use the same generated session code on both devices. This uses sample events and isolated MongoDB inventory records. Do not enter actual equipment or customer details in the sample preview.

Local development: run backend with MongoDB and `INVENTORY_PREVIEW_ENABLED=true`; Vite proxies requests to port 4000. Backend may optionally require `INVENTORY_PREVIEW_TOKEN`.

## Production activation

Set the following Vercel environment variables on **Production only**, then redeploy both projects:

- Backend project `legato-business-tools-backend`: `INVENTORY_LIVE_ENABLED=true` and `INVENTORY_API_TOKEN` set to a unique, randomly generated secret of at least 24 characters. Keep it server-only. Do not modify the existing MongoDB URI or event collection settings.
- Frontend: the canonical production hostname `legato-invoice-maker.vercel.app` automatically uses live-only mode. For another production hostname, set the non-secret `VITE_INVENTORY_LIVE_UI=true` flag on the frontend project. In live-only mode the UI starts disconnected with no sample records, prompts for the inventory access key, and never falls back to local demo data. The proxy defaults to the production backend for live requests; optional `INVENTORY_LIVE_BACKEND_URL` overrides it.

Live inventory is blocked on Vercel previews and uses a separate initially empty `inventory_live_v1` collection. The token must be entered at runtime on each new page session; never use a VITE_ prefix for the token. The API reads existing event IDs, names, dates and cancellation status without modifying the event collection. Cancelled events release allocations and past movements remain returnable. This is a limited trusted-crew MVP access gate, not verified individual crew identity. Restrict the shared key to trusted staff, rotate it as needed, and implement server-verified user identity/roles before wider deployment.

Verify with a valid key: connect on two devices, register a real asset once, refresh the second device, verify the same ID and QR, then reserve and record movements against an actual event only when authorized. Do not upload local demo data. Before using live data, take your usual MongoDB backup and verify read/write access; the new tests use only mocks.

Atomic MongoDB compare-and-swap state updates prevent concurrently oversubscribing stock. Duplicate request IDs are replay-safe; the server also detects rapid equivalent movements. Offline/uncertain delivery is queued as one pending command with an explicit retry preserving its ID. Local demo is separate and cannot be uploaded as real inventory.

The state aggregate is deliberately capped at 1,000 catalogue items, 5,000 movements and 8,000 command IDs; migrate to a normalized multi-collection ledger with transactional stock counters before scaling. Condition transitions currently apply to an entire catalogue entry: track repair-sensitive equipment individually. Package presets, kit component counts, direct event transfers, supervisor-approved reversal, individual crew accounts/permissions, and full offline queueing are future steps. Existing events are not mutated by inventory code.

## Automated tests

Use Node.js 24 and install the test browser once:

```sh
npm ci
npx playwright install --with-deps chromium
npm run test:unit
npm run test:e2e
npm run test:e2e:live
npx playwright show-report
```

Run `npm run test:e2e:ui` for interactive debugging. The suite starts a separate local Vite server with test-only credentials, exercises desktop and iPhone-sized Chromium sessions, and isolates local demo data. The shared preview retry scenario uses a mocked API; camera decoding uses a generated QR video stream. Tests do not access production event data, a real MongoDB instance, or a physical phone camera.
