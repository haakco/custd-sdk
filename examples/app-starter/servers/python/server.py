"""Shared task list server using CustdClient.from_environment() and offline JWT verification."""

from __future__ import annotations

import base64
import binascii
import json
import os
import re
import signal
import threading
import uuid
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Protocol
from urllib.parse import parse_qsl, unquote, urlsplit

from custd import (
    APP_USER_GATEWAY_PREFIX,
    ApplicationPrincipal,
    AppUserGateway,
    AppUserGatewayImports,
    AppUserGatewayRequest,
    AppUserGatewayResponse,
    AppUserImportedRow,
    CustdClient,
)


@dataclass
class Task:
    id: str
    organisationId: str
    title: str
    completed: bool
    createdBy: str
    createdAt: str
    updatedAt: str
    attachmentFileId: str | None = None
    attachmentFilename: str | None = None

    def to_dict(self) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "id": self.id,
            "organisationId": self.organisationId,
            "title": self.title,
            "completed": self.completed,
            "createdBy": self.createdBy,
            "createdAt": self.createdAt,
            "updatedAt": self.updatedAt,
        }
        if self.attachmentFileId:
            payload["attachmentFileId"] = self.attachmentFileId
        if self.attachmentFilename:
            payload["attachmentFilename"] = self.attachmentFilename
        return payload


class TaskStore(Protocol):
    storage_name: str

    def list(self, org_id: str) -> list[Task]: ...
    def create(self, task: Task) -> Task: ...
    def create_missing(self, tasks: Iterable[Task]) -> None:
        """Store the tasks whose ID is not stored yet, so a repeated import changes nothing."""

    def delete_imported(self, org_id: str, import_id: str) -> None: ...
    def update(
        self,
        org_id: str,
        task_id: str,
        *,
        title: str | None = None,
        completed: bool | None = None,
    ) -> Task | None: ...
    def toggle_complete(self, org_id: str, task_id: str) -> Task | None: ...
    def set_attachment(self, org_id: str, task_id: str, file_id: str, filename: str) -> Task | None: ...
    def get(self, org_id: str, task_id: str) -> Task | None: ...
    def delete(self, org_id: str, task_id: str) -> bool: ...
    def close(self) -> None: ...


def _imported_task_prefix(import_id: str) -> str:
    """Start the ID of every task from one import.

    The row number completes it, so each row becomes at most one task however often the import is handed over.
    """
    return f"task-import-{import_id}-"


def _fmt_ts(value: Any) -> str:
    if isinstance(value, datetime):
        return value.astimezone(UTC).isoformat().replace("+00:00", "Z")
    return str(value)


def _row_to_task(row: tuple[Any, ...]) -> Task:
    return Task(
        id=str(row[0]),
        organisationId=str(row[1]),
        title=str(row[2]),
        completed=bool(row[3]),
        attachmentFileId=str(row[4]) if row[4] else None,
        attachmentFilename=str(row[5]) if row[5] else None,
        createdBy=str(row[6]),
        createdAt=_fmt_ts(row[7]),
        updatedAt=_fmt_ts(row[8]),
    )


class PostgresTaskStore:
    """Thread-safe PostgreSQL TaskStore backed by psycopg matching migrations/001_tasks.sql."""

    storage_name = "postgres"

    def __init__(self, dsn: str) -> None:
        import psycopg

        self._lock = threading.Lock()
        self._conn = psycopg.connect(dsn, autocommit=True)
        try:
            with self._conn.cursor() as cur:
                cur.execute("SELECT 1")
                cur.fetchone()
        except Exception:
            self._conn.close()
            raise

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    def list(self, org_id: str) -> list[Task]:
        with self._lock, self._conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, organisation_id, title, completed,
                       attachment_file_id, attachment_filename,
                       created_by, created_at, updated_at
                FROM tasks
                WHERE organisation_id = %s
                ORDER BY created_at DESC
                """,
                (org_id,),
            )
            return [_row_to_task(row) for row in cur.fetchall()]

    def create(self, task: Task) -> Task:
        with self._lock, self._conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO tasks (id, organisation_id, title, completed, created_by, created_at, updated_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                RETURNING id, organisation_id, title, completed,
                          attachment_file_id, attachment_filename,
                          created_by, created_at, updated_at
                """,
                (
                    task.id,
                    task.organisationId,
                    task.title,
                    task.completed,
                    task.createdBy,
                    task.createdAt,
                    task.updatedAt,
                ),
            )
            row = cur.fetchone()
            assert row is not None
            return _row_to_task(row)

    def create_missing(self, tasks: Iterable[Task]) -> None:
        with self._lock, self._conn.transaction(), self._conn.cursor() as cur:
            cur.executemany(
                """
                INSERT INTO tasks (id, organisation_id, title, completed, created_by, created_at, updated_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (id) DO NOTHING
                """,
                [
                    (t.id, t.organisationId, t.title, t.completed, t.createdBy, t.createdAt, t.updatedAt)
                    for t in tasks
                ],
            )

    def delete_imported(self, org_id: str, import_id: str) -> None:
        with self._lock, self._conn.cursor() as cur:
            cur.execute(
                "DELETE FROM tasks WHERE organisation_id = %s AND starts_with(id, %s)",
                (org_id, _imported_task_prefix(import_id)),
            )

    def update(
        self,
        org_id: str,
        task_id: str,
        *,
        title: str | None = None,
        completed: bool | None = None,
    ) -> Task | None:
        now = datetime.now(UTC)
        with self._lock, self._conn.cursor() as cur:
            cur.execute(
                """
                UPDATE tasks
                SET title = COALESCE(%s, title),
                    completed = COALESCE(%s, completed),
                    updated_at = %s
                WHERE id = %s AND organisation_id = %s
                RETURNING id, organisation_id, title, completed,
                          attachment_file_id, attachment_filename,
                          created_by, created_at, updated_at
                """,
                (title, completed, now, task_id, org_id),
            )
            row = cur.fetchone()
            return _row_to_task(row) if row is not None else None

    def toggle_complete(self, org_id: str, task_id: str) -> Task | None:
        now = datetime.now(UTC)
        with self._lock, self._conn.cursor() as cur:
            cur.execute(
                """
                UPDATE tasks
                SET completed = NOT completed, updated_at = %s
                WHERE id = %s AND organisation_id = %s
                RETURNING id, organisation_id, title, completed,
                          attachment_file_id, attachment_filename,
                          created_by, created_at, updated_at
                """,
                (now, task_id, org_id),
            )
            row = cur.fetchone()
            return _row_to_task(row) if row is not None else None

    def set_attachment(self, org_id: str, task_id: str, file_id: str, filename: str) -> Task | None:
        now = datetime.now(UTC)
        with self._lock, self._conn.cursor() as cur:
            cur.execute(
                """
                UPDATE tasks
                SET attachment_file_id = %s, attachment_filename = %s, updated_at = %s
                WHERE id = %s AND organisation_id = %s
                RETURNING id, organisation_id, title, completed,
                          attachment_file_id, attachment_filename,
                          created_by, created_at, updated_at
                """,
                (file_id, filename, now, task_id, org_id),
            )
            row = cur.fetchone()
            return _row_to_task(row) if row is not None else None

    def get(self, org_id: str, task_id: str) -> Task | None:
        with self._lock, self._conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, organisation_id, title, completed,
                       attachment_file_id, attachment_filename,
                       created_by, created_at, updated_at
                FROM tasks
                WHERE id = %s AND organisation_id = %s
                """,
                (task_id, org_id),
            )
            row = cur.fetchone()
            return _row_to_task(row) if row is not None else None

    def delete(self, org_id: str, task_id: str) -> bool:
        with self._lock, self._conn.cursor() as cur:
            cur.execute(
                "DELETE FROM tasks WHERE id = %s AND organisation_id = %s",
                (task_id, org_id),
            )
            return cur.rowcount > 0


class MemoryTaskStore:
    storage_name = "memory"

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._rows: dict[str, Task] = {}

    def close(self) -> None:
        return None

    def list(self, org_id: str) -> list[Task]:
        with self._lock:
            items = [t for t in self._rows.values() if t.organisationId == org_id]
        items.sort(key=lambda t: t.createdAt, reverse=True)
        return items

    def create(self, task: Task) -> Task:
        with self._lock:
            self._rows[task.id] = task
        return task

    def create_missing(self, tasks: Iterable[Task]) -> None:
        with self._lock:
            for task in tasks:
                self._rows.setdefault(task.id, task)

    def delete_imported(self, org_id: str, import_id: str) -> None:
        prefix = _imported_task_prefix(import_id)
        with self._lock:
            for task in list(self._rows.values()):
                if task.organisationId == org_id and task.id.startswith(prefix):
                    del self._rows[task.id]

    def update(
        self,
        org_id: str,
        task_id: str,
        *,
        title: str | None = None,
        completed: bool | None = None,
    ) -> Task | None:
        with self._lock:
            task = self._rows.get(task_id)
            if task is None or task.organisationId != org_id:
                return None
            if title is not None:
                task.title = title
            if completed is not None:
                task.completed = completed
            task.updatedAt = _fmt_ts(datetime.now(UTC))
            return task

    def toggle_complete(self, org_id: str, task_id: str) -> Task | None:
        with self._lock:
            task = self._rows.get(task_id)
            if task is None or task.organisationId != org_id:
                return None
            task.completed = not task.completed
            task.updatedAt = _fmt_ts(datetime.now(UTC))
            return task

    def set_attachment(self, org_id: str, task_id: str, file_id: str, filename: str) -> Task | None:
        with self._lock:
            task = self._rows.get(task_id)
            if task is None or task.organisationId != org_id:
                return None
            task.attachmentFileId = file_id
            task.attachmentFilename = filename
            task.updatedAt = _fmt_ts(datetime.now(UTC))
            return task

    def get(self, org_id: str, task_id: str) -> Task | None:
        with self._lock:
            task = self._rows.get(task_id)
            return task if task is not None and task.organisationId == org_id else None

    def delete(self, org_id: str, task_id: str) -> bool:
        with self._lock:
            task = self._rows.get(task_id)
            if task is None or task.organisationId != org_id:
                return False
            del self._rows[task_id]
            return True


def send_task_reminder(client: CustdClient, task: Task, recipient_email: str) -> dict[str, Any]:
    """Email a task reminder through Custd. It needs no template: Custd sends the title and body."""
    sent = client.app.inbox.notify(
        {
            "sourceKey": f"task-reminder:{task.id}:{recipient_email}",
            "eventKey": "task.reminder",
            # The address may belong to someone without an account, so it stands in for the person.
            "recipientSubject": recipient_email,
            "recipientEmail": recipient_email,
            "preferredChannels": ["email"],
            "title": f"Reminder: {task.title}",
            "body": f'The task "{task.title}" is waiting for you.',
        }
    )
    if sent.get("chosenChannel") != "email":
        raise RuntimeError(f"reminder was not sent: {sent['status']}")
    return dict(sent)


def _bearer_token(headers: dict[str, str]) -> str:
    auth = headers.get("authorization", "")
    return auth[7:].strip() if auth.lower().startswith("bearer ") else ""


def _is_admin(principal: ApplicationPrincipal) -> bool:
    return principal.role == "administrator" or "administrator" in principal.roles


def _parse_json_object(body: bytes) -> dict[str, Any] | None:
    try:
        parsed = json.loads(body.decode("utf-8") or "{}")
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None
    return parsed if isinstance(parsed, dict) else None


def _parse_attachment(headers: dict[str, str], body: bytes) -> tuple[str, str, bytes] | None:
    req_ct = headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if req_ct == "application/json":
        payload = _parse_json_object(body)
        if payload is None:
            return None
        b64 = payload.get("contentBase64")
        if not isinstance(b64, str) or not b64.strip():
            return None
        try:
            raw = base64.b64decode(b64.strip(), validate=True)
        except (binascii.Error, ValueError):
            return None
        filename = str(payload.get("filename") or "").strip() or "attachment.bin"
        content_type = str(payload.get("contentType") or "").strip() or "application/octet-stream"
        return filename, content_type, raw
    filename = (headers.get("x-filename") or "").strip() or "attachment.bin"
    content_type = (headers.get("content-type") or "").strip() or "application/octet-stream"
    return filename, content_type, body


class TaskApp:
    def __init__(self, client: CustdClient, store: TaskStore) -> None:
        self.client = client
        self.verifier = client.app.verifier()
        self.store = store
        self.gateway = AppUserGateway(
            client.app,
            imports=AppUserGatewayImports(
                fields=[{"name": "title", "type": "string", "required": True, "label": "Task title"}],
                on_committed=self._create_imported_tasks,
                on_undone=lambda principal, import_id: store.delete_imported(principal.organisation_id, import_id),
            ),
        )

    def _create_imported_tasks(
        self, principal: ApplicationPrincipal, import_id: str, rows: list[AppUserImportedRow]
    ) -> None:
        now = _fmt_ts(datetime.now(UTC))
        self.store.create_missing(
            Task(
                id=f"{_imported_task_prefix(import_id)}{row['rowNumber']}",
                organisationId=principal.organisation_id,
                title=str(row["values"].get("title") or "").strip(),
                completed=False,
                createdBy=principal.subject,
                createdAt=now,
                updatedAt=now,
            )
            for row in rows
        )

    def handle_custd(self, method: str, target: str, headers: dict[str, str], body: bytes) -> AppUserGatewayResponse:
        """Answer the web app's Custd screens."""
        url = urlsplit(target)
        return self.gateway.handle(
            AppUserGatewayRequest(
                method=method,
                path=url.path.removeprefix(APP_USER_GATEWAY_PREFIX),
                query=dict(parse_qsl(url.query)),
                body=body,
                bearer_token=_bearer_token(headers),
            )
        )

    def handle(
        self,
        method: str,
        path: str,
        headers: dict[str, str],
        body: bytes = b"",
    ) -> tuple[int, dict[str, Any] | None]:
        if method == "GET" and path == "/healthz":
            return 200, {"ok": True, "storage": self.store.storage_name}

        try:
            principal = self.verifier.verify(_bearer_token(headers))
        except Exception:
            return 401, {"error": "unauthorized"}

        if method == "GET" and path == "/api/me":
            return 200, {
                "subject": principal.subject,
                "organisationId": principal.organisation_id,
                "role": principal.role,
                "roles": list(principal.roles),
            }

        if method == "GET" and path == "/api/tasks":
            return 200, {"tasks": [t.to_dict() for t in self.store.list(principal.organisation_id)]}

        if method == "POST" and path == "/api/tasks":
            payload = _parse_json_object(body)
            title = str(payload.get("title") or "").strip() if payload is not None else ""
            if not title:
                return 400, {"error": "title_required"}
            now = _fmt_ts(datetime.now(UTC))
            task = self.store.create(
                Task(
                    id=f"task-{uuid.uuid4().hex}",
                    organisationId=principal.organisation_id,
                    title=title,
                    completed=False,
                    createdBy=principal.subject,
                    createdAt=now,
                    updatedAt=now,
                )
            )
            return 201, {"task": task.to_dict()}

        if m := re.fullmatch(r"/api/tasks/([^/]+)/complete", path):
            if method == "POST":
                updated = self.store.toggle_complete(principal.organisation_id, unquote(m.group(1)))
                return (200, {"task": updated.to_dict()}) if updated else (404, {"error": "not_found"})

        if m := re.fullmatch(r"/api/tasks/([^/]+)/attachment", path):
            task_id = unquote(m.group(1))
            task = self.store.get(principal.organisation_id, task_id)
            if task is None:
                return 404, {"error": "not_found"}
            if method == "POST":
                parsed = _parse_attachment(headers, body)
                if parsed is None:
                    return 400, {"error": "invalid_attachment"}
                filename, content_type, data = parsed
                uploaded = self.client.app.files.upload_file(
                    principal.organisation_id,
                    data,
                    profile="document",
                    filename=filename,
                    declared_content_type=content_type,
                )
                updated = self.store.set_attachment(
                    principal.organisation_id, task.id, uploaded["fileId"], uploaded["originalFilename"]
                )
                return (200, {"task": updated.to_dict()}) if updated else (404, {"error": "not_found"})
            if method == "GET":
                if not task.attachmentFileId:
                    return 404, {"error": "not_found"}
                grant = self.client.app.files.create_download_grant(
                    principal.organisation_id,
                    task.attachmentFileId,
                    {"disposition": "attachment", "ttlSeconds": 300},
                )
                return 200, {"downloadUrl": grant["downloadUrl"]}

        if m := re.fullmatch(r"/api/tasks/([^/]+)/remind", path):
            if method == "POST":
                task = self.store.get(principal.organisation_id, unquote(m.group(1)))
                if task is None:
                    return 404, {"error": "not_found"}
                payload = _parse_json_object(body)
                recipient = str(payload.get("recipientEmail") or "").strip() if payload is not None else ""
                if not recipient:
                    return 400, {"error": "recipient_email_required"}
                sent = send_task_reminder(self.client, task, recipient)
                return 200, {"notificationId": sent["notificationId"]}

        if m := re.fullmatch(r"/api/tasks/([^/]+)/notify", path):
            if method == "POST":
                if not _is_admin(principal):
                    return 403, {"error": "administrator_required"}
                task = self.store.get(principal.organisation_id, unquote(m.group(1)))
                if task is None:
                    return 404, {"error": "not_found"}
                payload = _parse_json_object(body)
                recipient = str(payload.get("recipientEmail") or "").strip() if payload is not None else ""
                if not recipient:
                    return 400, {"error": "recipient_email_required"}
                sent = send_task_reminder(self.client, task, recipient)
                return 202, {"status": sent["status"], "notificationId": sent["notificationId"]}

        if m := re.fullmatch(r"/api/tasks/([^/]+)", path):
            task_id = unquote(m.group(1))
            if method == "PATCH":
                payload = _parse_json_object(body)
                if payload is None:
                    return 400, {"error": "invalid_json"}
                title: str | None = None
                completed: bool | None = None
                if "title" in payload and payload["title"] is not None:
                    title = str(payload["title"]).strip()
                    if not title:
                        return 400, {"error": "title_required"}
                if "completed" in payload and payload["completed"] is not None:
                    if not isinstance(payload["completed"], bool):
                        return 400, {"error": "invalid_completed"}
                    completed = payload["completed"]
                updated = self.store.update(
                    principal.organisation_id,
                    task_id,
                    title=title,
                    completed=completed,
                )
                return (200, {"task": updated.to_dict()}) if updated else (404, {"error": "not_found"})
            if method == "DELETE":
                if not _is_admin(principal):
                    return 403, {"error": "administrator_required"}
                return (204, None) if self.store.delete(principal.organisation_id, task_id) else (404, {"error": "not_found"})

        return 404, {"error": "not_found"}


def create_store_from_env() -> TaskStore:
    dsn = os.environ.get("DATABASE_URL", "").strip()
    if dsn:
        return PostgresTaskStore(dsn)
    return MemoryTaskStore()


def create_http_server(app: TaskApp, host: str = "0.0.0.0", port: int = 8080) -> ThreadingHTTPServer:
    class ReusableThreadingHTTPServer(ThreadingHTTPServer):
        allow_reuse_address = True

    class Handler(BaseHTTPRequestHandler):
        def _dispatch(self) -> None:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length) if length > 0 else b""
            hdrs = {k.lower(): v for k, v in self.headers.items()}
            if self.path.startswith(f"{APP_USER_GATEWAY_PREFIX}/"):
                answer = app.handle_custd(self.command, self.path, hdrs, raw)
                self._reply(answer.status, answer.body, answer.headers)
                return
            try:
                status, payload = app.handle(self.command, self.path.split("?", 1)[0], hdrs, raw)
            except Exception:
                status, payload = 500, {"error": "internal_error"}
            encoded = json.dumps(payload).encode("utf-8") if payload is not None else b""
            self._reply(status, encoded, {"Content-Type": "application/json"} if encoded else {})

        def _reply(self, status: int, body: bytes, headers: Mapping[str, str]) -> None:
            self.send_response(status)
            for name, value in headers.items():
                self.send_header(name, value)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        do_GET = _dispatch
        do_POST = _dispatch
        do_PUT = _dispatch
        do_PATCH = _dispatch
        do_DELETE = _dispatch

        def log_message(self, *args: Any) -> None:
            return None

    return ReusableThreadingHTTPServer((host, port), Handler)


def run_server() -> None:
    store = create_store_from_env()
    app = TaskApp(CustdClient.from_environment(), store)
    port = int(os.environ.get("PORT", "8080"))
    httpd = create_http_server(app, "0.0.0.0", port)

    def _handle_shutdown(_signum: int, _frame: Any) -> None:
        threading.Thread(target=httpd.shutdown, daemon=True).start()

    signal.signal(signal.SIGINT, _handle_shutdown)
    signal.signal(signal.SIGTERM, _handle_shutdown)
    print(f"app-starter Python server listening on 0.0.0.0:{port} (storage={store.storage_name})", flush=True)
    try:
        httpd.serve_forever()
    finally:
        httpd.server_close()
        store.close()


if __name__ == "__main__":
    run_server()
