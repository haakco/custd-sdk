import json
import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "sdk-python" / "src"))

from custd import PROTECTED_DOMAIN_RANKING_CODE, PROTECTED_DOMAIN_SOURCE_RANKING, CustdClient, RequestError  # noqa: E402

FIXTURE = json.loads((ROOT / "contract-fixtures" / "protected-domains.json").read_text(encoding="utf-8"))


class Transport:
    """Answers each request with the next scripted (status, body, headers)."""

    def __init__(self, *answers):
        self.answers = list(answers)
        self.calls = []
        self.etags = []

    def __call__(self, method, url, payload, headers, timeout):
        self.calls.append((method, url.removeprefix("http://localhost:8080/api/v1"), payload))
        self.etags.append(headers.get("If-None-Match"))
        status, body, answer_headers = self.answers.pop(0)
        return {"status": status, "body": "" if body is None else json.dumps(body), "headers": answer_headers}


def admin_with(transport, **options):
    return CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport, **options).admin


class ProtectedDomainClientsTest(unittest.TestCase):
    def test_export_is_conditional(self):
        etag = FIXTURE["etag"]
        transport = Transport(
            (200, FIXTURE["export"], {"ETag": etag}), (304, None, {}), (403, {"code": "forbidden"}, {})
        )
        sync = admin_with(transport).protected_domain_sync

        self.assertEqual({"status": "modified", "data": FIXTURE["export"], "etag": etag}, sync.export())
        self.assertEqual({"status": "not_modified", "etag": etag}, sync.export(etag))
        with self.assertRaises(RequestError) as refused:
            sync.export(etag)

        self.assertEqual("forbidden", refused.exception.code)
        self.assertEqual([("GET", "/protected-domains/export", None)] * 3, transport.calls)
        self.assertEqual([None, etag, etag], transport.etags)

    def test_sync_changes_carry_the_staff_reference(self):
        transport = Transport((201, FIXTURE["domain"], {}), (204, None, {}), (409, FIXTURE["rankingProblem"], {}))
        sync = admin_with(transport).protected_domain_sync
        add = {"name": "absa.co.za", "reason": "Bank", "staffReference": "staff-1"}
        removal = {"reason": "Mistake", "staffReference": "staff-1"}

        self.assertEqual(FIXTURE["domain"], sync.add(add))
        sync.remove("absa.co.za", removal)
        with self.assertRaises(RequestError) as refused:
            sync.remove("google.com", removal)

        self.assertEqual(PROTECTED_DOMAIN_RANKING_CODE, refused.exception.code)
        self.assertEqual(
            [
                ("POST", "/protected-domains", add),
                ("DELETE", "/protected-domains/absa.co.za", removal),
                ("DELETE", "/protected-domains/google.com", removal),
            ],
            transport.calls,
        )

    def test_operator_manages_names_and_exceptions(self):
        transport = Transport(
            (200, FIXTURE["list"], {}),
            (201, FIXTURE["domain"], {}),
            (204, None, {}),
            (200, FIXTURE["held"], {}),
            (200, FIXTURE["exceptionList"], {}),
            (201, FIXTURE["exception"], {}),
            (204, None, {}),
        )
        operator = admin_with(transport).protected_domains
        add = {"name": "absa.co.za", "reason": "Bank"}
        allow = {"companySlug": "acme", "name": "absa.co.za", "reason": "Our client"}

        page = operator.list(search="absa", source=PROTECTED_DOMAIN_SOURCE_RANKING, limit=50, offset=100)
        operator.add(add)
        operator.remove("d/1", "Mistake")
        held = operator.list_held_names()
        exceptions = operator.list_exceptions(search="acme")
        operator.allow_exception(allow)
        operator.withdraw_exception("e-1", "Left")

        self.assertEqual(9001, page["total"])
        self.assertEqual("sign_in", held["heldNames"][0]["surface"])
        self.assertEqual("Acme Inc", exceptions["exceptions"][0]["companyName"])
        self.assertEqual(
            [
                ("GET", "/admin/protected-domains?search=absa&source=ranking&limit=50&offset=100", None),
                ("POST", "/admin/protected-domains", add),
                ("DELETE", "/admin/protected-domains/d%2F1", {"reason": "Mistake"}),
                ("GET", "/admin/protected-domains/held", None),
                ("GET", "/admin/protected-domain-exceptions?search=acme", None),
                ("POST", "/admin/protected-domain-exceptions", allow),
                ("DELETE", "/admin/protected-domain-exceptions/e-1", {"reason": "Left"}),
            ],
            transport.calls,
        )


if __name__ == "__main__":
    unittest.main()
