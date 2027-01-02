# App Starter Agent Guide

## Layout

- **`web/`:** React, Vite and TypeScript. It calls `/api/tasks*` and `/api/custd/*` on the app's own server with the
  signed-in person's token.
- **`servers/{go,node,python,laravel,rust}/`:** the same server five times. Each folder holds everything that server
  needs in production, including its migrations. The routes:
  - `GET /healthz`: the server is running, and where it keeps tasks.
  - `GET /api/visitor`: the caller's own address (`address`, `signed`, `forwarded`). The one `/api` route with no
    sign-in.
  - `GET /api/me`: the signed-in person (`subject`, `organisationId`, `role`, `roles`).
  - `GET /api/tasks` and `POST /api/tasks`: list and create tasks.
  - `PATCH /api/tasks/{id}`: change `title`, `completed` or both.
  - `POST /api/tasks/{id}/complete`: switch a task between done and not done.
  - `DELETE /api/tasks/{id}`: delete a task. Administrators only.
  - `PUT /api/tasks/{id}/attachment`: store the request body as the task's file, up to 10 MiB. `X-Filename` is
    percent-encoded.
  - `GET /api/tasks/{id}/attachment`: a short-lived download link.
  - `POST /api/tasks/{id}/notify`: email a reminder about the task. Administrators only.
  - `/api/custd/*`: the SDK's `AppUserGateway`. Imported rows become tasks with the ID
    `task-import-<importId>-<rowNumber>`, so committing twice adds nothing.
- **`contract/`:** the HTTP tests for all five servers. Change behaviour here first, then in every server.
- **`e2e/`:** Playwright tests, and `run-e2e.mjs`, which starts the app against `FakeCustd`.

`custdctl apps init` ships copies of these files. After a change here, copy it to
`tools/custdctl/internal/commands/startertemplates` in the Custd repository; its
`scripts/check-starter-template-drift.sh` fails while they differ.

## Check your change

- HTTP tests: `cd contract && npm ci && STARTER_SERVER=go CONTRACT_DATABASE_URL=<PostgreSQL address> npm test`
- Go: `cd servers/go && go vet ./... && go test ./...`
- Node: `cd servers/node && npm ci && npm run build && npm test`
- Python: `cd servers/python && python3 -m pip install --upgrade --target .hosting-deps -r requirements.txt && python3 -m unittest`
- Laravel: `cd servers/laravel && composer install && composer test`
- Rust: `cd servers/rust && cargo clippy --all-targets && cargo test`
- Web app: `cd web && npm ci && npm run typecheck && npm run build`
- Browser: `cd e2e && npm ci && npx playwright install chromium && STARTER_SERVER=go npm test`

## Rules to keep

- Limit every query on `tasks` by `organisation_id` from the checked token, never from the URL or the body.
- Check the token, and the role where it matters, before reading the body.
- Never send a write again when its answer was lost: it may have happened.
- Never call Custd's admin, notifications or processing APIs from the browser. They refuse an app user's token. Add a
  route to the server instead.
- Never write `CUSTD_APP_CLIENT_SECRET` or a person's token to a file, a log or an answer.
- Use the Custd SDK for every call to Custd, not a client of your own.
- `migrate` runs before each release starts, while the old release still serves. Add new migrations; do not edit one
  that has run.
