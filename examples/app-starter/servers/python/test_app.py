"""Run with: python3 -m unittest

A fake Custd and the memory store, so these tests need no network and no database.
"""

import asyncio
import json
import sys
import unittest
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).with_name(".hosting-deps")))

from app import create_app
from custd import CustdClient
from custd.testing import FakeCustd
from digest import run_daily_digest
from store import MemoryTaskStore, Task


class AppTest(unittest.TestCase):
    def setUp(self) -> None:
        self.fake = FakeCustd()
        client = CustdClient.from_environment(
            self.fake.environment(),
            transport=self.fake.ingest_transport,
            admin_transport=self.fake.admin_transport,
            token_transport=self.fake.token_transport,
            jwks_fetcher=self.fake.jwks_fetcher,
        )
        self.app = create_app(client, MemoryTaskStore())

    def sign_in(self, organisation: str) -> str:
        return self.fake.mint_token(subject="user-1", organisation_id=organisation, role="member", roles=["member"])

    def request(self, token: str, method: str, path: str, body: str = "") -> tuple[int, Any]:
        sent: list[Any] = []

        async def receive() -> dict[str, Any]:
            return {"type": "http.request", "body": body.encode()}

        async def send(message: Any) -> None:
            sent.append(message)

        scope = {
            "type": "http",
            "method": method,
            "path": path,
            "raw_path": path.encode(),
            "query_string": b"",
            "headers": [(b"authorization", f"Bearer {token}".encode())],
        }
        asyncio.run(self.app(scope, receive, send))
        return sent[0]["status"], json.loads(sent[1]["body"])

    def test_keeps_tasks_inside_one_organisation(self) -> None:
        alpha = self.sign_in("org-alpha")
        status, _ = self.request(alpha, "POST", "/api/tasks", '{"title": "Ship it"}')
        self.assertEqual(status, 201)
        _, own = self.request(alpha, "GET", "/api/tasks")
        self.assertEqual([task["title"] for task in own["tasks"]], ["Ship it"])
        _, other = self.request(self.sign_in("org-beta"), "GET", "/api/tasks")
        self.assertEqual(other, {"tasks": []})

    def test_refusals(self) -> None:
        member = self.sign_in("org-alpha")
        for name, token, method, path, body, expected in [
            ("no sign-in", "", "GET", "/api/tasks", "", 401),
            ("unknown path", member, "GET", "/api/unknown", "", 404),
            ("blank title", member, "POST", "/api/tasks", '{"title": " "}', 400),
            ("not an object", member, "POST", "/api/tasks", "[]", 400),
            ("member deletes", member, "DELETE", "/api/tasks/task-1", "", 403),
        ]:
            with self.subTest(name):
                self.assertEqual(self.request(token, method, path, body)[0], expected)


class DigestTest(unittest.TestCase):
    def test_counts_tasks(self) -> None:
        store, now = MemoryTaskStore(), datetime.now(UTC)
        store.create(Task("task-1", "org-alpha", "Open", False, "user-1", now, now))
        store.create(Task("task-2", "org-alpha", "Done", True, "user-1", now, now))
        report = run_daily_digest(store)
        self.assertEqual((report["totalTasks"], report["openTasks"], report["completedTasks"]), (2, 1, 1))
        self.assertEqual(report["notified"], 0)


if __name__ == "__main__":
    unittest.main()
