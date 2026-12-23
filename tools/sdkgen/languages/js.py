"""The TypeScript SDK: one file per client with its class and types, and one file for the types several clients share.

The generated class calls the requester it is given with a path below /api/v1. Signing in, the acting company, retries
and errors belong to that requester. names/js.yaml documents the keys this module reads.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field, replace

from description import Field, Model, Operation, Type, Unsupported, pascal, reached
from names import Area, Client, Names, placed_models

from languages.common import camel, comment, environment

SOURCES = ("sdk-js/src/*.ts",)
FORMATTERS = {".ts": [["node_modules/.bin/biome", "format", "--stdin-file-path={path}"]]}
SHARED = "shared-types"
# Handwritten calls that return the JSON answer as it came. The other handwritten calls read binary, a stream or each field.
RETURNED_BY_HANDWRITTEN = ("getSiteConfig", "importCampaignEmailContacts")
KEY = "Idempotency-Key"
COMPANY = "companySlug"
COMPANY_HEADER = "X-Custd-Effective-Company"
OPERATION_KEYS = {"method", "client", "file", "args", "flatten", "empty_body", "query", "company", "rename", "options", "send",
                  "prepare", "check", "wrap", "result"}


def method_name(op: Operation) -> str:
    return camel(op.id)


def type_name(model: Model, names: Names) -> str:
    """An inline enum is named after the public name of its type, so it carries the same prefix."""
    return model.owner + pascal(model.owner_field) if model.owner else model.name.split(":")[-1]


def ts_base(t: Type) -> str:
    if t.kind == "list":
        item = ts_base(t.item)
        return f"({item})[]" if " " in item and not item.startswith("Record<") else item + "[]"
    if t.kind == "map":
        return f"Record<string, {ts_base(t.item)}>"
    return {"string": "string", "datetime": "string", "bytes": "string", "integer": "number", "number": "number",
            "boolean": "boolean", "any": "unknown"}.get(t.kind, t.name)


def ts_type(f: Field) -> str:
    """A null list reads as an empty one, so only other fields say that they can be null."""
    return ts_base(f.type) + (" | null" if f.nullable and f.type.kind not in ("list", "any") else "")


def prop(wire: str) -> str:
    return wire if re.fullmatch(r"[A-Za-z_$][\w$]*", wire) else json.dumps(wire)


def field_doc(f: Field) -> str:
    return " ".join(part for part in (sentence(f.doc), f.limits, "Secret: never log it." if f.secret else "") if part)


def block_comment(text: str, prefix: str) -> str:
    """A cron example such as `*/5` must not end the comment."""
    return comment(text.replace("*/", "*\\/"), prefix)


def sentence(text: str) -> str:
    return text if not text or text.rstrip()[-1] in ".!?" else text.rstrip() + "."


@dataclass
class Arg:
    name: str
    type: str
    optional: bool = False
    empty: bool = False  # An object without a required field, which defaults to {}.
    doc: str = ""


@dataclass
class ObjectType:
    """A type of the SDK alone: the query, the options or a group of path parameters of some calls."""

    name: str
    doc: str
    fields: list[Field]
    base: str = ""


@dataclass
class Method:
    id: str
    name: str
    doc: str
    args: list[Arg]
    returns: str
    path: str
    verb: str
    params: str = ""
    query: str = ""
    body: str = ""
    options: str = "options"
    headers: str = ""
    prepare: str = ""  # The statement that checks what is sent.
    lists: str = ""
    check: list[str] = field(default_factory=list)
    wrap: str = ""
    result: str = "json"
    read: str = ""  # The type of the JSON answer.

    @property
    def signature(self) -> str:
        """TypeScript allows no required argument after an optional one, so those before one are required."""
        out: list[str] = []
        required = False
        for a in reversed(self.args):
            required |= not (a.optional or a.empty)
            tail = "" if required or not a.empty else " = {}"
            out.append(f"{a.name}{'?' if a.optional and not required else ''}: {a.type}"
                       f"{' | undefined' if a.optional and required and a.name != COMPANY else ''}{tail}")
        return ", ".join(reversed(out))


class File:
    """What one client's file needs: its methods, the types made for them, and the models they name."""

    def __init__(self, client: Client, names: Names, models: dict[str, Model]) -> None:
        self.client, self.names, self.models = client, names, models
        self.groups = client.entry.get("groups") or {}
        self.objects: dict[str, ObjectType] = {}
        self.lists: dict[str, list[str]] = {}
        self.hooks: set[str] = set()
        self.helpers: set[str] = set()
        self.types: set[str] = set()  # The models a signature or a made type names.
        self.methods = [self.method(op) for op in client.operations]
        self.answers = {n for area in client.areas for op in area.handwritten for t in op.types() for n in direct(t)}

    def fail(self, op: Operation, what: str) -> Unsupported:
        return Unsupported(f"{op.id} ({op.method} {op.path}): {what}")

    def use(self, t: Type) -> str:
        self.types |= direct(t)
        return ts_base(t)

    def add_object(self, made: ObjectType) -> str:
        """Calls may share one object. It then has every field, and requires only those all of them require."""
        for f in made.fields:
            self.types |= direct(f.type)
        same = self.objects.setdefault(made.name, made)
        if same is not made:
            mine, theirs = {f.wire: f for f in made.fields}, {f.wire: f for f in same.fields}
            same.fields = [replace(f, required=f.required and f.wire in mine and mine[f.wire].required)
                           for f in same.fields]
            same.fields += [replace(f, required=False) for w, f in mine.items() if w not in theirs]
            same.base = max(same.base, made.base, key=len)
        return made.name

    def method(self, op: Operation) -> Method:
        entry = self.names.operation(op)
        unknown = set(entry) - OPERATION_KEYS
        if unknown:
            raise self.fail(op, f"names/js.yaml has unknown keys {sorted(unknown)}")
        if not self.client.entry.get("transport") and (op.cookies or op.auth != "bearer"):
            raise self.fail(op, f"signs in with {op.auth}, so its client needs a `transport`")
        return Call(self, op, entry).method()


def direct(t: Type) -> set[str]:
    return {t.name} - {""} | (direct(t.item) if t.item else set())


class Call:
    """Works out one method: which argument holds each value the operation sends."""

    def __init__(self, file: File, op: Operation, entry: dict) -> None:
        self.file, self.op, self.entry = file, op, entry
        self.values: dict[str, str] = {}  # Wire name of a path or query parameter to the expression that holds it.
        self.headers: dict[str, str] = {}
        self.body = ""
        self.body_fields: list[str] = []  # The arguments that each hold one field of the body.
        self.args: list[Arg] = []
        self.path = {p.wire: p for p in op.path_params}
        self.query = {q.wire: q for q in op.query}
        self.rename = entry.get("rename") or {}
        # What a call always sends. A value that starts with `=` is an expression over the arguments.
        self.fixed = {w: v[1:] if str(v).startswith("=") else json.dumps(v) for w, v in (entry.get("send") or {}).items()}

    def method(self) -> Method:
        op, file = self.op, self.file
        tokens = list(self.entry.get("args") or self.default_args())
        loose = self.loose(tokens)
        for token in tokens:
            self.add(str(token), loose)
        missing = [w for w in (*self.path, *self.query) if w not in self.values and w not in self.fixed]
        if missing or (op.body and op.body.required and op.body.kind != "empty" and not self.body):
            raise file.fail(op, f"no argument holds {', '.join(missing) or 'the body'}")
        if op.body and not op.body.required and len(self.body_fields) == 1:
            self.body = f"{self.body_fields[0]} === undefined ? undefined : {self.body}"
        returns, read = self.result()
        method = Method(op.id, op.name, sentence(op.summary), self.args, returns, below_api(op.path), op.method, read=read,
                        params=literal({p: self.values.get(p) or self.fixed[p] for p in self.path}), query=self.query_literal(),
                        body=self.body or ("{}" if op.body and op.body.required else ""), result=self.kind(),
                        headers=self.header_literal())
        if method.params or method.query:
            file.helpers.add("apiPath")
        self.keys(method)
        self.hooks(method)
        self.shape(method)
        return method

    def default_args(self) -> list[str]:
        out: list[str] = []
        folded: set[str] = set()
        for name, group in self.file.groups.items():
            if group.get("default") and set(group["fields"]) <= set(self.path) | set(self.query):
                out.append(name)
                folded |= set(group["fields"])
        out += [p for p in self.path if p not in folded]
        if self.op.body and self.op.body.kind != "empty":
            fields = self.file.models[self.op.body.type.name].fields if self.entry.get("flatten") else []
            out += [f"body.{f.wire}" for f in fields] or ["body"]
        rest = [q for q in self.query if q not in folded | {COMPANY} and q not in self.fixed]
        if self.entry.get("query") or len(rest) > 1:
            out.append("query")
        elif not self.entry.get("options"):
            out += rest
        return [*out, "options"]

    def loose(self, tokens: list) -> list[str]:
        """The path and query parameters no argument names. They go in the query object, or else in the options."""
        named: set[str] = set(self.fixed)
        for token in map(str, tokens):
            name, _, wire = token.partition("=")
            named |= set(self.file.groups[name]["fields"]) if name in self.file.groups else {wire or name}
        return [w for w in (*self.path, *self.query) if w not in named]

    def add(self, token: str, loose: list[str]) -> None:
        name, _, wire = token.partition("=")
        wire = wire or name
        if token == "body":
            optional = not self.op.body.required
            self.body = "body"
            self.args.append(Arg("body", self.file.use(self.op.body.type), optional, bool(self.entry.get("empty_body"))))
        elif token == "query":
            self.add_query([w for w in loose if w != COMPANY or self.entry.get("company") == "query"])
        elif token == "options":
            self.add_options([w for w in loose if w not in self.values])
        elif token in self.file.groups:
            self.add_group(token)
        elif wire.startswith("body."):
            self.add_body_field(wire[5:], name if "=" in token else camel_safe(wire[5:]))
        elif wire == "extra":
            self.args.append(Arg(name, "number"))
        elif wire in self.path or wire in self.query:
            f = self.path.get(wire) or self.query[wire]
            ident = name if "=" in token else camel_safe(wire)
            self.values[wire] = ident
            self.args.append(Arg(ident, self.file.use(f.type), not f.required, doc="" if wire == COMPANY else field_doc(f)))
        elif wire in {h.wire for h in self.op.headers}:
            header = next(h for h in self.op.headers if h.wire == wire)
            self.headers[wire] = name
            self.args.append(Arg(name, "string", not header.required))
        else:
            raise self.file.fail(self.op, f"has nothing called {wire}, which names/js.yaml lists under `args`")

    def add_body_field(self, wire: str, ident: str) -> None:
        f = next((f for f in self.file.models[self.op.body.type.name].fields if f.wire == wire), None)
        if not f:
            raise self.file.fail(self.op, f"its body has no field {wire}")
        self.file.types |= direct(f.type)
        pair = ident if ident == wire else f"{prop(wire)}: {ident}"
        self.body_fields.append(ident)
        self.body = f"{self.body[:-2]}, {pair} }}" if self.body else f"{{ {pair} }}"
        self.args.append(Arg(ident, ts_type(f), not f.required, doc=field_doc(f)))

    def add_group(self, name: str) -> None:
        """A group is one type for every call that takes it, also for a call that does not send all its fields."""
        group = self.file.groups[name]
        made = self.file.objects.setdefault(group["type"], ObjectType(group["type"], group["doc"], []))
        for wire in group["fields"]:
            f = self.path.get(wire) or self.query.get(wire)
            if f:
                self.values[wire] = f"{name}.{wire}"
                if wire not in {have.wire for have in made.fields}:
                    made.fields.append(replace(f, required=True))
        self.args.append(Arg(name, group["type"]))

    def add_query(self, wires: list[str]) -> None:
        name = self.entry.get("query") or pascal(self.op.id) + "Query"
        fields = [replace(self.path.get(w) or self.query[w], wire=self.rename.get(w, w)) for w in wires]
        self.file.add_object(ObjectType(name, f"What `{self.op.name}` asks for.", fields))
        self.values |= {w: f"query.{self.rename.get(w, w)}" for w in wires}
        self.args.append(Arg("query", name, empty=not any(f.required for f in fields)))

    def add_options(self, wires: list[str]) -> None:
        by_header = COMPANY_HEADER in {h.wire for h in self.op.headers}
        company, rest = COMPANY in wires or by_header, [self.query[w] for w in wires if w != COMPANY and w in self.query]
        base = "CompanyRequestOptions" if company else "RequestOptions"
        name = self.entry.get("options")
        if name and self.op.body and not self.op.body.required and not self.body:
            for f in self.file.models[self.op.body.type.name].fields:
                self.add_body_field(f.wire, f"options?.{f.wire}")
                rest.append(f)
                self.args.pop()
        if rest and not name:
            raise self.file.fail(self.op, f"no argument holds {', '.join(f.wire for f in rest)}")
        if name:
            self.file.add_object(ObjectType(name, f"The options of `{self.op.name}`.", rest, base))
        self.file.helpers.add("type " + base)
        self.values |= {w: f"options?.{w}" for w in wires if w in self.query}
        if company and COMPANY in wires and self.file.client.entry.get("acting_company"):
            self.values[COMPANY] = f"options?.{COMPANY} || this.actingCompanySlug"
        self.args.append(Arg("options", name or base, not any(f.required for f in rest)))

    def query_literal(self) -> str:
        """The query to send. A query object that holds exactly these parameters is passed whole."""
        values = {w: self.values[w] for w in sorted(self.query, key=COMPANY.__eq__) if w in self.values}
        values |= {w: v for w, v in self.fixed.items() if w in self.query}
        made = self.file.objects.get(self.entry.get("query") or pascal(self.op.id) + "Query")
        plain = {w for w, v in values.items() if v == f"query.{w}"}
        if made and plain and plain == {f.wire for f in made.fields}:
            rest = {w: v for w, v in values.items() if w not in plain}
            return f"{{ ...query, {literal(rest)[2:]}" if rest else "query"
        return literal(values)

    def header_literal(self) -> str:
        if COMPANY_HEADER in {h.wire for h in self.op.headers}:
            self.file.helpers.add("companyHeader")
            return "companyHeader(options)"
        return literal(self.headers) if self.headers else ""

    def kind(self) -> str:
        """How to read the answer."""
        asked = self.entry.get("result")
        if isinstance(asked, dict):
            return "content"
        return asked or ("bytes" if self.op.result.kind == "bytes" else "json")

    def result(self) -> tuple[str, str]:
        """The type the method returns, and the type of the JSON it reads."""
        op, asked, wrap = self.op, self.entry.get("result"), self.entry.get("wrap")
        read = self.file.use(op.result.type) if op.result.type else "void"
        if isinstance(asked, dict):
            made = ObjectType(asked["type"], f"What `{op.name}` returns.", [
                Field(asked["content"], Type("ref", "Uint8Array"), True, doc="The file."),
                Field(asked["next"], Type("string"), True, doc="Send it back to read on; empty at the end.")])
            self.file.objects[made.name] = made
            self.file.helpers.add("type ApiResponder")
            return made.name, ""
        if asked == "conditional":
            self.file.helpers |= {"type ApiResponder", "type AppConditionalRead", "conditionalRead"}
            return f"AppConditionalRead<{read}>", read
        if op.result.kind == "bytes" or asked == "bytes":
            self.file.helpers.add("type ApiResponder")
            return "Uint8Array", ""
        if op.result.kind not in ("json", "none"):
            raise self.file.fail(op, f"answers with {op.result.kind}, which needs a `result`")
        if wrap:
            made = ObjectType(wrap["type"], f"What `{op.name}` returns.", [Field(wrap["field"], op.result.type, True)])
            return self.file.add_object(made), read
        return read, read

    def keys(self, method: Method) -> None:
        for h in self.op.headers:
            if h.wire == KEY and h.required:
                helper = "withIdempotencyKey" if self.file.client.entry.get("keys") == "created" else "requireIdempotencyKey"
                self.file.helpers.add(helper)
                method.options = f"{helper}(options)"
            elif h.required and h.wire not in self.headers and not self.file.client.entry.get("transport"):
                raise self.file.fail(self.op, f"no argument holds the header {h.wire}")

    def hooks(self, method: Method) -> None:
        """`prepare` gets what is sent and returns it; `check` gets the answer and returns it."""
        before, after = as_list(self.entry.get("prepare")), as_list(self.entry.get("check"))
        self.file.hooks |= {*before[:1], *after[:1]}
        if before:
            place = before[1] if len(before) > 1 else "body" if method.body else "query" if method.query else ""
            if place in ("body", "query"):
                sent = getattr(method, place)
                method.prepare = f"const {'sent' if place == 'body' else 'search'} = {before[0]}({sent});"
                setattr(method, place, "sent" if place == "body" else "search")
            else:
                method.prepare = f"{before[0]}({place});"
        method.check = after

    def shape(self, method: Method) -> None:
        if not self.op.result.type or method.result in ("content", "bytes"):
            return
        paths = list_paths(self.op.result.type, self.file.models)
        if paths:
            name = lists_name(self.op.result.type)
            self.file.lists[name] = paths
            if method.result != "conditional":
                self.file.helpers.add("fillLists")
            method.lists = name
        method.wrap = (self.entry.get("wrap") or {}).get("field", "")


def as_list(value: object) -> list[str]:
    return [] if value is None else value if isinstance(value, list) else [str(value)]


def camel_safe(wire: str) -> str:
    return wire if re.fullmatch(r"[a-z]\w*", wire) and wire not in ("default", "delete", "function") else camel(wire)


def below_api(path: str) -> str:
    return path.removeprefix("/api/v1")


def literal(values: dict[str, str]) -> str:
    pairs = [w if v == w else f"{prop(w)}: {v}" for w, v in values.items()]
    return f"{{ {', '.join(pairs)} }}" if pairs else ""


def lists_name(t: Type) -> str:
    suffix = {"list": "ListLists", "map": "MapLists"}.get(t.kind, "Lists")
    while t.item:
        t = t.item
    return camel(t.name or "text") + suffix


def list_paths(t: Type, models: dict[str, Model], prefix: str = "", inside: tuple[str, ...] = ()) -> list[str]:
    """Where an answer holds lists and maps, which the server may send as null. `[]` is every item, `.{}` every value and
    `{}` after a name the map itself. A type inside itself is followed once."""
    if t.kind == "list":
        return [prefix or "[]", *list_paths(t.item, models, prefix + "[]", inside)]
    if t.kind == "map":
        return list_paths(t.item, models, f"{prefix}.{{}}" if prefix else "{}", inside)
    if t.kind != "ref" or t.name in inside:
        return []
    out: list[str] = []
    for f in models[t.name].fields:
        place = f"{prefix}.{f.wire}" if prefix else f.wire
        if f.type.kind == "map" and f.required and not f.nullable:
            out.append(place + "{}")
        out += list_paths(f.type, models, place, (*inside, t.name))
    return out


def union_cases(model: Model, union: dict) -> tuple[list[Field], list[list[Field]]]:
    """A union keeps the fields every case has, and each case the tag's value with its own fields. A field ending in `?`
    stays optional."""
    fields = {f.wire: f for f in model.fields}
    tag, cases = union.get("tag"), union["cases"]
    own = {w.rstrip("?") for case in (cases.values() if tag else cases) for w in case}
    if own - set(fields):
        raise Unsupported(f"names/js.yaml: {model.name} has no field {sorted(own - set(fields))}")
    common = [f for w, f in fields.items() if w not in own and w != tag]
    out = []
    for value, case in (cases.items() if tag else ((None, c) for c in cases)):
        found = [replace(fields[w.rstrip("?")], required=not w.endswith("?")) for w in case]
        if tag:
            found.insert(0, replace(fields[tag], type=Type("ref", json.dumps(value))))
        out.append(found)
    return common, out


def render(areas: list[Area], models: dict[str, Model], names: Names, state: dict) -> dict[str, str]:
    clients = names.clients(areas)
    own, shared = placed_models(clients, models)
    template = environment(ts_type=ts_type, ts_base=ts_base, prop=prop, field_doc=field_doc, sentence=sentence,
                           quote=json.dumps, member=member, about=block_comment).get_template("js.jinja")
    out: dict[str, str] = {}
    files = [File(client, names, models) for client in clients]
    used = reached((Type("ref", name) for f in files for name in f.types | f.answers if name in models), models)
    context = {"names": names, "union_cases": union_cases}
    shared = [m for m in shared if m.name in used]
    for f in files:
        mine = [m for m in own[f.client.file] if m.name in used]
        if not mine and not f.methods:
            continue
        needed = f.types | {n for m in mine for x in m.fields for n in direct(x.type)}
        out[f"sdk-js/src/{f.client.file}.ts"] = template.render(
            context, title=f.client.title, client=f.client, file=f, models=mine,
            imports=imports({
                f.client.file.removesuffix("-calls") + "-checks": f.hooks,
                "request": {"type ApiRequester", *f.helpers} if f.methods else set(),
                SHARED: {f"type {name}" for name in needed & {m.name for m in shared}}}))
    if shared:
        out[f"sdk-js/src/{SHARED}.ts"] = template.render(context, title="Types that several clients share.", client=None,
                                                         file=None, models=shared, imports=[])
    template = environment(quote=json.dumps).get_template("js_index.jinja")
    out["sdk-js/src/generated.ts"] = template.render(files=sorted(path[11:-3] for path in out))
    lists = {f"{camel(op.id)}Lists": list_paths(op.result.type, models)
             for area in areas for op in area.handwritten if op.id in RETURNED_BY_HANDWRITTEN}
    if lists:
        out["sdk-js/src/handwritten-lists.ts"] = environment(quote=json.dumps).get_template("js_lists.jinja").render(
            lists=lists)
    return out


def import_order(name: str) -> list[tuple[str, bool]]:
    """Biome's order of imported names: letter by letter, a capital before its small letter."""
    return [(c.lower(), c.islower()) for c in name.removeprefix("type ")]


def imports(names: dict[str, set[str]]) -> list[str]:
    """The import statements, in the order the linter asks for. The keys are the files."""
    out = []
    for path in sorted((path for path, used in names.items() if used), key=import_order):
        listed = sorted(names[path], key=import_order)
        kind = "import type" if all(name.startswith("type ") for name in listed) else "import"
        named = ", ".join(name.removeprefix("type ") if kind == "import type" else name for name in listed)
        out.append(f'{kind} {{ {named} }} from "./{path}.js";')
    return out


def member(name: str, const: str) -> str:
    """A constant's member: camelCase in an object named in CAPITALS, else PascalCase."""
    return name[0].lower() + name[1:] if const.isupper() else name
