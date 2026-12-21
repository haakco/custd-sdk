"""Error tracking parity tests: token bucket, concurrency cap, app fields, env config, scrubbing, and hashing."""

from __future__ import annotations

import hashlib
import json
import os
import pathlib
import sys
import threading
import unittest
from typing import Any
from unittest import mock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import (
    CustdClient,
    ErrorCaptureClient,
    hash_user_key,
    scrub_error_message,
)

WRITE_KEY = "site_pk_" + "k" * 32
BASE_EVENT: dict[str, Any] = {
    "platform": "go",
    "exceptionType": "RuntimeError",
    "mode": "handled",
    "frames": [{"filename": "app.go", "lineno": 12}],
}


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
    return json.loads(lines[2])  # type: ignore[no-any-return]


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
            res = capture.capture_event(BASE_EVENT)  # type: ignore[arg-type]
            self.assertEqual("accepted", res["outcome"])

        limited = capture.capture_event(BASE_EVENT)  # type: ignore[arg-type]
        self.assertEqual("limited", limited["outcome"])
        self.assertEqual(20, len(transport.urls))

        now_value[0] += 3.0  # 20/min = 1 token every 3 seconds
        refilled = capture.capture_event(BASE_EVENT)  # type: ignore[arg-type]
        self.assertEqual("accepted", refilled["outcome"])
        self.assertEqual("limited", capture.capture_event(BASE_EVENT)["outcome"])  # type: ignore[arg-type]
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
            results.append(dict(capture.capture_event(BASE_EVENT)))  # type: ignore[arg-type]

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

        fifth = capture.capture_event(BASE_EVENT)  # type: ignore[arg-type]
        self.assertEqual("limited", fifth["outcome"])

        release.set()
        for t in threads:
            t.join(timeout=5.0)

        self.assertEqual(4, peak)
        self.assertEqual(["accepted"] * 4, [r["outcome"] for r in results])
        self.assertEqual("accepted", capture.capture_event(BASE_EVENT)["outcome"])  # type: ignore[arg-type]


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
            self.assertEqual("accepted", capture.capture_event(BASE_EVENT)["outcome"])  # type: ignore[arg-type]
        self.assertEqual("https://api.custd.com/api/v1/errors/api/1/envelope/", transport.urls[0])
        self.assertEqual("production", _envelope_payload(transport.bodies[0])["environment"])

        transport2 = RecordingTransport()
        with mock.patch.dict(
            os.environ,
            {"CUSTD_ERROR_WRITE_KEY": WRITE_KEY, "CUSTD_API_URL": "http://localhost:8087/"},
            clear=True,
        ):
            capture2 = ErrorCaptureClient.from_env(environment="staging", transport=transport2)
            self.assertEqual("accepted", capture2.capture_event(BASE_EVENT)["outcome"])  # type: ignore[arg-type]
        self.assertEqual("http://localhost:8087/api/v1/errors/api/1/envelope/", transport2.urls[0])
        self.assertEqual("staging", _envelope_payload(transport2.bodies[0])["environment"])


class ErrorCaptureMessageScrubbingTest(unittest.TestCase):
    def test_message_excluded_by_default(self) -> None:
        transport = RecordingTransport()
        capture = ErrorCaptureClient(
            "http://localhost:8080",
            write_key=WRITE_KEY,
            environment="production",
            transport=transport,
        )
        res = capture.capture_event({**BASE_EVENT, "message": "failed for alice@example.com"})  # type: ignore[arg-type]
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
        res = capture.capture_event({**BASE_EVENT, "message": raw})  # type: ignore[arg-type]
        self.assertEqual("accepted", res["outcome"])
        msg = _envelope_payload(transport.bodies[0])["message"]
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


class ErrorCaptureUserKeyHashTest(unittest.TestCase):
    def test_hash_user_key_is_lowercase_sha256_hex(self) -> None:
        expected = hashlib.sha256(b"user-123").hexdigest()
        self.assertEqual(expected, hash_user_key("user-123"))
        self.assertEqual(64, len(hash_user_key("user-123")))

    def test_valid_user_key_hash_maps_to_user_id_and_invalid_rejected(self) -> None:
        transport = RecordingTransport()
        capture = ErrorCaptureClient(
            "http://localhost:8080",
            write_key=WRITE_KEY,
            environment="production",
            transport=transport,
        )
        user_hash = hash_user_key("alice@example.com")
        res = capture.capture_event({**BASE_EVENT, "userKeyHash": user_hash})  # type: ignore[arg-type]
        self.assertEqual("accepted", res["outcome"])
        payload = _envelope_payload(transport.bodies[0])
        self.assertEqual({"id": user_hash}, payload["user"])
        self.assertNotIn("alice@example.com", transport.bodies[0].decode("utf-8"))

        for bad in ("alice@example.com", user_hash.upper(), user_hash[:63], "not-hex" * 10):
            rejected = capture.capture_event({**BASE_EVENT, "userKeyHash": bad})  # type: ignore[arg-type]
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


if __name__ == "__main__":
    unittest.main()
