"""Reads Custd's OpenAPI descriptions into the model the SDK generator renders. Standard library only: the contract
sync script imports `trim` from here."""

from __future__ import annotations

import re
from collections.abc import Iterator
from dataclasses import dataclass, field

METHODS = ("post", "get", "put", "patch", "delete")  # The order of the calls on one path.
OPERATION_KEYS = ("operationId", "summary", "parameters", "requestBody", "security")
LIMIT_KEYS = {"minItems", "maxItems", "uniqueItems", "minLength", "maxLength", "minimum", "maximum", "exclusiveMinimum",
              "default"}
SCHEMA_KEYS = LIMIT_KEYS | {"type", "properties", "required", "additionalProperties", "description", "items", "enum",
                            "format", "$ref", "pattern", "readOnly", "examples", "contentEncoding", "contentMediaType",
                            "anyOf", "oneOf"}
PARAMETER_KEYS = {"name", "in", "required", "schema", "description", "explode"}
SCALARS = ("string", "integer", "number", "boolean")
BINARY = "application/octet-stream"
AUTH = {"bearerAuth": "bearer", "custdScope": "bearer", "mobileErrorKey": "mobile-key"}


class Unsupported(Exception):
    """The description holds something the generator does not understand; it never guesses."""


@dataclass(frozen=True)
class Type:
    kind: str  # any, bytes, datetime, list, map, ref, enum or one of SCALARS
    name: str = ""  # Of a ref or enum: "service:Schema" from the reader, the public name in a language module.
    item: Type | None = None  # Of a list or map.


@dataclass
class Field:
    """A property of a model, or a parameter of an operation."""

    wire: str
    type: Type
    required: bool
    nullable: bool = False
    doc: str = ""
    limits: str = ""
    secret: bool = False


@dataclass
class Model:
    """An object with fields, or an enum with values."""

    name: str
    doc: str
    fields: list[Field] = field(default_factory=list)
    values: list[str] = field(default_factory=list)
    # Fields of which exactly one is set, from an object described as one of several shapes.
    one_of: list[str] = field(default_factory=list)
    sent: bool = False
    received: bool = False
    schemas: list[str] = field(default_factory=list)  # Every "service:Schema" this type stands for.
    areas: list[str] = field(default_factory=list)  # Every area that reaches it, generated or not.
    # Of an enum written inside an object: that object, named as in Type.name, and the wire name of the field.
    owner: str = ""
    owner_field: str = ""


@dataclass
class Body:
    kind: str  # json, form, empty, text, bytes or multipart
    required: bool
    type: Type | None = None  # Of json and form.
    media: tuple[str, ...] = ()  # The content types of a text or bytes body, or of the file in a multipart body.
    fields: list[Field] = field(default_factory=list)  # The files of a multipart body.


@dataclass
class Result:
    kind: str  # json, none, text, bytes or redirect
    type: Type | None = None  # Of json.
    media: tuple[str, ...] = ()


@dataclass
class Operation:
    id: str
    service: str
    method: str
    path: str
    summary: str
    auth: str  # bearer, none, optional or mobile-key
    path_params: list[Field]
    query: list[Field]
    headers: list[Field]
    cookies: list[Field]
    body: Body | None
    result: Result
    other_results: list[Result]  # What the operation answers instead when a query parameter asks for it.
    result_headers: list[Field]
    name: str = ""  # The public method name, set for one language.

    def types(self) -> Iterator[Type]:
        """Every type the operation names itself."""
        yield from self.sent_types()
        yield from self.received_types()

    def sent_types(self) -> Iterator[Type]:
        yield from (p.type for p in (*self.path_params, *self.query, *self.headers, *self.cookies))
        if self.body and self.body.type:
            yield self.body.type

    def received_types(self) -> Iterator[Type]:
        yield from (r.type for r in (self.result, *self.other_results) if r.type)


@dataclass(frozen=True)
class Inline:
    """The name an enum takes when the description writes it in place, and the object and field that hold it."""

    name: str
    owner: str = ""
    field: str = ""


@dataclass
class Refusal:
    """An operation the reader cannot read, and why."""

    path: str
    reason: str


def words(name: str) -> list[str]:
    return [w.lower() for w in re.findall(r"[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+", name)]


def pascal(name: str) -> str:
    return "".join(w.capitalize() for w in words(name))


def sentence(name: str) -> str:
    return " ".join(words(name)).capitalize() + "."


def under(path: str, prefix: str) -> bool:
    return path == prefix or path.startswith(prefix + "/")


def named(type_: Type) -> str:
    """The model a type leads to, through any lists and maps."""
    while type_.item:
        type_ = type_.item
    return type_.name


def reached(types: Iterator[Type], models: dict[str, Model]) -> set[str]:
    """The names of the models the types hold, and of every model inside those."""
    names: set[str] = set()
    waiting = [named(t) for t in types]
    while waiting:
        name = waiting.pop()
        if name and name not in names:
            names.add(name)
            waiting += [named(f.type) for f in models[name].fields]
    return names


def answers(responses: dict) -> dict:
    """The success responses. A browser call that only redirects has no 2xx: its redirect is the success."""
    return {s: r for s, r in responses.items() if s.startswith("2")} or \
        {s: r for s, r in responses.items() if s.startswith("3")}


def trim(document: dict, wanted: set[tuple[str, str]]) -> dict:
    """The wanted (METHOD, path) operations and every schema they reach: all the generator needs of a document."""
    paths: dict = {}
    for path, item in document["paths"].items():
        for method, op in item.items():
            if (method.upper(), path) in wanted:
                paths.setdefault(path, {})[method] = \
                    {key: op[key] for key in OPERATION_KEYS if key in op} | {"responses": answers(op["responses"])}
    schemas = document.get("components", {}).get("schemas", {})
    kept = {name: without_schema_link(schemas[name]) for name in sorted(references(paths, schemas))}
    return {"paths": paths, "components": {"schemas": kept}}


def without_schema_link(schema: dict) -> dict:
    """Without the `$schema` property the server adds to every object: no SDK reads it."""
    if "$schema" not in schema.get("properties", {}):
        return schema
    return schema | {"properties": {k: v for k, v in schema["properties"].items() if k != "$schema"}}


def references(node: object, schemas: dict) -> set[str]:
    """The schemas a part of a document reaches."""
    names: set[str] = set()

    def visit(node: object) -> None:
        if isinstance(node, list):
            for child in node:
                visit(child)
        elif isinstance(node, dict):
            name = str(node.get("$ref", "")).rsplit("/", 1)[-1]
            if name and name not in names:
                names.add(name)
                visit(schemas[name])
            for child in node.values():
                visit(child)

    visit(node)
    return names


def limits(schema: dict) -> str:
    """What the server accepts, as sentences. Documentation only: an SDK never checks it."""
    def between(low: object, high: object, unit: str) -> list[str]:
        if low is None and high is None:
            return []
        text = f"At most {high}" if low is None else f"At least {low}" if high is None else \
            f"Exactly {low}" if low == high else f"{low} to {high}"
        last = low if high is None else high
        return [f"{text}{unit[:-1] if unit and last == 1 else unit}."]
    found = [*between(schema.get("minItems"), schema.get("maxItems"), " items"),
             *(["No repeated items."] if schema.get("uniqueItems") else []),
             *between(schema.get("minLength"), schema.get("maxLength"), " characters"),
             *between(schema.get("minimum"), schema.get("maximum"), "")]
    if "exclusiveMinimum" in schema:
        found.append(f"More than {schema['exclusiveMinimum']}.")
    if "enum" in schema and not all(isinstance(v, (str, type(None))) for v in schema["enum"]):
        found.append(f"One of {', '.join(str(v) for v in schema['enum'])}.")
    if "default" in schema:
        found.append(f"Default {schema['default']}.")
    return " ".join(found)


class Reader:
    """Turns one service's description into models and operations. An operation it cannot read lands in `refused`,
    with the place and the reason; the rest stay usable."""

    def __init__(self, spec: dict, service: str) -> None:
        self.service = service
        self.schemas = spec["components"]["schemas"]
        self.models: dict[str, Model] = {}  # By "service:Schema".
        self.failed: dict[str, Unsupported] = {}
        self.reading: list[str] = []
        self.operations: list[Operation] = []
        self.refused: dict[str, Refusal] = {}  # By operationId.
        for path, item in spec["paths"].items():
            for method, op in item.items():
                try:
                    self.operations.append(self.operation(method, path, op))
                except Unsupported as error:
                    self.refused[op["operationId"]] = Refusal(path, str(error))

    def key(self, name: str) -> str:
        return f"{self.service}:{name}"

    def type(self, schema: dict, where: str, inline: Inline) -> tuple[Type, bool]:
        """The type and whether it can be null. An inline enum is named by inline."""
        self.known(schema, where)
        if not schema.keys() - {"description", "examples"}:
            return Type("any"), False
        if "$ref" in schema:
            return self.reference(schema["$ref"].rsplit("/", 1)[-1])
        if "anyOf" in schema:
            return self.nullable_union(schema, where, inline)
        kinds = schema.get("type")
        kinds = kinds if isinstance(kinds, list) else [kinds]
        nullable, kinds = "null" in kinds, [k for k in kinds if k != "null"]
        if len(kinds) != 1 or kinds[0] is None:
            raise Unsupported(f"{where}: needs exactly one type, has {kinds}")
        kind = kinds[0]
        if "enum" in schema and kind != "integer":
            return self.inline_enum(schema, where, inline), nullable
        if kind == "array":
            return Type("list", item=self.item(schema["items"], where + "[]", inline)), nullable
        if kind == "object":
            return self.free_map(schema, where, inline), nullable
        if kind == "string":
            return self.text(schema, where), nullable
        if kind not in SCALARS:
            raise Unsupported(f"{where}: unsupported type {kind}")
        return Type(kind), nullable

    @staticmethod
    def text(schema: dict, where: str) -> Type:
        encoding = schema.get("contentEncoding")
        if encoding not in (None, "base64") or schema.get("format") == "binary":
            raise Unsupported(f"{where}: a JSON value cannot hold {encoding or 'binary'} data")
        return Type("bytes" if encoding else "datetime" if schema.get("format") == "date-time" else "string")

    def reference(self, name: str) -> tuple[Type, bool]:
        """A named object or enum is a model; a name for anything else is only the type it names."""
        schema = self.schemas[name]
        if "properties" in schema or "enum" in schema or "oneOf" in schema or schema.get("additionalProperties") is False:
            return Type("enum" if self.model(name).values else "ref", self.key(name)), False
        if name in self.reading:
            raise Unsupported(f"{name}: refers to itself without an object between")
        self.reading.append(name)
        try:
            return self.type(schema, name, Inline(name))
        finally:
            self.reading.pop()

    def nullable_union(self, schema: dict, where: str, inline: Inline) -> tuple[Type, bool]:
        choices = [s for s in schema["anyOf"] if s != {"type": "null"}]
        if len(choices) != 1 or len(schema["anyOf"]) != 2 or schema.keys() - {"anyOf", "description"}:
            raise Unsupported(f"{where}: anyOf may only be one schema and null")
        return self.type(choices[0], where, inline)[0], True

    def free_map(self, schema: dict, where: str, inline: Inline) -> Type:
        """An object with free keys."""
        values = schema.get("additionalProperties")
        if schema.get("properties") or values in (None, False):
            raise Unsupported(f"{where}: an object needs a name and fields, or free keys")
        return Type("map", item=Type("any") if values is True else self.item(values, where + "{}", inline))

    def item(self, schema: dict, where: str, inline: Inline) -> Type:
        """What a list or map holds. A null list or map inside it reads as an empty one, as it does in a field."""
        kind, nullable = self.type(schema, where, inline)
        if nullable and kind.kind not in ("list", "map"):
            raise Unsupported(f"{where}: a list or map of nullable values is not supported")
        return kind

    def inline_enum(self, schema: dict, where: str, inline: Inline) -> Type:
        name = inline.name
        values = self.enum_values([v for v in schema["enum"] if v is not None], where)
        same_name = self.schemas.get(name)
        if same_name is not None and same_name.get("enum") != values:
            raise Unsupported(f"{where}: its enum would be named {name}, which is already another schema; name the "
                              "enum in the description")
        key = self.key(name)
        if key not in self.models:
            self.models[key] = Model(name, schema.get("description") or sentence(name), values=values, schemas=[key])
            if inline.owner and same_name is None:
                self.models[key].owner, self.models[key].owner_field = self.key(inline.owner), inline.field
        elif self.models[key].values != values:
            raise Unsupported(f"{where}: two different enums would be named {name}; name one in the description")
        return Type("enum", key)

    @staticmethod
    def enum_values(values: list, where: str) -> list[str]:
        if not all(isinstance(v, str) for v in values):
            raise Unsupported(f"{where}: an enum must hold only text, or be of type integer")
        return values

    def model(self, name: str) -> Model:
        key = self.key(name)
        if key in self.failed:
            raise self.failed[key]
        if key not in self.models:
            schema = self.schemas[name]
            model = self.models[key] = Model(name, schema.get("description") or sentence(name), schemas=[key])
            try:
                self.fill(model, schema)
            except Unsupported as error:
                self.failed[key] = error
                raise
        return self.models[key]

    def fill(self, model: Model, schema: dict) -> None:
        name = model.name
        self.known(schema, name)
        if "enum" in schema:
            model.values = self.enum_values(schema["enum"], name)
        elif "oneOf" in schema:
            self.fill_one_of(model, schema)
        elif schema.get("type") != "object" or schema.get("additionalProperties"):
            raise Unsupported(f"{name}: a named schema must be a text enum or an object with fixed properties")
        else:
            model.fields = self.fields(schema, name)

    def fill_one_of(self, model: Model, schema: dict) -> None:
        """An object of one of several shapes, each with one required field of its own, becomes one object that
        names those fields as alternatives."""
        shapes = schema["oneOf"]
        shared = set.intersection(*(set(s.get("properties", {})) for s in shapes))
        for shape in shapes:
            own = [n for n in shape.get("properties", {}) if n not in shared]
            if schema.get("type") != "object" or schema.get("properties") or shape.get("type") != "object" or \
                    len(own) != 1 or own[0] not in shape.get("required", []) or \
                    any(shape["properties"][n] != shapes[0]["properties"][n] for n in shared) or \
                    shared & set(shape["required"]) != shared & set(shapes[0]["required"]):
                raise Unsupported(f"{model.name}: oneOf needs objects that differ in one required field each")
            for f in self.fields(shape, model.name):
                if f.wire in own:
                    f.required = False
                    model.one_of.append(f.wire)
                if f.wire not in [known.wire for known in model.fields]:
                    model.fields.append(f)
        model.fields.sort(key=lambda f: not f.required)

    def fields(self, schema: dict, owner: str) -> list[Field]:
        """Required fields first in the server's order, then the optional ones: the readable order in every language."""
        self.known(schema, owner)
        required = schema.get("required", [])
        properties = {k: v for k, v in schema.get("properties", {}).items() if k != "$schema"}
        found = []
        for wire in [n for n in required if n in properties] + [n for n in properties if n not in required]:
            kind, nullable = self.type(properties[wire], f"{owner}.{wire}", Inline(owner + pascal(wire), owner, wire))
            found.append(Field(wire, kind, wire in required, nullable, properties[wire].get("description", ""),
                               limits(properties[wire])))
        return found

    @staticmethod
    def known(schema: dict, where: str) -> None:
        unknown = set(schema) - SCHEMA_KEYS
        if unknown:
            raise Unsupported(f"{where}: unsupported schema keywords {sorted(unknown)}")

    def operation(self, method: str, path: str, op: dict) -> Operation:
        where = f"{method.upper()} {path}"
        if method not in METHODS:
            raise Unsupported(f"{where}: unsupported path item key {method}")
        parameters = self.parameters(op, where)
        in_path = {p.wire: p for p in parameters["path"]}
        placeholders = re.findall(r"{(\w+)}", path)
        if sorted(placeholders) != sorted(in_path):
            raise Unsupported(f"{where}: its path parameters {sorted(in_path)} are not the ones in the path")
        result, *others = self.results(op, where)
        read = Operation(op["operationId"], self.service, method.upper(), path, op["summary"], self.auth(op, where),
                         [in_path[name] for name in placeholders], parameters["query"], parameters["header"],
                         parameters["cookie"], self.body(op, where), result, others, self.result_headers(op, where))
        for name in sorted(reached(read.types(), self.models)):
            if name in self.failed:
                raise self.failed[name]
        return read

    def parameters(self, op: dict, where: str) -> dict[str, list[Field]]:
        found: dict[str, list[Field]] = {"path": [], "query": [], "header": [], "cookie": []}
        for p in op.get("parameters", []):
            place = f"{where} {p['in']} parameter {p['name']}"
            if p.keys() - PARAMETER_KEYS or p["in"] not in found:
                raise Unsupported(f"{place}: unsupported keys {sorted(p.keys() - PARAMETER_KEYS)} or place")
            kind, nullable = self.type(p["schema"], place, Inline(pascal(op["operationId"]) + pascal(p["name"])))
            text_list = p["in"] == "query" and p.get("explode") is False and kind == Type("list", item=Type("string"))
            if kind.kind not in (*SCALARS, "enum", "datetime") and not text_list:
                raise Unsupported(f"{place}: must be a plain value, or in the query a comma-separated list of text")
            found[p["in"]].append(Field(p["name"], kind, p.get("required", False), nullable and not text_list,
                                        p.get("description", ""), limits(p["schema"])))
        return found

    @staticmethod
    def auth(op: dict, where: str) -> str:
        """How the call signs in. A description without `security` is a bearer call."""
        choices = op.get("security", [{"bearerAuth": []}])
        schemes = {AUTH.get(name, name) for choice in choices for name in choice}
        if not schemes:
            return "none"
        if schemes == {"bearer"}:
            return "optional" if {} in choices else "bearer"
        if schemes == {"mobile-key"} and {} not in choices:
            return "mobile-key"
        raise Unsupported(f"{where}: unsupported security {choices}")

    def named_body(self, media: dict, where: str) -> Type:
        if "$ref" not in media.get("schema", {}):
            raise Unsupported(f"{where}: needs a request body with a named schema")
        kind, _ = self.type(media["schema"], where, Inline(""))
        if kind.kind != "ref":
            raise Unsupported(f"{where}: a request body must be an object with fields")
        return kind

    def body(self, op: dict, where: str) -> Body | None:
        if "requestBody" not in op:
            return None
        content, required = op["requestBody"]["content"], op["requestBody"].get("required", False)
        media = tuple(content)
        if media in (("application/json",), ("application/x-www-form-urlencoded",)):
            kind = self.named_body(content[media[0]], where)
            if media[0] != "application/json":
                return Body("form", required, kind)
            return Body("json", required, kind) if self.models[kind.name].fields else Body("empty", required)
        if media == ("multipart/form-data",):
            return self.multipart(content[media[0]], required, where)
        if all(self.is_binary(c.get("schema", {})) for c in content.values()):
            return Body("bytes", required, media=media)
        if all(m.startswith("text/") and c.get("schema") == {"type": "string"} for m, c in content.items()):
            return Body("text", required, media=media)
        raise Unsupported(f"{where}: unsupported request body {sorted(media)}")

    def multipart(self, content: dict, required: bool, where: str) -> Body:
        schema = content["schema"]
        files = schema.get("properties", {})
        if len(files) != 1 or not all(self.is_binary(f) for f in files.values()):
            raise Unsupported(f"{where}: a multipart body needs exactly one file")
        name, file = next(iter(files.items()))
        accepted = content.get("encoding", {}).get(name, {}).get("contentType", BINARY)
        return Body("multipart", required, media=tuple(t.strip() for t in accepted.split(",")),
                    fields=[Field(name, Type("bytes"), name in schema.get("required", []), doc=file.get("description", ""))])

    @staticmethod
    def is_binary(schema: dict) -> bool:
        return schema.get("type") == "string" and schema.get("format") == "binary"

    def results(self, op: dict, where: str) -> list[Result]:
        """The success answer, then any other content type the caller can ask for."""
        success = answers(op["responses"])
        found: list[list[Result]] = []
        for status, response in success.items():
            results = [Result("redirect")] if status.startswith("3") else self.contents(op, response, where)
            if results not in found:
                found.append(results)
        if len(found) != 1:
            raise Unsupported(f"{where}: needs one success response, has {len(found)}")
        return found[0]

    def contents(self, op: dict, response: dict, where: str) -> list[Result]:
        content = dict(response.get("content") or {})
        found = []
        if "application/json" in content:
            schema = content.pop("application/json").get("schema", {})
            found.append(self.json_result(schema, where, Inline(pascal(op["operationId"]) + "Result")))
        for media, value in content.items():
            schema = value.get("schema", {})
            if not self.is_binary(schema) and schema != {"type": "string"}:
                raise Unsupported(f"{where}: unsupported {media} answer")
        texts = tuple(m for m in content if m.startswith("text/"))
        files = tuple(m for m in content if not m.startswith("text/"))
        found += [Result("text", media=texts)] if texts else []
        found += [Result("bytes", media=files)] if files else []
        return found or [Result("none")]

    def json_result(self, schema: dict, where: str, inline: Inline) -> Result:
        kind, _ = self.type(schema, where + " answer", inline)
        if kind.kind == "bytes":
            raise Unsupported(f"{where}: its answer is described as one base64 JSON string; describe the file it "
                              "sends, by its content type")
        if kind.kind not in ("ref", "list", "map", "any"):
            raise Unsupported(f"{where}: a JSON answer must be an object or a list")
        if kind.kind == "ref" and not self.models[kind.name].fields:
            return Result("none")
        return Result("json", kind)

    def result_headers(self, op: dict, where: str) -> list[Field]:
        """The headers the answer documents. Content-Type is left out: the results name it."""
        found: dict[str, Field] = {}
        for response in answers(op["responses"]).values():
            for name, header in response.get("headers", {}).items():
                if name != "Content-Type":
                    kind, nullable = self.type(header["schema"], f"{where} answer header {name}",
                                               Inline(pascal(op["operationId"]) + pascal(name)))
                    found[name] = Field(name, kind, False, nullable, header["schema"].get("description", ""))
        return list(found.values())
