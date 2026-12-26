# App Starter Agent Guide

Use this file to orient yourself quickly when working in this app.

## Architecture

- **Frontend (`web/`):** React + Vite + TypeScript. Uses `CustdHostedAppProvider` and
  `useCustdSession` from `@haakco/custd-react` for sign-in. Calls `/api/tasks*` on the same origin
  with the signed-in bearer token. The Custd screens call `/api/custd/*`, also on the app's server.
- **Database (`migrations/001_tasks.sql`):** PostgreSQL table `tasks`. Every query **must** filter
  by `organisation_id = $1` derived from the verified `ApplicationPrincipal` — never from request
  query parameters or body fields.
- **Servers (`servers/{go,node,python,laravel,rust}/`):** All five implement the same HTTP API:
  - `GET /api/me` — returns verified principal (`subject`, `organisationId`, `role`, `roles`).
  - `GET /api/tasks` — lists tasks for `principal.organisationId`.
  - `POST /api/tasks` — creates a task in `principal.organisationId`.
  - `POST /api/tasks/{id}/complete` — toggles task completion in `principal.organisationId`.
  - `DELETE /api/tasks/{id}` — deletes a task (requires `administrator` role).
  - `POST /api/tasks/{id}/attachment` — uploads a file via `app.files` and stores `attachment_file_id`.
  - `GET /api/tasks/{id}/attachment` — issues a short-lived signed download grant via `app.files`.
  - `POST /api/tasks/{id}/notify` — sends a task email via `app.inbox.notify`, without a template (requires `administrator` role).
  - `/api/custd/*` — the SDK's `AppUserGateway`: organisations, team, inbox, preferences, plan, and
    CSV imports. Imported rows become tasks with the ID `task-import-<importId>-<rowNumber>`, so a
    repeated commit adds nothing.
- **Never call Custd's admin, notifications, or processing APIs from the browser.** They refuse an
  app user's token. Add a server route instead.
- **Custd SDK setup:** Each server calls `FromEnvironment` / `fromEnvironment` / `from_environment`
  and verifies incoming tokens with `app.verifier()`. Never construct one-off HTTP clients for Custd.

## Verification

Run the checks for the part you changed:

- **Go server:** `cd servers/go && go test ./...`
- **Node server:** `cd servers/node && pnpm test`
- **Python server:** `cd servers/python && python3 -m unittest discover -s tests`
- **Laravel/PHP server:** `cd servers/laravel && composer test`
- **Rust server:** `cd servers/rust && cargo test`
- **Web UI:** `cd web && pnpm typecheck && pnpm build`
- **Browser E2E:** `pnpm exec playwright test`
