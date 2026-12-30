"""An error report that Custd could not take is sent again, by the rule that all SDKs share."""

from __future__ import annotations

import json
import os
import pathlib
import subprocess
import sys
import threading
import time
import unittest
from typing import Any
from unittest import mock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import ErrorCaptureClient, RetryableError, _error_resend
from custd._error_resend import ErrorResender, SendAnswer, resend_wait

SOURCE = pathlib.Path(__file__).resolve().parents[1] / "src"
RULE = json.loads(
    (pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures" / "error-resend.json").read_text(
        encoding="utf-8"
    )
)
KEY = "site_pk_" + "k" * 32
DOWN = SendAnswer(503, "0")


def wait_until(is_done: Any) -> None:
    deadline = time.monotonic() + 5
    while not is_done():
        if time.monotonic() > deadline:
            raise AssertionError("it did not happen within 5 seconds")
        time.sleep(0.002)


class Transport:
    def __init__(self, *answers: Any) -> None:
        self.answers = answers
        self.bodies: list[Any] = []

    def __call__(self, method: str, url: str, payload: Any, headers: dict[str, str], timeout: float) -> Any:
        answer = self.answers[min(len(self.bodies), len(self.answers) - 1)]
        self.bodies.append(payload)
        if isinstance(answer, Exception):
            raise answer
        return answer


class ErrorResendTest(unittest.TestCase):
    def setUp(self) -> None:
        self.enterContext(mock.patch.object(_error_resend, "_WAITS_SECONDS", (0.01, 0.01, 0.01)))

    def capture(self, transport: Transport) -> Any:
        client = ErrorCaptureClient(
            "https://errors.example.test", write_key=KEY, environment="test", transport=transport
        )
        return client.capture_exception(ValueError("x"))

    def test_the_same_report_is_sent_until_custd_has_it(self) -> None:
        transport = Transport(
            {"status": 503, "headers": {"Retry-After": "0"}}, RetryableError("no answer"), {"status": 200}
        )
        self.assertEqual({"outcome": "rejected", "status": 503, "willResend": True}, self.capture(transport))
        wait_until(lambda: len(transport.bodies) == 3)
        time.sleep(0.05)
        self.assertEqual(3, len(transport.bodies))
        self.assertEqual(1, len(set(transport.bodies)))

    def test_it_gives_up_after_the_last_resend(self) -> None:
        transport = Transport(ConnectionError("no answer"))
        self.assertEqual({"outcome": "unavailable", "willResend": True}, self.capture(transport))
        wait_until(lambda: len(transport.bodies) == 1 + RULE["maxResends"])
        time.sleep(0.05)
        self.assertEqual(1 + RULE["maxResends"], len(transport.bodies))

    def test_a_bounded_number_of_reports_wait(self) -> None:
        resender = ErrorResender()
        may_answer = threading.Event()

        def send() -> SendAnswer:
            may_answer.wait(5)
            return SendAnswer(200)

        self.assertEqual([True] * RULE["maxWaiting"], [resender.offer(DOWN, send) for _ in range(RULE["maxWaiting"])])
        self.assertFalse(resender.offer(DOWN, send))
        may_answer.set()
        wait_until(lambda: resender._thread is None)
        self.assertTrue(resender.offer(DOWN, send))


class ErrorResendRuleTest(unittest.TestCase):
    def test_the_shared_rule(self) -> None:
        self.assertEqual(RULE["maxWaiting"], _error_resend._MAX_WAITING)
        for case in RULE["cases"]:
            for chance in (0, 1):
                with self.subTest(case["name"], chance=chance):
                    wait = resend_wait(case["resends"], SendAnswer(case["status"], case["retryAfter"] or ""), chance)
                    if case["waitSeconds"] is None:
                        self.assertIsNone(wait)
                    else:
                        self.assertAlmostEqual(case["waitSeconds"] * (1 + RULE["jitter"] * chance), wait)

    def test_closing_gives_one_last_try_and_respects_the_server(self) -> None:
        resender = ErrorResender()
        tries: list[str] = []

        def send(name: str) -> SendAnswer:
            tries.append(name)
            return SendAnswer()

        resender.offer(SendAnswer(), lambda: send("no answer"))
        resender.offer(SendAnswer(429, "30"), lambda: send("asked to wait"))
        started = time.monotonic()
        resender.close(2)
        self.assertLess(time.monotonic() - started, 1)
        self.assertEqual(["no answer"], tries)
        self.assertFalse(resender.offer(SendAnswer(), lambda: send("closed")))

    def test_a_script_that_ends_sends_its_report_once_more(self) -> None:
        script = f"""
from custd import ErrorCaptureClient
def transport(*request):
    print("try", flush=True)
    raise ConnectionError
ErrorCaptureClient("https://errors.example.test", write_key="{KEY}", environment="test", transport=transport) \\
    .capture_exception(ValueError("x"))
"""
        env = {**os.environ, "PYTHONPATH": str(SOURCE)}
        ended = subprocess.run([sys.executable, "-c", script], capture_output=True, text=True, env=env, timeout=30)
        self.assertEqual(("try\ntry\n", "", 0), (ended.stdout, ended.stderr, ended.returncode))

    @unittest.skipUnless(hasattr(os, "fork"), "needs fork")
    def test_a_forked_process_starts_empty(self) -> None:
        resender = _error_resend.error_resender
        self.assertTrue(resender.offer(SendAnswer(None), lambda: SendAnswer(200)))
        child = os.fork()
        if child == 0:
            os._exit(1 if resender._waiting or resender._thread else 0)
        self.assertEqual(0, os.waitstatus_to_exitcode(os.waitpid(child, 0)[1]))


if __name__ == "__main__":
    unittest.main()
