"""The Rust SDK: every call is a method of one client, in one module for each area, beside the types only that area
uses. Types of several areas are in `shared`. The crate root exports all of it, and handwritten code beside it.

Each module is compiled only with the Cargo features its client names, and each shared type only with the features that
reach it, so an app compiles what it uses."""

from __future__ import annotations

import re
from collections import defaultdict
from dataclasses import dataclass, field, replace
from pathlib import Path

from description import Field, Model, Operation, Type, Unsupported, named, pascal, reached
from languages.common import environment
from names import Area, Client, Names, placed_models

SOURCES = ("sdk-rust/src/*.rs", "sdk-rust/src/api/*.rs")
FORMATTERS = {".rs": [["rustfmt", "--edition", "2024"]]}
CRATE_ROOT = Path(__file__).resolve().parents[3] / "sdk-rust/src/lib.rs"
MANIFEST = CRATE_ROOT.parents[1] / "Cargo.toml"
SHARED = "shared"
# The `feature` of what every app compiles.
ALWAYS = "always"
# The headers that say who the client acts for: the constant and the method that give them. Set once on the client
# (`with_acting_company`, `with_owning_user`) and never an argument.
CLIENT_HEADERS = {"X-Custd-Effective-Company": ("ACTING_COMPANY", "acting_company"),
                  "X-Custd-Owning-User-UUID": ("OWNING_USER", "owning_user")}
SCALARS = {"string": "String", "datetime": "String", "bytes": "String", "integer": "i64", "number": "f64",
           "boolean": "bool", "any": "Value"}
KEYWORDS = {"as", "break", "const", "continue", "dyn", "else", "enum", "extern", "false", "fn", "for", "if", "impl", "in",
            "let", "loop", "match", "mod", "move", "mut", "override", "pub", "ref", "return", "static", "struct", "trait",
            "true", "type", "unsafe", "use", "where", "while", "yield"}


def snake(name: str) -> str:
    """OAuth and GitHub are one word, and digits stay with the letters before them: `sha256`, `p95_ms`."""
    name = name.replace("OAuth", "Oauth").replace("GitHub", "Github")
    name = re.sub(r"([A-Z]+)([A-Z][a-z])", r"\1_\2", name)
    name = re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", name)
    return re.sub(r"[^a-zA-Z0-9]+", "_", name).lower()


def identifier(name: str) -> str:
    return f"r#{name}" if name in KEYWORDS else name


def camel_case(name: str) -> str:
    """What serde's `rename_all = "camelCase"` makes of a field name."""
    first, *rest = name.split("_")
    return first + "".join(word[:1].upper() + word[1:] for word in rest)


def method_name(op: Operation) -> str:
    return snake(op.id)


def type_name(model: Model, names: Names) -> str:
    return model.owner + pascal(model.owner_field) if model.owner else model.name


@dataclass
class Member:
    """A field of a struct as Rust declares it."""

    source: Field
    name: str  # Without `r#`.
    type: str
    serde: list[str]

    @property
    def identifier(self) -> str:
        return identifier(self.name)


@dataclass
class Struct:
    """A model as Rust declares it."""

    model: Model
    members: list[Member]
    camel: bool  # Whether `rename_all` gives the wire names.
    derives: str
    redacted: bool  # Whether Debug is written out to hide a field.
    read_as: str  # The type it is read as first, which checks it.


@dataclass
class Argument:
    """One argument of a method, and the parameters it carries."""

    name: str
    type: str


@dataclass
class Call:
    """One generated method: its arguments, and the Rust expressions the request is made of."""

    op: Operation
    arguments: list[Argument]
    path: str  # An expression of type &str or String.
    path_owned: bool
    headers: str
    body: str
    answer: str  # The Rust type the method returns.
    reads: str  # The Rust type the answer is decoded as, when it is not `answer`.
    entry: dict
    uses: set[str] = field(default_factory=set)

    @property
    def signature(self) -> str:
        own = [] if self.free else ["&self"]
        return ", ".join([*own, *(f"{a.name}: {a.type}" for a in self.arguments)])

    @property
    def reads_file(self) -> bool:
        """Whether a handwritten type reads the answer as it came."""
        return bool(self.entry.get("result"))

    @property
    def free(self) -> bool:
        return is_public(self.op)


@dataclass
class Module:
    """What one generated file holds."""

    title: str
    types: list[Struct | Model]
    queries: list[Struct]
    wraps: list[dict]
    calls: list[Call]
    gate: str = ""  # The `cfg` of the module.
    uses: dict[str, dict[str, list[str]]] = field(default_factory=dict)  # What it imports, by `cfg` and path.


def is_public(op: Operation) -> bool:
    return op.auth in ("none", "mobile-key")


class Writer:
    """Turns the models and operations into the Rust the templates print."""

    def __init__(self, models: dict[str, Model], names: Names) -> None:
        self.names = names
        self.models = {name: self.retyped(model) for name, model in models.items()}
        # The types the names file keeps handwritten: no fields and no file, but a type like any other.
        kept = {named(f.type) for model in self.models.values() for f in model.fields} - {"", *self.models}
        self.handwritten = {name: Model(name, "") for name in kept}
        self.models |= self.handwritten

    def retyped(self, model: Model) -> Model:
        """The model with the field types the names file keeps under `as` and `whole`."""
        entry = self.names.type(model)
        inner, whole = entry.get("as") or {}, entry.get("whole") or {}
        self.known(model, {*inner, *whole})

        def kept(f: Field) -> Type:
            if f.wire in whole:
                return kept_type(whole[f.wire], "ref")
            return innermost(f.type, inner[f.wire]) if f.wire in inner else f.type
        return replace(model, fields=[replace(f, type=kept(f)) for f in model.fields])

    def known(self, model: Model, wires: object) -> None:
        unknown = set(wires) - {f.wire for f in model.fields}
        if unknown:
            raise Unsupported(f"{self.names.file}: {model.schemas[0]} has no field {', '.join(sorted(unknown))}")

    # Types

    def base(self, type_: Type) -> str:
        if type_.kind == "list":
            return f"Vec<{self.base(type_.item)}>"
        if type_.kind == "map":
            return f"BTreeMap<String, {self.base(type_.item)}>"
        return SCALARS.get(type_.kind) or type_.name

    def struct(self, model: Model) -> Struct:
        entry = self.names.type(model)
        for key in ("fields", "plain", "always", "maybe", "send_null"):
            self.known(model, entry.get(key) or ())
        renamed = entry.get("fields") or {}
        members = [self.member(f, renamed.get(f.wire) or snake(f.wire), entry) for f in model.fields]
        repeated = [m.name for m in members if [other.name for other in members].count(m.name) > 1]
        if repeated:
            raise Unsupported(f"{model.schemas[0]}: two fields would be named {repeated[0]}; name one under `fields`")
        camel = any(m.name != m.source.wire for m in members)
        for m in members:
            if m.source.wire != (camel_case(m.name) if camel else m.name):
                m.serde.insert(0, f'rename = "{m.source.wire}"')
        redacted = any(f.secret for f in model.fields)
        return Struct(model, members, camel, self.derives(model, entry, redacted), redacted, entry.get("read_as") or "")

    def member(self, f: Field, name: str, entry: dict) -> Member:
        base = self.base(f.type)
        optional = not f.required or f.nullable
        if f.type.kind in ("list", "map"):
            if f.wire in (entry.get("maybe") or ()):
                return Member(f, name, f"Option<{base}>", ["default", 'skip_serializing_if = "Option::is_none"'])
            serde = ["default", 'deserialize_with = "null_as_empty"']
            if not f.required and f.wire not in (entry.get("always") or ()):
                serde.append(f'skip_serializing_if = "{"Vec" if f.type.kind == "list" else "BTreeMap"}::is_empty"')
            return Member(f, name, base, serde)
        if f.wire in (entry.get("plain") or ()):
            return Member(f, name, base, ["default"] if self.has_default(f) else [])
        if not optional:
            return Member(f, name, base, [])
        skip = not f.required and f.wire not in (entry.get("send_null") or ())
        return Member(f, name, f"Option<{base}>", ["default", 'skip_serializing_if = "Option::is_none"'] if skip else ["default"])

    def derives(self, model: Model, entry: dict, redacted: bool) -> str:
        found = [] if redacted else ["Debug"]
        found.append("Clone")
        if model.fields and all(
                f.type.kind in ("integer", "number", "boolean", "enum") and f.type.name not in self.handwritten
                for f in model.fields):
            found.append("Copy")
        found.append("PartialEq")
        if not self.has_float(model):
            found.append("Eq")
        if self.struct_default(model):
            found.append("Default")
        return ", ".join([*found, "Serialize", "Deserialize"])

    def has_float(self, model: Model) -> bool:
        return any(self.type_of_name(name, "number") for name in self.with_inner(model))

    def type_of_name(self, name: str, kind: str) -> bool:
        def inner(t: Type) -> bool:
            return t.kind == kind or (t.item is not None and inner(t.item))
        return any(inner(f.type) for f in self.models[name].fields)

    def with_inner(self, model: Model) -> set[str]:
        return {model.name, *reached((f.type for f in model.fields), self.models)}

    def has_default(self, f: Field, seen: frozenset[str] = frozenset()) -> bool:
        if f.type.kind == "ref":
            return self.struct_default(self.models[f.type.name], seen)
        return f.type.kind != "enum"

    def struct_default(self, model: Model, seen: frozenset[str] = frozenset()) -> bool:
        plain = self.names.type(model).get("plain") or ()
        return model.name not in seen and all(
            (f.wire not in plain and (not f.required or f.nullable)) or self.has_default(f, seen | {model.name})
            for f in model.fields)

    # Calls

    def call(self, area: Area, op: Operation) -> Call:
        entry = self.names.operation(op)
        group = self.names.clients_by_area[area.name].get("group")
        if op.cookies or op.auth not in ("bearer", "optional", "none", "mobile-key") or \
                (op.body and op.body.kind not in ("json", "empty")) or op.result.kind == "redirect":
            raise Unsupported(f"{op.id} ({op.method} {op.path}): the Rust templates cannot write this call; list it "
                              "under `handwritten`")
        return Signature(self, op, entry, group if group and "{projectEnvironmentUuid}" in op.path else "",
                         bool(self.names.clients_by_area[area.name].get("acting_company"))).call()

    def query_struct(self, op: Operation) -> Struct:
        """The struct that carries the query parameters, and the path parameters its call takes from it."""
        entry = self.names.operation(op)
        inside = [p for p in op.path_params if p.wire not in self.taken(op, entry)]
        fields = [*inside, *(q for q in op.query if q.wire != "companySlug" and q.wire not in (entry.get("send") or {}))]
        renamed = entry.get("rename") or {}
        members = []
        for f in fields:
            base = self.base(f.type)
            members.append(Member(f, renamed.get(f.wire) or snake(f.wire), base if f.required else f"Option<{base}>", []))
        derives = ["Debug", "Clone", "PartialEq"]
        derives += ["Eq"] if all(f.type.kind != "number" for f in fields) else []
        derives += ["Default"] if all(not f.required or f.type.kind != "enum" for f in fields) else []
        model = Model(entry["query"], f"What to read: {op.summary[0].lower()}{op.summary[1:]}.", fields, schemas=[op.id])
        return Struct(model, members, False, ", ".join(derives), False, "")

    @staticmethod
    def taken(op: Operation, entry: dict) -> set[str]:
        """The path parameters that are arguments of their own."""
        if "args" not in entry:
            return {p.wire for p in op.path_params}
        given = {str(a).rstrip("!") for a in entry["args"]}
        return {p.wire for p in op.path_params if snake(p.wire) in given}


def innermost(type_: Type, name: str) -> Type:
    """The type with its innermost part replaced by the one the names file keeps."""
    if type_.item:
        return replace(type_, item=innermost(type_.item, name))
    return kept_type(name, "enum")


def kept_type(name: str, kind: str) -> Type:
    """The type a names file gives a field: plain text, any value, or a handwritten type."""
    return {"String": Type("string"), "Value": Type("any")}.get(name) or Type(kind, name)


def with_text(op: Operation, entry: dict) -> Operation:
    """The operation with the enum parameters that the names file keeps as plain text."""
    text = set(entry.get("text") or ())
    unknown = text - {p.wire for p in (*op.path_params, *op.query)}
    if unknown:
        raise Unsupported(f"{op.id} has no parameter {', '.join(sorted(unknown))} to keep as text")

    def plain(fields: list[Field]) -> list[Field]:
        return [replace(f, type=Type("string")) if f.wire in text else f for f in fields]
    return replace(op, path_params=plain(op.path_params), query=plain(op.query))


class Signature:
    """Builds one Call."""

    def __init__(self, writer: Writer, op: Operation, entry: dict, group: str, acting_company: bool) -> None:
        self.writer, self.op, self.entry, self.group = writer, op, entry, group
        self.acting_company = acting_company  # Whether the client gives `companySlug`.
        self.uses: set[str] = set()
        self.values: dict[str, str] = {}  # Parameter to the expression that holds its value.
        self.send = entry.get("send") or {}

    def call(self) -> Call:
        op = self.op
        arguments = self.arguments()
        if self.acting_company:
            self.values["companySlug"] = "self.acting_company()"
        path, owned = self.path()
        headers, body = self.headers(), self.body()
        answer, reads = self.answer()
        return Call(op, arguments, path, owned, headers, body, answer, reads, self.entry, self.uses)

    def arguments(self) -> list[Argument]:
        offered = self.offered()
        chosen = self.entry.get("args")
        if chosen is None:
            found = list(offered.values())
        else:
            found = []
            for text in map(str, chosen):
                name, _, source = text.rstrip("!").partition("=")
                if source == "extra":
                    found.append(Argument(name, "usize"))
                elif source.startswith("body."):
                    found.append(self.body_field(name, source.removeprefix("body.")))
                elif name not in offered:
                    raise Unsupported(f"{self.writer.names.file}: {self.op.id} has no argument {name}; it has "
                                      f"{', '.join(offered)}")
                else:
                    found.append(self.demanded(offered[name]) if text.endswith("!") else offered[name])
        given = {a.name for a in found}
        for wire, name in list(self.values.items()):
            if name.split(".")[0] not in given:
                del self.values[wire]
        first = []
        if is_public(self.op):
            first.append(Argument("base_url", "&str"))
            if self.op.auth == "mobile-key":
                first.append(Argument("mobile_key", "&str"))
        return first + found

    def demanded(self, argument: Argument) -> Argument:
        """An argument the caller must give although the API leaves it out."""
        wire = next((w for w, name in self.values.items() if name == argument.name), None)
        if wire:
            self.op = replace(self.op, query=[replace(q, required=True) if q.wire == wire else q for q in self.op.query])
        elif self.op.body:
            self.op = replace(self.op, body=replace(self.op.body, required=True))
        return Argument(argument.name, argument.type.removeprefix("Option<").removesuffix(">"))

    def offered(self) -> dict[str, Argument]:
        """Every argument the call can take, in the derived order."""
        found: list[Argument] = []
        inside = []
        path = list(self.op.path_params)
        if self.group:
            found.append(Argument("env", f"&{self.group}"))
            self.uses.add(self.group)
            self.values |= {p.wire: f"env.{snake(p.wire)}" for p in path[:2]}
            path = path[2:]
        for p in path:
            if p.wire in self.writer.taken(self.op, self.entry):
                found.append(self.parameter(p))
            else:
                inside.append(p)
        found += self.body_arguments()
        found += [self.parameter(h) for h in self.op.headers if h.wire not in CLIENT_HEADERS]
        company = [q for q in self.op.query if q.wire == "companySlug" and not self.acting_company]
        query = [q for q in self.op.query if q.wire != "companySlug" and q.wire not in self.send]
        if self.entry.get("query"):
            found.append(Argument("query", f"&{self.entry['query']}"))
            renamed = self.entry.get("rename") or {}
            self.values |= {f.wire: f"query.{identifier(renamed.get(f.wire) or snake(f.wire))}" for f in (*inside, *query)}
        else:
            found += [self.parameter(q) for q in query]
        found += [self.parameter(q) for q in company]
        repeated = [a.name for a in found if [b.name for b in found].count(a.name) > 1]
        if repeated:
            raise Unsupported(f"{self.op.id}: two arguments would be named {repeated[0]}")
        return {a.name: a for a in found}

    def parameter(self, f: Field) -> Argument:
        name = snake(f.wire.removeprefix("X-Custd-"))
        if f in self.op.headers and name in {snake(q.wire) for q in self.op.query}:
            name = snake(f.wire.removeprefix("X-"))
        name = identifier(name)
        self.values[f.wire] = name
        if f.type.kind == "list":
            return Argument(name, "&[&str]")
        base = self.parameter_type(f)
        return Argument(name, base if f.required else f"Option<{base}>")

    def parameter_type(self, f: Field) -> str:
        if f.type.kind == "enum":
            self.uses.add(f.type.name)
            return f.type.name
        return {"integer": "i64", "number": "f64", "boolean": "bool"}.get(f.type.kind, "&str")

    # Body

    def body_arguments(self) -> list[Argument]:
        body = self.op.body
        if not body or body.kind == "empty":
            return []
        if self.entry.get("flatten"):
            return [self.body_field(identifier(snake(f.wire)), f.wire) for f in self.writer.models[body.type.name].fields]
        type_ = self.entry.get("body") or body.type.name
        self.uses.add(type_.removeprefix("impl "))
        return [Argument("request", f"&{type_}" if body.required else f"Option<&{type_}>")]

    def body_field(self, name: str, wire: str) -> Argument:
        model = self.writer.models[self.op.body.type.name]
        f = next((f for f in model.fields if f.wire == wire), None)
        if not f or not (f.type.kind == "string" or (f.type.kind == "list" and f.type.item.kind == "string")):
            raise Unsupported(f"{self.op.id}: only text and lists of text in a body can be arguments, not {wire}")
        self.values[f"body.{wire}"] = name
        if f.type.kind == "list":
            return Argument(name, "&[String]")
        return Argument(name, "&str" if f.required else "Option<&str>")

    def body(self) -> str:
        body = self.op.body
        if not body:
            return "NO_BODY"
        if body.kind == "empty":
            self.uses.add("json")
            return "Some(&json!({}))"
        given = {wire.removeprefix("body."): name for wire, name in self.values.items() if wire.startswith("body.")}
        if not given:
            return "Some(request)" if body.required else "request"
        struct = self.writer.struct(self.writer.models[body.type.name])
        if set(given) != {m.source.wire for m in struct.members}:
            raise Unsupported(f"{self.op.id}: every field of {body.type.name} must be an argument")
        self.uses.add(body.type.name)
        parts = []
        for m in struct.members:
            value = given[m.source.wire]
            owned = f"{value}.to_vec()" if m.source.type.kind == "list" else \
                f"{value}.to_owned()" if m.source.required else f"{value}.map(str::to_owned)"
            parts.append(f"{m.identifier}: {owned}")
        return f"Some(&{body.type.name} {{ {', '.join(parts)} }})"

    # Path, query and headers

    def path(self) -> tuple[str, bool]:
        """The path with its query: a literal, or a String."""
        query = [q for q in self.op.query if q.wire != "companySlug" and (q.wire in self.values or q.wire in self.send)]
        company = "companySlug" in self.values and any(q.wire == "companySlug" for q in self.op.query)
        if not self.op.path_params and not query and not company:
            return f'"{self.op.path}"', False
        if self.op.path_params:
            self.uses |= {"path_value"} if any(p.type.kind == "string" for p in self.op.path_params) else set()
            template = re.sub(r"{\w+}", "{}", self.op.path)
            route = f'format!("{template}", {", ".join(self.path_part(p) for p in self.op.path_params)})'
        else:
            route = f'"{self.op.path}".to_owned()'
        if not query and not company:
            return route, True
        self.uses.add("api_path")
        slug = "None"
        if company:
            required = next(q.required for q in self.op.query if q.wire == "companySlug")
            slug = f"Some({self.values['companySlug']})" if required else self.values["companySlug"]
        return f"api_path({route}, &[{', '.join(self.query_part(q) for q in query)}], {slug})", True

    def path_part(self, p: Field) -> str:
        value = self.values[p.wire]
        if p.type.kind == "enum":
            return f"{value}.as_str()"
        if p.type.kind == "integer":
            return value
        return f"path_value({'&' if '.' in value else ''}{value})?"

    def query_part(self, q: Field) -> str:
        if q.wire in self.send:
            return f'("{q.wire}", Some("{self.send[q.wire]}".to_owned()))'
        value = self.values[q.wire]
        in_struct = "." in value
        if q.type.kind == "list":
            return f'("{q.wire}", Some({value}.join(",")))'
        if q.type.kind == "enum":
            text = f"Some({value}.as_str().to_owned())" if q.required else f"{value}.map(|v| v.as_str().to_owned())"
        elif q.type.kind in ("integer", "number", "boolean"):
            text = f"Some({value}.to_string())" if q.required else f"{value}.map(|v| v.to_string())"
        elif in_struct:
            text = f"Some({value}.clone())" if q.required else f"{value}.clone()"
        else:
            text = f"Some({value}.to_owned())" if q.required else f"{value}.map(str::to_owned)"
        return f'("{q.wire}", {text})'

    def headers(self) -> str:
        """The extra headers: nothing, or an expression."""
        given = [h for h in self.op.headers if h.wire in self.values]
        pairs = []
        for h in given:
            name = f'"{h.wire}"'
            if h.wire == "Idempotency-Key":
                self.uses.add("IDEMPOTENCY_KEY")
                name = "IDEMPOTENCY_KEY"
            pairs.append((name, self.values[h.wire], h.required))
        for constant, method in (CLIENT_HEADERS[h.wire] for h in self.op.headers if h.wire in CLIENT_HEADERS):
            self.uses.add(constant)
            pairs.append((constant, f"self.{method}()", False))
        if is_public(self.op):
            if self.op.auth == "mobile-key":
                pairs.append(('"X-Custd-Mobile-Key"', "mobile_key", True))
            if any(not required for _, _, required in pairs):
                raise Unsupported(f"{self.op.id}: a public call cannot have an optional header")
            return f"vec![{', '.join(f'({n}, {v}.to_owned())' for n, v, _ in pairs)}]"
        if not pairs:
            return ""
        if all(required for _, _, required in pairs):
            return f"&[{', '.join(f'({n}, {v})' for n, v, _ in pairs)}]"
        self.uses.add("given_headers")
        return f"&given_headers(&[{', '.join(f'({n}, {f'Some({v})' if r else v})' for n, v, r in pairs)}])"

    # Answer

    def answer(self) -> tuple[str, str]:
        result, wrap = self.op.result, self.entry.get("wrap")
        self.uses |= {name for name in (self.entry.get("result"), wrap and wrap["type"]) if name}
        if self.op.other_results and not self.send and not self.entry.get("result"):
            raise Unsupported(f"{self.op.id}: answers in several content types; fix one under `send`, or read any of them "
                              "with the type under `result`")
        if self.entry.get("result"):
            return self.entry["result"], ""
        if result.kind == "none":
            return "()", ""
        if result.kind != "json":
            raise Unsupported(f"{self.op.id}: name the type of its {result.kind} answer under `result`")
        reads = self.writer.base(result.type)
        if named(result.type):
            self.uses.add(named(result.type))
        if wrap:
            return wrap["type"], reads
        if result.type.kind in ("list", "map"):
            raise Unsupported(f"{self.op.id}: answers with a bare {result.type.kind}; name its struct under `wrap`")
        return reads, ""


def render(areas: list[Area], models: dict[str, Model], names: Names, state: dict) -> dict[str, str]:
    writer = Writer(models, names)
    areas = [replace(area, operations=[with_text(op, names.operation(op)) for op in area.operations]) for area in areas]
    clients = names.clients(areas)
    modules = {client.file: module(client, writer) for client in clients}
    features = {client.file: features_of(client, names) for client in clients}
    needed = needed_features(clients, features, writer, names)
    own, shared = placed_models(clients, writer.models)
    # A type that other features need too cannot stay in a module they leave out.
    moved = {m.name for file, models in own.items() for m in models if needed[m.name] != features[file]}
    own = {file: [m for m in models if m.name not in moved] for file, models in own.items()}
    shared = {m.name for m in shared} | moved
    shared = [m for name, m in writer.models.items() if name in shared]
    if shared:
        modules[SHARED] = Module("Types that several areas use.", [], [], [], [])
    for file, placed in (own | {SHARED: shared}).items():
        for model in placed:
            if model.name not in writer.handwritten:
                modules[file].types.append(model if model.values else writer.struct(model))
    refuse_hidden(modules, names)
    for name, found in modules.items():
        if name == SHARED:
            found.uses = shared_uses(found, needed)
        else:
            found.gate, found.uses = gate(features[name]), {"": used(found)}
    env = environment(identifier=identifier, imports=imports)
    template = env.get_template("rust.jinja")
    files = {f"sdk-rust/src/api/{name}.rs": template.render(
                 module=found, names=names, gates={m.name: gate(needed[m.name]) for m in shared} if name == SHARED else {})
             for name, found in modules.items()}
    files["sdk-rust/src/api/mod.rs"] = env.get_template("rust_mod.jinja").render(modules=modules)
    return files


def features_of(client: Client, names: Names) -> frozenset[str]:
    """The Cargo features that compile a client's file: any one of them is enough."""
    given = client.entry.get("feature")
    found = frozenset([given] if isinstance(given, str) else given or ())
    if not found:
        raise Unsupported(f"{names.file}: {client.areas[0].name} needs a `feature`, so that an app without it does not "
                          "compile it")
    return frozenset() if ALWAYS in found else found


def needed_features(clients: list[Client], features: dict[str, frozenset[str]], writer: Writer,
                    names: Names) -> dict[str, frozenset[str]]:
    """The Cargo features that need each type. None means that the crate always needs it."""
    by_type: dict[str, set[str]] = defaultdict(set)
    for client in clients:
        types = (t for area in client.areas for op in (*area.operations, *area.handwritten) for t in op.types())
        for name in reached(types, writer.models):
            by_type[name] |= features[client.file] or {ALWAYS}
    for feature, given in names.features.items():
        unknown = set(given) - set(writer.models)
        if unknown:
            raise Unsupported(f"{names.file}: feature {feature} uses unknown types: {', '.join(sorted(unknown))}")
        for name in {*given, *reached((Type("ref", name) for name in given), writer.models)}:
            by_type[name].add(feature)
    declared_features = set(re.findall(r"^([\w-]+) = ", MANIFEST.read_text(encoding="utf-8").partition("[features]")[2]
                                       .partition("\n[")[0], re.M))
    unknown = set().union(*features.values(), names.features) - {ALWAYS} - declared_features
    if unknown:
        raise Unsupported(f"{names.file} names features that sdk-rust/Cargo.toml does not have: "
                          f"{', '.join(sorted(unknown))}")
    return {name: frozenset() if ALWAYS in found else frozenset(found) for name, found in by_type.items()}


def gate(features: frozenset[str]) -> str:
    """The `cfg` line that compiles an item with any of the features, or nothing when it is always compiled."""
    if not features:
        return ""
    found = [f'feature = "{name}"' for name in sorted(features)]
    return f"#[cfg({found[0] if len(found) == 1 else f'any({', '.join(found)})'})]"


def shared_uses(found: Module, needed: dict[str, frozenset[str]]) -> dict[str, dict[str, list[str]]]:
    """What the shared types import, each import with the features of the types that need it."""
    by_import: dict[tuple[str, str], list[frozenset[str]]] = defaultdict(list)
    for item in found.types:
        name = item.model.name if isinstance(item, Struct) else item.name
        for path, items in used(replace(found, types=[item])).items():
            for imported in items:
                if imported not in needed:
                    by_import[path, imported].append(needed[name])
    uses: dict[str, dict[str, list[str]]] = defaultdict(lambda: defaultdict(list))
    for (path, imported), features in sorted(by_import.items()):
        uses[gate(frozenset() if frozenset() in features else frozenset().union(*features))][path].append(imported)
    return dict(sorted(uses.items()))


def module(client: Client, writer: Writer) -> Module:
    found = Module(client.title, [], [], [], [writer.call(area, op) for area in client.areas for op in area.operations])
    for op in client.operations:
        entry = writer.names.operation(op)
        if entry.get("query"):
            struct = writer.query_struct(op)
            twin = next((q for q in found.queries if q.model.name == struct.model.name), None)
            if not twin:
                found.queries.append(struct)
            elif [(m.name, m.type) for m in twin.members] != [(m.name, m.type) for m in struct.members]:
                raise Unsupported(f"{op.id}: {struct.model.name} already has other fields")
        if entry.get("wrap"):
            found.wraps.append(entry["wrap"] | {"item": writer.base(op.result.type), "doc": op.summary})
    return found


def declared(found: Module) -> set[str]:
    """Every public name a generated module holds."""
    return {t.model.name if isinstance(t, Struct) else t.name for t in found.types} | \
        {q.model.name for q in found.queries} | {w["type"] for w in found.wraps} | {c.op.name for c in found.calls if c.free}


def refuse_hidden(modules: dict[str, Module], names: Names) -> None:
    """The crate root exports the modules with a glob, which a handwritten export of the same name silently hides."""
    seen: dict[str, str] = {}
    for name, found in modules.items():
        for item in declared(found):
            if seen.setdefault(item, name) != name:
                raise Unsupported(f"{names.file}: both {seen[item]} and {name} would export {item}")
    exported = {word for block in re.findall(r"^pub use (?!api::)([^;]+);", CRATE_ROOT.read_text(encoding="utf-8"), re.M)
                for word in re.findall(r"\b\w+\b(?!\s*::)", block)}
    hidden = exported & set(seen)
    if hidden:
        raise Unsupported(f"sdk-rust/src/lib.rs exports handwritten items that hide generated ones; delete them: "
                          f"{', '.join(sorted(hidden))}")


HELPERS = {"IDEMPOTENCY_KEY": "client", "ACTING_COMPANY": "client", "OWNING_USER": "client",
           "api_path": "api_path", "path_value": "api_path", "given_headers": "client"}


def used(found: Module) -> dict[str, list[str]]:
    """What a module imports, by path."""
    uses = {name for call in found.calls for name in call.uses}
    lines: dict[str, set[str]] = {}
    for struct in (*(t for t in found.types if isinstance(t, Struct)), *found.queries):
        for m in struct.members:
            uses |= set(re.findall(r"\b[A-Z]\w+", m.type))
            if any("null_as_empty" in s for s in m.serde):
                lines.setdefault("crate::wire", set()).add("null_as_empty")
        if struct.redacted:
            lines.setdefault("std", set()).add("fmt")
    for wrap in found.wraps:
        uses |= set(re.findall(r"\b[A-Z]\w+", wrap["item"]))
    if any(call.reads for call in found.calls):
        uses |= {name for call in found.calls for name in re.findall(r"\b[A-Z]\w+", call.reads)}
    if "BTreeMap" in uses:
        lines["std::collections"] = {"BTreeMap"}
    lines["serde_json"] = {name for name, word in (("Value", "Value"), ("json", "json")) if word in uses}
    if found.types or found.wraps:
        lines["serde"] = {"Deserialize", "Serialize"}
    elif "Serialize" in uses:
        lines["serde"] = {"Serialize"}
    for name in uses & set(HELPERS):
        lines.setdefault(f"crate::{HELPERS[name]}", set()).add(name)
    if found.calls:
        lines.setdefault("crate", set()).add("Result")
        lines.setdefault("crate::transport", set()).add("Method")
        if any(c.op.result.kind == "none" for c in found.calls):
            lines["serde::de"] = {"IgnoredAny"}
        if any(not c.free for c in found.calls):
            lines.setdefault("crate::client", set()).add("CustdClient")
        if any(c.free and not c.reads_file for c in found.calls):
            lines.setdefault("crate::client", set()).add("call_public")
        if any(c.free and c.reads_file for c in found.calls):
            lines.setdefault("crate::client", set()).add("fetch_public")
        if any(c.body == "NO_BODY" and not c.reads_file for c in found.calls):
            lines.setdefault("crate::api_path", set()).add("NO_BODY")
    hooks = {hook.split("(")[0] for c in found.calls for hook in (c.entry.get("prepare"), c.entry.get("check")) if hook}
    if hooks:
        lines["crate::checks"] = hooks
    own = declared(found) | {"BTreeMap", "Value", "String", "Vec", "Option", "json", "Serialize"} | set(HELPERS)
    lines.setdefault("crate", set()).update(uses - own)
    return {path: sorted(items) for path, items in lines.items() if items}


def imports(uses: dict[str, list[str]], gate: str = "") -> str:
    """The `use` lines in rustfmt's groups: std, other crates, this crate. Each has the `cfg`."""
    line = f"{gate}\n" if gate else ""
    groups = ([p for p in uses if p.split("::")[0] == "std"], [p for p in uses if p.startswith("serde")],
              [p for p in uses if p.split("::")[0] == "crate"])
    return "\n\n".join("\n".join(f"{line}use {path}::{{{', '.join(uses[path])}}};" for path in group) for group in groups if group)
