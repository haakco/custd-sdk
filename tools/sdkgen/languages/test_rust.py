import unittest
from unittest.mock import patch

from fixtures import CLIENTS, STRING, contract, document, operation, spec, types
from languages import rust
from names import Names, select

COMPANY_ID = {"in": "query", "name": "companyId", "schema": STRING}
COMPANY_HEADER = {"in": "header", "name": "X-Custd-Company-Id", "schema": STRING}


def module(description: dict, op: dict | None = None, kind: dict | None = None, **config: object) -> str:
    """The module of one described call. op and kind are its entries in the names file."""
    entries = {"clients": {"things": CLIENTS["things"]}, "operations": {"saveThing": op or {}},
               "types": {"admin-api:Thing": kind or {}}}
    api = contract(description, **config)
    names = Names("rust", entries, api)
    with patch.object(rust, "READY", ("things",)):
        areas, models = select(api, names, rust)
    files = rust.render(areas, models, names, {})
    return next(text for path, text in files.items() if not path.endswith("/mod.rs"))


class TypeTest(unittest.TestCase):
    def test_required_optional_and_null(self) -> None:
        writer = rust.Writer({}, None)
        self.assertEqual(types(lambda f: writer.member(f, f.wire, {}).type),
                         ["String", "Option<String>", "Option<String>", "Option<String>", "Vec<i64>", "Option<i64>"])

    def test_words(self) -> None:
        self.assertEqual([rust.snake(name) for name in ("OAuthClientId", "sha256", "p95Ms", "GitHubURL")],
                         ["oauth_client_id", "sha256", "p95_ms", "github_url"])

    def test_a_map_of_maps_keeps_its_depth(self) -> None:
        nested = {"type": "object", "additionalProperties": {"type": "object", "additionalProperties": {}}}
        self.assertIn("pub contexts: BTreeMap<String, BTreeMap<String, Value>>,", module(spec({"contexts": nested})))

    def test_a_secret_is_hidden_from_debug(self) -> None:
        text = module(spec({"token": STRING, "name": STRING}), secrets={"admin-api:Thing": ["token"]})
        self.assertIn('.field("token", &"<redacted>")', text)
        self.assertIn('.field("name", &self.name)', text)
        self.assertNotIn("derive(Debug", text)

    def test_a_type_can_be_checked_by_a_handwritten_one(self) -> None:
        self.assertIn('#[serde(try_from = "crate::x::Record")]',
                      module(spec({"name": STRING}), kind={"read_as": "crate::x::Record"}))


class CallTest(unittest.TestCase):
    def test_a_plain_call(self) -> None:
        self.assertIn("pub fn save_thing(&self, request: &Thing) -> Result<Thing>", module(spec({"name": STRING})))

    def test_a_header_loses_its_prefix_unless_a_query_parameter_has_that_name(self) -> None:
        alone = module(document(operation(parameters=[COMPANY_HEADER])))
        self.assertIn("company_id: Option<&str>", alone)
        self.assertNotIn("custd_company_id", alone)
        both = module(document(operation(parameters=[COMPANY_HEADER, COMPANY_ID])))
        self.assertIn("custd_company_id: Option<&str>", both)


if __name__ == "__main__":
    unittest.main()
