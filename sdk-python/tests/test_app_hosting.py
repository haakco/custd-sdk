"""App hosting removal names what it removes, and its status carries the receipt."""

import pathlib
import sys
import unittest
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import CustdClient
from custd.app_hosting import AppHostingClient

ENV: Any = {"companySlug": "acme", "projectEnvironmentUuid": "env-1"}
STATUS = {
    "state": "removing",
    "declaredRevision": 1,
    "appliedRevision": 1,
    "attempts": 0,
    "deployPending": False,
    "removalRequested": True,
    "running": False,
    "removal": {"reference": "ref-1", "dataRecoverableUntil": "2027-01-01T00:00:00Z"},
}


class AppHostingRemovalTest(unittest.TestCase):
    def test_remove_sends_the_confirmation_and_reads_the_receipt(self) -> None:
        sent: list[tuple[str, str]] = []

        def transport(method: str, url: str, payload: Any, headers: Any, timeout: Any) -> dict[str, Any]:
            sent.append((method, url))
            return {"status": 202, "body": STATUS}

        hosting = AppHostingClient(CustdClient(base_url="http://localhost:8080", token="token"), transport)
        with self.assertRaises(ValueError):
            hosting.remove(ENV, " ")
        status = hosting.remove(ENV, "env-1")
        self.assertEqual(
            sent,
            [("DELETE", "http://localhost:8080/api/v1/app-hosting/companies/acme/environments/env-1?confirm=env-1")],
        )
        self.assertEqual(status["removal"]["reference"], "ref-1")
        self.assertEqual(status["removal"].get("dataRecoverableUntil"), "2027-01-01T00:00:00Z")


if __name__ == "__main__":
    unittest.main()
