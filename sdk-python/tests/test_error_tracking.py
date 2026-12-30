"""Error tracking parity tests: token bucket, concurrency cap, app fields, env config, scrubbing, and hashing."""

from __future__ import annotations

import hashlib
import json
import os
import pathlib
import sys
import threading
import time
import unittest
from typing import Any
from unittest import mock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import (
    CustdClient,
    ErrorCaptureClient,
    ErrorCaptureEvent,
    hash_user_key,
    scrub_error_message,
)

WRITE_KEY = "site_pk_" + "k" * 32
CONTRACT_FIXTURES = pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures"
REDACTION = json.loads((CONTRACT_FIXTURES / "error-message-redaction.json").read_text(encoding="utf-8"))


def _base_event(
    *,
    message: str | None = None,
    user_key_hash: str | None = None,
) -> ErrorCaptureEvent:
    event: ErrorCaptureEvent = {
        "platform": "go",
        "exceptionType": "RuntimeError",
        "mode": "handled",
        "frames": [{"filename": "app.go", "lineno": 12}],
    }
    if message is not None:
        event["message"] = message
    if user_key_hash is not None:
        event["userKeyHash"] = user_key_hash
    return event


class RecordingTransport:
    def __init__(self, status: int = 202, body: str = "{}") -> None:
        self.status = status
        self.body = body
        self.bodies: list[bytes] = []
        self.urls: list[str] = []
        self._lock = threading.Lock()

    def __call__(self, method: str, url: str, payload: Any, headers: dict[str, str], timeout: float) -> dict[str, Any]:
        with self._lock:
            self.urls.append(url)
            if isinstance(payload, bytes):
                self.bodies.append(payload)
        return {"status": self.status, "body": self.body}


def _envelope_payload(raw: bytes) -> dict[str, Any]:
    lines = raw.decode("utf-8").split("\n")
    assert len(lines) == 3
    parsed = json.loads(lines[2])
    assert isinstance(parsed, dict)
    return parsed


class ErrorCaptureTokenBucketTest(unittest.TestCase):
    def test_burst_of_20_succeeds_21st_limited_and_refills_over_time(self) -> None:
        now_value = [100.0]
        transport = RecordingTransport()
        capture = ErrorCaptureClient(
            "http://localhost:8080",
            write_key=WRITE_KEY,
            environment="production",
            refill_per_minute=20,
            now=lambda: now_value[0],
            transport=transport,
        )

        for _ in range(20):
            res = capture.capture_event(_base_event())
            self.assertEqual("accepted", res["outcome"])

        limited = capture.capture_event(_base_event())
        self.assertEqual("limited", limited["outcome"])
        self.assertEqual(20, len(transport.urls))

        now_value[0] += 3.0  # 20/min = 1 token every 3 seconds
        refilled = capture.capture_event(_base_event())
        self.assertEqual("accepted", refilled["outcome"])
        self.assertEqual("limited", capture.capture_event(_base_event())["outcome"])
        self.assertEqual(21, len(transport.urls))

    def test_concurrency_cap_of_4_enforced(self) -> None:
        entered = threading.Barrier(4, timeout=5.0)
        release = threading.Event()
        active_lock = threading.Lock()
        active = 0
        peak = 0

        def blocking_transport(
            method: str, url: str, payload: Any, headers: dict[str, str], timeout: float
        ) -> dict[str, Any]:
            nonlocal active, peak
            with active_lock:
                active += 1
                peak = max(peak, active)
            if not release.is_set():
                entered.wait()
                release.wait(timeout=5.0)
            with active_lock:
                active -= 1
            return {"status": 202, "body": "{}"}

        capture = ErrorCaptureClient(
            "http://localhost:8080",
            write_key=WRITE_KEY,
            environment="production",
            transport=blocking_transport,
        )
        results: list[dict[str, Any]] = []

        def run_capture() -> None:
            results.append(dict(capture.capture_event(_base_event())))

        threads = [threading.Thread(target=run_capture) for _ in range(4)]
        for t in threads:
            t.start()
        # Wait until all 4 worker threads are inside the transport
        entered_check_deadline = threading.Event()
        while True:
            with active_lock:
                if active == 4:
                    break
            entered_check_deadline.wait(0.01)

        fifth = capture.capture_event(_base_event())
        self.assertEqual("limited", fifth["outcome"])

        release.set()
        for t in threads:
            t.join(timeout=5.0)

        self.assertEqual(4, peak)
        self.assertEqual(["accepted"] * 4, [r["outcome"] for r in results])
        self.assertEqual("accepted", capture.capture_event(_base_event())["outcome"])


class ErrorCaptureEnvConfigTest(unittest.TestCase):
    def test_from_env_requires_write_key(self) -> None:
        with mock.patch.dict(os.environ, {}, clear=True):
            with self.assertRaisesRegex(ValueError, "CUSTD_ERROR_WRITE_KEY"):
                ErrorCaptureClient.from_env()

        with mock.patch.dict(os.environ, {"CUSTD_ERROR_WRITE_KEY": "   "}, clear=True):
            with self.assertRaisesRegex(ValueError, "CUSTD_ERROR_WRITE_KEY"):
                ErrorCaptureClient.from_env()

    def test_from_env_reads_url_and_defaults(self) -> None:
        transport = RecordingTransport()
        with mock.patch.dict(os.environ, {"CUSTD_ERROR_WRITE_KEY": WRITE_KEY}, clear=True):
            capture = ErrorCaptureClient.from_env(transport=transport)
            self.assertEqual("accepted", capture.capture_event(_base_event())["outcome"])
        self.assertEqual("https://api.custd.com/api/v1/errors/api/1/envelope/", transport.urls[0])
        self.assertEqual("production", _envelope_payload(transport.bodies[0])["environment"])

        transport2 = RecordingTransport()
        with mock.patch.dict(
            os.environ,
            {"CUSTD_ERROR_WRITE_KEY": WRITE_KEY, "CUSTD_API_URL": "http://localhost:8087/"},
            clear=True,
        ):
            capture2 = ErrorCaptureClient.from_env(environment="staging", transport=transport2)
            self.assertEqual("accepted", capture2.capture_event(_base_event())["outcome"])
        self.assertEqual("http://localhost:8087/api/v1/errors/api/1/envelope/", transport2.urls[0])
        self.assertEqual("staging", _envelope_payload(transport2.bodies[0])["environment"])


class ErrorCaptureMessageScrubbingTest(unittest.TestCase):
    def test_captured_exception_has_functions_repository_paths_and_own_code(self) -> None:
        class Store:
            def pay(self) -> None:
                json.loads("private{")

        transport = RecordingTransport()
        folder = pathlib.Path(__file__).resolve().parent
        client = ErrorCaptureClient(
            "https://api.example.test",
            write_key=WRITE_KEY,
            environment="test",
            transport=transport,
            repo_root=str(folder.parent),
            repo_path="packages/python",
        )
        try:
            Store().pay()
        except json.JSONDecodeError as error:
            self.assertEqual(client.capture_exception(error)["outcome"], "accepted")
        body = transport.bodies[0]
        self.assertNotIn(str(folder), body.decode())
        self.assertNotIn("private", body.decode())
        payload = _envelope_payload(body)
        self.assertEqual(payload["platform"], "python")
        frames = payload["exception"]["values"][0]["stacktrace"]["frames"]
        name = f"{type(self).__name__}.{self._testMethodName}"
        path = f"packages/python/tests/{pathlib.Path(__file__).name}"
        self.assertEqual(
            [(frame["filename"], frame["function"], frame["in_app"]) for frame in frames[:2]],
            [(path, name, True), (path, f"{name}.<locals>.Store.pay", True)],
        )
        self.assertEqual(
            (frames[-1]["filename"], frames[-1]["function"], frames[-1]["in_app"]),
            ("decoder.py", "JSONDecoder.raw_decode", False),
        )

    def test_captured_exception_without_a_root_does_not_guess_own_code(self) -> None:
        transport = RecordingTransport()
        client = ErrorCaptureClient(
            "https://api.example.test", write_key=WRITE_KEY, environment="test", transport=transport
        )
        try:
            raise ValueError("private")
        except ValueError as error:
            client.capture_exception(error, mode="unhandled")
        frames = _envelope_payload(transport.bodies[0])["exception"]["values"][0]["stacktrace"]["frames"]
        self.assertEqual(frames[0]["filename"], pathlib.Path(__file__).name)
        self.assertNotIn("in_app", frames[0])

    def test_an_error_carries_the_trace_it_happened_in(self) -> None:
        transport = RecordingTransport()
        client = ErrorCaptureClient(
            "https://api.example.test", write_key=WRITE_KEY, environment="test", transport=transport
        )
        trace_id, span_id = "0123456789abcdef" * 2, "0123456789abcdef"
        client.capture_exception(ValueError("private"), trace_id=trace_id, span_id=span_id)
        client.capture_exception(ValueError("private"), trace_id="user@example.test", span_id=span_id)
        relay = json.loads((CONTRACT_FIXTURES / "error-capture-relay.json").read_text(encoding="utf-8"))
        client.capture_event(relay)
        sent = [_envelope_payload(body).get("contexts") for body in transport.bodies]
        trace = {"trace": {"trace_id": trace_id, "span_id": span_id}}
        self.assertEqual(sent, [trace, None, trace])
        self.assertEqual(client.capture_event({**relay, "traceId": "user@example.test"})["outcome"], "rejected")

    def test_relayed_frame_keeps_its_function_and_refuses_wrong_types(self) -> None:
        transport = RecordingTransport()
        client = ErrorCaptureClient(
            "https://api.example.test", write_key=WRITE_KEY, environment="test", transport=transport
        )
        frame = {"filename": "src/case.ts", "lineno": 1, "function": "Case.#close", "in_app": True}
        event: Any = {"platform": "javascript", "exceptionType": "Error", "mode": "handled", "frames": [frame]}
        self.assertEqual(client.capture_event(event)["outcome"], "accepted")
        sent = _envelope_payload(transport.bodies[0])["exception"]["values"][0]["stacktrace"]["frames"]
        self.assertEqual(sent, [frame])
        wrong_frames: list[dict[str, Any]] = [
            {"in_app": "yes"},
            {"function": "a b"},
            {"filename": "/home/me/case.ts"},
            {"filename": "../case.ts"},
        ]
        for wrong in wrong_frames:
            self.assertEqual(client.capture_event({**event, "frames": [{**frame, **wrong}]})["outcome"], "rejected")

    def test_message_excluded_by_default(self) -> None:
        transport = RecordingTransport()
        capture = ErrorCaptureClient(
            "http://localhost:8080",
            write_key=WRITE_KEY,
            environment="production",
            transport=transport,
        )
        res = capture.capture_event(_base_event(message="failed for alice@example.com"))
        self.assertEqual("accepted", res["outcome"])
        payload = _envelope_payload(transport.bodies[0])
        self.assertNotIn("message", payload)
        self.assertNotIn("alice@example.com", transport.bodies[0].decode("utf-8"))

    def test_message_opt_in_scrubs_and_caps_at_1024(self) -> None:
        transport = RecordingTransport()
        capture = ErrorCaptureClient(
            "http://localhost:8080",
            write_key=WRITE_KEY,
            environment="production",
            include_error_message=True,
            transport=transport,
        )
        secret_key = "site_pk_" + "z" * 40
        raw = (
            f"user alice@example.com auth Bearer eyJhbGciOiJIUzI1NiJ9.abc.def "
            f"key {secret_key} api_key=my_secret_123 order 12345678 code 1234567"
        )
        res = capture.capture_event(_base_event(message=raw))
        self.assertEqual("accepted", res["outcome"])
        payload = _envelope_payload(transport.bodies[0])
        msg = payload["message"]
        self.assertEqual(msg, payload["exception"]["values"][0]["value"])
        self.assertIn("[email]", msg)
        self.assertIn("[redacted]", msg)
        self.assertIn("[number]", msg)
        self.assertIn("1234567", msg)
        self.assertNotIn("alice@example.com", msg)
        self.assertNotIn("eyJhbGciOiJIUzI1NiJ9", msg)
        self.assertNotIn(secret_key, msg)
        self.assertNotIn("my_secret_123", msg)
        self.assertNotIn("12345678", msg)

        long_msg = scrub_error_message("x" * 2000)
        self.assertEqual(1024, len(long_msg))

    def test_message_survives_odd_text_and_a_wrong_type_is_rejected(self) -> None:
        transport = RecordingTransport()
        capture = ErrorCaptureClient(
            "http://localhost:8080",
            write_key=WRITE_KEY,
            environment="production",
            include_error_message=True,
            transport=transport,
        )
        for message, expected in (("😀" * 2000, "😀" * 1024), ("cut \ud83d", "cut ?")):
            self.assertEqual("accepted", capture.capture_event(_base_event(message=message))["outcome"])
            self.assertEqual(expected, _envelope_payload(transport.bodies[-1])["message"])
        self.assertEqual("accepted", capture.capture_event(_base_event(message=" "))["outcome"])
        self.assertNotIn("message", _envelope_payload(transport.bodies[-1]))
        wrong_type: Any = {**_base_event(), "message": 42}
        self.assertEqual("rejected", capture.capture_event(wrong_type)["outcome"])

    def test_scrubs_the_shared_examples_and_keeps_diagnostic_text(self) -> None:
        for example in REDACTION["redacted"]:
            for text in (example["input"], example["expected"]):
                with self.subTest(text):
                    self.assertEqual(example["expected"], scrub_error_message(text))
        for example in REDACTION["secrets"]:
            self.assertNotIn(example["absent"], scrub_error_message(example["input"]))
        for text in REDACTION["unchanged"]:
            with self.subTest(text):
                self.assertEqual(text, scrub_error_message(text))

    def test_scrubbing_stays_fast_on_hostile_messages(self) -> None:
        started = time.process_time()
        for seed in REDACTION["hostileSeeds"]:
            self.assertTrue(scrub_error_message("start " + seed * 100_000).startswith("start"))
        self.assertLess(time.process_time() - started, 2)


class ErrorCaptureUserKeyHashTest(unittest.TestCase):
    def test_hash_user_key_is_lowercase_sha256_hex_and_trims_whitespace(self) -> None:
        expected = hashlib.sha256(b"user-123").hexdigest()
        self.assertEqual(expected, hash_user_key("user-123"))
        self.assertEqual(64, len(hash_user_key("user-123")))
        self.assertEqual(hash_user_key("alice@example.test"), hash_user_key("  alice@example.test  "))
        self.assertEqual(
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
            hash_user_key("abc"),
        )
        with self.assertRaisesRegex(ValueError, "must not be empty"):
            hash_user_key("   ")
        with self.assertRaisesRegex(ValueError, "must not be empty"):
            hash_user_key("")

    def test_valid_user_key_hash_maps_to_user_id_and_invalid_rejected(self) -> None:
        transport = RecordingTransport()
        capture = ErrorCaptureClient(
            "http://localhost:8080",
            write_key=WRITE_KEY,
            environment="production",
            transport=transport,
        )
        user_hash = hash_user_key("alice@example.com")
        res = capture.capture_event(_base_event(user_key_hash=user_hash))
        self.assertEqual("accepted", res["outcome"])
        payload = _envelope_payload(transport.bodies[0])
        self.assertEqual({"id": user_hash}, payload["user"])
        self.assertNotIn("alice@example.com", transport.bodies[0].decode("utf-8"))

        for bad in ("alice@example.com", user_hash.upper(), user_hash[:63], "not-hex" * 10):
            rejected = capture.capture_event(_base_event(user_key_hash=bad))
            self.assertEqual("rejected", rejected["outcome"])
        self.assertEqual(1, len(transport.urls))


class ErrorIssueAppFieldsTest(unittest.TestCase):
    def test_list_sends_app_environment_id_filter_and_decodes_app_fields(self) -> None:
        base_issue = {
            "culprit": "app.go:12",
            "environments": ["production"],
            "eventCount": 3,
            "exceptionType": "RuntimeError",
            "fingerprint": "fp-1",
            "firstRelease": "1.0.0",
            "firstSeenAt": "2026-12-20T00:00:00Z",
            "lastRelease": "1.0.1",
            "lastSeenAt": "2026-12-20T01:00:00Z",
            "platform": "go",
            "siteName": "Acme",
            "siteUuid": "s-1",
            "state": "open",
            "title": "RuntimeError",
            "uuid": "i-1",
        }
        response = {
            "issues": [
                {
                    **base_issue,
                    "appEnvironmentId": "env-123",
                    "appName": "Billing",
                    "environmentName": "production",
                    "affectedUsers": 7,
                },
                {**base_issue, "uuid": "i-2"},
                {
                    **base_issue,
                    "uuid": "i-3",
                    "appEnvironmentId": None,
                    "appName": None,
                    "environmentName": None,
                    "affectedUsers": None,
                },
            ],
            "openCount": 3,
        }
        transport = RecordingTransport(200, json.dumps(response))
        client = CustdClient(base_url="http://localhost:8080", token="tok", admin_transport=transport)

        listed = client.admin.error_issues.list(app_environment_id="env-123")

        self.assertEqual(["http://localhost:8080/api/v1/error-issues?appEnvironmentId=env-123"], transport.urls)
        self.assertEqual("env-123", listed["issues"][0]["appEnvironmentId"])
        self.assertEqual("Billing", listed["issues"][0]["appName"])
        self.assertEqual("production", listed["issues"][0]["environmentName"])
        self.assertEqual(7, listed["issues"][0]["affectedUsers"])
        self.assertNotIn("appEnvironmentId", listed["issues"][1])
        self.assertIsNone(listed["issues"][2]["appEnvironmentId"])


class ErrorTrackingAdminRoutesTest(unittest.TestCase):
    def test_all_18_error_tracking_admin_routes(self) -> None:
        site_body: dict[str, Any] = {
            "siteUuid": "site-1",
            "companySlug": "acme",
            "name": "Web",
            "environment": "production",
            "allowedEnvironments": ["production"],
            "allowedOrigins": ["https://acme.example"],
            "captureErrorMessages": True,
            "identityMode": "cookieless",
            "enabled": True,
            "linkedAppEnvironmentId": "env-1",
            "linkedAppName": "Billing",
            "linkedEnvironmentName": "production",
            "managedByCustd": True,
            "rateLimitPerMinute": 60,
            "retentionDays": 30,
            "sendDefaultPii": False,
        }
        source_map_body: dict[str, Any] = {
            "uuid": "sm-1",
            "siteUuid": "site-1",
            "releaseName": "1.2.3",
            "artifactPath": "app.js.map",
            "byteSize": 42,
            "contentSha256": "deadbeef",
            "createdAt": "2026-12-21T00:00:00Z",
        }
        export_body: dict[str, Any] = {
            "uuid": "exp-1",
            "appEnvironmentId": "env-1",
            "format": "json",
            "status": "completed",
            "issueCount": 3,
            "createdAt": "2026-12-21T00:00:00Z",
        }
        responses: list[dict[str, Any]] = [
            {"status": 200, "body": json.dumps(site_body)},
            {
                "status": 200,
                "body": json.dumps(
                    {
                        "suggestions": [
                            {
                                "siteUuid": "site-1",
                                "siteName": "Web",
                                "environment": "production",
                                "candidates": [
                                    {
                                        "appName": "Billing",
                                        "appSlug": "billing",
                                        "environmentId": "env-1",
                                        "environmentName": "Production",
                                        "environmentSlug": "production",
                                        "reason": "matching origin",
                                        "score": 90,
                                    }
                                ],
                            }
                        ]
                    }
                ),
            },
            {"status": 200, "body": json.dumps(site_body)},
            {"status": 200, "body": json.dumps({"created": True, "site": site_body, "writeKey": "site_pk_new"})},
            {"status": 200, "body": json.dumps({"writeKey": "site_pk_rot"})},
            {"status": 200, "body": json.dumps(site_body)},
            {
                "status": 200,
                "body": json.dumps(
                    {
                        "environmentId": "env-1",
                        "recipients": [{"userUuid": "u-1", "name": "Ada", "email": "ada@acme.example"}],
                    }
                ),
            },
            {
                "status": 200,
                "body": json.dumps(
                    {
                        "environmentId": "env-1",
                        "recipients": [{"userUuid": "u-1", "name": "Ada", "email": "ada@acme.example"}],
                    }
                ),
            },
            {"status": 200, "body": json.dumps({"updatedCount": 2})},
            {"status": 200, "body": json.dumps({"sourceMaps": [source_map_body]})},
            {"status": 200, "body": json.dumps(source_map_body)},
            {"status": 204, "body": ""},
            {"status": 200, "body": json.dumps({"deletedCount": 4})},
            {
                "status": 200,
                "body": json.dumps(
                    {
                        "releaseName": "1.2.3",
                        "repository": "haakco/app",
                        "commitSha": "abc123",
                        "updatedAt": "2026-12-21T00:00:00Z",
                    }
                ),
            },
            {"status": 200, "body": json.dumps({"exports": [export_body]})},
            {"status": 200, "body": json.dumps(export_body)},
            {"status": 200, "body": json.dumps(export_body)},
            {"status": 200, "body": b'[{"uuid":"i-1"}]'},
        ]
        recorded: list[tuple[str, str, Any]] = []

        def transport(method: str, url: str, payload: Any, headers: dict[str, str], timeout: float) -> dict[str, Any]:
            del headers, timeout
            recorded.append((method, url, payload))
            return responses.pop(0)

        client = CustdClient(base_url="http://localhost:8080", token="tok", admin_transport=transport)
        admin = client.admin

        linked = admin.set_site_app_environment("site-1", {"environmentId": "env-1"}, company_slug="acme")
        self.assertTrue(linked["captureErrorMessages"])
        self.assertTrue(linked["managedByCustd"])
        self.assertFalse(linked["sendDefaultPii"])
        self.assertEqual("env-1", linked["linkedAppEnvironmentId"])

        suggestions = admin.list_site_app_link_suggestions(company_slug="acme")
        self.assertEqual("env-1", suggestions["suggestions"][0]["candidates"][0]["environmentId"])

        captured = admin.set_site_error_message_capture("site-1", {"enabled": True}, company_slug="acme")
        self.assertTrue(captured["captureErrorMessages"])

        ensured = admin.ensure_environment_server_error_site("env-1", company_slug="acme")
        self.assertTrue(ensured["created"])
        self.assertEqual("site_pk_new", ensured.get("writeKey"))

        rotated = admin.rotate_environment_server_error_site_key("env-1", company_slug="acme")
        self.assertEqual("site_pk_rot", rotated["writeKey"])

        toggled = admin.set_environment_server_error_site_enabled("env-1", {"enabled": False}, company_slug="acme")
        self.assertEqual("site-1", toggled["siteUuid"])

        got_recips = admin.get_environment_alert_recipients("env-1", company_slug="acme")
        self.assertEqual("ada@acme.example", got_recips["recipients"][0]["email"])

        set_recips = admin.set_environment_alert_recipients("env-1", {"memberUuids": ["u-1"]}, company_slug="acme")
        self.assertEqual(1, len(set_recips["recipients"]))

        env_cap = admin.set_environment_error_message_capture("env-1", {"enabled": True}, company_slug="acme")
        self.assertEqual(2, env_cap["updatedCount"])

        maps = admin.list_error_source_maps(company_slug="acme", site_uuid="site-1", release_name="1.2.3")
        self.assertEqual("sm-1", maps["sourceMaps"][0]["uuid"])

        uploaded = admin.upload_error_source_map(
            {"siteUuid": "site-1", "releaseName": "1.2.3", "artifactPath": "app.js.map", "content": "{}"},
            company_slug="acme",
        )
        self.assertEqual("deadbeef", uploaded["contentSha256"])

        admin.delete_error_source_map("sm-1", company_slug="acme")

        deleted = admin.delete_error_source_maps_by_release("site-1", "1.2.3", company_slug="acme")
        self.assertEqual(4, deleted["deletedCount"])

        commit = admin.upsert_release_commit(
            {"releaseName": "1.2.3", "repository": "haakco/app", "commitSha": "abc123"},
            company_slug="acme",
        )
        self.assertEqual("abc123", commit["commitSha"])

        exports = admin.list_error_issue_exports(company_slug="acme")
        self.assertEqual("exp-1", exports["exports"][0]["uuid"])

        created_export = admin.create_error_issue_export(
            {"format": "json", "appEnvironmentId": "env-1"},
            company_slug="acme",
        )
        self.assertEqual("completed", created_export["status"])

        fetched_export = admin.get_error_issue_export("exp-1", company_slug="acme")
        self.assertEqual(3, fetched_export["issueCount"])

        downloaded = admin.download_error_issue_export("exp-1", company_slug="acme")
        self.assertEqual(b'[{"uuid":"i-1"}]', downloaded)

        base = "http://localhost:8080"
        expected = [
            ("PUT", f"{base}/api/v1/sites/site-1/app-environment?companySlug=acme", {"environmentId": "env-1"}),
            ("GET", f"{base}/api/v1/sites/app-link-suggestions?companySlug=acme", None),
            ("PUT", f"{base}/api/v1/sites/site-1/error-message-capture?companySlug=acme", {"enabled": True}),
            ("POST", f"{base}/api/v1/admin/environments/env-1/server-error-site?companySlug=acme", None),
            ("POST", f"{base}/api/v1/admin/environments/env-1/server-error-site/rotate-key?companySlug=acme", None),
            (
                "PUT",
                f"{base}/api/v1/admin/environments/env-1/server-error-site/enabled?companySlug=acme",
                {"enabled": False},
            ),
            ("GET", f"{base}/api/v1/admin/environments/env-1/alert-recipients?companySlug=acme", None),
            (
                "PUT",
                f"{base}/api/v1/admin/environments/env-1/alert-recipients?companySlug=acme",
                {"memberUuids": ["u-1"]},
            ),
            (
                "PUT",
                f"{base}/api/v1/admin/environments/env-1/error-message-capture?companySlug=acme",
                {"enabled": True},
            ),
            (
                "GET",
                f"{base}/api/v1/error-sourcemaps?companySlug=acme&siteUuid=site-1&releaseName=1.2.3",
                None,
            ),
            (
                "POST",
                f"{base}/api/v1/error-sourcemaps?companySlug=acme",
                {"siteUuid": "site-1", "releaseName": "1.2.3", "artifactPath": "app.js.map", "content": "{}"},
            ),
            ("DELETE", f"{base}/api/v1/error-sourcemaps/sm-1?companySlug=acme", None),
            (
                "DELETE",
                f"{base}/api/v1/error-sourcemaps/releases?siteUuid=site-1&releaseName=1.2.3&companySlug=acme",
                None,
            ),
            (
                "POST",
                f"{base}/api/v1/releases/commits?companySlug=acme",
                {"releaseName": "1.2.3", "repository": "haakco/app", "commitSha": "abc123"},
            ),
            ("GET", f"{base}/api/v1/error-issues/exports?companySlug=acme", None),
            (
                "POST",
                f"{base}/api/v1/error-issues/exports?companySlug=acme",
                {"format": "json", "appEnvironmentId": "env-1"},
            ),
            ("GET", f"{base}/api/v1/error-issues/exports/exp-1?companySlug=acme", None),
            ("GET", f"{base}/api/v1/error-issues/exports/exp-1/download?companySlug=acme", None),
        ]
        self.assertEqual(expected, recorded)

    def test_site_mobile_error_keys_and_intake(self) -> None:
        key = {
            "keyUuid": "key-1",
            "siteUuid": "site-1",
            "name": "iOS App",
            "keyPrefix": "mob_pk_abc",
            "enabled": True,
            "createdAt": "2026-12-21T00:00:00Z",
            "updatedAt": "2026-12-21T00:00:00Z",
        }
        prev_key = {
            **key,
            "keyUuid": "key-0",
            "expiresAt": "2026-12-22T00:00:00Z",
        }
        responses: list[dict[str, Any]] = [
            {"status": 200, "body": json.dumps({"keys": None, "mobileErrorIntakeEnabled": False})},
            {"status": 200, "body": json.dumps({"keys": [key], "mobileErrorIntakeEnabled": True})},
            {"status": 200, "body": json.dumps({"key": key, "mobileKey": "mob_pk_secret_1"})},
            {
                "status": 200,
                "body": json.dumps({"key": key, "mobileKey": "mob_pk_secret_2", "previousKey": prev_key}),
            },
            {
                "status": 200,
                "body": json.dumps({"key": key, "mobileKey": "mob_pk_secret_3", "previousKey": prev_key}),
            },
            {"status": 200, "body": json.dumps({**key, "enabled": False})},
            {"status": 204, "body": ""},
            {"status": 200, "body": json.dumps({"mobileErrorIntakeEnabled": True})},
        ]
        recorded: list[tuple[str, str, Any]] = []

        def transport(method: str, url: str, payload: Any, headers: dict[str, str], timeout: float) -> dict[str, Any]:
            del headers, timeout
            recorded.append((method, url, payload))
            return responses.pop(0)

        client = CustdClient(base_url="http://localhost:8080", token="tok", admin_transport=transport)
        admin = client.admin

        empty_list = admin.list_site_mobile_error_keys("site-1")
        self.assertEqual([], empty_list["keys"])
        self.assertFalse(empty_list["mobileErrorIntakeEnabled"])

        listed = admin.list_site_mobile_error_keys("site-1", company_slug="acme")
        self.assertEqual("key-1", listed["keys"][0]["keyUuid"])
        self.assertEqual("site-1", listed["keys"][0]["siteUuid"])
        self.assertTrue(listed["mobileErrorIntakeEnabled"])

        created = admin.create_site_mobile_error_key("site-1", {"name": "iOS App"}, company_slug="acme")
        self.assertEqual("mob_pk_secret_1", created["mobileKey"])
        self.assertEqual("key-1", created["key"]["keyUuid"])

        rotated_default = admin.rotate_site_mobile_error_key("site-1", "key-1", company_slug="acme")
        self.assertEqual("mob_pk_secret_2", rotated_default["mobileKey"])
        self.assertEqual("key-0", rotated_default["previousKey"]["keyUuid"])

        rotated_custom = admin.rotate_site_mobile_error_key("site-1", "key-1", {"overlapHours": 0}, company_slug="acme")
        self.assertEqual("mob_pk_secret_3", rotated_custom["mobileKey"])

        with self.assertRaises(ValueError):
            admin.rotate_site_mobile_error_key("site-1", "key-1", {"overlapHours": 169})
        with self.assertRaises(ValueError):
            admin.rotate_site_mobile_error_key("site-1", "key-1", {"overlapHours": -1})

        toggled = admin.set_site_mobile_error_key_enabled("site-1", "key-1", {"enabled": False}, company_slug="acme")
        self.assertFalse(toggled["enabled"])
        self.assertEqual("key-1", toggled["keyUuid"])

        admin.revoke_site_mobile_error_key("site-1", "key-1", company_slug="acme")

        intake = admin.set_site_mobile_error_intake_enabled("site-1", {"enabled": True}, company_slug="acme")
        self.assertTrue(intake["mobileErrorIntakeEnabled"])

        base = "http://localhost:8080/api/v1/sites/site-1"
        expected = [
            ("GET", f"{base}/mobile-error-keys", None),
            ("GET", f"{base}/mobile-error-keys?companySlug=acme", None),
            ("POST", f"{base}/mobile-error-keys?companySlug=acme", {"name": "iOS App"}),
            ("POST", f"{base}/mobile-error-keys/key-1/rotate?companySlug=acme", {}),
            ("POST", f"{base}/mobile-error-keys/key-1/rotate?companySlug=acme", {"overlapHours": 0}),
            ("PUT", f"{base}/mobile-error-keys/key-1/enabled?companySlug=acme", {"enabled": False}),
            ("DELETE", f"{base}/mobile-error-keys/key-1?companySlug=acme", None),
            ("PUT", f"{base}/mobile-error-intake?companySlug=acme", {"enabled": True}),
        ]
        self.assertEqual(expected, recorded)


if __name__ == "__main__":
    unittest.main()
