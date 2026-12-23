import unittest

from fixtures import CLIENTS, STRING, contract, document, operation, spec, types
from languages import rust
from names import Names, select

COMPANY_ID = {"in": "query", "name": "companyId", "schema": STRING}
COMPANY_HEADER = {"in": "header", "name": "X-Custd-Company-Id", "schema": STRING}


def module(description: dict, op: dict | None = None, kind: dict | None = None, client: dict | None = None,
           **config: object) -> str:
    """The module of one described call. op, kind and client are its entries in the names file."""
    entries = {"clients": {"things": CLIENTS["things"] | (client or {})}, "operations": {"saveThing": op or {}},
               "types": {"admin-api:Thing": kind or {}}}
    api = contract(description, **config)
    names = Names("rust", entries, api)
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

    def test_a_whole_field_can_keep_a_handwritten_type(self) -> None:
        context = {"type": "object", "additionalProperties": {}}
        text = module(spec({"context": context}), kind={"whole": {"context": "EventContext"}})
        self.assertIn("pub context: Option<EventContext>,", text)
        self.assertNotIn("pub struct EventContext", text)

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

    def test_the_client_gives_the_headers_that_say_who_it_acts_for(self) -> None:
        owner = COMPANY_HEADER | {"name": "X-Custd-Owning-User-UUID"}
        text = module(document(operation(parameters=[owner])))
        self.assertIn("(OWNING_USER, self.owning_user())", text)
        self.assertNotIn("owning_user_uuid", text)

    def test_the_client_can_give_the_company_a_call_describes(self) -> None:
        company = COMPANY_ID | {"name": "companySlug"}
        text = module(document(operation(parameters=[company])), client={"acting_company": True})
        self.assertIn("&[], self.acting_company())", text)
        self.assertNotIn("company_slug", text)
        self.assertNotIn("acting_company", module(document(operation()), client={"acting_company": True}))
        self.assertIn("company_slug: Option<&str>", module(document(operation(parameters=[company]))))

    def test_an_enum_parameter_can_stay_text(self) -> None:
        kind = {"in": "query", "name": "kind", "schema": {"type": "string", "enum": ["a", "b"]}}
        self.assertIn("kind: Option<&str>", module(document(operation(parameters=[kind])), op={"text": ["kind"]}))


if __name__ == "__main__":
    unittest.main()
