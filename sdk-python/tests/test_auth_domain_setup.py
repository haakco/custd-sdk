"""First-time setup of a sign-in domain, and the refusal at the company's login address limit."""

import json
import pathlib
import sys
import unittest
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import (
    AUTH_DOMAIN_LIMIT_REACHED_CODE,
    AUTH_DOMAIN_SET_UP_TOO_OFTEN_CODE,
    AuthDomainBinding,
    CustdClient,
    RequestError,
)

FIXTURES = pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures"


def client_answering(status: int, body: str) -> CustdClient:
    def transport(method: str, url: str, payload: Any, headers: dict[str, str], timeout: float) -> dict[str, Any]:
        return {"status": status, "body": body}

    return CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)


def read(name: str) -> AuthDomainBinding:
    bindings = json.loads((FIXTURES / "auth-domain-setup.json").read_text(encoding="utf-8"))
    client = client_answering(200, json.dumps(bindings[name]))
    return client.admin.auth_projects.get_environment_domain("project-1", "environment-1")


class AuthDomainSetupTest(unittest.TestCase):
    def test_accepted_address_without_a_slot_is_pending_with_the_step_that_waits(self) -> None:
        binding = read("waitingForSlot")

        self.assertNotIn("slotRef", binding)
        self.assertEqual("pending", binding["status"])
        setup = binding["setup"]
        self.assertEqual("in_progress", setup["state"])
        self.assertTrue(setup["slow"])
        self.assertEqual(["directory", "service", "address", "login_page"], [step["name"] for step in setup["steps"]])
        self.assertEqual("capacity_unavailable", setup["steps"][0]["reason"])
        self.assertEqual({"name": "service", "state": "waiting"}, setup["steps"][1])

    def test_setup_ends_as_ready_or_as_failed_with_a_reason(self) -> None:
        ready = read("ready")["setup"]
        self.assertEqual(("ready", "2026-12-24T09:00:24Z"), (ready["state"], ready["finishedAt"]))
        failed = read("failed")["setup"]
        self.assertEqual("failed", failed["state"])
        self.assertEqual(("failed", "dns_record_missing"), (failed["steps"][2]["state"], failed["steps"][2]["reason"]))

    def test_setup_tells_whether_people_were_restored(self) -> None:
        again = read("setUpAgain")["setup"]
        self.assertEqual("restored", again["users"])
        self.assertEqual("previous_service_restoring", again["steps"][0]["reason"])
        self.assertEqual("empty", read("ready")["setup"]["users"])
        self.assertNotIn("users", read("waitingForSlot")["setup"])
        self.assertEqual("retired", read("removed")["status"])

    def test_address_without_setup_and_values_a_newer_custd_adds(self) -> None:
        self.assertNotIn("setup", read("withoutSetup"))
        self.assertEqual("added-later", read("addedLater")["setup"]["steps"][0]["state"])


class LoginAddressLimitRefusalTest(unittest.TestCase):
    def test_refusal_carries_used_and_limit(self) -> None:
        body = (FIXTURES / "auth-domain-limit-reached-problem.json").read_text(encoding="utf-8")
        with self.assertRaises(RequestError) as raised:
            client_answering(409, body).admin.auth_projects.mint_environment_domain(
                "project-1", "environment-1", {"label": "acme"}
            )
        error = raised.exception
        self.assertEqual((AUTH_DOMAIN_LIMIT_REACHED_CODE, "none"), (error.code, error.retryability))
        self.assertEqual((12, 10), (error.used, error.limit))
        self.assertIsNone(error.retry_at)

    def test_refusal_carries_when_an_address_is_possible_again(self) -> None:
        body = (FIXTURES / "auth-domain-set-up-too-often-problem.json").read_text(encoding="utf-8")
        with self.assertRaises(RequestError) as raised:
            client_answering(409, body).admin.auth_projects.mint_environment_domain(
                "project-1", "environment-1", {"label": "acme"}
            )
        error = raised.exception
        self.assertEqual((AUTH_DOMAIN_SET_UP_TOO_OFTEN_CODE, "2026-12-31T09:30:00Z"), (error.code, error.retry_at))
        self.assertIsNone(error.limit)

    def test_refusal_says_that_nothing_changed_only_when_that_is_certain(self) -> None:
        for body, expected in (({"nothingChanged": True}, True), ({}, False)):
            with self.subTest(expected), self.assertRaises(RequestError) as raised:
                client_answering(503, json.dumps({"title": "Unavailable", "status": 503, **body})).admin.tenants.list()
            self.assertIs(raised.exception.nothing_changed, expected)

    def test_other_refusals_carry_no_counts_and_zero_is_a_count(self) -> None:
        other = (FIXTURES / "machine-access-blocked-problem.json").read_text(encoding="utf-8")
        with self.assertRaises(RequestError) as raised:
            client_answering(403, other).admin.tenants.list()
        self.assertEqual((None, None), (raised.exception.used, raised.exception.limit))
        zero = json.dumps({"title": "Conflict", "status": 409, "used": 0, "limit": 0})
        with self.assertRaises(RequestError) as raised:
            client_answering(409, zero).admin.tenants.list()
        self.assertEqual((0, 0), (raised.exception.used, raised.exception.limit))


class ReleaseAddressTest(unittest.TestCase):
    def test_release_names_the_address_with_all_digits_or_sends_no_body(self) -> None:
        created_at = "2026-12-24T01:02:03.456789Z"
        bodies: list[Any] = []

        def transport(method: str, url: str, payload: Any, headers: dict[str, str], timeout: float) -> dict[str, Any]:
            bodies.append(payload)
            return {"status": 200, "body": json.dumps({"createdAt": created_at})}

        client = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport)
        projects = client.admin.auth_projects
        current = projects.release_environment_domain("project-1", "environment-1")
        projects.release_environment_domain("project-1", "environment-1", {"createdAt": current["createdAt"]})
        self.assertEqual([None, {"createdAt": created_at}], bodies)


if __name__ == "__main__":
    unittest.main()
