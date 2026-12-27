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
- **Ready-made `@haakco/custd-react` screens served by your own `/api/custd`:** each server mounts
  the SDK's app-user gateway in a few lines. The browser never calls Custd's server APIs; the gateway
  checks the person's token, takes their organisation from it, and calls Custd as the app.
  - `CustdOrgSwitcher` — the person's organisations. A token belongs to one organisation, so switching
    signs in again and the person chooses the organisation there.
  - `CustdTeamManager` — real organisation members, invitations, role updates, and
    last-administrator protection loaded from Custd's Teams API.
  - `CustdNotificationInbox` and `CustdNotificationPreferences` — bell trigger with unread count
    badge, mark-one/mark-all read, Escape focus return, and delivery/quiet-hours settings.
  - `CustdBillingPlanScreen` — real organisation plan, status notices, and usage vs. limits bars. It is read-only:
    change a plan from your server, after payment.
  - `CustdCsvImporter` — multi-step CSV upload, column mapping, inline fixes, commit, and undo.
    Committed rows become tasks, once each, and undo removes them.
  - Optional zero-specificity stylesheet `@haakco/custd-react/app-components.css`, branded through
    `--custd-*` CSS custom properties in `web/src/styles.css`.
- **Files:** Upload and download private task attachments via Custd's Files API (`app.files`).
- **Notifications:** Send task reminder emails via `app.inbox.notify`, with no template to create first.
- **Offline tests:** Every server tests its HTTP handlers against the SDK's in-memory `FakeCustd`
  with zero external network calls, and persists to PostgreSQL (`migrations/001_tasks.sql`) when
  `DATABASE_URL` is set.

## Layout

| Path | Purpose |
| --- | --- |
| `web/` | React + Vite task list UI wiring `CustdOrgSwitcher`, `CustdNotificationInbox`, `CustdNotificationPreferences`, `CustdTeamManager`, `CustdCsvImporter`, and `CustdBillingPlanScreen` to `/api/custd`. |
| `servers/go/` | Go `net/http` server using `custd.FromEnvironment()`, PostgreSQL, and `custdtest.FakeCustd`. |
| `servers/node/` | TypeScript Node HTTP server using `CustdClient.fromEnvironment()` and `FakeCustd`. |
| `servers/python/` | Python HTTP server using `CustdClient.from_environment()` and `custd.testing.FakeCustd`. |
| `servers/laravel/` | Laravel 12 application (`artisan`, `bootstrap/app.php`, `routes/api.php`, `TaskController`, `PostgresTaskStore`) using `haakco/custd-sdk` and PHPUnit feature tests. |
| `servers/rust/` | Rust server using `CustdClient::from_environment()` and `custd_sdk::testing::FakeCustd`. |
| `migrations/001_tasks.sql` | Shared PostgreSQL schema scoped by `organisation_id`. |
| `custd.yaml` | Custd hosting declaration (runtime, routes, database + `migrationCommand`, schedules). |
| `.github/workflows/deploy.yml` | CI workflow that publishes `./web/dist` after initial setup. Custd automatically deploys the server on each push to `main`. |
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

# 5. Deploy to Custd (run once initially to register and connect server hosting to GitHub;
# after that, .github/workflows/deploy.yml publishes ./web/dist while Custd automatically
# deploys the server on each push to main)
custdctl apps deploy --config custd.yaml
```
