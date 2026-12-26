"""Offline unit tests for the Python starter server using custd.testing.FakeCustd."""

from __future__ import annotations

import json
import unittest

from custd import CustdClient
from custd.testing import FakeCustd
from server import MemoryTaskStore, TaskApp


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

        admin_a = fake.mint_token(subject="user-a", organisation_id="org-alpha", role="administrator", roles=["administrator"])
        member_b = fake.mint_token(subject="user-b", organisation_id="org-beta", role="member", roles=["member"])

        status, created = app.handle(
            "POST",
            "/api/tasks",
            {"authorization": f"Bearer {admin_a}"},
            json.dumps({"title": "Prepare monthly audit"}).encode("utf-8"),
        )
        self.assertEqual(status, 201)
        assert created is not None
        task_id = created["id"]

        up_status, updated = app.handle(
            "POST",
            f"/api/tasks/{task_id}/attachment",
            {"authorization": f"Bearer {admin_a}", "x-filename": "audit.txt", "content-type": "text/plain"},
            b"audit notes",
        )
        self.assertEqual(up_status, 200)
        assert updated is not None
        self.assertEqual(updated["attachmentFilename"], "audit.txt")

        notify_status, _ = app.handle(
            "POST",
            f"/api/tasks/{task_id}/notify",
            {"authorization": f"Bearer {admin_a}"},
            json.dumps({"recipientEmail": "ops@alpha.test"}).encode("utf-8"),
        )
        self.assertEqual(notify_status, 202)
        self.assertEqual(len(fake.sent_notifications), 1)

        # Org B cannot see Org A's tasks or trigger admin notifications.
        b_status, b_list = app.handle("GET", "/api/tasks", {"authorization": f"Bearer {member_b}"})
        self.assertEqual(b_status, 200)
        assert b_list is not None
        self.assertEqual(b_list["tasks"], [])

        denied_status, _ = app.handle(
            "POST",
            f"/api/tasks/{task_id}/notify",
            {"authorization": f"Bearer {member_b}"},
            json.dumps({"recipientEmail": "ops@beta.test"}).encode("utf-8"),
        )
        self.assertEqual(denied_status, 403)


if __name__ == "__main__":
    unittest.main()
