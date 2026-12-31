"""Unit tests for the SDK generator's shared part. Run: bash tools/sdkgen/run.sh -m unittest discover -s tools/sdkgen"""

import json
import tempfile
import unittest
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import patch

import generate
from description import Model, Operation, Reader, Type, Unsupported, pascal, trim
from fixtures import CLIENTS, CONFIG, PATH, STRING, contract, document, json_content, model, operation, ref, spec, thing
from names import Names, placed_models, select

BINARY = {"type": "string", "format": "binary", "contentMediaType": "application/octet-stream"}


def read(op: dict, method: str = "post", path: str = PATH, **schemas: dict) -> Operation:
    """The operation, or the reason the reader refuses it."""
    reader = Reader(document(op, method, path, **schemas), "admin-api")
    for refusal in reader.refused.values():
        raise Unsupported(refusal.reason)
    return reader.operations[0]


def parameter(place: str, name: str, schema: dict, **keys: object) -> dict:
    return {"in": place, "name": name, "schema": schema, **keys}


def answer(content: dict, status: str = "200", **keys: object) -> dict:
    return {"responses": {status: {"description": "OK", "content": content, **keys}}}


class FieldTest(unittest.TestCase):
    def test_every_kind_of_value(self) -> None:
        for name, schema, expected in (
            ("untyped", {}, Type("any")),
            ("free keys", {"type": "object", "additionalProperties": {}}, Type("map", item=Type("any"))),
            ("any keys", {"type": "object", "additionalProperties": True}, Type("map", item=Type("any"))),
            ("numbers by key", {"type": "object", "additionalProperties": {"type": "integer"}},
             Type("map", item=Type("integer"))),
            ("base64", {"type": "string", "contentEncoding": "base64"}, Type("bytes")),
            ("list of objects", {"type": "array", "items": ref("Part")}, Type("list", item=Type("ref", "admin-api:Part"))),
            ("lists by key", {"type": "object", "additionalProperties": {"type": ["array", "null"], "items": STRING}},
             Type("map", item=Type("list", item=Type("string")))),
            ("a name for text", ref("Role"), Type("string")),
            ("integer enum", {"type": "integer", "enum": [1, 2]}, Type("integer")),
        ):
            with self.subTest(name):
                found = model({"value": schema}, Part=thing({"id": STRING}), Role=STRING)
                self.assertEqual(found.fields[0].type, expected)

    def test_one_schema_or_null_is_nullable(self) -> None:
        field = model({"part": {"anyOf": [ref("Part"), {"type": "null"}]}}, Part=thing({"id": STRING})).fields[0]
        self.assertEqual((field.type.name, field.nullable), ("admin-api:Part", True))

    def test_limits_are_documentation(self) -> None:
        for schema, expected in (
            ({"type": "array", "items": STRING, "minItems": 1, "maxItems": 50, "uniqueItems": True},
             "1 to 50 items. No repeated items."),
            ({"type": "integer", "minimum": 1, "default": 25}, "At least 1. Default 25."),
            ({"type": "string", "minLength": 1}, "At least 1 character."),
            ({"type": "number", "exclusiveMinimum": 0}, "More than 0."),
            ({"type": "string", "maxLength": 9}, "At most 9 characters."),
            ({"type": "integer", "enum": [1]}, "One of 1."),
        ):
            with self.subTest(expected):
                self.assertEqual(model({"value": schema}).fields[0].limits, expected)

    def test_an_object_of_one_of_several_shapes_names_the_alternatives(self) -> None:
        def shape(own: str) -> dict:
            return {"type": "object", "properties": {own: {"type": "integer"}, "kind": STRING}, "required": [own, "kind"]}
        described = spec({"cue": ref("Cue")}, Cue={"type": "object", "oneOf": [shape("ms"), shape("share")]})
        reader = Reader(described, "admin-api")
        cue = reader.models["admin-api:Cue"]
        self.assertEqual(cue.one_of, ["ms", "share"])
        self.assertEqual([(f.wire, f.required) for f in cue.fields], [("kind", True), ("ms", False), ("share", False)])


class EnumTest(unittest.TestCase):
    INLINE = {"type": "string", "enum": ["on", "switched-off"]}

    def test_an_inline_enum_is_named_after_its_owner_and_field(self) -> None:
        reader = Reader(spec({"powerState": self.INLINE, "states": {"type": "array", "items": self.INLINE}}), "admin-api")
        self.assertEqual(reader.models["admin-api:ThingPowerState"].values, ["on", "switched-off"])
        self.assertIn("admin-api:ThingStates", reader.models)

    def test_a_null_choice_makes_the_field_nullable(self) -> None:
        self.assertTrue(model({"state": {"type": ["string", "null"], "enum": ["on", None]}}).fields[0].nullable)

    def test_a_derived_name_that_is_taken_stops(self) -> None:
        reader = Reader(spec({"state": self.INLINE}, ThingState={"type": "string", "enum": ["other"]}), "admin-api")
        self.assertIn("Thing.state: its enum would be named ThingState", reader.refused["saveThing"].reason)


class UnknownTest(unittest.TestCase):
    def test_what_the_reader_does_not_know_is_refused_with_its_place(self) -> None:
        for message, schema in (
            ("Thing.value: unsupported schema keywords ['allOf']", {"allOf": [STRING]}),
            ("Thing.value: anyOf may only be one schema and null", {"anyOf": [STRING, {"type": "integer"}]}),
            ("Thing.value: needs exactly one type", {"type": ["string", "integer"]}),
            ("Thing.value: an object needs a name and fields", {"type": "object"}),
            ("Thing.value[]: a list or map of nullable values", {"type": "array", "items": {"type": ["string", "null"]}}),
            ("Thing.value: a JSON value cannot hold binary data", BINARY),
            ("Thing.value: an enum must hold only text", {"type": "string", "enum": ["a", 1]}),
        ):
            with self.subTest(message):
                reader = Reader(spec({"value": schema}), "admin-api")
                self.assertIn(message, reader.refused["saveThing"].reason)

    def test_an_operation_is_refused_for_a_schema_that_failed_earlier(self) -> None:
        # Part leads back to Thing, so it was read before Thing failed.
        described = spec({"part": ref("Part"), "bad": {"allOf": []}}, Part=thing({"owner": ref("Thing")}))
        described["paths"][PATH]["get"] = operation("getPart", requestBody=None, **answer(json_content(ref("Part"))))
        self.assertEqual(sorted(Reader(described, "admin-api").refused), ["getPart", "saveThing"])


class ParameterTest(unittest.TestCase):
    def test_each_place_and_kind(self) -> None:
        op = read(operation(parameters=[
            parameter("path", "version", {"type": "integer"}, required=True),
            parameter("path", "action", {"type": "string", "enum": ["add", "remove"]}, required=True),
            parameter("query", "limit", {"type": "integer", "maximum": 100}, explode=False),
            parameter("query", "month", STRING, required=True, explode=False),
            parameter("query", "ids", {"type": ["array", "null"], "items": STRING}, explode=False),
            parameter("header", "Idempotency-Key", STRING, required=True),
            parameter("cookie", "__Host-owner", STRING, required=True),
        ]), path=PATH + "/{action}/versions/{version}")
        self.assertEqual([(p.wire, p.type) for p in op.path_params],
                         [("action", Type("enum", "admin-api:SaveThingAction")), ("version", Type("integer"))])
        self.assertEqual([(q.wire, q.required, q.limits) for q in op.query],
                         [("limit", False, "At most 100."), ("month", True, ""), ("ids", False, "")])
        self.assertEqual(op.query[2].type, Type("list", item=Type("string")))
        self.assertEqual([p.wire for p in (*op.headers, *op.cookies)], ["Idempotency-Key", "__Host-owner"])

    def test_a_list_that_repeats_its_name_stops(self) -> None:
        with self.assertRaisesRegex(Unsupported, "query parameter ids: must be a plain value"):
            read(operation(parameters=[parameter("query", "ids", {"type": "array", "items": STRING})]))

    def test_how_the_call_signs_in(self) -> None:
        for security, expected in (([{"bearerAuth": []}], "bearer"), ([{"custdScope": ["a.read"]}], "bearer"), ([], "none"),
                                   ([{"bearerAuth": []}, {}], "optional"), ([{"mobileErrorKey": []}], "mobile-key")):
            with self.subTest(expected):
                self.assertEqual(read(operation(security=security)).auth, expected)
        with self.assertRaisesRegex(Unsupported, "unsupported security"):
            read(operation(security=[{"basic": []}]))


class BodyTest(unittest.TestCase):
    def test_each_kind(self) -> None:
        upload = {"properties": {"logo": BINARY}, "required": ["logo"], "type": "object"}
        for kind, media, content in (
            ("json", (), json_content(ref("Thing"))),
            ("empty", (), json_content(ref("Nothing"))),
            ("empty", (), json_content(ref("Closed"))),
            ("text", ("text/csv",), {"text/csv": {"schema": STRING}}),
            ("form", (), {"application/x-www-form-urlencoded": {"schema": ref("Thing")}}),
            ("bytes", ("image/png", "image/webp"), {"image/png": {"schema": BINARY}, "image/webp": {"schema": BINARY}}),
            ("multipart", ("image/png", "image/webp"),
             {"multipart/form-data": {"schema": upload, "encoding": {"logo": {"contentType": "image/png,image/webp"}}}}),
        ):
            with self.subTest(kind):
                body = read(operation(requestBody={"content": content}), Nothing=thing({"$schema": STRING}),
                            Closed={"type": "object", "additionalProperties": False}).body
                self.assertEqual((body.kind, body.media, body.required), (kind, media, False))


class ResultTest(unittest.TestCase):
    def test_each_kind(self) -> None:
        things = {"type": ["array", "null"], "items": ref("Thing")}
        for name, response, kinds in (
            ("object", answer(json_content(ref("Thing"))), ["json"]),
            ("bare list", answer(json_content(things)), ["json"]),
            ("no content", {"responses": {"204": {"description": "Done"}}}, ["none"]),
            ("an object without fields", answer(json_content(ref("Nothing"))), ["none"]),
            ("file", answer({"application/gzip": {"schema": BINARY}}), ["bytes"]),
            ("JSON or CSV", answer(json_content(ref("Thing")) | {"text/csv": {"schema": BINARY}}), ["json", "text"]),
            ("redirect", answer({}, "303"), ["redirect"]),
        ):
            with self.subTest(name):
                op = read(operation(**response), Nothing=thing({"$schema": STRING}))
                self.assertEqual([r.kind for r in (op.result, *op.other_results)], kinds)

    def test_headers_the_caller_needs(self) -> None:
        headers = {"ETag": {"schema": STRING}, "Content-Type": {"schema": STRING}}
        op = read(operation(**answer(json_content(ref("Thing")), headers=headers)))
        self.assertEqual([h.wire for h in op.result_headers], ["ETag"])

    def test_a_file_described_as_base64_json_stops(self) -> None:
        with self.assertRaisesRegex(Unsupported, "one base64 JSON string"):
            read(operation(**answer(json_content({"type": "string", "contentEncoding": "base64"}))))


class TrimTest(unittest.TestCase):
    def test_only_the_wanted_operations_and_the_schemas_they_reach_stay(self) -> None:
        described = spec({"part": ref("Part"), "$schema": STRING}, Part=thing({"next": ref("Part")}), Unused=STRING)
        described["paths"][PATH]["get"] = operation("other")
        trimmed = trim(described, {("POST", PATH)})
        self.assertEqual(list(trimmed["paths"][PATH]), ["post"])
        self.assertEqual(list(trimmed["components"]["schemas"]), ["Part", "Thing"])
        self.assertEqual(list(trimmed["components"]["schemas"]["Thing"]["properties"]), ["part"])
        self.assertEqual(list(trimmed["paths"][PATH]["post"]["responses"]), ["200"])


class AreaTest(unittest.TestCase):
    def test_the_longest_path_wins(self) -> None:
        described = spec({"name": STRING})
        described["paths"][PATH + "/parts"] = {"get": operation("listParts", requestBody=None)}
        parts = {"service": "admin-api", "title": "Parts.", "paths": [PATH + "/parts"]}
        areas = contract(described, areas=CONFIG["areas"] | {"parts": parts}).areas
        self.assertEqual({name: [op.id for op in area.operations] for name, area in areas.items()},
                         {"things": ["saveThing"], "parts": ["listParts"]})

    def test_an_operation_outside_every_area_stops(self) -> None:
        with self.assertRaisesRegex(Unsupported, r"no area for: other \(admin-api /api/v1/other\)"):
            described = spec({"name": STRING})
            described["paths"]["/api/v1/other"] = {"get": operation("other", requestBody=None)}
            contract(described)

    def test_a_secret_is_marked_and_must_exist(self) -> None:
        marked = contract(spec({"token": STRING}), secrets={"admin-api:Thing": ["token"]})
        self.assertTrue(marked.models["admin-api:Thing"].fields[0].secret)
        with self.assertRaisesRegex(Unsupported, "admin-api:Thing.gone as secret"):
            contract(spec({"token": STRING}), secrets={"admin-api:Thing": ["gone"]})


MODULE = SimpleNamespace(method_name=lambda op: op.id, type_name=lambda model, names: model.name)


class NamesTest(unittest.TestCase):
    TWO = {"a": ref("A"), "b": ref("B")}

    def chosen(self, described: dict, data: dict, module: object = MODULE, **config: object) -> tuple:
        joined = contract(described, **config)
        return select(joined, Names("go", {"clients": CLIENTS} | data, joined), module)

    def test_schemas_of_one_shape_can_share_a_public_name(self) -> None:
        described = spec(self.TWO, A=thing({"id": STRING}), B=thing({"id": STRING}))
        _, models = self.chosen(described, {"types": {"admin-api:A": "Part", "admin-api:B": {"name": "Part"}}})
        self.assertEqual(models["Part"].schemas, ["admin-api:A", "admin-api:B"])
        self.assertEqual([f.type.name for f in models["Thing"].fields], ["Part", "Part"])

    def test_schemas_that_differ_cannot(self) -> None:
        described = spec(self.TWO, A=thing({"id": STRING}), B=thing({"id": {"type": "integer"}}))
        with self.assertRaisesRegex(Unsupported, "admin-api:A and admin-api:B would both be Part but differ"):
            self.chosen(described, {"types": {"admin-api:A": "Part", "admin-api:B": "Part"}})

    def test_an_inline_enum_can_be_named_after_its_owners_public_name(self) -> None:
        def type_name(model: Model, names: Names) -> str:
            return model.owner + pascal(model.owner_field) if model.owner else model.name

        described = spec({"state": {"type": "string", "enum": ["on"]}, "role": ref("Role")},
                         Role={"type": "string", "enum": ["admin"]})
        data = {"types": {"admin-api:Thing": "PublicThing"}}
        _, models = self.chosen(described, data, SimpleNamespace(method_name=MODULE.method_name, type_name=type_name))
        self.assertEqual(sorted(models), ["PublicThing", "PublicThingState", "Role"])
        state = models["PublicThingState"]
        self.assertEqual((state.owner, state.owner_field, models["Role"].owner), ("PublicThing", "state", ""))
        self.assertIn("ThingState", self.chosen(described, data)[1])

    def test_two_methods_of_one_name_stop(self) -> None:
        described = spec({"name": STRING})
        described["paths"][PATH]["get"] = operation("getThing", requestBody=None)
        with self.assertRaisesRegex(Unsupported, "ThingClient.save would be both saveThing and getThing"):
            self.chosen(described, {"operations": {"getThing": {"method": "save"}, "saveThing": {"method": "save"}}})

    def test_one_operation_can_be_in_another_client(self) -> None:
        described = spec({"name": STRING})
        described["paths"][PATH]["get"] = operation("getThing", requestBody=None)
        moved = {"method": "save", "client": "OtherClient"}
        data = {"operations": {"getThing": moved | {"file": "other"}, "saveThing": {"method": "save"}}}
        joined = contract(described)
        names = Names("go", {"clients": CLIENTS} | data, joined)
        areas, _ = select(joined, names, MODULE)  # Two methods named save, in two clients.
        self.assertEqual([(c.name, c.file, [op.id for op in c.operations], [op.id for a in c.areas for op in a.operations])
                          for c in names.clients(areas)],
                         [("ThingClient", CLIENTS["things"]["file"], ["saveThing"], ["saveThing"]),
                          ("OtherClient", "other", ["getThing"], ["getThing"])])
        with self.assertRaisesRegex(Unsupported, "client OtherClient needs a file; .*getThing"):
            self.chosen(described, {"operations": {"getThing": moved}})

    def test_one_client_can_span_files(self) -> None:
        described = spec({"part": ref("Part"), "own": ref("Own")}, Part=thing({"id": STRING}), Own=thing({"id": STRING}))
        described["paths"][PATH + "/parts"] = {
            "get": operation("getPart", requestBody=None, **answer(json_content(ref("Part"))))}
        parts = {"service": "admin-api", "title": "Parts.", "paths": [PATH + "/parts"]}
        joined = contract(described, areas=CONFIG["areas"] | {"parts": parts})
        clients = {area: {"client": "CustdClient", "file": area} for area in ("things", "parts")}
        names = Names("rust", {"clients": clients}, joined)
        areas, models = select(joined, names, MODULE)
        found = names.clients(areas)
        self.assertEqual([(c.name, c.file, c.title, [op.id for op in c.operations]) for c in found],
                         [("CustdClient", "things", joined.areas["things"].title, ["saveThing"]),
                          ("CustdClient", "parts", "Parts.", ["getPart"])])
        own, shared = placed_models(found, models)
        self.assertEqual({file: [m.name for m in held] for file, held in own.items()},
                         {"things": ["Own", "Thing"], "parts": []})
        self.assertEqual([m.name for m in shared], ["Part"])
        same = {"operations": {"saveThing": {"method": "call"}, "getPart": {"method": "call"}}}
        with self.assertRaisesRegex(Unsupported, "CustdClient.call would be both saveThing and getPart"):
            select(joined, Names("rust", {"clients": clients} | same, joined), MODULE)
        clients["parts"] = {"client": "PartClient", "file": "things"}
        with self.assertRaisesRegex(Unsupported, "CustdClient and PartClient name the same file things"):
            Names("rust", {"clients": clients}, joined)

    def test_two_clients_cannot_share_a_file(self) -> None:
        file = CLIENTS["things"]["file"]
        with self.assertRaisesRegex(Unsupported, f"ThingClient and OtherClient name the same file {file}"):
            self.chosen(spec({"name": STRING}), {"operations": {"saveThing": {"client": "OtherClient", "file": file}}})

    def test_an_unknown_name_stops(self) -> None:
        for section, value in (("clients", CLIENTS | {"gone": {}}), ("operations", {"gone": {}}),
                               ("handwritten", {"gone": "Why."}), ("types", {"admin-api:Gone": "Gone"})):
            with self.subTest(section), self.assertRaisesRegex(Unsupported, r"names/go.yaml names an unknown \w+: .*one"):
                self.chosen(spec({"name": STRING}), {section: value})

    def test_a_handwritten_operation_keeps_its_generated_types_and_needs_a_reason(self) -> None:
        joined = contract(spec({"name": STRING}))
        names = Names("go", {"clients": CLIENTS, "handwritten": {"saveThing": "An upload with progress."}}, joined)
        areas, models = select(joined, names, MODULE)
        self.assertEqual((areas[0].operations, [op.id for op in areas[0].handwritten]), ([], ["saveThing"]))
        client, = names.clients(areas)
        self.assertEqual((client.operations, list(models)), ([], ["Thing"]))
        with self.assertRaisesRegex(Unsupported, "handwritten saveThing needs a reason"):
            self.chosen(spec({"name": STRING}), {"handwritten": {"saveThing": ""}})

    def test_an_operation_that_cannot_be_read_stops_unless_it_waits_for_custd(self) -> None:
        described = spec({"value": {"allOf": []}})
        with self.assertRaisesRegex(Unsupported, "saveThing in area things cannot be read. Thing.value"):
            self.chosen(described, {})

    def test_a_constant_without_a_usable_name_needs_one(self) -> None:
        described = contract(spec({"unit": {"type": "string", "enum": ["kW", "1"]}}))
        unit = described.models["admin-api:ThingUnit"]
        with self.assertRaisesRegex(Unsupported, "admin-api:ThingUnit: enum value '1' has no distinct constant name"):
            Names("go", {}, described).constants(unit)
        named = Names("go", {"types": {"admin-api:ThingUnit": {"values": {1: "One"}}}}, described)
        self.assertEqual(named.constants(unit), [("kW", "KW"), ("1", "One")])

    def test_every_area_needs_a_client(self) -> None:
        described = spec({"name": STRING})
        self.assertEqual(len(self.chosen(described, {})[0]), 1)
        with self.assertRaisesRegex(Unsupported, "must name a client for every area; missing: things"):
            self.chosen(described, {"clients": {}})


class RunTest(unittest.TestCase):
    def test_a_handwritten_file_is_never_replaced(self) -> None:
        with tempfile.TemporaryDirectory() as root, patch.object(generate, "ROOT", Path(root)):
            Path(root, "client.go").write_text("package custd\n", encoding="utf-8")
            with self.assertRaisesRegex(Unsupported, "would replace handwritten files.*client.go"):
                generate.outdated({"client.go": "// Code generated"})


def sync_script() -> ModuleType:
    source = spec_from_file_location("sync", generate.ROOT / "scripts/sync-api-contract.py")
    sync = module_from_spec(source)
    source.loader.exec_module(sync)
    return sync


class SyncTest(unittest.TestCase):
    def test_only_the_mcp_address_and_its_sign_in_are_protocol_routes(self) -> None:
        sync = sync_script()
        for method, path, excluded in (
            ("ANY", "/mcp", True),
            ("GET", "/mcp/oauth/pi/client.json", True),
            ("GET", "/.well-known/oauth-protected-resource/mcp", True),
            ("ANY", "/mcp/tenant", False),
            ("GET", "/api/v1/approvals", False),
        ):
            with self.subTest(path):
                self.assertEqual(sync.exclusion(method, path) is not None, excluded)

    def test_a_service_may_lack_a_description_only_before_it_is_published(self) -> None:
        sync = sync_script()
        with tempfile.TemporaryDirectory() as folder:
            source = Path(folder).as_uri()
            self.assertIsNone(sync.fetch_description(source, "workflow-api", {"admin-api"}))
            with self.assertRaises(OSError):
                sync.fetch_description(source, "workflow-api", {"admin-api", "workflow-api"})
            Path(folder, "workflow-api.openapi.yaml").write_text("paths: {}\n", encoding="utf-8")
            self.assertEqual(sync.fetch_description(source, "workflow-api", set()), b"paths: {}\n")

    def test_what_custd_does_not_publish_yet_stays_described(self) -> None:
        sync = sync_script()
        kept = document(operation("newThing", requestBody=None, **answer(json_content(ref("New")))), "get", PATH + "/new",
                        New=thing({"thing": ref("Thing")}))
        published = trim(spec({"name": STRING, "added": STRING}), {("POST", PATH)})
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, "openapi").mkdir()
            Path(folder, "openapi", "admin-api.json").write_text(json.dumps(kept), encoding="utf-8")
            wanted = {("POST", PATH), ("GET", PATH + "/new")}
            sync.keep_unpublished_descriptions({"admin-api": published}, wanted, Path(folder))
        self.assertEqual(sorted(published["paths"]), [PATH, PATH + "/new"])
        self.assertEqual(sorted(published["components"]["schemas"]), ["New", "Thing"])
        self.assertIn("added", published["components"]["schemas"]["Thing"]["properties"])

    def test_keep_unpublished_deduplicates_moved_routes_by_method_and_path(self) -> None:
        sync = sync_script()
        entries = [
            {
                "id": "identity-api GET /api/v1/auth-projects",
                "service": "identity-api",
                "method": "GET",
                "path": "/api/v1/auth-projects",
                "sdk": "required",
                "operationId": "listAuthProjects",
            },
        ]
        keep_from_ops = {
            "operations": [
                {
                    "id": "admin-api GET /api/v1/auth-projects",
                    "service": "admin-api",
                    "method": "GET",
                    "path": "/api/v1/auth-projects",
                    "sdk": "required",
                    "operationId": "listAuthProjects",
                    "example": "examples/listAuthProjects.json",
                },
                {
                    "id": "admin-api POST /api/v1/future-only",
                    "service": "admin-api",
                    "method": "POST",
                    "path": "/api/v1/future-only",
                    "sdk": "required",
                    "operationId": "createFutureOnly",
                    "example": "examples/createFutureOnly.json",
                },
            ],
        }
        with tempfile.TemporaryDirectory() as folder:
            keep_from = Path(folder, "keep_from")
            out_dir = Path(folder, "out")
            (keep_from / "examples").mkdir(parents=True)
            (out_dir / "examples").mkdir(parents=True)
            (keep_from / "operations.json").write_text(json.dumps(keep_from_ops), encoding="utf-8")
            (keep_from / "examples" / "listAuthProjects.json").write_text('{"minimal":{},"maximal":{}}\n', encoding="utf-8")
            (keep_from / "examples" / "createFutureOnly.json").write_text('{"minimal":{},"maximal":{}}\n', encoding="utf-8")
            with patch.object(sync, "OUT", out_dir):
                kept = sync.keep_unpublished(entries, keep_from)
            self.assertEqual(kept, ["admin-api POST /api/v1/future-only"])
            self.assertEqual([e["id"] for e in entries], [
                "identity-api GET /api/v1/auth-projects",
                "admin-api POST /api/v1/future-only",
            ])
            self.assertFalse((out_dir / "examples" / "listAuthProjects.json").exists())
            self.assertTrue((out_dir / "examples" / "createFutureOnly.json").exists())


if __name__ == "__main__":
    unittest.main()
