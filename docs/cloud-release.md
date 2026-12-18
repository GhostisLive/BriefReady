# BriefReady cloud release

Use Node 24 and npm ci. Apply supabase/migrations/20261218061912_briefready_history.sql once to a new Supabase project. The supplied project already has this migration.

Set NEXT_PUBLIC_BRIEFREADY_SUPABASE=1, NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY before building and at runtime. Keep GROQ_API_KEY and SUPABASE_SECRET_KEY in server-only hosting secrets. The latter enables account deletion. Never put a secret key in browser code. Leave BRIEFREADY_TEST_DB unset. Use a dedicated auth project because account deletion removes the auth identity.

Cloud sign-in uses email. Username is assigned on first sign-in. A collision uses the account UUID without hyphens. Set the Supabase site URL to the deployed origin, enable email confirmation, configure SMTP, and put {{ .Token }} in the reset email template for code entry. Set an eight-character minimum in Auth too. Verify confirmation, password reset and sign-out with a controlled mailbox before launch.

Run npm run typecheck, npm run lint, npm test, npm run build and npm run test:e2e. Browser tests use isolated local storage. On the hosted build, check two separate browser profiles, sign in, save a request and two revisions, reload, verify isolation and check deletion with a disposable account. Use the pilot protocol with real participants.

For the six new synthetic requests run TEST_HOLDOUT=1 node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/generalisation.test.ts. Keep benchmark output before running Playwright, which cleans test-results. Score these separately from the frozen 100.

Local SQLite data stays in .briefready/history.sqlite. Rebuild with NEXT_PUBLIC_BRIEFREADY_SUPABASE=0 on the original machine to access local accounts. Switching does not migrate or merge data. Do not use SQLite on ephemeral hosts.

## Live history check

Use a dedicated confirmed test account. Set BRIEFREADY_TEST_EMAIL and BRIEFREADY_TEST_PASSWORD only in ignored .env.local. With the cloud build enabled, run `npm run start -- --hostname 127.0.0.1 --port 3200` and then `node --env-file=.env.local tests/cloud-history.mjs` in a second terminal. This creates one disposable project, signs in twice, verifies revision order and idempotency, deletes the project and checks rejection of a stale save. A deletion marker remains. No client requests are sent to Groq.
