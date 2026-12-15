import json
import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "sdk-python" / "src"))

from custd import (  # noqa: E402
    DOMAIN_HOLDING_IN_USE_MAIL_ROUTES_HERE,
    DOMAIN_HOLDING_STATE_RELEASED,
    DOMAIN_HOLDING_SURFACE_APP,
    DOMAIN_IN_USE_CODE,
    CustdClient,
    RequestError,
)

FIXTURE = json.loads((ROOT / "contract-fixtures" / "domain-releases.json").read_text(encoding="utf-8"))


class Transport:
    """Answers each request with the next scripted (status, body)."""

    def __init__(self, *answers):
        self.answers = list(answers)
        self.calls = []

    def __call__(self, method, url, payload, headers, timeout):
        self.calls.append((method, url.removeprefix("http://localhost:8080/api/v1/admin"), payload))
        status, body = self.answers.pop(0)
        return {"status": status, "body": "" if body is None else json.dumps(body), "headers": {}}


def releases_with(transport):
    return CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport).admin.domain_releases


class DomainReleaseClientTest(unittest.TestCase):
    def test_lists_the_holders_then_releases_one_companys_holdings(self):
        transport = Transport((200, FIXTURE["holders"]), (200, FIXTURE["release"]))
        releases = releases_with(transport)
        body = {"name": "www.avantetravel.co.za", "companySlug": "avante", "reason": "Owner proved it elsewhere"}

        holders = releases.list_domain_holders("www.avantetravel.co.za")
        released = releases.release_domain(body)

        self.assertEqual(DOMAIN_HOLDING_SURFACE_APP, holders["holders"][0]["surface"])
        self.assertNotIn("inUse", holders["holders"][0])
        self.assertEqual(DOMAIN_HOLDING_IN_USE_MAIL_ROUTES_HERE, holders["holders"][1]["inUse"])
        self.assertEqual(DOMAIN_HOLDING_STATE_RELEASED, released["holdings"][0]["state"])
        self.assertEqual(
            [
                ("GET", "/domain-holders?name=www.avantetravel.co.za", None),
                ("POST", "/domain-releases", body),
            ],
            transport.calls,
        )

    def test_a_name_nobody_holds_is_an_empty_list(self):
        releases = releases_with(Transport((200, FIXTURE["emptyHolders"])))

        self.assertEqual([], releases.list_domain_holders("nobody.example.com")["holders"])

    def test_refusal_carries_its_code(self):
        releases = releases_with(Transport((409, FIXTURE["inUseProblem"])))

        with self.assertRaises(RequestError) as refused:
            releases.release_domain({"name": "www.avantetravel.co.za", "companySlug": "avante", "reason": "r"})

        self.assertEqual(DOMAIN_IN_USE_CODE, refused.exception.code)


if __name__ == "__main__":
    unittest.main()
