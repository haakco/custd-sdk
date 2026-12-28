"""Offline unit tests and optional Postgres integration tests for the Python starter server."""

from __future__ import annotations

import base64
import json
import os
import socket
import subprocess
import sys
import threading
import unittest
import urllib.error
import urllib.request
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from custd import CustdClient
from custd.testing import FakeCustd
from server import MemoryTaskStore, PostgresTaskStore, Task, TaskApp, create_http_server, run_daily_digest


class PythonStarterServerTest(unittest.TestCase):
    def test_tasks_org_isolation_files_and_notifications(self) -> None:
        fake = FakeCustd()
        client = CustdClient.from_environment(
            fake.environment(),
            transport=fake.ingest_transport,
            admin_transport=fake.admin_transport,
            token_transport=fake.token_transport,
            jwks_fetcher=fake.jwks_fetcher,
        )
        app = TaskApp(client, MemoryTaskStore())
        httpd = create_http_server(app, "127.0.0.1", 0)
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()

        def request(method: str, path: str, headers: dict[str, str] | None = None, body: Any = None) -> tuple[int, Any]:
            data = json.dumps(body).encode("utf-8") if body is not None else None
            hdrs = dict(headers or {})
            if body is not None and "Content-Type" not in hdrs:
                hdrs["Content-Type"] = "application/json"
            req = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=data, headers=hdrs, method=method)
            try:
                with urllib.request.urlopen(req) as resp:
                    raw = resp.read()
                    return resp.status, json.loads(raw.decode("utf-8")) if raw else None
            except urllib.error.HTTPError as err:
                raw = err.read()
                return err.code, json.loads(raw.decode("utf-8")) if raw else None

        try:
            health_status, health = request("GET", "/healthz")
            self.assertEqual(health_status, 200)
            self.assertEqual(health, {"ok": True, "storage": "memory"})

            admin_a = fake.mint_token(subject="user-a", organisation_id="org-alpha", role="administrator", roles=["administrator"])
            member_b = fake.mint_token(subject="user-b", organisation_id="org-beta", role="member", roles=["member"])

            status, created = request("POST", "/api/tasks", {"Authorization": f"Bearer {admin_a}"}, {"title": "Prepare monthly audit"})
            self.assertEqual(status, 201)
            task_id = created["task"]["id"]

            patch_status, patched = request(
                "PATCH",
                f"/api/tasks/{task_id}",
                {"Authorization": f"Bearer {admin_a}"},
                {"completed": True, "title": "Complete monthly audit"},
            )
            self.assertEqual(patch_status, 200)
            self.assertTrue(patched["task"]["completed"])
            self.assertEqual(patched["task"]["title"], "Complete monthly audit")

            cross_patch_status, _ = request(
                "PATCH",
                f"/api/tasks/{task_id}",
                {"Authorization": f"Bearer {member_b}"},
                {"completed": False},
            )
            self.assertEqual(cross_patch_status, 404)

            up_status, updated = request(
                "POST",
                f"/api/tasks/{task_id}/attachment",
                {"Authorization": f"Bearer {admin_a}"},
                {
                    "filename": "audit.txt",
                    "contentType": "text/plain",
                    "contentBase64": base64.b64encode(b"audit notes").decode("ascii"),
                },
            )
            self.assertEqual(up_status, 200)
            self.assertEqual(updated["task"]["attachmentFilename"], "audit.txt")
            self.assertTrue(updated["task"]["attachmentFileId"])

            remind_status, reminded = request(
                "POST",
                f"/api/tasks/{task_id}/remind",
                {"Authorization": f"Bearer {admin_a}"},
                {"recipientEmail": "ops@alpha.test"},
            )
            self.assertEqual(remind_status, 200)
            self.assertTrue(reminded["notificationId"])

            # Org B cannot see Org A's tasks or trigger admin notifications.
            b_status, b_list = request("GET", "/api/tasks", {"Authorization": f"Bearer {member_b}"})
            self.assertEqual(b_status, 200)
            self.assertEqual(b_list["tasks"], [])

            denied_status, _ = request(
                "POST",
                f"/api/tasks/{task_id}/notify",
                {"Authorization": f"Bearer {member_b}"},
                {"recipientEmail": "ops@beta.test"},
            )
            self.assertEqual(denied_status, 403)
        finally:
            httpd.shutdown()
            httpd.server_close()

    def test_imported_rows_become_tasks_once_and_undo_removes_them(self) -> None:
        fake = FakeCustd()
        client = CustdClient.from_environment(
            fake.environment(),
            transport=fake.ingest_transport,
            admin_transport=fake.admin_transport,
            token_transport=fake.token_transport,
            jwks_fetcher=fake.jwks_fetcher,
        )
        app = TaskApp(client, MemoryTaskStore())
        token = fake.mint_token(subject="user-a", organisation_id="org-alpha", role="member", roles=["member"])
        headers = {"authorization": f"Bearer {token}"}

        def custd(path: str, body: dict[str, Any]) -> dict[str, Any]:
            answer = app.handle_custd("POST", f"/api/custd/csv-imports{path}", headers, json.dumps(body).encode())
            self.assertLess(answer.status, 400, answer.body)
            return dict(json.loads(answer.body))

        def tasks() -> list[dict[str, Any]]:
            _, listed = app.handle("GET", "/api/tasks", headers)
            assert listed is not None
            return list(listed["tasks"])

        created = custd("", {"filename": "t.csv", "csvContent": "title\nPack boxes\nCall the bank\n"})
        for _ in range(2):
            custd(f"/{created['importId']}/commit", {"skipInvalid": True})
        self.assertEqual(sorted(task["title"] for task in tasks()), ["Call the bank", "Pack boxes"])
        self.assertEqual({(t["organisationId"], t["createdBy"]) for t in tasks()}, {("org-alpha", "user-a")})

        custd(f"/{created['importId']}/undo", {})
        self.assertEqual(tasks(), [])

    def test_content_length_validation_body_caps_and_handle_custd_500(self) -> None:
        fake = FakeCustd()
        client = CustdClient.from_environment(
            fake.environment(),
            transport=fake.ingest_transport,
            admin_transport=fake.admin_transport,
            token_transport=fake.token_transport,
            jwks_fetcher=fake.jwks_fetcher,
        )
        app = TaskApp(client, MemoryTaskStore())
        httpd = create_http_server(app, "127.0.0.1", 0)
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        token = fake.mint_token(subject="user-a", organisation_id="org-alpha", role="administrator", roles=["administrator"])

        def send_raw(raw_http: bytes) -> tuple[int, dict[str, Any]]:
            with socket.create_connection(("127.0.0.1", port), timeout=5) as sock:
                sock.sendall(raw_http)
                chunks: list[bytes] = []
                while chunk := sock.recv(65536):
                    chunks.append(chunk)
            resp = b"".join(chunks)
            head, body = resp.split(b"\r\n\r\n", 1)
            status = int(head.split(b"\r\n", 1)[0].split()[1])
            return status, json.loads(body.decode("utf-8"))

        try:
            # Invalid and negative Content-Length return 400 (never ValueError/crash).
            for bad_cl in ("abc", "-5"):
                status, payload = send_raw(
                    f"POST /api/tasks HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n"
                    f"Authorization: Bearer {token}\r\nContent-Length: {bad_cl}\r\nConnection: close\r\n\r\n".encode()
                )
                self.assertEqual(status, 400)
                self.assertEqual(payload["error"], "invalid_content_length")

            # Oversized JSON Content-Length (> 1 MiB) returns 413 immediately without reading body.
            status, payload = send_raw(
                f"POST /api/tasks HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n"
                f"Authorization: Bearer {token}\r\nContent-Type: application/json\r\n"
                f"Content-Length: {1024 * 1024 + 64}\r\nConnection: close\r\n\r\n".encode()
            )
            self.assertEqual(status, 413)
            self.assertEqual(payload["error"], "payload_too_large")

            # Oversized raw attachment (> 10 MiB) returns 413.
            status, payload = send_raw(
                f"POST /api/tasks/t1/attachment HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n"
                f"Authorization: Bearer {token}\r\nContent-Type: application/octet-stream\r\n"
                f"Content-Length: {10 * 1024 * 1024 + 64}\r\nConnection: close\r\n\r\n".encode()
            )
            self.assertEqual(status, 413)

            # Oversized base64 JSON attachment (> 14 MiB) returns 413.
            status, payload = send_raw(
                f"POST /api/tasks/t1/attachment HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n"
                f"Authorization: Bearer {token}\r\nContent-Type: application/json\r\n"
                f"Content-Length: {14 * 1024 * 1024 + 64}\r\nConnection: close\r\n\r\n".encode()
            )
            self.assertEqual(status, 413)

            # Uncaught exception in handle_custd returns structured 500 instead of dropping socket.
            def boom(*_args: Any, **_kwargs: Any) -> Any:
                raise RuntimeError("gateway exploded")

            app.handle_custd = boom  # type: ignore[method-assign]
            status, payload = send_raw(
                f"GET /api/custd/me HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n"
                f"Authorization: Bearer {token}\r\nConnection: close\r\n\r\n".encode()
            )
            self.assertEqual(status, 500)
            self.assertEqual(payload, {"error": "internal_error"})
        finally:
            httpd.shutdown()
            httpd.server_close()

    def test_postgres_store_reconnects_after_connection_drop(self) -> None:
        class FakeDropError(Exception):
            pass

        connect_calls = 0

        class FakeCursor:
            def __init__(self, conn: FakeConn) -> None:
                self._conn = conn
                self._rows: list[tuple[Any, ...]] = []

            def __enter__(self) -> FakeCursor:
                return self

            def __exit__(self, *_args: Any) -> None:
                return None

            def execute(self, sql: str, _params: Any = None) -> None:
                if "SELECT 1" in sql:
                    self._rows = [(1,)]
                    return
                if self._conn.fail_next:
                    self._conn.fail_next = False
                    self._conn.closed = True
                    raise FakeDropError("server closed the connection unexpectedly")
                self._rows = []

            def fetchone(self) -> tuple[Any, ...] | None:
                return self._rows[0] if self._rows else None

            def fetchall(self) -> list[tuple[Any, ...]]:
                return list(self._rows)

        class FakeConn:
            def __init__(self, fail_next: bool) -> None:
                self.fail_next = fail_next
                self.closed = False

            def cursor(self) -> FakeCursor:
                return FakeCursor(self)

            def close(self) -> None:
                self.closed = True

        def fake_connect(_dsn: str, autocommit: bool = True) -> FakeConn:
            nonlocal connect_calls
            connect_calls += 1
            assert autocommit is True
            return FakeConn(fail_next=(connect_calls == 1))

        store = PostgresTaskStore(
            "postgres://unit-test",
            _connect_fn=fake_connect,
            _reconnect_errors=(FakeDropError,),
        )
        try:
            self.assertEqual(connect_calls, 1)
            self.assertEqual(store.list("org-alpha"), [])
            self.assertEqual(connect_calls, 2)
        finally:
            store.close()

    def test_daily_digest_and_cli_flags(self) -> None:
        fake = FakeCustd()
        client = CustdClient.from_environment(
            fake.environment(),
            transport=fake.ingest_transport,
            admin_transport=fake.admin_transport,
            token_transport=fake.token_transport,
            jwks_fetcher=fake.jwks_fetcher,
        )
        store = MemoryTaskStore()
        now = datetime.now(UTC).isoformat().replace("+00:00", "Z")
        store.create(Task("t1", "org-alpha", "Open A", False, "u1", now, now))
        store.create(Task("t2", "org-alpha", "Done A", True, "u1", now, now))
        store.create(Task("t3", "org-beta", "Open B", False, "u2", now, now))

        report = run_daily_digest(store)
        self.assertEqual(report["event"], "daily_digest")
        self.assertEqual(report["storage"], "memory")
        self.assertEqual(report["totalTasks"], 3)
        self.assertEqual(report["openTasks"], 2)
        self.assertEqual(report["completedTasks"], 1)
        self.assertEqual(report["notified"], 0)
        self.assertEqual(
            report["organisations"],
            [
                {"organisationId": "org-alpha", "openCount": 1, "completedCount": 1, "totalCount": 2},
                {"organisationId": "org-beta", "openCount": 1, "completedCount": 0, "totalCount": 1},
            ],
        )

        notified = run_daily_digest(store, client=client, recipient_email="ops@alpha.test")
        self.assertEqual(notified["notified"], 1)

        # CLI --digest and --run-digest exit 0 with JSON output and never bind HTTP.
        server_py = Path(__file__).resolve().parents[1] / "server.py"
        env = {k: v for k, v in os.environ.items() if not k.startswith("CUSTD_") and k != "DATABASE_URL"}
        for flag in ("--digest", "--run-digest"):
            proc = subprocess.run(
                [sys.executable, str(server_py), flag],
                env=env,
                capture_output=True,
                text=True,
                timeout=10,
                check=False,
            )
            self.assertEqual(proc.returncode, 0, proc.stderr)
            parsed = json.loads(proc.stdout.strip().splitlines()[-1])
            self.assertEqual(parsed["event"], "daily_digest")
            self.assertEqual(parsed["storage"], "memory")

    def test_postgres_store_integration(self) -> None:
        dsn = os.environ.get("TEST_DATABASE_URL", "").strip()
        if not dsn:
            self.skipTest("set TEST_DATABASE_URL to run Postgres integration test")

        import psycopg

        migration_sql = (Path(__file__).resolve().parents[3] / "migrations" / "001_tasks.sql").read_text(encoding="utf-8")
        with psycopg.connect(dsn, autocommit=True) as conn:
            conn.execute(migration_sql)

        store = PostgresTaskStore(dsn)
        task_id = f"task-pg-py-{int(datetime.now(UTC).timestamp() * 1000)}"
        try:
            now = datetime.now(UTC).isoformat().replace("+00:00", "Z")
            created = store.create(
                Task(
                    id=task_id,
                    organisationId="org-pg-py-a",
                    title="Persist from Python",
                    completed=False,
                    createdBy="user-py",
                    createdAt=now,
                    updatedAt=now,
                )
            )
            self.assertEqual(created.id, task_id)

            updated = store.update("org-pg-py-a", task_id, title="Updated from Python", completed=True)
            assert updated is not None
            self.assertTrue(updated.completed)
            self.assertEqual(updated.title, "Updated from Python")

            self.assertIsNone(store.get("org-pg-py-b", task_id))
            self.assertIsNone(store.update("org-pg-py-b", task_id, completed=False))

            attached = store.set_attachment("org-pg-py-a", task_id, "file-py-1", "report.csv")
            assert attached is not None
            self.assertEqual(attached.attachmentFileId, "file-py-1")
            self.assertEqual(attached.attachmentFilename, "report.csv")

            imported = Task("task-import-pg-py-1", "org-pg-py-a", "Imported", False, "user-py", now, now)
            store.create_missing([imported])
            store.create_missing([imported])
            store.delete_imported("org-pg-py-b", "pg-py")
            self.assertIsNotNone(store.get("org-pg-py-a", imported.id))
            store.delete_imported("org-pg-py-a", "pg-py")
            self.assertIsNone(store.get("org-pg-py-a", imported.id))
        finally:
            store.delete("org-pg-py-a", task_id)
            store.close()


if __name__ == "__main__":
    unittest.main()
