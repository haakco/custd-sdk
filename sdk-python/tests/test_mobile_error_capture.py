import pathlib
import sys
import unittest
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import MobileErrorCaptureClient, RetryableError

KEY = "site_mk_" + "k" * 32
BASE_URL = "https://api.example.test"


def report(**changes: Any) -> Any:
    return {
        "platform": "react-native",
        "exceptionType": "TypeError",
        "frames": [{"filename": "src/app.js", "lineno": 3, "colno": 0, "function": "App.render"}],
        "mode": "unhandled",
        "environment": "production",
        **changes,
    }


class Transport:
    def __init__(self, result: Any) -> None:
        self.result = result
        self.calls: list[tuple[str, str, Any, dict[str, str]]] = []

    def __call__(self, method: str, url: str, payload: Any, headers: dict[str, str], timeout: float) -> Any:
        self.calls.append((method, url, payload, headers))
        if isinstance(self.result, Exception):
            raise self.result
        return self.result


class MobileErrorCaptureTest(unittest.TestCase):
    def capture(self, result: Any, body: Any) -> tuple[Any, Transport]:
        transport = Transport(result)
        client = MobileErrorCaptureClient(BASE_URL, mobile_key=KEY, transport=transport)
        return client.capture(body), transport

    def test_only_allowlisted_fields_and_the_mobile_key_are_sent(self) -> None:
        frame = {"filename": "src/app.js", "lineno": 3, "vars": {"password": "x"}}
        outcome, transport = self.capture(
            {"status": 202, "body": '{"eventId": "e1", "accepted": true}'},
            report(message="secret", user={"email": "a@example.test"}, frames=[frame]),
        )

        self.assertEqual({"outcome": "accepted", "status": 202, "eventId": "e1"}, outcome)
        method, url, payload, headers = transport.calls[0]
        self.assertEqual(("POST", BASE_URL + "/api/v1/errors/mobile/intake"), (method, url))
        event_id = payload.pop("eventId")  # made here, so that a resend is known as the same report
        self.assertRegex(event_id, "^[0-9a-f]{32}$")
        self.assertEqual(report(frames=[{"filename": "src/app.js", "lineno": 3}]), payload)
        self.assertEqual({"Content-Type": "application/json", "X-Custd-Mobile-Key": KEY}, headers)

    def test_a_report_the_service_would_refuse_is_rejected_unsent(self) -> None:
        frame = {"filename": "src/app.js", "lineno": 1}
        invalid = [
            report(platform="go"),
            report(mode="fatal"),
            report(environment="production\n"),
            report(exceptionType="not a type"),
            report(eventId="short"),
            report(frames=[]),
            report(frames=[frame] * 25),
            report(frames=[{**frame, "lineno": 0}]),
            report(frames=[{**frame, "function": "has space"}]),
        ]
        for name in ("", "/etc/app.js", "\\app.js", "C:app.js", "../app.js", "a/../b.js", "https://a/b.js", "a.js?x"):
            invalid.append(report(frames=[{**frame, "filename": name}]))
        for body in invalid:
            with self.subTest(body):
                outcome, transport = self.capture({"status": 202, "body": "{}"}, body)
                self.assertEqual({"outcome": "rejected"}, outcome)
                self.assertEqual([], transport.calls)

    def test_refusals_and_failures_are_outcomes(self) -> None:
        cases = [
            (
                {"status": 429, "body": "", "headers": {"Retry-After": "7"}},
                {"outcome": "limited", "status": 429, "retryAfterSeconds": 7, "willResend": True},
            ),
            ({"status": 401, "body": ""}, {"outcome": "rejected", "status": 401}),
            ({"status": 302, "body": ""}, {"outcome": "rejected", "status": 302}),
            ({"status": 503, "body": ""}, {"outcome": "unavailable", "status": 503, "willResend": True}),
            ({"status": 202, "body": "not json"}, {"outcome": "accepted", "status": 202}),
            (RetryableError("down"), {"outcome": "unavailable", "willResend": True}),
        ]
        for result, expected in cases:
            with self.subTest(expected):
                self.assertEqual(expected, self.capture(result, report())[0])

    def test_only_a_mobile_key_is_accepted_and_it_is_not_shown(self) -> None:
        with self.assertRaises(ValueError):
            MobileErrorCaptureClient(BASE_URL, mobile_key="site_pk_" + "k" * 32)
        self.assertNotIn(KEY, repr(MobileErrorCaptureClient(BASE_URL, mobile_key=KEY)))


if __name__ == "__main__":
    unittest.main()
