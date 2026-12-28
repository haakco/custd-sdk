"""The durable job and customer webhook rules every FakeCustd shares with Custd."""

from __future__ import annotations

import json
import pathlib
import re
import sys
import unittest
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import SIGNING_SECRET_ROTATION_IN_PROGRESS_CODE
from custd.errors import RequestError
from custd.testing import FakeCustd

FIXTURES = pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures"


class FakeDurableJobsTest(unittest.TestCase):
    def test_answers_the_shared_job_contract(self) -> None:
        self.run_contract("fake-durable-jobs.json")

    def test_answers_the_shared_customer_webhook_contract(self) -> None:
        self.run_contract("fake-customer-webhooks.json")

    def run_contract(self, name: str) -> None:
        fixture = json.loads((FIXTURES / name).read_text())
        now = fixture["startUnix"]
        fake = FakeCustd(environment_id=fixture["environmentId"], now=lambda: now)
        saved = {"environmentId": fixture["environmentId"]}

        def fill(value: Any) -> Any:
            return re.sub(r"\{(\w+)\}", lambda m: saved[m.group(1)], value) if isinstance(value, str) else value

        self.assertTrue(fixture["steps"])
        for step in fixture["steps"]:
            now += step.get("advanceSeconds", 0)
            if change := step.get("setJobStatus"):
                fake.set_job_status(fill(change["job"]), change["status"])
            request, want = step["request"], step["response"]
            answer = fake.admin_transport(
                request["method"], fake.api_url + fill(request["path"]), request.get("body"), {}, 5
            )
            body = json.loads(answer["body"])
            with self.subTest(step["name"]):
                self.assertEqual(answer["status"], want["status"], body)
                for field, value in want.get("equals", {}).items():
                    self.assertEqual(body.get(field), fill(value), field)
                for field, value in want.get("differs", {}).items():
                    self.assertTrue(body.get(field), field)
                    self.assertNotEqual(body[field], fill(value), field)
                for field in want.get("absent", []):
                    self.assertNotIn(field, body)
            saved.update({name: body[field] for name, field in want.get("save", {}).items()})

    def test_refuses_to_set_the_status_of_an_unknown_job(self) -> None:
        with self.assertRaises(KeyError):
            FakeCustd().set_job_status("missing", "running")

    def test_rotates_through_the_app_client_with_an_override(self) -> None:
        jobs = FakeCustd().client().app.jobs
        first = jobs.rotate_signing_secret()
        with self.assertRaises(RequestError) as refused:
            jobs.rotate_signing_secret()
        self.assertEqual(refused.exception.status, 409)
        self.assertEqual(refused.exception.code, SIGNING_SECRET_ROTATION_IN_PROGRESS_CODE)
        forced = jobs.rotate_signing_secret({"force": True})
        self.assertEqual(forced["previousSigningSecret"], first["signingSecret"])
        self.assertNotIn("previousSigningSecret", jobs.rotate_signing_secret({"revokePrevious": True}))


if __name__ == "__main__":
    unittest.main()
