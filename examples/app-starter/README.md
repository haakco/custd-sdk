# Custd App Starter

A shared multi-organisation task list built on Custd: React + Vite frontend (`web/`), one shared
PostgreSQL schema (`migrations/001_tasks.sql`), five interchangeable server implementations
(`servers/{go,node,python,laravel,rust}/`), a single real Playwright E2E suite (`e2e/tasks.spec.ts`),
and a ready-to-use `custd.yaml` deployment declaration.

## What it demonstrates

- **Sign-in & organisation isolation:** `CustdHostedAppProvider` handles browser sign-in via
  `/.well-known/custd.json`. Every server verifies bearer tokens offline with `app.verifier()`,
  enforcing `organisation_id` isolation on every SQL query.
- **Two roles (`administrator` and `member`):** Members create, complete, and attach files to
  tasks. Administrators can also delete tasks and send email reminders.
- **Ready-made `@haakco/custd-react` screens wired directly to `/__custd`:**
  - `CustdOrgSwitcher` — keyboard-accessible organisation switcher backed by the real principal
    organisations endpoint.
  - `CustdTeamManager` — real organisation members, invitations, role updates, and
    last-administrator protection loaded from Custd's Teams API.
  - `CustdNotificationInbox` and `CustdNotificationPreferences` — bell trigger with unread count
    badge, mark-one/mark-all read, Escape focus return, and delivery/quiet-hours settings.
  - `CustdBillingPlanScreen` — real organisation plan, status notices, usage vs. limits bars, and
    upgrade flow.
  - `CustdCsvImporter` — multi-step CSV upload, column mapping, inline fixes, commit, and undo
    against Custd's Processing API.
  - Optional zero-specificity stylesheet `@haakco/custd-react/app-components.css`, branded through
    `--custd-*` CSS custom properties in `web/src/styles.css`.
- **Files:** Upload and download private task attachments via Custd's Files API (`app.files`).
- **Notifications:** Send task reminder emails in fewer than 10 lines via `app.notifications`.
- **Offline tests:** Every server tests its HTTP handlers against the SDK's in-memory `FakeCustd`
  with zero external network calls, and persists to PostgreSQL (`migrations/001_tasks.sql`) when
  `DATABASE_URL` is set.

## Layout

| Path | Purpose |
| --- | --- |
| `web/` | React + Vite task list UI wiring `CustdOrgSwitcher`, `CustdNotificationInbox`, `CustdNotificationPreferences`, `CustdTeamManager`, `CustdCsvImporter`, and `CustdBillingPlanScreen` directly to `/__custd`. |
| `servers/go/` | Go `net/http` server using `custd.FromEnvironment()`, PostgreSQL, and `custdtest.FakeCustd`. |
| `servers/node/` | TypeScript Node HTTP server using `CustdClient.fromEnvironment()` and `FakeCustd`. |
| `servers/python/` | Python HTTP server using `CustdClient.from_environment()` and `custd.testing.FakeCustd`. |
| `servers/laravel/` | Laravel 12 application (`artisan`, `bootstrap/app.php`, `routes/api.php`, `TaskController`, `PostgresTaskStore`) using `haakco/custd-sdk` and PHPUnit feature tests. |
| `servers/rust/` | Rust server using `CustdClient::from_environment()` and `custd_sdk::testing::FakeCustd`. |
| `migrations/001_tasks.sql` | Shared PostgreSQL schema scoped by `organisation_id`. |
| `custd.yaml` | Custd hosting declaration (runtime, routes, database + `migrationCommand`, schedules). |
| `.github/workflows/deploy.yml` | CI workflow deploying with `custdctl apps deploy`. |
| `e2e/` | Real Playwright E2E suite (`tasks.spec.ts`) + local `FakeCustd` reverse-proxy harness (`run-e2e.mjs`) with zero `page.route` mocks. |

## Quick start

```bash
# 1. Start a local dev session against your Custd development environment
custdctl apps dev

# 2. Run a server's tests (for example Laravel 12)
cd servers/laravel && composer install && vendor/bin/phpunit

# 3. Build the web UI
cd ../../web && npm install && npm run build

# 4. Run the real browser E2E suite against any starter server (with zero route mocks)
cd ..
DATABASE_URL="postgres://postgres@127.0.0.1:5432/custd_starter" \
  STARTER_SERVER=laravel npx playwright test

# Or run against a live custdctl apps dev session
STARTER_E2E_MODE=live STARTER_BASE_URL=http://127.0.0.1:4300 npx playwright test

# 5. Deploy to Custd
custdctl apps deploy --config custd.yaml
```
