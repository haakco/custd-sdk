import json
import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "sdk-python" / "src"))

from custd import (  # noqa: E402
    COMPANY_DOMAIN_PROOF_METHOD_OPERATOR,
    COMPANY_DOMAIN_PUBLIC_SUFFIX_CODE,
    COMPANY_DOMAIN_SCOPE_DOMAIN,
    COMPANY_DOMAIN_STATE_PROVEN,
    CustdClient,
    RequestError,
)

FIXTURE = json.loads((ROOT / "contract-fixtures" / "company-domains.json").read_text(encoding="utf-8"))


class Transport:
    """Answers each request with the next scripted (status, body)."""

    def __init__(self, *answers):
        self.answers = list(answers)
        self.calls = []

    def __call__(self, method, url, payload, headers, timeout):
        self.calls.append((method, url.removeprefix("http://localhost:8080/api/v1"), payload))
        status, body = self.answers.pop(0)
        return {"status": status, "body": "" if body is None else json.dumps(body), "headers": {}}


def domains_with(transport):
    return CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport).admin.domains


class CompanyDomainClientTest(unittest.TestCase):
    def test_lists_adds_checks_and_removes_the_callers_domains(self):
        transport = Transport(
            (200, FIXTURE["list"]),
            (201, FIXTURE["unproven"]),
            (200, FIXTURE["unproven"]),
            (200, FIXTURE["unproven"]),
            (204, None),
        )
        domains = domains_with(transport)
        add = {"name": "www.avantetravel.co.za", "scope": COMPANY_DOMAIN_SCOPE_DOMAIN}

        listed = domains.list()
        added = domains.add(add)
        domains.get("d/1")
        checked = domains.check("d-1")
        domains.remove("d-1")

        self.assertEqual("dns", listed["domains"][0]["provenBy"])
        self.assertEqual(FIXTURE["unproven"]["record"], added["record"])
        self.assertIn("No TXT record", checked["lastCheckFailure"])
        self.assertEqual(
            [
                ("GET", "/domains", None),
                ("POST", "/domains", add),
                ("GET", "/domains/d%2F1", None),
                ("POST", "/domains/d-1/check", None),
                ("DELETE", "/domains/d-1", None),
            ],
            transport.calls,
        )

    def test_staff_approve_and_withdraw_another_companys_domain(self):
        transport = Transport((200, FIXTURE["proven"]), (200, FIXTURE["unproven"]), (200, FIXTURE["emptyList"]))
        domains = domains_with(transport)

        approved = domains.approve("d-1", company_slug="acme")
        domains.withdraw_approval("d-1", company_slug="acme")
        listed = domains.list(company_slug="acme")

        self.assertEqual(COMPANY_DOMAIN_STATE_PROVEN, approved["state"])
        self.assertEqual(COMPANY_DOMAIN_PROOF_METHOD_OPERATOR, approved["provenBy"])
        self.assertEqual([], listed["domains"])
        self.assertEqual(
            [
                ("POST", "/domains/d-1/approval?companySlug=acme", None),
                ("DELETE", "/domains/d-1/approval?companySlug=acme", None),
                ("GET", "/domains?companySlug=acme", None),
            ],
            transport.calls,
        )

    def test_refusal_carries_its_code(self):
        domains = domains_with(Transport((422, FIXTURE["publicSuffixProblem"])))

        with self.assertRaises(RequestError) as refused:
            domains.add({"name": "co.za"})

        self.assertEqual(COMPANY_DOMAIN_PUBLIC_SUFFIX_CODE, refused.exception.code)


if __name__ == "__main__":
    unittest.main()
