"""End-to-end tests of AppClient Steps 2–6 sub-clients with FakeCustd."""

from __future__ import annotations

import pathlib
import sys
import unittest
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import CustdClient
from custd.testing import FakeCustd


class TestFakeCustdSteps2To6(unittest.TestCase):
    def test_steps_2_to_6_end_to_end(self) -> None:
        fake = FakeCustd()
        client = fake.client()
        org_id = "org-1"

        # Step 2: Teams
        fake.add_org_member(org_id, {"membershipId": "mem-1", "subject": "user-1", "role": "owner"})
        inv = client.app.teams.create_invitation(org_id, {"email": "new@example.com", "role": "member"})
        self.assertTrue(inv["inviteToken"])
        members = client.app.teams.list_members(org_id)
        self.assertEqual(len(members["members"]), 1)
        self.assertEqual(len(members["invitations"]), 1)
        client.app.teams.update_member_roles(org_id, "mem-1", {"role": "admin"})
        orgs = client.app.teams.list_principal_organisations("user-1")
        self.assertEqual(len(orgs["organisations"]), 1)
        client.app.teams.revoke_invitation(org_id, inv["invitation"]["invitationId"])
        client.app.teams.remove_member(org_id, "mem-1")

        # Step 3: Notification Centre
        notif = client.app.inbox.notify(
            {
                "sourceKey": "src-1",
                "recipientSubject": "user-1",
                "eventKey": "welcome",
                "title": "Hello",
                "body": "World",
            }
        )
        self.assertTrue(notif.get("notificationId"))
        inbox = client.app.inbox.list("user-1", unread_only=True)
        self.assertEqual(inbox["unreadCount"], 1)
        client.app.inbox.mark_read("user-1", str(notif.get("notificationId") or ""))
        client.app.inbox.mark_all_read("user-1")
        client.app.inbox.update_preferences("user-1", {"quietHoursEnabled": True, "timezone": "UTC"})
        prefs = client.app.inbox.get_preferences("user-1")
        self.assertTrue(prefs["quietHoursEnabled"])

        # Step 4: API Keys, Org Audit, Webhooks, Durable Jobs
        created_key = client.app.api_keys.create(org_id, {"name": "CI", "scopes": ["read"]})
        self.assertTrue(created_key["rawKey"])
        self.assertTrue(client.app.api_keys.verify(created_key["rawKey"])["valid"])
        client.app.api_keys.revoke(org_id, created_key["key"]["id"])
        self.assertFalse(client.app.api_keys.verify(created_key["rawKey"])["valid"])

        client.app.audit.record_environment_events(
            {
                "events": [
                    {
                        "eventId": "ev-1",
                        "action": "doc.update",
                        "resourceType": "doc",
                        "outcome": "success",
                        "occurredAt": "2026-01-01T00:00:00Z",
                    }
                ]
            }
        )
        org_audit = client.app.audit.list_org_events(org_id, action="doc.update")
        self.assertEqual(len(org_audit["events"]), 1)

        wh = client.app.webhooks.create(org_id, {"url": "https://customer.example/hook", "events": ["invoice.paid"]})
        self.assertTrue(wh["signingSecret"])
        emitted = client.app.webhooks.emit(org_id, {"eventType": "invoice.paid", "payload": {"id": "1"}})
        self.assertEqual(emitted["matchedCount"], 1)
        client.app.webhooks.replay_delivery(org_id, emitted["deliveries"][0]["id"])
        client.app.webhooks.delete(org_id, wh["id"])

        job = client.app.jobs.enqueue({"jobKey": "sync", "targetUrl": "https://app.example/jobs/sync"})
        self.assertEqual(job["status"], "queued")
        self.assertEqual(client.app.jobs.cancel(job["id"])["status"], "cancelled")
        self.assertEqual(client.app.jobs.retry(job["id"])["status"], "queued")

        # Step 5: Plans, Entitlements, Feature Flags
        client.app.entitlements.upsert_plan("pro", {"name": "Pro", "features": ["sso"], "limits": {"seats": 5}})
        client.app.entitlements.upsert_org_plan(org_id, {"planKey": "pro"})
        self.assertTrue(client.app.entitlements.may(org_id, "sso"))
        self.assertFalse(client.app.entitlements.may(org_id, "enterprise"))
        client.app.feature_flags.upsert(
            "dark_mode", {"description": "Dark mode", "defaultEnabled": False, "orgOverrides": {org_id: True}}
        )
        self.assertTrue(client.app.feature_flags.is_enabled(org_id, "dark_mode"))

        # Step 6: Search, CSV Import/Export, PDF
        client.app.search.index_documents(
            org_id,
            {
                "documents": [
                    {
                        "docId": "d1",
                        "entityType": "invoice",
                        "title": "Acme Invoice",
                        "body": "Total $50",
                        "requiredPermissions": ["billing.read"],
                    }
                ]
            },
        )
        hits = client.app.search.query(org_id, {"query": "Acme", "callerPermissions": ["billing.read"]})
        self.assertEqual(hits["total"], 1)

        imp = client.app.imports.create(org_id, {"filename": "contacts.csv", "csvContent": "email\na@example.com\n"})
        self.assertEqual(imp["totalRows"], 1)
        client.app.imports.commit(org_id, imp["importId"])
        client.app.imports.undo(org_id, imp["importId"])
        exported = client.app.imports.export_csv(
            org_id,
            {
                "filename": "out.csv",
                "columns": ["note"],
                "rows": [{"note": "=SUM(A1:A2)"}],
                "neutralizeFormulas": True,
            },
        )
        self.assertIn("'=SUM(A1:A2)", exported.csv)

        client.app.pdf.publish_template({"templateKey": "invoice", "name": "Invoice", "htmlTemplate": "<h1>Hi</h1>"})
        pdf = client.app.pdf.render({"templateKey": "invoice"})
        self.assertGreater(pdf["byteSize"], 0)

    def test_entitlements_fail_open_when_custd_unreachable(self) -> None:
        def failing_transport(*_args: Any, **_kwargs: Any) -> Any:
            raise ConnectionError("network down")

        client = CustdClient(
            base_url="https://api.custd.test",
            token="fake-token",
            admin_transport=failing_transport,
            environment_id="env-1",
        )
        decision = client.app.entitlements.check_cached("org-1", {"feature": "sso"})
        self.assertTrue(decision["allowed"])
        self.assertEqual(decision["reason"], "fail_open_unavailable")


if __name__ == "__main__":
    unittest.main()
