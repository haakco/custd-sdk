import unittest

from description import Unsupported
from fixtures import CLIENTS, PATH, STRING, contract, document, json_content, model, operation, ref, spec, thing, types
from languages import python
from languages.python import attribute, member
from names import Names, select

INTEGER = {"type": "integer"}
KEY = {"in": "header", "name": "Idempotency-Key", "schema": STRING, "required": True}
ID = {"in": "path", "name": "id", "schema": STRING, "required": True}
LIMIT = {"in": "query", "name": "limit", "schema": INTEGER}
FROM = {"in": "query", "name": "from", "schema": STRING}


def module(description: dict, op: dict | None = None, kind: dict | None = None, client: dict | None = None,
           **config: object) -> str:
    """The module of one described call. op, kind and client are its entries in the names file."""
    entries = {"clients": {"things": CLIENTS["things"] | (client or {})}, "operations": {"saveThing": op or {}},
               "types": {"admin-api:Thing": kind or {}}}
    api = contract(description, **config)
    names = Names("python", entries, api)
    areas, models = select(api, names, python)
    return python.render(areas, models, names, {})["sdk-python/src/custd/things.py"]


class TypeTest(unittest.TestCase):
    def test_required_optional_and_null(self) -> None:
        self.assertEqual(types(member),
                         ["str", "NotRequired[str]", "str | None", "NotRequired[str | None]", "list[int]",
                          "NotRequired[int]"])

    def test_a_type_that_names_itself_is_quoted(self) -> None:
        self.assertIn('next: NotRequired["Thing"]', module(spec({"next": ref("Thing")})))

    def test_a_key_that_is_no_identifier_uses_the_functional_form(self) -> None:
        text = module(spec({"from": STRING}))
        self.assertIn("Thing = TypedDict(", text)
        self.assertIn('"from": NotRequired[str]', text)

    def test_a_secret_is_marked_and_hidden_from_repr(self) -> None:
        described = spec({"token": STRING}, ("token",))
        secret = {"secrets": {"admin-api:Thing": ["token"]}}
        self.assertIn("token: Annotated[str, SECRET]", module(described, **secret))
        text = module(described, kind={"kind": "dataclass"}, **secret)
        self.assertIn("token: Annotated[str, SECRET]", text)
        self.assertIn("__repr__ = masked", text)

    def test_a_dataclass_field_left_out_is_empty_or_the_servers_default(self) -> None:
        fields = {f.wire: f for f in model({"name": STRING, "count": INTEGER, "size": INTEGER}).fields}
        self.assertEqual([attribute(fields[name], {"size": 5}) for name in ("name", "count", "size")],
                         ['name: str = ""', "count: int | None = None", "size: int = 5"])


class CallTest(unittest.TestCase):
    def test_a_plain_call(self) -> None:
        text = module(spec({"name": STRING}))
        self.assertIn("def save_thing(self, body: Thing) -> Thing:", text)
        self.assertIn(f'return decode(Thing, send(self._api, "POST", "{PATH}", body=body))', text)

    def test_path_values_are_checked_and_an_optional_query_goes_by_keyword(self) -> None:
        text = module(document(operation(parameters=[ID, LIMIT, FROM]), path=PATH + "/{id}"))
        self.assertIn("(self, id: str, body: Thing, *, limit: int | None = None, from_: str | None = None)", text)
        self.assertIn(f'f"{PATH}/{{segment(id)}}"', text)
        self.assertIn('query={"limit": limit, "from": from_}', text)

    def test_a_described_argument_keeps_the_line_limit(self) -> None:
        described = {"in": "query", "name": "companySlug", "schema": STRING, "description": "word and " * 40}
        text = module(document(operation(parameters=[described])))
        self.assertLessEqual(max(len(line) for line in text.splitlines() if "word and" in line), 120)

    def test_a_required_idempotency_key_comes_with_the_options(self) -> None:
        text = module(document(operation(parameters=[KEY])))
        self.assertIn("options: AdminRequestOptions | None = None", text)
        self.assertIn("options=require_idempotency(options)", text)

    def test_flat_arguments_leave_out_what_the_caller_does(self) -> None:
        text = module(spec({"name": STRING, "note": STRING}, ("name",)), op={"args": ["name", "note"]})
        self.assertIn("(self, name: str, note: str | None = None)", text)
        self.assertIn('body=present({"name": name, "note": note})', text)

    def test_a_body_may_be_left_out(self) -> None:
        text = module(spec({"name": STRING}), op={"args": ["body?"]})
        self.assertIn("(self, body: Thing | None = None)", text)
        self.assertIn("body = body or {}", text)

    def test_a_group_carries_the_parameters_it_is_named_for(self) -> None:
        text = module(document(operation(parameters=[LIMIT, FROM])),
                      op={"args": ["query", "body"], "group": {"argument": "query", "type": "ThingQuery"}})
        self.assertIn("class ThingQuery(TypedDict):", text)
        self.assertIn('query={"limit": query.get("limit"), "from": query.get("from")}', text)

    def test_hooks_run_on_the_request_and_the_answer(self) -> None:
        text = module(spec({"name": STRING}), op={"prepare": "ready", "check": "whole", "answer": "strict"})
        self.assertIn("return whole(decode_strict(Thing, send(", text)
        self.assertIn("body=ready(body)", text)
        self.assertIn("from ._checks import ready, whole", text)

    def test_a_bare_list_can_be_wrapped(self) -> None:
        listed = {"200": {"description": "OK", "content": json_content({"type": "array", "items": ref("Thing")})}}
        text = module(document(operation(responses=listed)), op={"wrap": {"type": "ThingList", "field": "things"}})
        self.assertIn("things: list[Thing]", text)
        self.assertIn('return {"things": decode_list(Thing, send(', text)

    def test_a_client_of_functions_takes_the_address(self) -> None:
        text = module(spec({"name": STRING}), client={"functions": True})
        self.assertIn("def save_thing(\n    api_base_url: str,", text)
        self.assertNotIn("class ThingClient", text)


class RefusalTest(unittest.TestCase):
    def refused(self, message: str, description: dict, **entries: object) -> None:
        with self.assertRaisesRegex(Unsupported, message):
            module(description, **entries)

    def test_an_argument_must_name_something(self) -> None:
        self.refused("names no parameter or field", spec({"name": STRING}), op={"args": ["nmae"]})

    def test_no_parameter_is_left_out_quietly(self) -> None:
        self.refused("leave out limit", document(operation(parameters=[LIMIT])), op={"args": ["body"]})
        self.refused("leaves out the required id", document(operation(parameters=[ID]), path=PATH + "/{id}"),
                     op={"args": ["body"]})

    def test_no_header_is_left_out_quietly(self) -> None:
        owner = {"in": "header", "name": "X-Custd-Owning-User-UUID", "schema": STRING}
        described = document(operation(parameters=[owner]))
        self.refused("leave out the header X-Custd-Owning-User-UUID", described)
        self.assertIn("options=options", module(described, client={"options": True}))

    def test_a_group_may_not_take_the_name_of_a_type(self) -> None:
        self.refused("has the name of a type", document(operation(parameters=[LIMIT])),
                     op={"args": ["query", "body"], "group": {"argument": "query", "type": "Thing"}})


if __name__ == "__main__":
    unittest.main()
