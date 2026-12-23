# Legato authentication rollout

The companion backend feature/invite-authentication branch is required.
See its AUTH_SETUP.md for Gmail SMTP, first admin, database isolation and cutover steps.
Do not deploy either auth branch to production independently.

The frontend uses same-origin API requests and server-side Vercel proxy forwarding.
On a Vercel Preview, configure LEGATO_BACKEND_URL to the isolated preview backend and
LEGATO_VERCEL_BYPASS_SECRET if deployment authorization is necessary. Never use production
MongoDB in an auth preview. Live inventory is intentionally unavailable in Vercel previews.
The local development server proxies /api and /inventory-api to port 4000; configure
AUTH_APP_ORIGIN on the backend to match the frontend development port.

Tests: npm run test:unit, npm run build, npm run test:e2e, npm run test:e2e:live.
Both browser suites use fixture API responses; no production mutations or emails occur.
