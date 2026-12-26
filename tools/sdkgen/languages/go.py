"""The Go SDK. Each client gets <client>_calls.go and <client>_types.go. A type that several clients use is in
<service>_types.go."""

from __future__ import annotations

import re
from collections import defaultdict
from dataclasses import dataclass, field, replace

from description import Field, Model, Operation, Type, Unsupported, reached, words
from languages.common import environment, snake
from names import Area, Client, Names, placed_models

SOURCES = ("sdk-go/*.go",)
FORMATTERS = {".go": [["gofmt"]]}
INITIALISMS = {word.lower(): word for word in (
    "AI API AXFR BPS CAA CLS CNAME CNAMEs CPU CRM CSV CTR DB DKIM DMARC DNS DNSKEY DNSSEC DS ETag EVPI EVPPI FAQ GB HTML HTTP "
    "HTTPS ID IDs INP IP JSON JetStream KPIs LCP MFA MS OAuth OK OOM OS RLS RRSIG SDK SEO SHA SLA SMS SOA SPA SPF SQL TLS "
    "TTL URI URIs URL URLs URN USD UUID UUIDs UX WAL").split()}
# Names an argument cannot have in a generated method.
TAKEN = {"break", "case", "chan", "const", "continue", "default", "defer", "else", "fallthrough", "for", "func", "go", "goto",
         "if", "import", "interface", "map", "package", "range", "return", "select", "struct", "switch", "type", "var",
         "c", "ctx", "err", "json", "req", "time", "url"}
SCALARS = {"string": "string", "datetime": "time.Time", "integer": "int64", "number": "float64", "boolean": "bool",
           "bytes": "[]byte", "any": "json.RawMessage"}
# How a query value of each kind is written; api_call.go holds the functions.
QUERY = {"string": "queryText", "enum": "queryText", "integer": "queryInteger", "boolean": "queryFlag",
         "datetime": "queryTime", "list": "queryList"}
COMPANY = "companySlug"
# A secret as it is printed, by the type of its field.
HIDDEN = {"string": "hiddenSecret", "*string": "new(hiddenSecret)"}
KEY = "Idempotency-Key"
# The header form of the company; the client's acting company goes in it.
COMPANY_HEADER = "X-Custd-Effective-Company"


def go_name(name: str) -> str:
    return "".join(INITIALISMS.get(w, w.capitalize()) for w in words(name))


def go_argument(name: str) -> str:
    """The name of a parameter in camel case, with every initialism but the first word's in capitals."""
    first, *rest = words(name.removeprefix("X-Custd-"))
    found = first + "".join(INITIALISMS.get(w, w.capitalize()) for w in rest)
    return found + "Value" if found in TAKEN else found


def method_name(op: Operation) -> str:
    return go_name(op.id)


def type_name(model: Model, names: Names) -> str:
    return model.owner + go_name(model.owner_field) if model.owner else model.name


def base_type(t: Type) -> str:
    if t.kind == "list":
        return "[]" + base_type(t.item)
    if t.kind == "map":
        return "map[string]" + ("any" if t.item.kind == "any" else base_type(t.item))
    return SCALARS.get(t.kind) or t.name


def is_pointer(f: Field, forced: bool = False) -> bool:
    """Whether the field needs a pointer to tell absent or null from its zero value. Optional text does not: Custd reads
    empty text as absent. A field the names file lists under `pointer` does."""
    if forced:
        return True
    if f.type.kind in ("list", "map", "any", "bytes"):
        return False
    return f.nullable or (not f.required and f.type.kind not in ("string", "enum"))


def go_type(f: Field, forced: bool = False) -> str:
    return ("*" if is_pointer(f, forced) else "") + base_type(f.type)


def documentation(f: Field) -> str:
    return " ".join(filter(None, (f.doc, f.limits)))


@dataclass
class Property:
    """One field of a Go struct."""

    name: str
    type: str
    wire: str
    doc: str
    required: bool  # Whether it is sent when it is not set.
    hidden: str = ""  # What a secret prints as.
    empty: str = ""  # The empty list this required list is sent as when it is nil.

    @property
    def tag(self) -> str:
        """The JSON tag. An optional list, map or JSON value is left out when it is nil, and sent when it is empty."""
        if self.required:
            return self.wire
        return self.wire + (",omitzero" if self.type.startswith(("[]", "map[", "json.")) else ",omitempty")


@dataclass
class Method:
    """One generated call, in the pieces go_calls.jinja writes."""

    op: Operation
    arguments: list[str]
    returns: str
    before: list[str]  # Statements before the call.
    call: str  # The start of the call, up to its apiCall.
    after: list[str]  # Statements after it.
    surface: str
    values: list[str]
    query: list[tuple[str, str]]
    needs: list[str]  # Query parameters the call refuses to leave out.
    acting_company: bool  # Whether the client's acting company goes with a call that names no company.
    company_header: bool  # Whether it goes in a header.
    headers: str
    needs_key: bool
    token: str
    complete: bool  # Whether the call refuses an answer that lacks a required field.
    body: str


@dataclass
class Input:
    """A struct that carries several parameters of a call."""

    name: str
    fields: dict[str, Property] = field(default_factory=dict)
    operations: list[str] = field(default_factory=list)


def properties(model: Model, names: Names) -> list[Property]:
    entry = names.type(model)
    given, forced, always = entry.get("fields") or {}, entry.get("pointer") or [], entry.get("always") or []
    send_null = entry.get("send_null") or []
    unknown = {*given, *forced, *always, *send_null} - {f.wire for f in model.fields}
    if unknown:
        raise Unsupported(f"{names.file}: {model.schemas[0]} has no field {', '.join(sorted(unknown))}")
    found = []
    for f in model.fields:
        name = given.get(f.wire) or go_name(f.wire)
        if not re.fullmatch(r"[A-Z]\w*", name) or name in [p.name for p in found]:
            raise Unsupported(f"{model.schemas[0]}.{f.wire} has no distinct Go name; give it one under `fields` in "
                              f"{names.file}")
        kind = go_type(f, f.wire in forced)
        required = f.required or f.wire in always
        filled = model.sent and required and f.type.kind in ("list", "map") and f.wire not in send_null
        empty = kind + "{}" if filled else ""
        if f.secret and kind not in HIDDEN:
            raise Unsupported(f"{model.schemas[0]}.{f.wire} is a secret of type {kind}, which the Go templates cannot hide")
        found.append(Property(name, kind, f.wire, documentation(f), required, HIDDEN[kind] if f.secret else "",
                              empty))
    return found


def constants(model: Model, names: Names) -> list[tuple[str, str]]:
    """Each value of an enum with its whole constant name."""
    entry = names.type(model)
    given = {str(value): name for value, name in (entry.get("values") or {}).items()}
    if set(given) - set(model.values):
        raise Unsupported(f"{names.file}: {model.schemas[0]} has no value {sorted(set(given) - set(model.values))}")
    found = [(value, entry.get("prefix", model.name) + (given.get(value) or go_name(value))) for value in model.values]
    for value, name in found:
        if name == entry.get("prefix", model.name) or [n for _, n in found].count(name) > 1:
            raise Unsupported(f"{model.schemas[0]}: enum value {value!r} has no distinct constant name; give it one under "
                              f"`values` in {names.file}")
    return found


def about_type(model: Model) -> str:
    """The description of a type, unless it only says the type's name again."""
    return "" if "".join(words(model.doc)) in "".join(words(model.name)) else model.doc


def valid_constants(model: Model, names: Names) -> list[str]:
    """The constants the type's Valid method accepts: every value but the empty one."""
    return [name for value, name in constants(model, names) if value] if names.type(model).get("valid") else []


class Calls:
    """Turns the operations of one client into Go methods and the structs that carry their parameters."""

    def __init__(self, client: Client, models: dict[str, Model], names: Names) -> None:
        self.client, self.models, self.names = client, models, names
        self.inputs: dict[str, Input] = {}
        self.wraps: list[tuple[str, str, str, str]] = []  # Type, field, the field's type, method.
        self.methods = [method for op in client.operations for method in self.forms(op)]

    def forms(self, op: Operation) -> list[Method]:
        """The method of an operation, or two when the names file names one that also takes the optional body."""
        entry = self.names.operation(op)
        if "with_body" not in entry:
            return [self.method(op, entry)]
        plain = entry | {"omit": [*(entry.get("omit") or []), "body"]}
        return [self.method(op, plain), self.method(replace(op, name=entry["with_body"]), entry)]

    def method(self, op: Operation, entry: dict) -> Method:
        self.refuse_unsupported(op, set(entry.get("omit") or []))
        company = entry.get("company") or self.client.entry.get("company")
        path = {f.wire: f for f in op.path_params}
        query = {f.wire: f for f in op.query if not (f.wire == COMPANY and company == "config")}
        headers = {f.wire: f for f in op.headers if f.wire != COMPANY_HEADER}
        omit = set(entry.get("omit") or [])
        self.expect(op, "omit", omit, {f.wire for f in (*op.query, *op.headers) if not f.required}
                    | ({"body"} if op.body and not op.body.required else set()) | {f.wire for f in op.result_headers})
        carried = {wire: f"req.{self.body_field(op, wire)}" for wire in entry.get("from_body") or []}
        given = entry["args"] if "args" in entry else self.default_arguments(op, path, query, entry, omit | set(carried))
        structs = [a.removesuffix("...") for a in given if re.match(r"[A-Z]\w*(\.\.\.)?$", a)]
        rest = [w for w in (*path, *query) if w not in given and w + "..." not in given and w not in omit | set(carried)]
        shares = {structs[0]: rest} if len(structs) == 1 else \
            {structs[0]: [w for w in rest if w in path], structs[1]: [w for w in rest if w in query]} if structs else {}
        if rest and not structs:
            raise Unsupported(f"{self.names.file}: no argument of {op.id} carries {', '.join(rest)}")
        arguments, before, flat = ["ctx context.Context"], [], {}
        body, token, options = "", "", ""
        for argument in given:
            name = argument.removesuffix("...")
            many = "..." if argument.endswith("...") else ""
            if name in shares:
                variable = "target" if len(structs) == 2 and name == structs[0] or not set(shares[name]) & set(query) else "query"
                arguments.append(f"{variable} {many}{name}")
                if many:
                    before.append(f"{variable} := optional({variable}Values)")
                    arguments[-1] = f"{variable}Values ...{name}"
                carried |= self.carry(op, name, shares[name], variable, {**path, **query}, entry.get("fields") or {})
            elif name == "body":
                arguments.append(f"req {'json.RawMessage' if entry.get('raw_body') else base_type(op.body.type)}")
                body = "req"
            elif name.startswith("body."):
                f = self.body_property(op, name[5:])
                flat[f.name] = go_argument(name[5:])
                arguments.append(f"{flat[f.name]} " + (f"...{f.type.removeprefix('[]')}" if many else f.type))
            elif name == "options":
                options = "options"
                arguments.append(f"options {self.client.entry['options']}")
            elif name == "bearer":
                token = "token"
                arguments.append("token string")
            else:
                f = path.get(name) or query.get(name) or headers.get(name)
                if not f:
                    raise Unsupported(f"{self.names.file}: {op.id} has no parameter {name}")
                carried[name] = go_argument(name)
                kind = base_type(f.type)
                if many:
                    before.append(f"{carried[name]} := optional({carried[name]}Values)")
                    arguments.append(f"{carried[name]}Values ...{kind}")
                else:
                    arguments.append(f"{carried[name]} {kind}")
        if flat:
            missing = [f.wire for f in self.models[op.body.type.name].fields
                       if f.required and self.body_property(op, f.wire).name not in flat]
            if missing:
                raise Unsupported(f"{self.names.file}: no argument of {op.id} carries {', '.join(missing)}")
            moments = {f.name for f in properties(self.models[op.body.type.name], self.names) if f.type == "time.Time"}
            body = f"{op.body.type.name}{{{', '.join(f'{k}: {v}' + '.UTC()' * (k in moments) for k, v in flat.items())}}}"
        elif op.body and op.body.kind == "empty":
            body = "struct{}{}"
        elif op.body and not body and "body" not in omit:
            raise Unsupported(f"{self.names.file}: no argument of {op.id} carries its body")
        returns, call, after = self.answer(op, entry)
        complete = bool(entry.get("complete"))
        for check in filter(None, ("req.Validate()" if entry.get("validate") else "", entry.get("check"))):
            before += [f"if err := {check}; err != nil {{", f"\treturn {self.nothing(returns)}err", "}"]
        return Method(
            op=op, arguments=arguments, returns=returns, before=before, call=call, after=after,
            surface=entry.get("surface") or self.client.entry["surface"],
            values=[self.path_value(f, carried[w]) for w, f in path.items()],
            query=[(w, f"{QUERY[f.type.kind]}({carried[w]})") for w, f in query.items() if w in carried],
            needs=[w for w, f in query.items() if f.required and w in carried],
            acting_company=any(f.wire == COMPANY for f in op.query),
            company_header=any(f.wire == COMPANY_HEADER for f in op.headers),
            headers=self.headers(op, headers, carried, options, omit | set(given)),
            needs_key=KEY in headers and headers[KEY].required, token=token, complete=complete,
            body=f"optionalBody({body})" if body == "req" and not op.body.required else body)

    def answer(self, op: Operation, entry: dict) -> tuple[str, str, list[str]]:
        """What the method returns, the start of its call, and the statements after it."""
        via = self.client.entry.get("via", "c.admin.client")
        metadata = entry.get("metadata", bool(self.client.entry.get("metadata")))
        wrap = entry.get("wrap")
        if not op.result.type:
            return ("(ResponseMetadata, error)", f"return callWithoutAnswer(ctx, {via}, ", []) if metadata else \
                ("error", f"return callNothing(ctx, {via}, ", [])
        kind = base_type(op.result.type)
        if op.result.type.kind == "ref":
            if wrap:
                raise Unsupported(f"{self.names.file}: {op.id} answers an object, which needs no wrap")
            verify = entry.get("verify")
            if verify:
                if metadata:
                    raise Unsupported(f"{self.names.file}: {op.id} cannot verify an answer that comes with metadata")
                return f"(*{kind}, error)", f"answer, err := callFor[{kind}](ctx, {via}, ", [
                    "if err != nil {", "\treturn nil, err", "}", f"if err := {verify}(answer); err != nil {{",
                    "\treturn nil, err", "}", "return answer, nil"]
            return (f"(*{kind}, ResponseMetadata, error)", f"return callWithMetadata[{kind}](ctx, {via}, ", []) if metadata \
                else (f"(*{kind}, error)", f"return callFor[{kind}](ctx, {via}, ", [])
        if metadata:
            raise Unsupported(f"{self.names.file}: {op.id} answers a bare {op.result.type.kind}, without metadata")
        send = f"callList[{kind.removeprefix('[]')}]" if op.result.type.kind == "list" else f"callValue[{kind}]"
        if not wrap:
            return f"({kind}, error)", f"return {send}(ctx, {via}, ", []
        self.wraps.append((wrap["type"], wrap["field"], kind, op.name))
        return f"(*{wrap['type']}, error)", f"answer, err := {send}(ctx, {via}, ", \
            ["if err != nil {", "\treturn nil, err", "}", f"return &{wrap['type']}{{{wrap['field']}: answer}}, nil"]

    @staticmethod
    def nothing(returns: str) -> str:
        """The values before the error of a method that refuses its arguments."""
        zero = {"ResponseMetadata": "ResponseMetadata{}", "error": None}
        found = [zero.get(kind, "nil") for kind in returns.strip("()").split(", ")]
        return "".join(f"{value}, " for value in found if value)

    def refuse_unsupported(self, op: Operation, omit: set[str]) -> None:
        found = [f"the cookie {f.wire}" for f in op.cookies]
        if op.auth == "mobile-key":
            found.append("a mobile key")
        if op.body and op.body.kind not in ("json", "empty"):
            found.append(f"a {op.body.kind} body")
        if op.result.kind not in ("json", "none"):
            found.append(f"a {op.result.kind} answer")
        if op.other_results or {f.wire for f in op.result_headers} - omit:
            found.append("an answer with other content types or headers")
        if found:
            raise Unsupported(f"{op.id} ({op.method} {op.path}): the Go templates do not support {', '.join(found)}")

    def expect(self, op: Operation, key: str, given: set[str], known: set[str]) -> None:
        if given - known:
            raise Unsupported(f"{self.names.file}: `{key}` of {op.id} has {', '.join(sorted(given - known))}, which is not one "
                              "of its optional parameters")

    def default_arguments(self, op: Operation, path: dict, query: dict, entry: dict, carried: set[str]) -> list[str]:
        found = ([COMPANY] if COMPANY in query else []) + list(path) + [w for w in query if w != COMPANY]
        if op.body and op.body.kind == "json":
            found.append("body")
        if self.client.entry.get("options"):
            found.append("options")
        return [a for a in found if a not in carried]

    def body_property(self, op: Operation, wire: str) -> Property:
        found = [p for p in properties(self.models[op.body.type.name], self.names) if p.wire == wire] if op.body else []
        if not found:
            raise Unsupported(f"{self.names.file}: the body of {op.id} has no field {wire}")
        return found[0]

    def body_field(self, op: Operation, wire: str) -> str:
        return self.body_property(op, wire).name

    @staticmethod
    def path_value(f: Field, value: str) -> str:
        return {"string": value, "enum": f"string({value})", "integer": f"strconv.FormatInt({value}, 10)"}[f.type.kind]

    def headers(self, op: Operation, described: dict, carried: dict, options: str, known: set[str]) -> str:
        left = [w for w in described if w not in known]
        if left and not options:
            raise Unsupported(f"{self.names.file}: no argument of {op.id} carries the header {', '.join(left)}")
        given = ", ".join(f'"{w}": {carried[w]}' for w in described if w in carried)
        return "options.headers()" if options else f"map[string]string{{{given}}}" if given else ""

    def carry(self, op: Operation, name: str, share: list[str], variable: str, parameters: dict[str, Field],
              given: dict[str, str]) -> dict[str, str]:
        """Adds an operation's parameters to the struct that carries them, and says where each value is."""
        found = self.inputs.setdefault(name, Input(name))
        found.operations.append(op.name)
        for wire in share:
            f = parameters[wire]
            added = Property(given.get(wire) or go_name(wire), base_type(f.type), wire,
                             documentation(f), f.required)
            known = found.fields.setdefault(wire, added)
            if (known.name, known.type) != (added.name, added.type):
                raise Unsupported(f"{self.names.file}: {name}.{known.name} is {known.type} in one call and {added.type} in "
                                  f"{op.id}")
        return {wire: f"{variable}.{found.fields[wire].name}" for wire in share}


def hides(models: dict[str, Model]) -> set[str]:
    """The types that hold a secret, directly or in another type."""
    secret = {name for name, model in models.items() if any(f.secret for f in model.fields)}
    return {name for name in models if secret & reached(iter([Type("ref", name)]), models)}


IMPORTS = {"context": "context.", "encoding/json": "json.", "fmt": "fmt.", "log/slog": "slog.", "net/http": "http.",
           "net/url": "url.", "strconv": "strconv.", "time": "time."}


def with_imports(text: str) -> str:
    """The rendered file with the imports its code uses."""
    code = re.sub(r"//.*|\"[^\"]*\"|`[^`]*`", "", text)
    used = [path for path, name in IMPORTS.items() if re.search(rf"(?<![\w.]){re.escape(name)}", code)]
    block = "import (\n" + "".join(f'\t"{path}"\n' for path in used) + ")\n" if used else ""
    return text.replace("//imports\n", block)


def render(areas: list[Area], models: dict[str, Model], names: Names, state: dict) -> dict[str, str]:
    env = environment(argument=go_argument)
    clients = names.clients(areas)
    files: dict[str, str] = {}
    inputs: dict[str, str] = {}
    for client in clients:
        if not client.operations:
            continue
        calls = Calls(client, models, names)
        for name in calls.inputs:
            if inputs.setdefault(name, client.name) != client.name:
                raise Unsupported(f"{names.file}: {name} carries parameters of both {inputs[name]} and {client.name}")
        files[f"sdk-go/{client.file}_calls.go"] = env.get_template("go_calls.jinja").render(
            client=client, methods=calls.methods, inputs=[i for i in calls.inputs.values() if i.name not in models],
            wraps=calls.wraps)
    own, shared = placed_models(clients, models)
    types = defaultdict(list, {f"{file}_types": held for file, held in own.items() if held})
    for model in shared:
        types[f"{snake(model.schemas[0].split(':')[0])}_types"].append(model)
    secret = hides(models)
    for file, held in types.items():
        files[f"sdk-go/{file}.go"] = env.get_template("go_types.jinja").render(
            models=[m for m in held if not names.type(m).get("by_hand")], secret=secret, about_type=about_type,
            properties=lambda m: properties(m, names), constants=lambda m: constants(m, names),
            valid=lambda m: valid_constants(m, names))
    return {path: with_imports(text) for path, text in files.items()}
