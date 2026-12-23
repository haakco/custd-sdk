"""Reads the part of Custd's OpenAPI description the SDK generator uses. Standard library only: the contract sync
script imports `trim` from here."""

from __future__ import annotations

import re
from dataclasses import dataclass, field

METHODS = ("get", "post", "put", "patch", "delete")
OPERATION_KEYS = ("operationId", "summary", "parameters", "requestBody")
SCHEMA_KEYS = {"type", "properties", "required", "additionalProperties", "description", "items", "enum", "format",
               "$ref", "minLength", "maxLength", "minimum", "maximum", "pattern", "readOnly", "examples", "default"}
SCALARS = ("string", "integer", "number", "boolean")


class Unsupported(Exception):
    """The description holds something the generator does not understand; it never guesses."""


@dataclass(frozen=True)
class Type:
    kind: str  # datetime, list, map, ref, enum or one of SCALARS
    name: str = ""
    item: Type | None = None


@dataclass
class Field:
    wire: str
    type: Type
    required: bool
    nullable: bool = False
    doc: str = ""


@dataclass
class Model:
    name: str
    doc: str
    fields: list[Field] = field(default_factory=list)
    values: list[str] = field(default_factory=list)
    sent: bool = False
    received: bool = False


@dataclass
class Operation:
    id: str
    method: str
    path: str
    summary: str
    path_params: list[str]
    query: list[Field]
    body: Model | None
    result: str | None


def words(name: str) -> list[str]:
    return [w.lower() for w in re.findall(r"[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+", name)]


def pascal(name: str) -> str:
    return "".join(w.capitalize() for w in words(name))


def sentence(name: str) -> str:
    return " ".join(words(name)).capitalize() + "."


def under(path: str, prefixes: list[str]) -> bool:
    return any(path == p or path.startswith(p + "/") for p in prefixes)


def trim(document: dict, prefixes: list[str]) -> dict:
    """The operations under the prefixes and every schema they reach: all the generator needs of a large document."""
    paths = {}
    for path, item in document["paths"].items():
        if under(path, prefixes):
            paths[path] = {method: {key: op[key] for key in OPERATION_KEYS if key in op} | {"responses": {
                status: response for status, response in op["responses"].items() if status.startswith("2")}}
                for method, op in item.items()}
    reached: set[str] = set()

    def visit(node: object) -> None:
        if isinstance(node, list):
            for child in node:
                visit(child)
        elif isinstance(node, dict):
            name = str(node.get("$ref", "")).rsplit("/", 1)[-1]
            if name and name not in reached:
                reached.add(name)
                visit(document["components"]["schemas"][name])
            for child in node.values():
                visit(child)

    visit(paths)
    schemas = document["components"]["schemas"]
    return {"paths": paths, "components": {"schemas": {name: schemas[name] for name in sorted(reached)}}}


class Reader:
    """Turns the description into models and operations."""

    def __init__(self, spec: dict) -> None:
        self.spec = spec
        self.schemas = spec["components"]["schemas"]
        self.models: dict[str, Model] = {}

    def type(self, schema: dict, where: str, enum_name: str) -> tuple[Type, bool]:
        """The type and whether it can be null. An inline enum takes enum_name."""
        self.known(schema, where)
        if "$ref" in schema:
            name = schema["$ref"].rsplit("/", 1)[-1]
            return Type("enum" if self.model(name).values else "ref", name), False
        kinds = schema.get("type")
        kinds = kinds if isinstance(kinds, list) else [kinds]
        nullable, kinds = "null" in kinds, [k for k in kinds if k != "null"]
        if len(kinds) != 1 or kinds[0] is None:
            raise Unsupported(f"{where}: needs exactly one type, has {kinds}")
        kind = kinds[0]
        if "enum" in schema:
            return self.inline_enum(schema, where, enum_name), nullable
        if kind == "array":
            return Type("list", item=self.item(schema["items"], where + "[]", enum_name)), nullable
        if kind == "object" and isinstance(schema.get("additionalProperties"), dict):
            return Type("map", item=self.item(schema["additionalProperties"], where + "{}", enum_name)), nullable
        if kind == "string" and schema.get("format") == "date-time":
            return Type("datetime"), nullable
        if kind not in SCALARS:
            raise Unsupported(f"{where}: unsupported type {kind}")
        return Type(kind), nullable

    def item(self, schema: dict, where: str, enum_name: str) -> Type:
        kind, nullable = self.type(schema, where, enum_name)
        if nullable:
            raise Unsupported(f"{where}: a list or map of nullable values is not supported")
        return kind

    def inline_enum(self, schema: dict, where: str, name: str) -> Type:
        values = [v for v in schema["enum"] if v is not None]
        named = self.schemas.get(name)
        if named is not None and named.get("enum") != values:
            raise Unsupported(f"{where}: its enum would be named {name}, which is already another schema; name the "
                              "enum in the description")
        if name not in self.models:
            self.models[name] = Model(name, schema.get("description") or sentence(name),
                                      values=self.enum_values(values, where))
        elif self.models[name].values != values:
            raise Unsupported(f"{where}: two different enums would be named {name}; name one in the description")
        return Type("enum", name)

    @staticmethod
    def enum_values(values: list, where: str) -> list[str]:
        """Checks that every value gives each language one distinct constant name."""
        if not all(isinstance(v, str) for v in values):
            raise Unsupported(f"{where}: only string enums are supported")
        names = [pascal(v) for v in values]
        for value, name in zip(values, names):
            if not name or name[0].isdigit() or name in ("Self", "Class") or names.count(name) > 1:
                raise Unsupported(f"{where}: enum value {value!r} does not give a distinct constant name")
        return values

    def model(self, name: str) -> Model:
        if name in self.models:
            return self.models[name]
        schema = self.schemas[name]
        self.known(schema, name)
        model = self.models[name] = Model(name, schema.get("description") or sentence(name))
        if "enum" in schema:
            model.values = self.enum_values(schema["enum"], name)
            return model
        if schema.get("type") != "object" or schema.get("additionalProperties") or "properties" not in schema:
            raise Unsupported(f"{name}: a named schema must be a string enum or an object with fixed properties")
        required = schema.get("required", [])
        # Required fields first in the server's order, then the optional ones: the readable order in every language.
        properties = {k: v for k, v in schema["properties"].items() if k != "$schema"}
        for wire in [n for n in required if n in properties] + [n for n in properties if n not in required]:
            kind, nullable = self.type(properties[wire], f"{name}.{wire}", name + pascal(wire))
            model.fields.append(Field(wire, kind, wire in required, nullable, properties[wire].get("description", "")))
        return model

    @staticmethod
    def known(schema: dict, where: str) -> None:
        unknown = set(schema) - SCHEMA_KEYS
        if unknown:
            raise Unsupported(f"{where}: unsupported schema keywords {sorted(unknown)}")

    def mark(self, name: str, attribute: str) -> None:
        """Marks a model, and every model inside it, as sent or received."""
        model = self.model(name)
        if getattr(model, attribute):
            return
        setattr(model, attribute, True)
        for f in model.fields:
            inner = f.type
            while inner.item:
                inner = inner.item
            if inner.name:
                self.mark(inner.name, attribute)

    def operations(self, prefixes: list[str]) -> list[Operation]:
        return [self.operation(method, path, op) for path, item in self.spec["paths"].items() if under(path, prefixes)
                for method, op in item.items()]

    def operation(self, method: str, path: str, op: dict) -> Operation:
        where = f"{method.upper()} {path}"
        if method not in METHODS:
            raise Unsupported(f"{where}: unsupported path item key {method}")
        body = self.body(op["requestBody"]["content"], where) if "requestBody" in op else None
        results = {self.body(r["content"], where) if r.get("content") else None
                   for status, r in op["responses"].items() if status.startswith("2")}
        if len(results) != 1:
            raise Unsupported(f"{where}: needs one success response, has {len(results)}")
        result = results.pop()
        query = []
        for p in op.get("parameters", []):
            place = f"{where} {p['in']} parameter {p['name']}"
            if p["in"] not in ("query", "path"):
                raise Unsupported(f"{place}: only query and path parameters are supported")
            kind, nullable = self.type(p["schema"], place, pascal(op["operationId"]) + pascal(p["name"]))
            if p["in"] == "query":
                query.append(Field(p["name"], kind, p.get("required", False), nullable, p.get("description", "")))
            elif kind.kind != "string":
                raise Unsupported(f"{place}: only string path parameters are supported")
        if body:
            self.mark(body, "sent")
        if result:
            self.mark(result, "received")
        return Operation(op["operationId"], method.upper(), path, op["summary"], re.findall(r"{(\w+)}", path), query,
                         self.models[body] if body else None, result)

    @staticmethod
    def body(content: dict, where: str) -> str:
        if set(content) != {"application/json"} or "$ref" not in content["application/json"].get("schema", {}):
            raise Unsupported(f"{where}: needs one application/json body with a named schema")
        return content["application/json"]["schema"]["$ref"].rsplit("/", 1)[-1]
