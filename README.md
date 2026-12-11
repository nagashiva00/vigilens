# Vigilens

Vigilens is a web app for reporting local issues and tracking resolution within a community. The [project plan](./project-plan.md) defines the workflows and release checks.

## Local development

Use Node.js 24.24.0 and npm 11.21.3. Install the locked dependencies from the repository root.

```sh
npm ci
```

Copy `.env.example` to `.env.local` and use the isolated Neon `dev` branch. Set `DATABASE_URL` to its pooled URL, `DIRECT_URL` to its direct URL, and `BETTER_AUTH_URL` to the exact local origin. Generate a unique session secret with at least 32 characters. Leave local Google credentials empty until you need to test Google sign-in. Registration and recovery email require Resend credentials and a verified sender. Configure separate session secrets, Google credentials, and mail settings before running the hosted release checks. Existing verified users can sign in by password when Google or email delivery settings are incomplete.

```sh
npm run db:generate
npm run db:migrate
npm run dev
```

`/api/health` runs a database probe and returns HTTP 200 with `{"status":"ok"}`. If it returns 503, check the runtime database variable and connectivity. If health returns 200 but queries report missing tables, check that the direct migration connection targets the same branch and that migrations have been applied.

## Synthetic data

Set `SEED_DATABASE_URL` separately to the direct URL of your isolated development database. Set `VIGILENS_SEED_PASSWORD` to a development-only value of at least 12 characters and run `npm run db:seed`. The seed creates two verified synthetic accounts, `admin@vigilens.example` and `member@vigilens.example`, in Cedar Court. Both accounts use the local seed password. The seed is repeatable and refuses to run in a production environment.

## Checks

```sh
npm run db:validate
npm run typecheck
npm run lint
npm test
npm run build
```

Unit tests cover database health, poll and feedback thresholds, delay history, and return paths. The [plan’s testing section](./project-plan.md#10-testing) defines the additional real-database and browser coverage needed for release.

Run `npx playwright install chromium` and `npm run test:e2e` with the local app running against synthetic data. The community workflow exercises separate administrator and member sessions. The keyboard checks and accessibility scans run at 375 and 768 pixels. For an isolated hosted preview, set `PLAYWRIGHT_TEST_BASE_URL` and `E2E_SEED_PASSWORD`.

To test local signup and password recovery without sending real email, set `VIGILENS_TEST_OUTBOX=generated/test-outbox` before starting the dev server. Use it with a loopback `BETTER_AUTH_URL` and synthetic `@vigilens.example` accounts. Delete the outbox after testing because the local files hold active verification and recovery links.

The daily Vercel job calls `/api/cron/daily` with a Bearer token from `CRON_SECRET`. Use the same method to safely retry a missed run in the intended environment.

## Hosted environments

Use Vercel previews with isolated Neon branches and synthetic data. The Vercel build runs `npm run db:deploy` before compiling. The migration URL from `DIRECT_URL` or `DATABASE_URL_UNPOOLED` must point to the same database as `DATABASE_URL`. Confirm the preview and production branch mappings before enabling deployments. Verify the reviewed build with the [release checks](./project-plan.md#build-sequence-and-handoff). Register each OAuth callback as `<BETTER_AUTH_URL>/api/auth/callback/google` and use a stable, registered preview origin for OAuth tests.

Preview browser checks run from the Vercel GitHub success event for open pull requests in the repository. Set the GitHub repository variable `VERCEL_PROJECT_ID` and repository secrets `VIGILENS_PREVIEW_SEED_PASSWORD` and `VERCEL_AUTOMATION_BYPASS_SECRET`. Apply the migrations and seed the isolated preview database with the same synthetic password. For ordinary per-commit previews, the application uses Vercel’s exact deployment hostname when `BETTER_AUTH_URL` is absent. Set an explicit origin for the stable OAuth test deployment and for production.

Set `VIGILENS_PUBLIC_SUPPORT_EMAIL` to the owner-approved public contact for `/privacy`. Use the same address on the Google consent screen. For Search Console's HTML tag verification, set `GOOGLE_SITE_VERIFICATION` to the supplied tag's content value and redeploy. Verify site ownership and submit the Google app for brand verification using the public sign-in and privacy URLs.

For the owner-approved hosted email test, use the Resend test sender with `RESEND_TEST_RECIPIENT` set to the authorized inbox. The app limits signup verification and password reset delivery to that inbox. To enable public email, configure a verified sender domain and remove `RESEND_TEST_RECIPIENT`.

Set the Sentry DSNs for server and browser error reporting. Configure `SENTRY_ORG`, `SENTRY_PROJECT`, and `SENTRY_AUTH_TOKEN` in the build environment for source map upload. Pino writes job and unexpected request failures to Vercel logs. Error reports retain stack locations and omit request data, exception messages, and local variables.

Before a migration, confirm the target and its Neon recovery window. Rehearse recovery on an isolated branch and verify record counts, foreign keys, and Cloudinary references before switching traffic. For an app-only regression, roll back to the previous Vercel deployment after checking it still supports the database schema. Test `/api/health`, sign-in, a community read, and an authorized write after recovery.

## Product metrics

Run the read-only query against a current snapshot with `npx tsx scripts/product-metrics.mts 2026-12-01T00:00:00Z 2026-12-12T00:00:00Z 24`. Set `METRICS_DATABASE_URL` for a separate read connection. The cohort includes visible, unmerged issues created in the interval. The query counts issues that had enough time to meet the acknowledgment limit, distinct reporters with a second report in the cohort, and active communities whose current admins visited within 30 days. Resolution uses the first completed attempt. Satisfaction uses ratings on the latest attempt as of observation. An empty denominator or `null` means no data.
