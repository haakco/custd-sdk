import json
import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "sdk-python" / "src"))

from custd import (  # noqa: E402
    DOMAIN_HOLDING_STATE_RELEASED,
    DOMAIN_HOLDING_STATE_RELEASING,
    DOMAIN_HOLDING_SURFACE_APP,
    DOMAIN_PROOF_MISSING_CODE,
    DOMAIN_TAKEOVER_REFUSED_CODE,
    TAKEOVER_REFUSAL_RECORD_PUBLISHED,
    CustdClient,
    RequestError,
)

FIXTURE = json.loads((ROOT / "contract-fixtures" / "domain-takeover.json").read_text(encoding="utf-8"))


class Transport:
    """Answers each request with the next scripted (status, body)."""

    def __init__(self, *answers):
        self.answers = list(answers)
        self.calls = []

    def __call__(self, method, url, payload, headers, timeout):
        self.calls.append((method, url.removeprefix("http://localhost:8080/api/v1"), payload))
        status, body = self.answers.pop(0)
        return {"status": status, "body": json.dumps(body), "headers": {}}


def domains_with(transport):
    return CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport).admin.domains


class CompanyDomainTakeoverTest(unittest.TestCase):
    def test_previews_the_takeover_then_takes_over(self):
        transport = Transport((200, FIXTURE["preview"]), (200, FIXTURE["takeOver"]))
        domains = domains_with(transport)

        preview = domains.preview_takeover("d/1", company_slug="acme")
        taken = domains.take_over("d-1")

        takeable, refused = preview["holdings"]
        self.assertEqual("avantetravel.co.za", preview["domain"])
        self.assertNotIn("refusal", takeable)
        self.assertEqual(DOMAIN_HOLDING_SURFACE_APP, takeable["surface"])
        self.assertEqual(TAKEOVER_REFUSAL_RECORD_PUBLISHED, refused["refusal"])
        self.assertIn("still published", refused["refusalDetail"])
        self.assertEqual(DOMAIN_HOLDING_STATE_RELEASED, taken["holdings"][0]["state"])
        self.assertEqual(DOMAIN_HOLDING_STATE_RELEASING, taken["holdings"][1]["state"])
        self.assertEqual(
            [
                ("GET", "/domains/d%2F1/take-over?companySlug=acme", None),
                ("POST", "/domains/d-1/take-over", None),
            ],
            transport.calls,
        )

    def test_no_holdings_is_an_empty_list(self):
        domains = domains_with(Transport((200, FIXTURE["emptyPreview"])))

        self.assertEqual([], domains.preview_takeover("d-1")["holdings"])

    def test_refusals_carry_their_codes(self):
        for key, code in (
            ("refusedProblem", DOMAIN_TAKEOVER_REFUSED_CODE),
            ("proofMissingProblem", DOMAIN_PROOF_MISSING_CODE),
        ):
            with self.assertRaises(RequestError) as caught:
                domains_with(Transport((409, FIXTURE[key]))).take_over("d-1")
            self.assertEqual(409, caught.exception.status)
            self.assertEqual(code, caught.exception.code)


if __name__ == "__main__":
    unittest.main()
