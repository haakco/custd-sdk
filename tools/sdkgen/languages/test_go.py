import unittest

from description import Unsupported
from fixtures import CLIENTS, PATH, STRING, contract, document, json_content, operation, ref, spec, thing, types
from languages import go
from names import Names, select

CLIENT = CLIENTS["things"] | {"surface": "admin"}
COMPANY = {"in": "query", "name": "companySlug", "schema": STRING, "required": True}
KEY = {"in": "header", "name": "Idempotency-Key", "schema": STRING, "required": True}


def rendered(description: dict, op: dict | None = None, kind: dict | None = None, client: dict | None = None,
             **config: object) -> dict[str, str]:
    """The files of one described call. op, kind and client are its entries in the names file."""
    entries = {"clients": {"things": CLIENT | (client or {})}, "operations": {"saveThing": op or {}},
               "types": {"admin-api:Thing": kind or {}}}
    api = contract(description, **config)
    names = Names("go", entries, api)
    areas, models = select(api, names, go)
    return go.render(areas, models, names, {})


def calls(description: dict, **entries: object) -> str:
    return rendered(description, **entries)["sdk-go/things_calls.go"]


def model_types(description: dict, **entries: object) -> str:
    return rendered(description, **entries)["sdk-go/things_types.go"]


class TypeTest(unittest.TestCase):
    def test_required_optional_and_null(self) -> None:
        self.assertEqual(types(go.go_type), ["string", "string", "*string", "*string", "[]int64", "*int64"])

    def test_an_unset_optional_value_is_left_out_and_an_empty_list_is_sent(self) -> None:
        text = model_types(spec({"id": STRING, "note": STRING, "tags": {"type": "array", "items": STRING}}, ("id",)))
        for line in ('ID string `json:"id"`', 'Note string `json:"note,omitempty"`', 'Tags []string `json:"tags,omitzero"`'):
            self.assertIn(line, text)
        self.assertNotIn("MarshalJSON", text)

    def test_a_required_list_that_is_not_set_is_sent_empty(self) -> None:
        self.assertIn("v.Tags = []string{}", model_types(spec({"tags": {"type": "array", "items": STRING}}, ("tags",))))

    def test_the_names_file_keeps_a_required_list_that_is_not_set_visible_to_the_server(self) -> None:
        described = spec({"tags": {"type": "array", "items": STRING}}, ("tags",))
        text = model_types(described, kind={"send_null": ["tags"]})
        self.assertIn('Tags []string `json:"tags"`', text)
        self.assertNotIn("MarshalJSON", text)

    def test_the_names_file_sends_an_optional_field_always_or_as_a_pointer(self) -> None:
        described = spec({"tags": {"type": "array", "items": STRING}, "note": STRING})
        text = model_types(described, kind={"always": ["tags"], "pointer": ["note"]})
        self.assertIn('Tags []string `json:"tags"`', text)
        self.assertIn("v.Tags = []string{}", text)
        self.assertIn('Note *string `json:"note,omitempty"`', text)

    def test_a_secret_is_hidden_from_print_and_log(self) -> None:
        text = model_types(spec({"token": STRING}), secrets={"admin-api:Thing": ["token"]})
        self.assertIn("v.Token = hiddenSecret", text)
        self.assertIn("func (v Thing) GoString() string", text)
        self.assertIn("func (v Thing) LogValue() slog.Value", text)

    def test_a_wrong_entry_in_the_names_file_is_refused(self) -> None:
        for kind in ({"always": ["nmae"]}, {"fields": {"nmae": "Name"}}, {"fields": {"name": "lower"}}):
            with self.subTest(kind), self.assertRaises(Unsupported):
                model_types(spec({"name": STRING}), kind=kind)


class CallTest(unittest.TestCase):
    def test_a_plain_call(self) -> None:
        text = calls(spec({"name": STRING}))
        self.assertIn("func (c *ThingClient) SaveThing(ctx context.Context, req Thing) (*Thing, error) {", text)
        self.assertIn(f'surface: adminSurface, method: http.MethodPost, path: "{PATH}",', text)
        self.assertIn("body: req,", text)

    def test_path_and_query_values(self) -> None:
        described = document(operation(parameters=[
            {"in": "path", "name": "id", "schema": STRING, "required": True}, COMPANY]), path=PATH + "/{id}")
        text = calls(described)
        self.assertIn("companySlug string, id string, req Thing)", text)
        self.assertIn("values: []string{id},", text)
        self.assertIn('"companySlug": queryText(companySlug),', text)
        self.assertIn('needs: []string{"companySlug"},', text)

    def test_the_clients_company_takes_the_place_of_the_argument(self) -> None:
        text = calls(document(operation(parameters=[COMPANY])), op={"company": "config"})
        self.assertIn("actingCompany: true,", text)
        self.assertNotIn("companySlug", text)

    def test_an_argument_that_names_no_company_falls_back_to_the_clients(self) -> None:
        self.assertIn("actingCompany: true,", calls(document(operation(parameters=[COMPANY]))))

    def test_the_company_header_comes_from_the_client(self) -> None:
        header = {"in": "header", "name": "X-Custd-Effective-Company", "schema": STRING}
        text = calls(document(operation(parameters=[header])))
        self.assertIn("companyHeader: true,", text)
        self.assertNotIn("X-Custd-Effective-Company", text)

    def test_what_a_method_leaves_out_is_named(self) -> None:
        body = {"required": False, "content": json_content(ref("Thing"))}
        answer = {"200": {"description": "OK", "content": json_content(ref("Thing")), "headers": {"ETag": {"schema": STRING}}}}
        described = document(operation(requestBody=body, responses=answer))
        with self.assertRaises(Unsupported):
            calls(described)
        self.assertNotIn("body:", calls(described, op={"omit": ["body", "ETag"]}))
        with self.assertRaisesRegex(Unsupported, "not one of its optional parameters"):
            calls(document(operation()), op={"omit": ["body"]})

    def test_a_header_needs_an_argument(self) -> None:
        described = document(operation(parameters=[KEY]))
        with self.assertRaisesRegex(Unsupported, "carries the header Idempotency-Key"):
            calls(described)
        text = calls(described, op={"args": ["Idempotency-Key", "body"]})
        self.assertIn('headers: map[string]string{"Idempotency-Key": idempotencyKey},', text)
        self.assertIn("needsKey: true,", text)

    def test_a_struct_carries_the_parameters_it_is_named_for(self) -> None:
        limit = {"in": "query", "name": "limit", "schema": {"type": "integer"}}
        text = calls(document(operation(parameters=[limit])), op={"args": ["ThingQuery...", "body"]})
        self.assertIn("type ThingQuery struct {\n\tLimit int64\n}", text)
        self.assertIn("query := optional(queryValues)", text)
        self.assertIn('"limit": queryInteger(query.Limit),', text)

    def test_hooks_run_before_the_call_and_on_the_answer(self) -> None:
        text = calls(spec({"name": STRING}), op={"validate": True, "check": "checkThing(req)", "verify": "checkAnswer"})
        order = [text.index(part) for part in ("req.Validate()", "checkThing(req)", "callFor[Thing]", "checkAnswer(answer)")]
        self.assertEqual(order, sorted(order))
        self.assertIn("complete: true,", calls(spec({"name": STRING}), op={"complete": True}))

    def test_a_refused_argument_answers_every_result(self) -> None:
        text = calls(spec({"name": STRING}), op={"validate": True, "metadata": True})
        self.assertIn("(*Thing, ResponseMetadata, error)", text)
        self.assertIn("return nil, ResponseMetadata{}, err", text)

    def test_a_bare_list_can_be_wrapped(self) -> None:
        listed = {"200": {"description": "OK", "content": json_content({"type": "array", "items": ref("Thing")})}}
        described = document(operation(responses=listed))
        self.assertIn("return callList[Thing](ctx, c.admin.client, apiCall{", calls(described))
        text = calls(described, op={"wrap": {"type": "ThingList", "field": "Things"}})
        self.assertIn("return &ThingList{Things: answer}, nil", text)

    def test_a_body_that_may_be_left_out(self) -> None:
        body = {"required": False, "content": json_content(ref("Thing"))}
        self.assertIn("body: optionalBody(req),", calls(document(operation(requestBody=body))))

    def test_an_optional_body_can_have_its_own_method(self) -> None:
        body = {"required": False, "content": json_content(ref("Thing"))}
        text = calls(document(operation(requestBody=body)), op={"with_body": "SaveThingWithDetails"})
        self.assertIn("SaveThing(ctx context.Context) (*Thing, error)", text)
        self.assertIn("SaveThingWithDetails(ctx context.Context, req Thing) (*Thing, error)", text)
        self.assertEqual(text.count("body: optionalBody(req)"), 1)
        with self.assertRaises(Unsupported):
            calls(document(operation()), op={"with_body": "SaveThingWithDetails"})

    def test_a_required_field_needs_an_argument_when_the_body_is_flat(self) -> None:
        described = document(operation(), Thing=thing({"name": STRING, "note": STRING}, ("name",)))
        self.assertIn("body: Thing{Name: name},", calls(described, op={"args": ["body.name"]}))
        with self.assertRaisesRegex(Unsupported, "carries name"):
            calls(described, op={"args": ["body.note"]})


if __name__ == "__main__":
    unittest.main()
