# Custd App Starter

A shared multi-organisation task list built on Custd: React + Vite frontend (`web/`), one shared
PostgreSQL schema (`migrations/001_tasks.sql`), five interchangeable server implementations
(`servers/{go,node,python,laravel,rust}/`), a single Playwright E2E suite (`e2e/tasks.spec.ts`),
and a ready-to-use `custd.yaml` deployment declaration.

## What it demonstrates

- **Sign-in & organisation isolation:** `CustdHostedAppProvider` handles browser sign-in via
  `/.well-known/custd.json`. Every server verifies bearer tokens offline with `app.verifier()`,
  enforcing `organisation_id` isolation on every SQL query.
- **Two roles (`administrator` and `member`):** Members create, complete, and attach files to
  tasks. Administrators can also delete tasks and send email reminders.
- **Ready-made `@haakco/custd-react` screens (Steps 2–6):**
  - `CustdOrgSwitcher` — keyboard-accessible organisation switcher with current role badges.
  - `CustdTeamManager` — member list, role assignment, invite form with privilege-escalation guard,
    and last-administrator protection.
  - `CustdNotificationInbox` — bell trigger with unread count badge, mark-one/mark-all read, and
    Escape focus return (plus `CustdNotificationPreferences` for channel and quiet-hours settings).
  - `CustdBillingPlanScreen` — current plan summary, trial/grace/past-due notices, accessible usage
    vs. limits progress bars, feature list, and upgrade action.
  - `CustdCsvImporter` — multi-step CSV upload, column mapping, inline error fixes, commit, and undo.
  - Optional zero-specificity stylesheet `@haakco/custd-react/app-components.css`, branded through
    `--custd-*` CSS custom properties in `web/src/styles.css`.
  - Developer self-service screens (`CustdApiKeyManager`, `CustdWebhookManager`,
    `CustdAuditLogViewer`) follow the exact same server-proxy pattern and styling contract.
- **Files:** Upload and download private task attachments via Custd's Files API (`app.files`).
- **Notifications:** Send task reminder emails in fewer than 10 lines via `app.notifications`.
- **Offline tests:** Every server tests its HTTP handlers against the SDK's in-memory `FakeCustd`
  with zero external network calls.

## Layout

| Path | Purpose |
| --- | --- |
| `web/` | React + Vite task list UI showcasing `CustdOrgSwitcher`, `CustdNotificationInbox`, `CustdTeamManager`, `CustdCsvImporter`, and `CustdBillingPlanScreen`. |
| `servers/go/` | Go `net/http` server using `custd.FromEnvironment()` and `custdtest.FakeCustd`. |
| `servers/node/` | TypeScript Node HTTP server using `CustdClient.fromEnvironment()` and `FakeCustd`. |
| `servers/python/` | Python HTTP server using `CustdClient.from_environment()` and `custd.testing.FakeCustd`. |
| `servers/laravel/` | PHP / Laravel controller + service using `CustdClient::fromEnvironment()` and `FakeCustd`. |
| `servers/rust/` | Rust server using `CustdClient::from_environment()` and `custd_sdk::testing::FakeCustd`. |
| `migrations/001_tasks.sql` | Shared PostgreSQL schema scoped by `organisation_id`. |
| `custd.yaml` | Custd hosting declaration (runtime, routes, database + `migrationCommand`, schedules). |
| `.github/workflows/deploy.yml` | CI workflow deploying with `custdctl apps deploy`. |
| `e2e/tasks.spec.ts` | Shared Playwright E2E suite (sign-in, tasks, upload, email, org isolation, keyboard, mobile). |

## Quick start

```bash
# 1. Start a local dev session against your Custd development environment
custdctl dev start

# 2. Pick one server implementation (for example Go) and run its offline tests
cd servers/go && go test ./...

# 3. Build the web UI
cd ../../web && pnpm install && pnpm build

# 4. Deploy to Custd
custdctl apps deploy --config custd.yaml
```
