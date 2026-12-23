"""Unit tests for the SDK generator. Run: bash tools/sdkgen/run.sh -m unittest discover -s tools/sdkgen"""

import unittest

from description import Reader, Unsupported, trim
from generate import FILES, go_type, php_fields, php_type, py_type, render, rust_type, ts_type

STRING = {"type": "string"}


def spec(properties: dict, required: tuple = (), **schemas: dict) -> dict:
    """One operation that sends and returns Thing."""
    content = {"application/json": {"schema": {"$ref": "#/components/schemas/Thing"}}}
    operation = {"operationId": "saveThing", "summary": "Save a thing", "requestBody": {"content": content},
                 "responses": {"200": {"description": "Saved", "content": content}, "default": {"description": "No"}}}
    thing = {"type": "object", "description": "A thing.", "properties": properties, "required": list(required)}
    return {"paths": {"/api/v1/admin/things": {"post": operation}}, "components": {"schemas": {"Thing": thing, **schemas}}}


AREA = {"title": "Things.", "paths": ["/api/v1/admin/things"], "client": "ThingClient", "php_trait": "ThingOperations",
        "php_namespace": "Thing", "flatten": {"go": [], "js": []},
        "operations": {"saveThing": {"go": "Save", "js": "save", "python": "save", "php": "saveThing"}}}


def read(document: dict) -> Reader:
    reader = Reader(document)
    reader.operations(AREA["paths"])
    return reader


def types(schema: dict, required: bool) -> tuple:
    f = read(spec({"value": schema}, ("value",) if required else ())).models["Thing"].fields[0]
    return go_type(f), ts_type(f), py_type(f), php_type(f), rust_type(f, {})


class TypeTest(unittest.TestCase):
    def test_required_optional_and_null(self) -> None:
        nullable = {"type": ["string", "null"]}
        numbers = {"type": ["array", "null"], "items": {"type": "integer"}}
        for name, schema, required, expected in (
            ("required", STRING, True, ("string", "string", "str", "string", "String")),
            ("optional", STRING, False, ("string", "string", "NotRequired[str]", "?string", "Option<String>")),
            ("required null", nullable, True, ("*string", "string | null", "str | None", "?string", "Option<String>")),
            ("optional null", nullable, False,
             ("*string", "string | null", "NotRequired[str | None]", "?string", "Option<String>")),
            ("null list", numbers, True, ("[]int64", "number[]", "list[int]", "array", "Vec<i64>")),
            ("optional number", {"type": "integer"}, False,
             ("*int64", "number", "NotRequired[int]", "?int", "Option<i64>")),
        ):
            with self.subTest(name):
                self.assertEqual(types(schema, required), expected)


class EnumTest(unittest.TestCase):
    INLINE = {"type": "string", "enum": ["on", "switched-off"]}

    def test_an_inline_enum_is_named_after_its_owner_and_field(self) -> None:
        reader = read(spec({"powerState": self.INLINE, "states": {"type": "array", "items": self.INLINE}}))
        self.assertEqual([f.type.name or f.type.item.name for f in reader.models["Thing"].fields],
                         ["ThingPowerState", "ThingStates"])
        self.assertEqual(reader.models["ThingPowerState"].values, ["on", "switched-off"])

    def test_a_null_choice_makes_the_field_nullable(self) -> None:
        reader = read(spec({"state": {"type": ["string", "null"], "enum": ["on", None]}}))
        self.assertTrue(reader.models["Thing"].fields[0].nullable)
        self.assertEqual(reader.models["ThingState"].values, ["on"])

    def test_a_derived_name_that_is_taken_stops(self) -> None:
        with self.assertRaisesRegex(Unsupported, "Thing.state: its enum would be named ThingState"):
            read(spec({"state": self.INLINE}, ThingState={"type": "string", "enum": ["other"]}))

    def test_values_that_share_a_constant_name_stop(self) -> None:
        with self.assertRaisesRegex(Unsupported, "'a-b' does not give a distinct constant name"):
            read(spec({"state": {"type": "string", "enum": ["a-b", "a_b"]}}))


class UnknownTest(unittest.TestCase):
    def test_what_the_reader_does_not_know_stops_with_its_place(self) -> None:
        for message, schema in (
            (r"Thing.value: unsupported schema keywords \['anyOf'\]", {"anyOf": [STRING]}),
            (r"Thing.value: needs exactly one type, has \[None\]", {}),
            (r"Thing.value: needs exactly one type", {"type": ["string", "integer"]}),
            (r"Thing.value: unsupported type object", {"type": "object"}),
            (r"Free: a named schema must be", {"$ref": "#/components/schemas/Free"}),
        ):
            with self.subTest(message), self.assertRaisesRegex(Unsupported, message):
                read(spec({"value": schema}, Free={"type": "object", "additionalProperties": True}))

    def test_a_header_parameter_stops(self) -> None:
        document = spec({"value": STRING})
        document["paths"]["/api/v1/admin/things"]["post"]["parameters"] = [
            {"in": "header", "name": "Idempotency-Key", "schema": STRING}]
        with self.assertRaisesRegex(Unsupported, "POST /api/v1/admin/things header parameter Idempotency-Key"):
            read(document)


class TrimTest(unittest.TestCase):
    def test_only_the_named_paths_and_the_schemas_they_reach_stay(self) -> None:
        document = spec({"part": {"$ref": "#/components/schemas/Part"}},
                        Part={"type": "object", "properties": {"next": {"$ref": "#/components/schemas/Part"}}},
                        Unused=STRING)
        document["paths"]["/api/v1/admin/things-of-others"] = {"get": {}}
        trimmed = trim(document, AREA["paths"])
        self.assertEqual(list(trimmed["paths"]), ["/api/v1/admin/things"])
        self.assertEqual(list(trimmed["components"]["schemas"]), ["Part", "Thing"])
        self.assertEqual(list(trimmed["paths"]["/api/v1/admin/things"]["post"]["responses"]), ["200"])


class PhpArgumentsTest(unittest.TestCase):
    def order(self, recorded: list[str], properties: dict, required: tuple = ()) -> list[str]:
        model = read(spec(properties, required)).models["Thing"]
        return [f.wire for f in php_fields(model, recorded)]

    def test_a_new_optional_argument_goes_last_so_callers_are_not_shifted(self) -> None:
        self.assertEqual(self.order(["name", "kind"], {"alias": STRING, "kind": STRING, "name": STRING}, ("name",)),
                         ["name", "kind", "alias"])

    def test_required_arguments_come_first(self) -> None:
        self.assertEqual(self.order(["old"], {"new": STRING, "old": STRING}, ("new",)), ["new", "old"])


class RenderTest(unittest.TestCase):
    def test_every_language_gets_its_files_and_the_php_order_is_recorded(self) -> None:
        files, arguments = render(spec({"kind": STRING, "name": STRING}, ("name",)), {"things": AREA}, {"Gone": ["a"]})
        for template in FILES:
            self.assertIn(template.format(snake="things", kebab="things"), files)
        self.assertIn("sdk-php/src/Admin/Thing/Thing.php", files)
        self.assertEqual(arguments, {"Thing": ["name", "kind"]})

    def test_an_operation_without_a_public_name_stops(self) -> None:
        with self.assertRaisesRegex(Unsupported, "saveThing"):
            render(spec({"name": STRING}), {"things": AREA | {"operations": {}}}, {})

    def test_a_query_parameter_that_is_not_text_stops(self) -> None:
        document = spec({"name": STRING})
        document["paths"]["/api/v1/admin/things"]["post"]["parameters"] = [
            {"in": "query", "name": "limit", "schema": {"type": "integer"}}]
        with self.assertRaisesRegex(Unsupported, "saveThing: query parameter limit"):
            render(document, {"things": AREA}, {})


if __name__ == "__main__":
    unittest.main()
