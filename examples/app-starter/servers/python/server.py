"""Shared task list server using CustdClient.from_environment() and offline JWT verification."""

from __future__ import annotations

import json
import os
import re
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Protocol

from custd import ApplicationPrincipal, CustdClient


@dataclass
class Task:
    id: str
    organisationId: str
    title: str
    completed: bool
    createdBy: str
    createdAt: str
    updatedAt: str
    attachmentFileId: str = ""
    attachmentFilename: str = ""


class TaskStore(Protocol):
    def list(self, org_id: str) -> list[Task]: ...
    def create(self, task: Task) -> Task: ...
    def toggle_complete(self, org_id: str, task_id: str) -> Task | None: ...
    def set_attachment(self, org_id: str, task_id: str, file_id: str, filename: str) -> Task | None: ...
    def get(self, org_id: str, task_id: str) -> Task | None: ...
    def delete(self, org_id: str, task_id: str) -> bool: ...


class MemoryTaskStore:
    def __init__(self) -> None:
        self._rows: dict[str, Task] = {}

    def list(self, org_id: str) -> list[Task]:
        return [t for t in self._rows.values() if t.organisationId == org_id]

    def create(self, task: Task) -> Task:
        self._rows[task.id] = task
        return task

    def toggle_complete(self, org_id: str, task_id: str) -> Task | None:
        task = self._rows.get(task_id)
        if task is None or task.organisationId != org_id:
            return None
        task.completed = not task.completed
        task.updatedAt = datetime.now(UTC).isoformat()
        return task

    def set_attachment(self, org_id: str, task_id: str, file_id: str, filename: str) -> Task | None:
        task = self._rows.get(task_id)
        if task is None or task.organisationId != org_id:
            return None
        task.attachmentFileId = file_id
        task.attachmentFilename = filename
        task.updatedAt = datetime.now(UTC).isoformat()
        return task

    def get(self, org_id: str, task_id: str) -> Task | None:
        task = self._rows.get(task_id)
        return task if task is not None and task.organisationId == org_id else None

    def delete(self, org_id: str, task_id: str) -> bool:
        task = self._rows.get(task_id)
        if task is None or task.organisationId != org_id:
            return False
        del self._rows[task_id]
        return True


def send_task_reminder(client: CustdClient, task: Task, recipient_email: str) -> dict[str, Any]:
    """Send a task reminder email through Custd in fewer than 10 lines."""
    return dict(
        client.app.notifications.send_app_notification(
            client.app.environment_id,
            {
                "templateKey": "task_reminder",
                "sourceKey": f"task-reminder:{task.id}:{recipient_email}",
                "recipientEmail": recipient_email,
                "variables": {"taskTitle": task.title},
            },
        )
    )


def _is_admin(principal: ApplicationPrincipal) -> bool:
    return principal.role == "administrator" or "administrator" in principal.roles


class TaskApp:
    def __init__(self, client: CustdClient, store: TaskStore) -> None:
        self.client = client
        self.verifier = client.app.verifier()
        self.store = store
        self._seq = 0

    def handle(
        self,
        method: str,
        path: str,
        headers: dict[str, str],
        body: bytes = b"",
    ) -> tuple[int, dict[str, Any] | None]:
        if method == "GET" and path == "/healthz":
            return 200, {"status": "ok"}

        auth = headers.get("authorization", "")
        token = auth[7:].strip() if auth.lower().startswith("bearer ") else ""
        try:
            principal = self.verifier.verify(token)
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
            return 200, {"tasks": [asdict(t) for t in self.store.list(principal.organisation_id)]}

        if method == "POST" and path == "/api/tasks":
            payload = json.loads(body.decode("utf-8") or "{}")
            title = str(payload.get("title") or "").strip()
            if not title:
                return 400, {"error": "title_required"}
            self._seq += 1
            now = datetime.now(UTC).isoformat()
            task = self.store.create(
                Task(
                    id=f"task-{self._seq}",
                    organisationId=principal.organisation_id,
                    title=title,
                    completed=False,
                    createdBy=principal.subject,
                    createdAt=now,
                    updatedAt=now,
                )
            )
            return 201, asdict(task)

        if m := re.fullmatch(r"/api/tasks/([^/]+)/complete", path):
            if method == "POST":
                updated = self.store.toggle_complete(principal.organisation_id, m.group(1))
                return (200, asdict(updated)) if updated else (404, {"error": "not_found"})

        if m := re.fullmatch(r"/api/tasks/([^/]+)/attachment", path):
            task = self.store.get(principal.organisation_id, m.group(1))
            if task is None:
                return 404, {"error": "not_found"}
            if method == "POST":
                filename = headers.get("x-filename") or "attachment.bin"
                uploaded = self.client.app.files.upload_file(
                    principal.organisation_id,
                    body,
                    profile="document",
                    filename=filename,
                    declared_content_type=headers.get("content-type") or "application/octet-stream",
                )
                updated = self.store.set_attachment(
                    principal.organisation_id, task.id, uploaded["fileId"], uploaded["originalFilename"]
                )
                return (200, asdict(updated)) if updated else (404, {"error": "not_found"})
            if method == "GET":
                if not task.attachmentFileId:
                    return 404, {"error": "not_found"}
                grant = self.client.app.files.create_download_grant(
                    principal.organisation_id,
                    task.attachmentFileId,
                    {"disposition": "attachment", "ttlSeconds": 300},
                )
                return 200, {"downloadUrl": grant["downloadUrl"]}

        if m := re.fullmatch(r"/api/tasks/([^/]+)/notify", path):
            if method == "POST":
                if not _is_admin(principal):
                    return 403, {"error": "administrator_required"}
                task = self.store.get(principal.organisation_id, m.group(1))
                if task is None:
                    return 404, {"error": "not_found"}
                payload = json.loads(body.decode("utf-8") or "{}")
                recipient = str(payload.get("recipientEmail") or "").strip()
                if not recipient:
                    return 400, {"error": "recipient_email_required"}
                sent = send_task_reminder(self.client, task, recipient)
                return 202, {"status": sent["state"], "sourceKey": sent["sourceKey"]}

        if m := re.fullmatch(r"/api/tasks/([^/]+)", path):
            if method == "DELETE":
                if not _is_admin(principal):
                    return 403, {"error": "administrator_required"}
                return (204, None) if self.store.delete(principal.organisation_id, m.group(1)) else (404, {"error": "not_found"})

        return 404, {"error": "not_found"}


def run_server() -> None:
    app = TaskApp(CustdClient.from_environment(), MemoryTaskStore())
    port = int(os.environ.get("PORT", "8080"))

    class Handler(BaseHTTPRequestHandler):
        def _dispatch(self) -> None:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length) if length > 0 else b""
            hdrs = {k.lower(): v for k, v in self.headers.items()}
            status, payload = app.handle(self.command, self.path.split("?", 1)[0], hdrs, raw)
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            if payload is not None:
                self.wfile.write(json.dumps(payload).encode("utf-8"))

        do_GET = _dispatch
        do_POST = _dispatch
        do_DELETE = _dispatch

    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()


if __name__ == "__main__":
    run_server()
