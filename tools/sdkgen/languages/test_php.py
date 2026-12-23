import unittest

from description import Unsupported
from fixtures import CLIENTS, PATH, STRING, contract, document, model, operation, ref, spec, thing
from generate import render
from languages import php
from languages.php import ordered

INTEGER = {"type": "integer"}
ID = {"in": "path", "name": "id", "schema": STRING, "required": True}
LIMIT = {"in": "query", "name": "limit", "schema": INTEGER}
SLUG = {"in": "query", "name": "companySlug", "schema": STRING}
KEY = {"in": "header", "name": "Idempotency-Key", "schema": STRING}


def files(description: dict, op: dict | None = None, kind: dict | None = None, state: dict | None = None,
          client: dict | None = None, **config: object) -> tuple[str, str]:
    """The trait and the class of one described call. op, kind and client are its entries in the names file."""
    client = CLIENTS["things"] | {"file": "Admin/ThingOperations", "namespace": "Admin\\Thing"} | (client or {})
    entries = {"clients": {"things": client}, "operations": {"saveThing": op or {}},
               "types": {"admin-api:Thing": kind or {}}}
    made = render(contract(description, **config), "php", php, entries, {} if state is None else state)
    return made["sdk-php/src/Admin/ThingOperations.php"], made.get("sdk-php/src/Admin/Thing/Thing.php", "")


class TypeTest(unittest.TestCase):
    def test_optional_and_null(self) -> None:
        listed = {"type": ["array", "null"], "items": INTEGER}
        text = files(spec({"name": STRING, "note": STRING, "need": listed, "may": listed}, ("name", "need")))[1]
        for line in ("public string $name,", "public ?string $note = null,", "public array $need,",
                     "public ?array $may = null,", "@param list<int>|null $may"):
            self.assertIn(line, text)

    def test_only_an_optional_field_can_be_left_out_of_a_request(self) -> None:
        text = files(spec({"name": STRING, "note": STRING}, ("name",)))[1]
        self.assertIn("'name' => $this->name,", text)
        self.assertIn("if ($this->note !== null) {\n            $body['note'] = $this->note;", text)

    def test_an_absent_field_keeps_its_value(self) -> None:
        text = files(spec({"on": {"type": "boolean"}}), kind={"absent": {"on": True}})[1]
        self.assertIn("public bool $on = true,", text)
        self.assertIn("Fields::optionalBoolean($payload, 'on') ?? true", text)
        self.assertIn("return [\n            'on' => $this->on,", text)

    def test_the_names_file_can_require_a_field_and_name_a_check(self) -> None:
        text = files(spec({"on": {"type": "boolean"}}), kind={"required": ["on"], "check": "assertValid"})[1]
        self.assertIn("public bool $on,", text)
        self.assertIn("$this->assertValid();", text)

    def test_empty_text_can_read_as_null(self) -> None:
        text = files(spec({"note": STRING}), kind={"empty_is_null": ["note"]})[1]
        self.assertIn("Fields::filledString($payload, 'note')", text)

    def test_a_map_of_lists_is_read_as_one(self) -> None:
        lists = {"type": "object", "additionalProperties": {"type": "array", "items": {}}}
        self.assertIn("Fields::listMap($payload, 'by')", files(spec({"by": lists}, ("by",)))[1])

    def test_a_field_that_is_gone_is_refused_in_the_names_file(self) -> None:
        with self.assertRaisesRegex(Unsupported, "gone: old"):
            files(spec({"name": STRING}), kind={"required": ["old"]})

    def test_a_secret_is_hidden(self) -> None:
        text = files(spec({"token": STRING}, ("token",)), secrets={"admin-api:Thing": ["token"]})[1]
        self.assertIn("#[\\SensitiveParameter] public string $token,", text)
        self.assertIn("'token' => '<redacted>'", text)

    def test_an_object_that_may_be_empty_is_sent_as_an_object(self) -> None:
        text = files(spec({"inner": ref("Inner")}, ("inner",), Inner=thing({"name": STRING})))[1]
        self.assertIn("'inner' => (object) $this->inner->serialise(),", text)


class CallTest(unittest.TestCase):
    def test_a_plain_call(self) -> None:
        text = files(spec({"name": STRING}, ("name",)))[0]
        self.assertIn("public function saveThing(Thing $request): Thing\n", text)
        self.assertIn(f"$this->http->object('POST', '{PATH}', body: $request->serialise())", text)

    def test_a_request_is_left_out_only_when_it_may_be_empty(self) -> None:
        description = spec({"name": STRING})
        self.assertIn("saveThing(Thing $request = new Thing())", files(description)[0])
        self.assertIn("saveThing(Thing $request)", files(description, kind={"needs_one": True})[0])

    def test_path_values_are_checked_and_the_tenant_goes_last(self) -> None:
        described = document(operation(parameters=[ID, SLUG, LIMIT, KEY]), path=PATH + "/{id}")
        text = files(described)[0]
        self.assertRegex(text, r"string \$id,\s+Thing \$request = new Thing\(\),\s+\?int \$limit = null,\s+"
                               r"\?string \$companySlug = null,\s+\?string \$idempotencyKey = null,")
        self.assertIn(f"'{PATH}/' . Path::segment($id)", text)
        self.assertIn("['limit' => $limit, 'companySlug' => $companySlug]", text)
        self.assertIn("headers: ['Idempotency-Key' => $idempotencyKey]", text)

    def test_the_client_can_give_a_header_or_query_parameter(self) -> None:
        text = files(document(operation(parameters=[KEY, SLUG])), client={"given": {"Idempotency-Key": "ownKey", "companySlug": "company"}})[0]
        self.assertIn("saveThing(Thing $request = new Thing()): Thing", text)
        self.assertIn("'Idempotency-Key' => $this->ownKey()", text)
        self.assertIn("'companySlug' => $this->company()", text)

    def test_a_condition_that_answers_304_is_not_offered(self) -> None:
        etag = {"in": "header", "name": "If-None-Match", "schema": STRING}
        self.assertNotIn("ifNoneMatch", files(document(operation(parameters=[etag])))[0])

    def test_the_fields_of_a_body_can_be_arguments(self) -> None:
        text = files(spec({"name": STRING}, ("name",)), op={"flatten": True})[0]
        self.assertIn("public function saveThing(string $name): Thing", text)
        self.assertIn("body: ['name' => $name]", text)

    def test_checks_run_before_the_request(self) -> None:
        text = files(spec({"name": STRING}, ("name",)), op={"check": {"assertThing": ["request"]}})[0]
        self.assertIn("self::assertThing($request);\n        return Thing::fromPayload(", text)

    def test_a_call_without_sign_in_needs_a_public_client(self) -> None:
        with self.assertRaisesRegex(Unsupported, "public"):
            files(document(operation(security=[])))


class ArgumentsTest(unittest.TestCase):
    def order(self, recorded: list[str], properties: dict, required: tuple = ()) -> list[str]:
        return [f.wire for f in ordered(model(properties, required).fields, recorded)]

    def test_a_new_optional_argument_goes_last_so_callers_are_not_shifted(self) -> None:
        self.assertEqual(self.order(["name", "kind"], {"alias": STRING, "kind": STRING, "name": STRING}, ("name",)),
                         ["name", "kind", "alias"])

    def test_a_new_required_argument_comes_before_the_optional_ones(self) -> None:
        self.assertEqual(self.order(["old"], {"new": STRING, "old": STRING}, ("new",)), ["new", "old"])

    def test_the_order_used_is_recorded_and_gone_types_are_dropped(self) -> None:
        state = {"Gone": ["a"]}
        files(spec({"kind": STRING, "name": STRING}, ("name",)), state=state)
        self.assertEqual(state, {"Admin\\Thing\\Thing": ["name", "kind"]})


if __name__ == "__main__":
    unittest.main()
