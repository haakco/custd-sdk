"""End-to-end tests of AppClient Steps 2–6 sub-clients with FakeCustd."""

from __future__ import annotations

import json
import pathlib
import sys
import unittest
from datetime import UTC, datetime, timedelta
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import CustdClient
from custd.errors import RequestError
from custd.testing import FakeCustd


class TestFakeCustdSteps2To6(unittest.TestCase):
    def test_an_organisation_change_that_names_nobody_is_refused(self) -> None:
        fake = FakeCustd()
        fake.add_org_member("org-1", {"membershipId": "mem-1", "subject": "user-1", "permissions": ["read"]})
        app = fake.client().app
        attempts = {
            "invite": lambda: app.teams.create_invitation("org-1", {"email": "a@example.com"}),
            "revoke": lambda: app.teams.revoke_invitation("org-1", "inv-1", actor_subject=""),
            "roles": lambda: app.teams.update_member_roles("org-1", "mem-1", {"role": "member"}),
            "remove": lambda: app.teams.remove_member("org-1", "mem-1", actor_subject=""),
            "key": lambda: app.api_keys.create("org-1", {"name": "CI", "scopes": ["read"]}),
            "key scope": lambda: app.api_keys.create(
                "org-1", {"name": "CI", "scopes": ["read", "write"], "actorSubject": "user-1"}
            ),
        }
        for name, attempt in attempts.items():
            with self.subTest(name), self.assertRaises(RequestError) as refused:
                attempt()
            self.assertEqual(refused.exception.status, 403)
        created = app.api_keys.create("org-1", {"name": "CI", "scopes": ["read"], "actorSubject": "user-1"})
        self.assertEqual(created["key"]["createdBy"], "user-1")

    def test_a_plan_in_use_stays_and_the_job_secret_rotates(self) -> None:
        app = FakeCustd().client().app
        app.entitlements.upsert_plan("pro", {"name": "Pro", "features": [], "limits": {}})
        app.entitlements.upsert_org_plan("org-1", {"planKey": "pro"})
        with self.assertRaises(RequestError) as refused:
            app.entitlements.delete_plan("pro")
        self.assertEqual(refused.exception.status, 409)

        before = app.jobs.signing_secret()
        self.assertNotIn("previousSigningSecret", before)
        self.assertNotIn("previousSigningSecretExpiresAt", before)

        rotated = app.jobs.rotate_signing_secret()
        self.assertNotEqual(rotated["signingSecret"], before["signingSecret"])
        self.assertEqual(rotated.get("previousSigningSecret"), before["signingSecret"])
        expires_raw = rotated.get("previousSigningSecretExpiresAt")
        self.assertIsInstance(expires_raw, str)
        expires_at = datetime.fromisoformat(str(expires_raw).replace("Z", "+00:00"))
        remaining = expires_at - datetime.now(UTC)
        self.assertGreater(remaining, timedelta(hours=23))
        self.assertLess(remaining, timedelta(hours=25))
        self.assertEqual(app.jobs.signing_secret(), rotated)

    def test_steps_2_to_6_end_to_end(self) -> None:
        fake = FakeCustd()
        client = fake.client()
        org_id = "org-1"

        # Step 2: Teams
        fake.add_org_member(
            org_id,
            {
                "membershipId": "mem-1",
                "subject": "user-1",
                "role": "administrator",
                "email": "ada@example.com",
                "emailVerified": True,
            },
        )
        fake.add_org_member(
            org_id,
            {
                "membershipId": "mem-2",
                "subject": "user-2",
                "role": "member",
                "email": "bob@example.com",
                "emailVerified": True,
            },
        )
        inv = client.app.teams.create_invitation(
            org_id, {"email": "new@example.com", "role": "member", "actorSubject": "user-1"}
        )
        self.assertTrue(inv["inviteToken"])
        members = client.app.teams.list_members(org_id)
        self.assertEqual([member.get("email") for member in members["members"]], ["ada@example.com", "bob@example.com"])
        self.assertEqual(len(members["invitations"]), 1)
        client.app.teams.update_member_roles(org_id, "mem-2", {"role": "viewer", "actorSubject": "user-1"})
        orgs = client.app.teams.list_principal_organisations("user-1")
        self.assertEqual(len(orgs["organisations"]), 1)
        client.app.teams.revoke_invitation(org_id, inv["invitation"]["invitationId"], actor_subject="user-1")
        client.app.teams.remove_member(org_id, "mem-2", actor_subject="user-1")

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
        created_key = client.app.api_keys.create(
            org_id, {"name": "CI", "scopes": ["read"], "actorSubject": "user-1"}
        )
        self.assertTrue(created_key["rawKey"])
        self.assertTrue(client.app.api_keys.verify(created_key["rawKey"])["valid"])
        client.app.api_keys.revoke(org_id, created_key["key"]["id"], actor_subject="user-1")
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
        fake.set_job_status(job["id"], "needs_attention")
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

    def test_entitlements_401_and_403_never_serve_cache(self) -> None:
        for status in (401, 403):
            phase = ["allow"]
            clock = [1000.0]

            def transport(*_args: Any, _status: int = status, _phase: list[str] = phase, **_kwargs: Any) -> Any:
                if _phase[0] == "allow":
                    return {
                        "status": 200,
                        "body": json.dumps(
                            {
                                "allowed": True,
                                "reason": "allowed",
                                "planKey": "pro",
                                "status": "active",
                                "cacheTtlSeconds": 60,
                            }
                        ),
                        "headers": {"content-type": "application/json"},
                    }
                return {
                    "status": _status,
                    "body": json.dumps({"title": "auth failed", "status": _status}),
                    "headers": {"content-type": "application/problem+json"},
                }

            client = CustdClient(
                base_url="https://api.custd.test",
                token="fake-token",
                admin_transport=transport,
                environment_id="env-1",
            )

            def _now(_clock: list[float] = clock) -> float:
                return _clock[0]

            client.app.entitlements._now = _now

            first = client.app.entitlements.check_cached("org-1", {"feature": "sso"})
            self.assertTrue(first["allowed"])

            clock[0] += 61.0
            phase[0] = "denied"

            with self.assertRaises(RequestError) as ctx:
                client.app.entitlements.check_cached("org-1", {"feature": "sso"})
            self.assertEqual(ctx.exception.status, status)
            with self.assertRaises(RequestError) as may_ctx:
                client.app.entitlements.may("org-1", "sso")
            self.assertEqual(may_ctx.exception.status, status)

    def test_entitlements_warm_cache_serves_stale_on_503_and_network_error(self) -> None:
        for mode in ("503", "network"):
            phase = ["allow"]
            clock = [1000.0]

            def transport(*_args: Any, _mode: str = mode, _phase: list[str] = phase, **_kwargs: Any) -> Any:
                if _phase[0] == "allow":
                    return {
                        "status": 200,
                        "body": json.dumps(
                            {
                                "allowed": True,
                                "reason": "allowed",
                                "planKey": "pro",
                                "status": "active",
                                "cacheTtlSeconds": 60,
                            }
                        ),
                        "headers": {"content-type": "application/json"},
                    }
                if _mode == "503":
                    return {
                        "status": 503,
                        "body": json.dumps({"title": "unavailable", "status": 503}),
                        "headers": {"content-type": "application/problem+json"},
                    }
                raise ConnectionError("network down")

            client = CustdClient(
                base_url="https://api.custd.test",
                token="fake-token",
                admin_transport=transport,
                environment_id="env-1",
            )

            def _now(_clock: list[float] = clock) -> float:
                return _clock[0]

            client.app.entitlements._now = _now

            first = client.app.entitlements.check_cached("org-1", {"feature": "sso"})
            self.assertTrue(first["allowed"])

            clock[0] += 61.0
            phase[0] = "outage"

            stale = client.app.entitlements.check_cached("org-1", {"feature": "sso"})
            self.assertTrue(stale["allowed"])
            self.assertEqual(stale["reason"], "stale_cache_unavailable")
            self.assertTrue(client.app.entitlements.may("org-1", "sso"))

    def test_entitlements_report_an_outage_instead_of_an_expired_denial_and_stay_bounded(self) -> None:
        clock = [1000.0]
        answers = {"status": 200, "calls": 0}

        def transport(*_args: Any, **_kwargs: Any) -> Any:
            answers["calls"] += 1
            decision = {"allowed": False, "reason": "not_in_plan", "planKey": "pro", "cacheTtlSeconds": 60}
            body = {**decision, "status": "active"} if answers["status"] == 200 else {"status": 503}
            headers = {"content-type": "application/json"}
            return {"status": answers["status"], "body": json.dumps(body), "headers": headers}

        client = CustdClient(
            base_url="https://api.custd.test", token="fake-token", admin_transport=transport, environment_id="env-1"
        )
        entitlements = client.app.entitlements
        entitlements._now = lambda: clock[0]

        for usage in range(10_001):
            entitlements.check_cached("org-1", {"limitKey": "seats", "currentUsage": usage})
        self.assertEqual(len(entitlements._cache), 10_000)
        answers["calls"] = 0
        entitlements.check_cached("org-1", {"limitKey": "seats", "currentUsage": 10_000})
        self.assertEqual(answers["calls"], 0)

        answers["status"] = 503
        clock[0] += 61.0
        with self.assertRaises(RequestError):
            entitlements.check_cached("org-1", {"limitKey": "seats", "currentUsage": 10_000})

    def test_search_refuses_a_document_that_does_not_say_who_may_see_it(self) -> None:
        search = FakeCustd().client().app.search
        document: Any = {"docId": "d1", "entityType": "note", "title": "Plan", "body": "Text"}
        with self.assertRaises(RequestError) as refused:
            search.index_documents("org-1", {"documents": [document]})
        self.assertEqual(refused.exception.status, 422)

    def test_entitlements_cold_cache_fails_closed_on_503_and_network_error(self) -> None:
        for mode in ("503", "network"):

            def failing_transport(*_args: Any, _mode: str = mode, **_kwargs: Any) -> Any:
                if _mode == "503":
                    return {
                        "status": 503,
                        "body": json.dumps({"title": "unavailable", "status": 503}),
                        "headers": {"content-type": "application/problem+json"},
                    }
                raise ConnectionError("network down")

            client = CustdClient(
                base_url="https://api.custd.test",
                token="fake-token",
                admin_transport=failing_transport,
                environment_id="env-1",
            )
            with self.assertRaises((RequestError, ConnectionError)):
                client.app.entitlements.check_cached("org-1", {"feature": "sso"})
            with self.assertRaises((RequestError, ConnectionError)):
                client.app.entitlements.may("org-1", "sso")

    def test_fake_custd_notify_realistic_routing_and_quiet_hours(self) -> None:
        fake = FakeCustd()
        client = fake.client()

        # Email missing recipientEmail skips and falls through to SMS, returning queued.
        sms_fallback = client.app.inbox.notify(
            {
                "sourceKey": "src-sms-1",
                "recipientSubject": "patient-1",
                "eventKey": "appointment.reminder",
                "title": "Reminder",
                "body": "Appointment tomorrow",
                "recipientPhone": "+27820001111",
                "preferredChannels": ["email", "sms"],
            }
        )
        self.assertEqual(sms_fallback["status"], "queued")
        self.assertEqual(sms_fallback.get("chosenChannel"), "sms")
        self.assertTrue(sms_fallback.get("notificationId"))
        self.assertEqual(
            sms_fallback["attempts"],
            [
                {"channel": "email", "outcome": "skipped", "reason": "missing_recipient_email"},
                {"channel": "sms", "outcome": "queued", "deliveryId": sms_fallback["notificationId"]},
            ],
        )

        # Email succeeds with status="queued".
        email_queued = client.app.inbox.notify(
            {
                "sourceKey": "src-email-1",
                "recipientSubject": "patient-2",
                "eventKey": "appointment.reminder",
                "title": "Reminder",
                "body": "Appointment tomorrow",
                "recipientEmail": "patient@example.com",
                "preferredChannels": ["email"],
            }
        )
        self.assertEqual(email_queued["status"], "queued")
        self.assertEqual(email_queued.get("chosenChannel"), "email")
        self.assertTrue(email_queued.get("notificationId"))
        self.assertEqual(
            email_queued["attempts"],
            [{"channel": "email", "outcome": "queued", "deliveryId": email_queued["notificationId"]}],
        )

        # Missing templateKey and body skips all channels and returns failed with empty chosenChannel/notificationId.
        failed = client.app.inbox.notify(
            {
                "sourceKey": "src-fail-1",
                "recipientSubject": "patient-3",
                "eventKey": "appointment.reminder",
                "title": "Reminder",
                "body": "",
                "recipientEmail": "patient@example.com",
                "recipientPhone": "+27820001111",
                "preferredChannels": ["email", "sms"],
            }
        )
        self.assertEqual(failed["status"], "failed")
        self.assertEqual(failed.get("chosenChannel"), "")
        self.assertEqual(failed.get("notificationId"), "")
        self.assertEqual(
            failed["attempts"],
            [
                {"channel": "email", "outcome": "skipped", "reason": "missing_template"},
                {"channel": "sms", "outcome": "skipped", "reason": "missing_template"},
            ],
        )

        # in_app delivers immediately with deliveryId == notificationId.
        in_app = client.app.inbox.notify(
            {
                "sourceKey": "src-inapp-1",
                "recipientSubject": "patient-4",
                "eventKey": "welcome",
                "title": "Welcome",
                "body": "Hello",
                "preferredChannels": ["in_app"],
            }
        )
        self.assertEqual(in_app["status"], "delivered")
        self.assertEqual(in_app.get("chosenChannel"), "in_app")
        self.assertTrue(in_app.get("notificationId"))
        self.assertEqual(
            in_app["attempts"],
            [{"channel": "in_app", "outcome": "delivered", "deliveryId": in_app["notificationId"]}],
        )

        # Quiet hours (non-urgent) schedules at most one external channel (never both email and sms).
        now_utc = datetime.now(UTC)
        qh_start = (now_utc - timedelta(hours=1)).strftime("%H:%M")
        qh_end = (now_utc + timedelta(hours=2)).strftime("%H:%M")
        client.app.inbox.update_preferences(
            "patient-quiet",
            {
                "quietHoursEnabled": True,
                "quietHoursStart": qh_start,
                "quietHoursEnd": qh_end,
                "timezone": "UTC",
            },
        )
        quiet_res = client.app.inbox.notify(
            {
                "sourceKey": "src-quiet-1",
                "recipientSubject": "patient-quiet",
                "eventKey": "appointment.reminder",
                "title": "Reminder",
                "body": "See you soon",
                "recipientEmail": "quiet@example.com",
                "recipientPhone": "+27820002222",
                "preferredChannels": ["email", "sms"],
            }
        )
        self.assertEqual(quiet_res["status"], "deferred_quiet_hours")
        self.assertTrue(quiet_res.get("delayedUntil"))
        self.assertEqual(quiet_res.get("chosenChannel"), "email")
        deferred = [a for a in quiet_res["attempts"] if a["outcome"] == "deferred_quiet_hours"]
        self.assertEqual(len(deferred), 1)
        self.assertEqual(deferred[0]["channel"], "email")

        # Urgent bypasses quiet hours and immediately queues email.
        urgent_res = client.app.inbox.notify(
            {
                "sourceKey": "src-quiet-urgent",
                "recipientSubject": "patient-quiet",
                "eventKey": "security.alert",
                "title": "Urgent",
                "body": "Act now",
                "recipientEmail": "quiet@example.com",
                "recipientPhone": "+27820002222",
                "urgent": True,
                "preferredChannels": ["email", "sms"],
            }
        )
        self.assertEqual(urgent_res["status"], "queued")
        self.assertEqual(urgent_res.get("chosenChannel"), "email")

    def _assert_team_write_refused(self, attempt: Any) -> None:
        with self.assertRaises(RequestError) as refused:
            attempt()
        self.assertEqual(refused.exception.status, 403)
        self.assertEqual(refused.exception.code, "privilege_escalation_refused")

    def test_team_writes_refuse_viewer_and_unprivileged_member_and_non_member(self) -> None:
        fake = FakeCustd()
        org_id = "org-1"
        fake.add_org_member(org_id, {"membershipId": "mem-admin", "subject": "admin-1", "role": "administrator"})
        fake.add_org_member(
            org_id,
            {"membershipId": "mem-member", "subject": "member-1", "role": "member", "permissions": ["read"]},
        )
        fake.add_org_member(org_id, {"membershipId": "mem-member-2", "subject": "member-2", "role": "member"})
        fake.add_org_member(org_id, {"membershipId": "mem-viewer", "subject": "viewer-1", "role": "viewer"})
        fake.add_org_member(org_id, {"membershipId": "mem-viewer-2", "subject": "viewer-2", "role": "viewer"})
        fake.add_org_member("org-other", {"membershipId": "mem-other", "subject": "outsider", "role": "administrator"})
        app = fake.client().app

        viewer_inv = app.teams.create_invitation(
            org_id, {"email": "v@example.com", "role": "viewer", "actorSubject": "admin-1"}
        )["invitation"]["invitationId"]
        member_inv = app.teams.create_invitation(
            org_id, {"email": "m@example.com", "role": "member", "actorSubject": "admin-1"}
        )["invitation"]["invitationId"]

        # Viewer without team.manage is refused on all team writes even against viewers.
        viewer_attempts = {
            "viewer invite viewer": lambda: app.teams.create_invitation(
                org_id, {"email": "v2@example.com", "role": "viewer", "actorSubject": "viewer-1"}
            ),
            "viewer revoke viewer": lambda: app.teams.revoke_invitation(org_id, viewer_inv, actor_subject="viewer-1"),
            "viewer update viewer": lambda: app.teams.update_member_roles(
                org_id, "mem-viewer-2", {"role": "viewer", "actorSubject": "viewer-1"}
            ),
            "viewer remove viewer": lambda: app.teams.remove_member(org_id, "mem-viewer-2", actor_subject="viewer-1"),
        }
        for name, attempt in viewer_attempts.items():
            with self.subTest(name):
                self._assert_team_write_refused(attempt)

        # Member without team.manage is refused on all team writes against members and viewers.
        member_attempts = {
            "member invite member": lambda: app.teams.create_invitation(
                org_id, {"email": "m2@example.com", "role": "member", "actorSubject": "member-1"}
            ),
            "member invite viewer": lambda: app.teams.create_invitation(
                org_id, {"email": "v3@example.com", "role": "viewer", "actorSubject": "member-1"}
            ),
            "member revoke member": lambda: app.teams.revoke_invitation(org_id, member_inv, actor_subject="member-1"),
            "member revoke viewer": lambda: app.teams.revoke_invitation(org_id, viewer_inv, actor_subject="member-1"),
            "member update member": lambda: app.teams.update_member_roles(
                org_id, "mem-member-2", {"role": "viewer", "actorSubject": "member-1"}
            ),
            "member update viewer": lambda: app.teams.update_member_roles(
                org_id, "mem-viewer-2", {"role": "member", "actorSubject": "member-1"}
            ),
            "member remove member": lambda: app.teams.remove_member(org_id, "mem-member-2", actor_subject="member-1"),
            "member remove viewer": lambda: app.teams.remove_member(org_id, "mem-viewer-2", actor_subject="member-1"),
        }
        for name, attempt in member_attempts.items():
            with self.subTest(name):
                self._assert_team_write_refused(attempt)

        # API keys remain allowed for regular members bounded by their permissions (no team.manage required).
        key = app.api_keys.create(org_id, {"name": "Read key", "scopes": ["read"], "actorSubject": "member-1"})
        self.assertEqual(key["key"]["createdBy"], "member-1")
        app.api_keys.revoke(org_id, key["key"]["id"], actor_subject="member-1")

        # Non-member actorSubject (including admin of another org) is refused on all team writes.
        for actor in ("unknown-user", "outsider"):
            non_member_attempts = {
                f"{actor} invite": lambda a=actor: app.teams.create_invitation(
                    org_id, {"email": "x@example.com", "role": "viewer", "actorSubject": a}
                ),
                f"{actor} revoke": lambda a=actor: app.teams.revoke_invitation(org_id, viewer_inv, actor_subject=a),
                f"{actor} update": lambda a=actor: app.teams.update_member_roles(
                    org_id, "mem-viewer-2", {"role": "viewer", "actorSubject": a}
                ),
                f"{actor} remove": lambda a=actor: app.teams.remove_member(org_id, "mem-viewer-2", actor_subject=a),
            }
            for name, attempt in non_member_attempts.items():
                with self.subTest(name):
                    self._assert_team_write_refused(attempt)

    def test_team_writes_member_with_team_manage_bounded_by_role_rank(self) -> None:
        fake = FakeCustd()
        org_id = "org-1"
        fake.add_org_member(org_id, {"membershipId": "mem-admin", "subject": "admin-1", "role": "administrator"})
        fake.add_org_member(
            org_id,
            {"membershipId": "mem-mgr", "subject": "mgr-1", "role": "member", "permissions": ["team.manage"]},
        )
        fake.add_org_member(org_id, {"membershipId": "mem-peer", "subject": "peer-1", "role": "member"})
        fake.add_org_member(org_id, {"membershipId": "mem-viewer", "subject": "viewer-1", "role": "viewer"})
        app = fake.client().app

        admin_inv = app.teams.create_invitation(
            org_id, {"email": "boss@example.com", "role": "administrator", "actorSubject": "admin-1"}
        )["invitation"]["invitationId"]

        # Allowed: invite/revoke/update/remove member and viewer.
        m_inv = app.teams.create_invitation(
            org_id, {"email": "m@example.com", "role": "member", "actorSubject": "mgr-1"}
        )["invitation"]["invitationId"]
        v_inv = app.teams.create_invitation(
            org_id, {"email": "v@example.com", "role": "viewer", "actorSubject": "mgr-1"}
        )["invitation"]["invitationId"]
        app.teams.revoke_invitation(org_id, m_inv, actor_subject="mgr-1")
        app.teams.revoke_invitation(org_id, v_inv, actor_subject="mgr-1")

        app.teams.update_member_roles(org_id, "mem-viewer", {"role": "member", "actorSubject": "mgr-1"})
        app.teams.update_member_roles(org_id, "mem-peer", {"role": "viewer", "actorSubject": "mgr-1"})
        app.teams.remove_member(org_id, "mem-viewer", actor_subject="mgr-1")
        app.teams.remove_member(org_id, "mem-peer", actor_subject="mgr-1")

        # Refused: inviting or modifying an administrator (or granting administrator role).
        fake.add_org_member(org_id, {"membershipId": "mem-target", "subject": "target-1", "role": "member"})
        escalation_attempts = {
            "invite admin role": lambda: app.teams.create_invitation(
                org_id, {"email": "a@example.com", "role": "administrator", "actorSubject": "mgr-1"}
            ),
            "invite admin in roles": lambda: app.teams.create_invitation(
                org_id,
                {
                    "email": "a2@example.com",
                    "role": "member",
                    "roles": ["member", "administrator"],
                    "actorSubject": "mgr-1",
                },
            ),
            "revoke admin invitation": lambda: app.teams.revoke_invitation(org_id, admin_inv, actor_subject="mgr-1"),
            "promote member to admin": lambda: app.teams.update_member_roles(
                org_id, "mem-target", {"role": "administrator", "actorSubject": "mgr-1"}
            ),
            "demote admin": lambda: app.teams.update_member_roles(
                org_id, "mem-admin", {"role": "member", "actorSubject": "mgr-1"}
            ),
            "remove admin": lambda: app.teams.remove_member(org_id, "mem-admin", actor_subject="mgr-1"),
        }
        for name, attempt in escalation_attempts.items():
            with self.subTest(name):
                self._assert_team_write_refused(attempt)

    def test_team_writes_administrator_allowed_on_all_writes(self) -> None:
        fake = FakeCustd()
        org_id = "org-1"
        fake.add_org_member(org_id, {"membershipId": "mem-admin", "subject": "admin-1", "role": "administrator"})
        fake.add_org_member(
            org_id,
            {
                "membershipId": "mem-admin-2",
                "subject": "admin-2",
                "role": "member",
                "roles": ["member", "administrator"],
            },
        )
        fake.add_org_member(org_id, {"membershipId": "mem-member", "subject": "member-1", "role": "member"})
        app = fake.client().app

        admin_inv = app.teams.create_invitation(
            org_id, {"email": "new-admin@example.com", "role": "administrator", "actorSubject": "admin-1"}
        )["invitation"]["invitationId"]
        app.teams.revoke_invitation(org_id, admin_inv, actor_subject="admin-2")

        updated = app.teams.update_member_roles(
            org_id, "mem-member", {"role": "administrator", "actorSubject": "admin-1"}
        )
        self.assertEqual(updated["role"], "administrator")
        app.teams.update_member_roles(org_id, "mem-member", {"role": "viewer", "actorSubject": "admin-2"})
        app.teams.remove_member(org_id, "mem-member", actor_subject="admin-1")
        app.teams.remove_member(org_id, "mem-admin-2", actor_subject="admin-1")


if __name__ == "__main__":
    unittest.main()
