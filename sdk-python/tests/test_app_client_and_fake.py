"""Unit tests for CustdClient.from_environment, client.app façade, and FakeCustd."""

from __future__ import annotations

import unittest

from custd.app_client import ApplicationAuthorityRequest
from custd.client import CustdClient
from custd.testing import FakeCustd, FakeCustdUnsupportedRouteError


class FromEnvironmentAndAppClientTest(unittest.TestCase):
    def test_from_environment_names_every_missing_required_var(self) -> None:
        with self.assertRaises(ValueError) as ctx:
            CustdClient.from_environment({"CUSTD_API_URL": "https://api.custd.test"})
        message = str(ctx.exception)
        self.assertNotIn("CUSTD_API_URL", message)
        for name in (
            "CUSTD_TOKEN_URL",
            "CUSTD_API_AUDIENCE",
            "CUSTD_APP_CLIENT_ID",
            "CUSTD_APP_CLIENT_SECRET",
            "CUSTD_ENVIRONMENT_ID",
        ):
            self.assertIn(name, message)

    def test_from_environment_reads_required_and_optional_vars(self) -> None:
        fake = FakeCustd()
        env = {
            **fake.environment(),
            "CUSTD_APPLICATION_NATIVE_AUDIENCE": "fake-app-native",
            "CUSTD_ERROR_WRITE_KEY": "site_pk_" + "a" * 48,
        }
        client = CustdClient.from_environment(
            env,
            transport=fake.ingest_transport,
            admin_transport=fake.admin_transport,
            token_transport=fake.token_transport,
            jwks_fetcher=fake.jwks_fetcher,
        )
        self.assertEqual(client.base_url, fake.api_url)
        self.assertEqual(client.environment_id, fake.environment_id)
        self.assertEqual(client.app.environment_id, fake.environment_id)
        self.assertEqual(client.issuer, fake.issuer)
        self.assertEqual(client.application_audience, fake.audience)
        self.assertEqual(client.application_native_audience, "fake-app-native")
        self.assertEqual(client.error_write_key, "site_pk_" + "a" * 48)

        token = fake.mint_token(subject="user-1", organisation_id="org-1", permissions=["docs:read"])
        principal = client.app.verifier().verify(token)
        self.assertEqual(principal.subject, "user-1")
        self.assertEqual(principal.organisation_id, "org-1")
        self.assertTrue(principal.has_permission("docs:read"))

    def test_verifier_names_missing_optional_env_fields(self) -> None:
        fake = FakeCustd()
        env = fake.environment()
        del env["CUSTD_ISSUER"]
        del env["CUSTD_APPLICATION_AUDIENCE"]
        client = CustdClient.from_environment(env, admin_transport=fake.admin_transport)
        with self.assertRaises(ValueError) as ctx:
            client.app.verifier()
        self.assertIn("issuer", str(ctx.exception))
        self.assertIn("audience", str(ctx.exception))

    def test_check_application_authority_uses_only_application_token(self) -> None:
        fake = FakeCustd()
        token_calls = 0

        def counting_token_transport(url: str, form: dict[str, object], timeout: float) -> dict[str, object]:
            nonlocal token_calls
            token_calls += 1
            return fake.token_transport(url, form, timeout)

        client = CustdClient.from_environment(
            fake.environment(),
            admin_transport=fake.admin_transport,
            token_transport=counting_token_transport,
            jwks_fetcher=fake.jwks_fetcher,
        )
        app_token = fake.mint_token(subject="user-42", organisation_id="org-1")
        decision = client.app.authority.check_token(ApplicationAuthorityRequest(access_token=app_token))
        self.assertTrue(decision.authorized)
        self.assertEqual(decision.reason, "ok")
        # Machine token must never be minted for /oauth/authority-check.
        self.assertEqual(token_calls, 0)
        self.assertEqual(fake.requests[-1].headers.get("authorization"), f"Bearer {app_token}")

        fake.revoke_person("user-42", reason="session_revoked")
        revoked = client.check_application_authority(ApplicationAuthorityRequest(access_token=app_token))
        self.assertFalse(revoked.authorized)
        self.assertEqual(revoked.reason, "session_revoked")

    def test_fake_custd_covers_files_notifications_realtime_audit_usage_and_roles(self) -> None:
        fake = FakeCustd()
        client = fake.client()
        org_id = "0190f1a2-0000-7000-8000-0000000000bb"

        # Files: upload, list, grant + download, replace, delete.
        uploaded = client.app.files.upload_file(
            org_id,
            b"hello world",
            filename="note.txt",
            declared_content_type="text/plain",
            idempotency_key="idem-file-1",
        )
        self.assertEqual(uploaded["originalFilename"], "note.txt")
        self.assertEqual(uploaded["byteSize"], 11)
        listed = client.app.files.list_files(org_id)
        self.assertEqual(listed["total"], 1)
        grant = client.app.files.create_download_grant(org_id, uploaded["fileId"], {"disposition": "attachment"})
        downloaded = client.app.files.download_file(grant["grantToken"])
        self.assertEqual(downloaded, b"hello world")
        client.app.files.delete_file(org_id, uploaded["fileId"])
        self.assertEqual(client.app.files.list_files(org_id)["total"], 0)

        # Notifications: send, status, captured-messages, cancel.
        env_id = fake.environment_id
        sent = client.app.notifications.send_app_notification(
            env_id,
            {
                "sourceKey": "welcome-1",
                "templateKey": "welcome",
                "recipientEmail": "ada@example.test",
            },
        )
        self.assertEqual(sent["sourceKey"], "welcome-1")
        self.assertEqual(len(fake.sent_notifications), 1)
        status = client.app.notifications.get_app_notification_status(env_id, "welcome-1")
        self.assertEqual(status["state"], "queued")
        self.assertEqual(status["environmentId"], env_id)
        captured = client.app.notifications.list_captured_messages(env_id)
        self.assertEqual(len(captured["messages"]), 1)
        cancelled = client.app.notifications.cancel_app_notification(env_id, {"sourceKey": "welcome-1"})
        self.assertEqual(cancelled["state"], "cancelled")
        self.assertTrue(cancelled["cancelledAt"])

        # Live updates (realtime): publish, grant, status.
        published = client.app.realtime.publish_changes(
            env_id,
            {"changes": [{"channel": "org:1:board", "revision": 5}]},
        )
        self.assertEqual(published["accepted"], 1)
        self.assertEqual(len(fake.live_updates), 1)
        rt_grant = client.app.realtime.create_grant(env_id, {"channels": ["org:1:board"], "ttlSeconds": 120})
        self.assertTrue(rt_grant["token"].startswith("fake-rt-grant-"))
        rt_status = client.app.realtime.get_status(env_id)
        self.assertEqual(rt_status["state"], "live")

        # Audit & usage (environment-keyed).
        audit_res = client.app.audit.record_environment_events(
            {
                "events": [
                    {
                        "eventId": "evt-1",
                        "action": "document.exported",
                        "resourceType": "document",
                        "outcome": "success",
                        "occurredAt": "2026-12-25T10:00:00Z",
                    }
                ]
            },
        )
        self.assertEqual(audit_res["recorded"], 1)
        self.assertEqual(len(fake.audit_events), 1)
        dup_res = client.app.audit.record_environment_events(
            {
                "events": [
                    {
                        "eventId": "evt-1",
                        "action": "document.exported",
                        "resourceType": "document",
                        "outcome": "success",
                        "occurredAt": "2026-12-25T10:00:00Z",
                    }
                ]
            },
        )
        self.assertEqual(dup_res["duplicates"], 1)

        usage_res = client.app.usage.record_environment(
            {
                "facts": [
                    {
                        "sequence": 1,
                        "meter": "documents_processed",
                        "unit": "count",
                        "quantity": 3,
                        "occurredAt": "2026-12-25T10:00:00Z",
                    }
                ]
            },
        )
        self.assertEqual(usage_res["recorded"], 1)
        self.assertEqual(len(fake.usage_facts), 1)

        # Processing local three_way_merge helper.
        merged = client.app.processing.three_way_merge("a\nb", "a\nb-user", "a-new\nb")
        self.assertEqual(merged["mergedText"], "a-new\nb-user")
        self.assertFalse(merged["hasConflicts"])

        # Roles & principals.
        created_role = client.admin.auth_projects.create_role(
            fake.project_id,
            fake.environment_id,
            {"slug": "editor", "name": "Editor", "permissions": ["docs:write"]},
        )
        self.assertEqual(created_role["slug"], "editor")
        roles = client.admin.auth_projects.list_roles(fake.project_id, fake.environment_id)
        self.assertEqual(len(roles["roles"]), 1)

    def test_fake_custd_raises_clear_error_on_unsupported_route(self) -> None:
        fake = FakeCustd()
        client = fake.client()
        with self.assertRaises(FakeCustdUnsupportedRouteError) as ctx:
            client.admin.request("GET", "/totally-unknown-route")
        self.assertEqual(ctx.exception.method, "GET")
        self.assertEqual(ctx.exception.path, "/api/v1/admin/totally-unknown-route")
        self.assertIn("GET /api/v1/admin/totally-unknown-route", str(ctx.exception))


if __name__ == "__main__":
    unittest.main()
