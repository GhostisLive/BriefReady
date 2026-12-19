# BriefReady cloud release

Vercel production builds require `NEXT_PUBLIC_BRIEFREADY_SUPABASE=1`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `GROQ_API_KEY` and `BRIEFREADY_LIMIT_SECRET`. Set the last two as server-only secrets. The quota secret must match the registered database digest described below. A missing variable stops the build. Presence alone cannot establish that a credential is valid. Redeploy after changing a variable.

If analysis fails, check the server log for `Analysis quota unavailable`. A timeout or shared limit error leaves provider access blocked. Users can choose **Start local review** to work from up to 30 excerpts without another provider call. The draft can omit details and starts with no confirmed work. Normal project saving still applies.

Use Node 24 and npm ci. Apply supabase/migrations/20261218061912_briefready_history.sql once to a new Supabase project. The supplied project already has this migration.

Set NEXT_PUBLIC_BRIEFREADY_SUPABASE=1, NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY before building and at runtime. Keep GROQ_API_KEY and SUPABASE_SECRET_KEY in server-only hosting secrets. The latter enables account deletion. Never put a secret key in browser code. Leave BRIEFREADY_TEST_DB unset. Use a dedicated auth project because account deletion removes the auth identity.

Cloud sign-in uses email. Username is assigned on first sign-in. A collision uses the account UUID without hyphens. Set the Supabase site URL to the deployed origin, enable email confirmation, configure SMTP, and follow the recovery setup below. Set an eight-character minimum in Auth too. Verify confirmation, password reset and sign-out with a controlled mailbox before launch.

Run npm run typecheck, npm run lint, npm test, npm run build and npm run test:e2e. Browser tests use isolated local storage. On the hosted build, check two separate browser profiles, sign in, save a request and two revisions, reload, verify isolation and check deletion with a disposable account. Use the pilot protocol with real participants.

For the six new synthetic requests run TEST_HOLDOUT=1 node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/generalisation.test.ts. Keep benchmark output before running Playwright, which cleans test-results. Score these separately from the frozen 100.

Local SQLite data stays in .briefready/history.sqlite. Rebuild with NEXT_PUBLIC_BRIEFREADY_SUPABASE=0 on the original machine to access local accounts. Switching does not migrate or merge data. Do not use SQLite on ephemeral hosts.

## Password recovery

Set `BRIEFREADY_SITE_URL` to the trusted app origin. In Supabase Authentication → URL Configuration, allow that exact origin followed by `/auth/recover`. For the default local server use `http://127.0.0.1:3000/auth/recover`. Keep localhost and 127.0.0.1 consistent within a test. Configure production separately. Do not use a wildcard redirect.

Use the normal Supabase recovery link with `{{ .ConfirmationURL }}`. Open the email in the same browser that requested it, so the verifier cookie is available. For code entry use a template containing `{{ .Token }}` instead. Use a single method for each request. The form requires at least eight characters. After a successful update, sign in again. A request for global sign-out ends refresh sessions. Existing access tokens may remain valid until expiry.

Run `node --env-file=.env.local tests/cloud-access.mjs` to check public access without reading user data. Enable leaked-password protection in Auth settings if supported by the project plan. With a dedicated mailbox, check that a valid link changes the password, an already used link fails, a wrong browser fails, the old password fails and the new one works. Keep credentials in the ignored environment file.

## Live history check

Use a dedicated confirmed test account. Set BRIEFREADY_TEST_EMAIL and BRIEFREADY_TEST_PASSWORD only in ignored .env.local. With the cloud build enabled, run `npm run start -- --hostname 127.0.0.1 --port 3200` and then `node --env-file=.env.local tests/cloud-history.mjs` in a second terminal. This creates one disposable project, signs in twice, verifies revision order and idempotency, deletes the project and checks rejection of a stale save. A deletion marker remains. No client requests are sent to Groq.

## Shared analysis limits

Apply `supabase/migrations/20261219062013_shared_analysis_limits.sql` once. The supplied database already has this migration and the digest matching the local server secret. Use that same server-only `BRIEFREADY_LIMIT_SECRET` on all workers for this project. Never expose it through a public variable.

For a new project generate a random secret with `openssl rand -hex 32` and store it in the hosting secret manager. With that value exported as BRIEFREADY_LIMIT_SECRET, run `printf %s "$BRIEFREADY_LIMIT_SECRET" | openssl dgst -sha256`. Register only the resulting 64 hexadecimal characters in the SQL editor.

```sql
insert into briefready_private.analysis_key(digest) values ('<hex digest>');
```

The counter stores session hashes and expirations. The next reservation removes expired rows. Browser cookie resets create new sessions, so the shared 12-job cap remains essential. Missing credentials in cloud mode or a failed quota check returns HTTP 503 for live analysis. Local parsing and manual drafting remain available. Verify a fifth distinct provider request returns HTTP 429 with Retry-After while a second browser can still submit.
