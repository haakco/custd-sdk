# Custd App Starter

A task list that several organisations can share, built on Custd: a React web app (`web/`), the same server written in
five languages (`servers/`), and one set of browser tests (`e2e/`). `custdctl apps init` creates an app from these
files, with the one server you choose.

## What it shows

- **Sign-in and organisations.** `CustdHostedAppProvider` signs people in. The server checks each token itself with
  `app.verifier()`, and every query is limited to the organisation in that token. Set
  `CUSTD_APPLICATION_NATIVE_AUDIENCE` and it also accepts the sign-ins of your own command line tool or desktop app.
- **Two roles.** Members create, complete and attach files to tasks. Administrators can also delete tasks and send
  reminder emails.
- **Ready-made screens.** `CustdOrgSwitcher`, `CustdTeamManager`, `CustdNotificationInbox`,
  `CustdNotificationPreferences`, `CustdBillingPlanScreen` and `CustdCsvImporter` come from `@haakco/custd-react`. They
  call `/api/custd/*` on this app's own server, which the SDK's app-user gateway answers. Set their colours with the
  `--custd-*` properties in `web/src/styles.css`.
- **CSV imports that become tasks,** once each. Undoing an import removes them.
- **Private files** with `app.files`, and **emails** with `app.inbox.notify`, with no template to create first.
- **A daily digest job.** Set `DIGEST_RECIPIENT_EMAIL` to have it emailed.
- **The visitor's address,** both ways, at `GET /api/visitor`: the header Custd signs, and `X-Forwarded-For` read past
  Custd's proxies. [Both ways explained](../../README.md#the-visitors-address-hosted-apps).
- **Tests that need no network.** The SDK's `FakeCustd` stands in for Custd.

## Layout

| Path | Purpose |
| --- | --- |
| `web/` | The web app: React, Vite and TypeScript. |
| `servers/go/` | Go with `net/http` and `database/sql`. |
| `servers/node/` | TypeScript with Node's own HTTP server and `pg`. |
| `servers/python/` | Python with Starlette and `psycopg`. |
| `servers/laravel/` | Laravel 12. |
| `servers/rust/` | Rust with axum and `sqlx`. |
| `servers/<language>/custd.yaml` | How Custd installs, builds, migrates and runs that app. |
| `servers/<language>/migrations/` | The database changes. Laravel has them in `database/migrations/`. |
| `contract/` | The HTTP tests every server must pass. Not part of the apps that `custdctl apps init` creates. |
| `e2e/` | Browser tests, and the script that starts the app against `FakeCustd`. |
| `.github/workflows/deploy.yml` | Publishes the web app on each push to `main`. |

## Quick start

To make an app of your own, use `custdctl apps init`. To run this folder instead, choose a server and run each command
from here:

```bash
# 1. Install, build, migrate and start everything at http://localhost:4300
cp servers/go/custd.yaml custd.yaml
custdctl apps dev

# 2. Test the whole app in a browser. This starts its own copy, so stop `custdctl apps dev` first
(cd e2e && npm ci && npx playwright install chromium && STARTER_SERVER=go npm test)

# 3. Run the HTTP tests against a server. They need Docker or any PostgreSQL 17 with this address
docker run --rm -d --name starter-pg -e POSTGRES_PASSWORD=pw -p 127.0.0.1:55432:5432 postgres:17
(cd contract && npm ci &&
  STARTER_SERVER=go CONTRACT_DATABASE_URL=postgresql://postgres:pw@127.0.0.1:55432/postgres npm test)
docker stop starter-pg
```

The HTTP tests put a TLS proxy in front of PostgreSQL, so each server is tested with the kind of address Custd Hosting
gives it. Laravel is tested in FrankenPHP, as on Custd Hosting, so `frankenphp` must be on your `PATH`.
