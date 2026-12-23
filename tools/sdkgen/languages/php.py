"""The PHP SDK: one trait of calls per client, and one class per type under HaakCo\\Custd. names/php.yaml documents the
keys this module reads."""

from __future__ import annotations

import re
from dataclasses import dataclass, field, replace

from description import Field, Model, Operation, Type, Unsupported, named, words
from languages.common import comment, environment
from names import Area, Client, Names, placed_models

ROOT = "HaakCo\\Custd\\"
SOURCES = ("sdk-php/src/**/*.php",)
FORMATTERS: dict[str, list[list[str]]] = {}
# The constructor argument order that shipped, by class. A new argument goes last, so positional callers are never shifted.
STATE = "php-arguments.json"
WIDTH = 120

# The areas whose code is generated. Off are the auth projects, their domains, releases, roles, principals and
# directories, company domains, domain moves, site AI, and the clean-up and diagnostics of ingest: the description lacks
# headers and tenant overrides that their calls send.
READY = (
    "account_help", "app_profile", "tenants", "tenant_manifest", "client_setup", "users", "superusers",
    "company_roles", "machine_access", "impersonation", "oauth_clients", "oauth_client_admissions", "producers",
    "audit", "managed_audit", "apps", "environment_server_credentials", "environment_policy",
    "auth_domain_monitoring", "domain_releases", "protected_domains", "protected_domain_sync", "app_hosting",
    "app_hosting_databases", "data_spaces", "producer_reservations", "data_labels", "data_scopes", "event_types",
    "schema_admin", "privacy", "privacy_erasures", "subject_exports", "offboarding", "retention", "tenant_storage",
    "storage_alerts", "usage", "system", "rls", "ingest_claims", "sdk_usage", "site_access_logs", "error_capture",
    "error_issues", "error_issue_exports", "error_releases", "notification_webhooks", "notification_destinations",
    "alert_recipients", "email_relay", "campaign_email", "data_space_campaign_email", "campaign_email_contacts",
    "campaign_email_journeys", "campaign_email_crm", "campaign_email_delivery", "sites", "site_app_links",
    "site_config", "site_domains", "site_ai_owner", "site_insights", "site_alerts", "site_analytics", "site_checks",
    "site_mail", "site_monitoring", "site_status_page", "site_reports", "site_search", "site_market_search",
    "site_monitor_reports", "app_discovery", "public_status_pages", "shared_site_reports", "accounting_evidence",
    "measurement_projects", "prediction_admin", "uncertainty_models", "reporting_packs", "time_plans",
    "workflow_timings", "analytics", "measurement_overview", "measurement_predictions", "measurement_project_runs",
    "uncertainty_model_runs", "reporting", "time_plan_exports", "telemetry", "merchant", "partners",
    "storefront_admin", "storefront", "storefront_usage", "files", "file_buckets", "ingest", "collector",
    "parser_preview", "account", "mobile_errors", "app_notifications", "app_processing", "project_secrets",
    "schemas", "parsers",
)

SCALARS = {"string": "string", "datetime": "string", "bytes": "string", "integer": "int", "number": "float",
           "boolean": "bool"}
READERS = {"string": "string", "datetime": "string", "bytes": "string", "enum": "string", "integer": "integer",
           "number": "number", "boolean": "boolean"}


def method_name(op: Operation) -> str:
    return op.id


def type_name(model: Model, names: Names) -> str:
    """The class below HaakCo\\Custd: in the namespace of the first area that reaches the type."""
    entry = next((names.clients_by_area[a] for a in model.areas if a in names.clients_by_area), {})
    return "\\".join(part for part in (entry.get("namespace"), model.name) if part)


def variable(wire: str) -> str:
    """The property or argument for a wire name: the name itself, without the - or _ PHP names do not use."""
    first, *rest = re.split(r"[_.-]", wire)
    return first + "".join(w[:1].upper() + w[1:] for w in rest)


def path_of(name: str) -> str:
    return f"sdk-php/src/{name.replace(chr(92), '/')}.php"


class Scope:
    """The names one file uses. A class is imported unless its short name is taken, then it is written in full."""

    def __init__(self, own: str) -> None:
        self.namespace, _, self.short = own.rpartition("\\")
        self.taken = {self.short.lower(): own}

    def name(self, public: str) -> str:
        short = public.rpartition("\\")[2]
        if self.taken.setdefault(short.lower(), public) != public:
            return "\\" + ROOT + public
        return short

    @property
    def declared(self) -> str:
        return (ROOT + self.namespace).rstrip("\\")

    @property
    def imports(self) -> list[str]:
        return sorted(ROOT + name for name in self.taken.values() if name.rpartition("\\")[0] != self.namespace)


@dataclass
class Php:
    """What rendering needs everywhere."""

    models: dict[str, Model]
    names: Names
    synthetic: dict[str, dict] = field(default_factory=dict)

    def entry(self, model: Model) -> dict:
        merged: dict = {}
        for key in reversed(model.schemas):
            merged |= self.names.types.get(key, {})
        return merged

    def native(self, t: Type) -> bool:
        """Whether an enum is a real PHP enum. The others are text with a class of constants, so a value that Custd adds
        later still reads."""
        return t.kind == "enum" and (t.name not in self.models or self.entry(self.models[t.name]).get("kind") == "enum")

    def base(self, t: Type, scope: Scope) -> str:
        if t.kind == "any":
            return "mixed"
        if t.kind in ("list", "map"):
            return "array"
        if t.kind == "ref" or self.native(t):
            return scope.name(t.name)
        return SCALARS.get(t.kind, "string")

    def doc(self, t: Type, scope: Scope) -> str:
        if t.kind == "enum":
            return scope.name(t.name) + ("" if self.native(t) else "::*")
        if t.kind == "list":
            return f"list<{self.doc(t.item, scope)}>"
        if t.kind == "map":
            return f"array<string, {self.doc(t.item, scope)}>"
        return self.base(t, scope)

    # Reading an answer.

    def read(self, f: Field, scope: Scope, nullable: bool) -> str:
        """The expression that reads a field of $payload. A list or map that cannot be null reads as empty."""
        t, key = f.type, f"$payload, '{f.wire}'"
        fields = scope.name("Fields")
        if t.kind == "any":
            return f"{fields}::raw({key})"
        if t.kind in READERS and not self.native(t):
            return f"{fields}::{optional(READERS[t.kind], nullable)}({key})"
        if t.kind in ("ref", "enum"):
            made = f"{scope.name(t.name)}::" + (f"from({fields}::string({key}))" if t.kind == "enum" else
                                                f"fromPayload({fields}::object({key}))")
            return f"isset($payload->{member(f.wire)}) ? {made} : null" if nullable else made
        return self.read_many(f, scope, nullable)

    def read_many(self, f: Field, scope: Scope, nullable: bool) -> str:
        item, fields = f.type.item, scope.name("Fields")
        key = f"$payload, '{f.wire}'"
        listed = f.type.kind == "list"
        reader = {"string": "strings", "datetime": "strings", "enum": "strings", "integer": "integers", "number": "numbers",
                  "ref": "objects", "any": "values", "map": "rows"} if listed else \
            {"string": "stringMap", "datetime": "stringMap", "enum": "stringMap", "integer": "integerMap", "ref": "objectMap",
             "any": "map", "map": "objectMap"}
        if item.kind not in reader:
            raise Unsupported(f"PHP cannot read {f.wire}, a {f.type.kind} of {item.kind}")
        # An optional list or map that cannot be null is empty when the server leaves it out.
        read = f"{fields}::{optional(reader[item.kind], not f.required or nullable)}({key})"
        made = f"{scope.name(item.name)}::{'from' if item.kind == 'enum' else 'fromPayload'}(...)" \
            if item.kind == "ref" or self.native(item) else \
            "get_object_vars(...)" if item.kind == "map" and not listed else ""
        if nullable:
            return f"isset($payload->{member(f.wire)}) ? array_map({made}, {fields}::{reader[item.kind]}({key})) : null" \
                if made else read
        read += "" if f.required else " ?? []"
        return f"array_map({made}, {read})" if made else read

    # Sending a request.

    def send(self, value: str, t: Type, nullable: bool, scope: Scope) -> str:
        """The expression that turns a value into what json_encode sends."""
        if self.native(t):
            return f"{value}{'?' if nullable else ''}->value"
        sent = value
        if t.kind == "ref":
            sent = f"{'(object) ' if self.can_be_empty(t) else ''}{value}->serialise()"
        elif t.item and self.converted(t.item):
            body = self.send("$item", t.item, False, scope)
            answer = "string" if self.native(t.item) else "object" if body.startswith("(object)") else "array"
            sent = f"array_map(static fn ({self.base(t.item, scope)} $item): {answer} => {body}, {value})"
        if t.kind == "map":
            sent = f"(object) {sent}"
        return f"{value} === null ? null : {sent}" if nullable and sent != value else sent

    def converted(self, t: Type) -> bool:
        """Whether json_encode would not already send the value as Custd reads it."""
        return t.kind in ("ref", "map") or self.native(t) or bool(t.item and self.converted(t.item))

    def needs_nothing(self, t: Type) -> bool:
        """Whether every argument of the class may be left out."""
        model = self.models[t.name]
        entry = self.entry(model)
        needed = entry.get("required") or []
        return not entry.get("needs_one") and not any(f.required or f.wire in needed for f in model.fields)

    def can_be_empty(self, t: Type) -> bool:
        """Whether an object may have no field to send. PHP would then encode it as a list."""
        return self.needs_nothing(t) and not self.entry(self.models[t.name]).get("absent")


def optional(reader: str, nullable: bool) -> str:
    return f"optional{reader[0].upper()}{reader[1:]}" if nullable else reader


def php_value(value: object) -> str:
    if value is None or isinstance(value, bool):
        return "null" if value is None else str(value).lower()
    return "[]" if value == [] else f"'{value}'" if isinstance(value, str) else str(value)


def member(wire: str) -> str:
    return wire if re.fullmatch(r"[A-Za-z_]\w*", wire) else "{'" + wire + "'}"


@dataclass
class Argument:
    """A constructor or method argument."""

    name: str
    type: str
    default: str = ""  # Empty when the caller must give it.
    doc: str = ""  # The @param line's type and text, when the PHP type does not say it all.
    secret: bool = False

    def __str__(self) -> str:
        return self.declared()

    def declared(self, visibility: str = "") -> str:
        hidden = "#[\\SensitiveParameter] " if self.secret else ""
        return f"{hidden}{visibility}{self.type} ${self.name}" + (f" = {self.default}" if self.default else "")


def ordered(fields: list[Field], recorded: list[str]) -> list[Field]:
    """Constructor order: as recorded. A new required argument goes after the last required one, a new optional one last."""
    known = sorted((f for f in fields if f.wire in recorded), key=lambda f: recorded.index(f.wire))
    new = sorted((f for f in fields if f.wire not in recorded), key=lambda f: f.wire)
    place = max((i + 1 for i, f in enumerate(known) if f.required), default=0)
    return [*known[:place], *(f for f in new if f.required), *known[place:], *(f for f in new if not f.required)]


def keep_order(arguments: list[Argument]) -> list[Argument]:
    """PHP wants every argument after one with a default to have one too. So a later one that may be null or a list
    gets a default as well, and an earlier one gives its default up when a later one can have none."""
    optional, found = False, []
    for a in arguments:
        if optional and not a.default:
            a = replace(a, default="null" if a.type[0] == "?" else "[]" if a.type == "array" else "")
        optional |= bool(a.default)
        found.append(a)
    last = max((i for i, a in enumerate(found) if not a.default), default=-1)
    return [replace(a, default="") if i < last else a for i, a in enumerate(found)]


@dataclass
class Property:
    """A field of a class, with what its lines in the template need."""

    field: Field
    argument: Argument
    read: str
    sent: str
    always: bool  # Whether it is in every request.
    omit_empty: bool
    is_sent: bool


def properties(php: Php, model: Model, recorded: list[str], scope: Scope) -> list[Property]:
    entry = php.entry(model)
    renamed, enums, absent = entry.get("fields") or {}, entry.get("enums") or {}, entry.get("absent") or {}
    needed, loose = entry.get("required") or [], entry.get("mixed") or []
    found = []
    left_out = entry.get("optional") or []
    fields = [replace(f, required=(f.required or f.wire in needed) and f.wire not in left_out) for f in model.fields]
    for f in ordered(fields, recorded):
        if f.wire in enums:
            f = replace(f, type=Type("enum", enums[f.wire]))
        elif f.wire in loose:
            f = replace(f, type=Type("any"))
        name = renamed.get(f.wire) or variable(f.wire)
        many = f.type.kind in ("list", "map")
        # A list the caller may leave out is null until it is given, because an empty one clears the value.
        nullable = f.type.kind != "any" and (not f.required and model.sent if many else f.nullable or not f.required)
        nullable = absent[f.wire] is None if f.wire in absent else nullable
        base = php.base(f.type, scope)
        text = " ".join(t for t in (f.doc, f.limits) if t)
        omit_empty = f.wire in (entry.get("omit_empty") or [])
        documented = php.doc(f.type, scope) + ("|''" if omit_empty and f.type.kind == "enum" else "")
        doc = documented + ("|null" if nullable else "") if text or many or documented != base else ""
        default = "" if f.required else "null" if nullable or f.type.kind == "any" else "[]"
        read = php.read(f, scope, nullable or f.wire in absent and not many) if model.received else ""
        if f.wire in absent:
            default = php_value(absent[f.wire])
            read += "" if many or nullable or not read else f" ?? {default}"
        sent = php.send(f"$this->{name}", f.type, nullable and f.required, scope) if model.sent else ""
        found.append(Property(f, Argument(name, ("?" if nullable else "") + base, default, f"{doc} ${name} {text}".rstrip()
                                          if doc else "", f.secret),
                              read, sent, f.required or f.wire in absent,
                              omit_empty, f.wire not in (entry.get("unsent") or [])))
    arguments = keep_order([p.argument for p in found])
    return [replace(p, argument=a) for p, a in zip(found, arguments, strict=True)]


# Calls.


@dataclass
class Call:
    """One method of a client, ready for the template."""

    op: Operation
    arguments: list[Argument]
    returns: str
    body: str  # The statement.

    @property
    def signature(self) -> str:
        start, end = f"    public function {self.op.name}(", f"): {self.returns}"
        line = start + ", ".join(map(str, self.arguments)) + end
        if len(line) <= WIDTH:
            return line + "\n    {"
        return start + "".join(f"\n        {a}," for a in self.arguments) + f"\n    {end} {{"


HEADER_NAMES = {"Idempotency-Key": "idempotencyKey", "X-Content-SHA256": "contentSha256"}


def header_argument(wire: str) -> str:
    return HEADER_NAMES.get(wire) or variable(wire.removeprefix("X-Custd-")[:1].lower() + wire.removeprefix("X-Custd-")[1:])


class Caller:
    """Builds one method."""

    def __init__(self, php: Php, client: Client, op: Operation, scope: Scope) -> None:
        self.php, self.client, self.op, self.scope = php, client, op, scope
        self.entry = php.names.operation(op)
        self.fixed: dict = self.entry.get("send") or {}
        described = {p.wire for p in (*op.path_params, *op.query, *op.headers)}
        shared = {name: o for name, o in (client.entry.get("objects") or {}).items() if set(o["names"]) <= described}
        self.objects = shared | (self.entry.get("objects") or {})
        self.values: dict[str, str] = {}  # Wire name to the expression that holds it, by "place wire".
        self.arguments: dict[str, Argument] = {}

    def stop(self, why: str) -> Unsupported:
        return Unsupported(f"{self.op.id} ({self.op.method} {self.op.path}): {why}")

    def call(self) -> Call:
        self.collect()
        chosen = self.choose()
        if self.op.result.kind == "json" and self.entry.get("wrap"):
            returns = self.scope.name(self.entry["wrap"]["class"])
        elif self.op.result.kind == "json" and self.entry.get("result"):
            returns = self.scope.name(self.entry["result"])
        elif self.op.result.kind == "none":
            returns = "void"
        elif self.op.result.type and self.op.result.type.kind == "ref":
            returns = self.scope.name(self.op.result.type.name)
        else:
            raise self.stop(f"PHP needs `wrap` or `result` for a {self.op.result.kind} answer")
        return Call(self.op, chosen, returns, self.statement(returns))

    # Arguments.

    def add(self, place: str, f: Field, name: str, documented: str = "") -> None:
        nullable = not f.required
        base = self.php.base(f.type, self.scope)
        doc = self.php.doc(f.type, self.scope)
        text = " ".join(t for t in (f.doc, f.limits) if t)
        self.arguments[name] = Argument(
            name, ("?" if nullable and base != "mixed" else "") + base, "null" if nullable else "",
            f"{doc}{'|null' if nullable else ''} ${name} {text}".rstrip() if text or doc != base else "", f.secret)
        self.values[f"{place} {f.wire}"] = f"${name}"

    def collect(self) -> None:
        op = self.op
        names = self.renames()
        if op.cookies or (op.body and op.body.kind not in ("json", "form", "empty")):
            raise self.stop("PHP keeps a call with a cookie or a file handwritten")
        in_body = self.entry.get("path_from_body") or []
        plain = [("path", f) for f in op.path_params if f.wire not in in_body]
        query = [("query", f) for f in op.query if f.wire not in self.fixed]
        options = self.client.entry.get("options") or {}
        held = options.get("headers") or {}
        headers = [("header", f) for f in op.headers if f.wire not in held]
        by_object: dict[str, list[tuple[str, Field, str]]] = {}
        direct = []
        for place, f in (*plain, *query, *headers):
            holder = self.holder(f)
            if holder:
                by_object.setdefault(holder[0], []).append((place, f, holder[1]))
            else:
                direct.append((place, f))
        in_path = {name for name, fields in by_object.items() if any(place == "path" for place, _, _ in fields)}
        for name in sorted(in_path):
            self.add_object(name, by_object[name])
        if op.auth == "mobile-key":
            self.add("header", Field("X-Custd-Mobile-Key", Type("string"), True, secret=True), "mobileKey")
        for place, f in direct:
            if place == "path":
                self.add(place, f, names.get(f.wire) or variable(f.wire))
        if op.body and op.body.type:
            self.add_body(names)
        for name in by_object.keys() - in_path:
            self.add_object(name, by_object[name])
        for place, f in sorted(direct, key=lambda item: (not item[1].required, item[1].wire == "companySlug")):
            if place == "query":
                self.add(place, f, names.get(f.wire) or variable(f.wire))
        for place, f in direct:
            if place == "header":
                self.add(place, f, names.get(f.wire) or header_argument(f.wire))
        if any(f.wire in held for f in op.headers):
            self.arguments["options"] = Argument("options", "?" + self.scope.name(options["class"]), "null")
            for f in op.headers:
                if f.wire in held:
                    self.values[f"header {f.wire}"] = f"$options?->{held[f.wire]}"
        for wire in in_body:
            self.values[f"path {wire}"] = f"${names.get('body', 'request')}->{variable(wire)}"

    def renames(self) -> dict[str, str]:
        pairs = [a.split("=", 1) for a in self.entry.get("args") or [] if "=" in a]
        return {wire: name for name, wire in pairs}

    def holder(self, f: Field) -> tuple[str, str] | None:
        """The object argument that carries a parameter, and its property."""
        for name, entry in self.objects.items():
            if f.wire in entry["names"]:
                return name, entry["names"][f.wire]
        return None

    def add_object(self, name: str, held: list[tuple[str, Field, str]]) -> None:
        given = self.objects[name]
        nullable = not any(f.required for _, f, _ in held)
        self.arguments[name] = Argument(name, ("?" if nullable else "") + self.scope.name(given["class"]),
                                        "null" if nullable else "")
        for place, f, prop in held:
            self.values[f"{place} {f.wire}"] = f"${name}{'?' if nullable else ''}->{prop}"

    def add_body(self, names: dict[str, str]) -> None:
        body = self.op.body
        if self.entry.get("flatten"):
            for f in sorted(self.php.models[body.type.name].fields, key=lambda f: not f.required):
                self.add("body", f, names.get(f.wire) or variable(f.wire))
            return
        name = names.get("body", "request")
        short = self.scope.name(body.type.name)
        if not body.required:
            self.arguments[name] = Argument(name, "?" + short, "null")
        else:
            self.arguments[name] = Argument(name, short, f"new {short}()" if self.php.needs_nothing(body.type) else "")

    def choose(self) -> list[Argument]:
        """The arguments in the order `args` gives, then any it does not know yet, when they are optional."""
        given = [a.split("=", 1)[0] for a in self.entry.get("args") or []]
        unknown = [a for a in given if a not in self.arguments]
        if unknown:
            raise self.stop(f"`args` names what the API does not describe: {', '.join(unknown)}")
        rest = [a for a in self.arguments if a not in given]
        if given and any(not self.arguments[a].default for a in rest):
            raise self.stop(f"`args` leaves out what the API requires: {', '.join(rest)}")
        return keep_order([self.arguments[a] for a in (*given, *rest)])

    # The request.

    def statement(self, returns: str) -> str:
        op, entry = self.op, self.entry
        checks = "".join(f"self::{hook}({', '.join('$' + a for a in arguments)});\n        "
                         for hook, arguments in (entry.get("check") or {}).items())
        path = self.path()
        last = sorted(op.query, key=lambda f: f.wire == "companySlug")
        query = {**{f.wire: self.query_value(f) for f in last if f"query {f.wire}" in self.values},
                 **{k: f"'{v}'" for k, v in self.fixed.items()}}
        body = self.body_value()
        headers = {k.removeprefix("header "): v for k, v in self.values.items() if k.startswith("header ")}
        if op.auth in ("none", "mobile-key") and not self.client.entry.get("public"):
            raise self.stop("a call without sign-in needs a client that is `public`, so it never sends the token")
        parts = [f"'{op.method}'", path]
        if query:
            parts.append(array(query))
        if body:
            parts.append(body if query else f"body: {body}")
        if headers:
            parts.append(f"headers: {array(headers)}")
        if returns == "void":
            return checks + self.send("$this->http->none(", parts, ");")
        if entry.get("wrap"):
            made = f"{self.scope.name(op.result.type.item.name)}::fromPayload(...)"
            return checks + self.send(f"return new {returns}(array_map({made}, $this->http->list(", parts, ")));")
        return checks + self.send(f"return {returns}::fromPayload($this->http->object(", parts, "));")

    @staticmethod
    def send(start: str, parts: list[str], end: str) -> str:
        line = start + ", ".join(parts) + end
        if len(line) <= WIDTH - 8:
            return line
        return start + "".join(f"\n            {part}," for part in parts) + f"\n        {end}"

    def path(self) -> str:
        """The path with each value escaped. Path::segment refuses a value that would call another route."""
        parts = []
        for piece in re.split(r"({\w+})", self.op.path):
            if piece.startswith("{"):
                param = next(p for p in self.op.path_params if p.wire == piece[1:-1])
                value = self.values[f"path {param.wire}"] + ("->value" if self.php.native(param.type) else "")
                parts.append(f"{self.scope.name('Path')}::segment({value})")
            elif piece:
                parts.append(f"'{piece}'")
        return " . ".join(parts)

    def query_value(self, f: Field) -> str:
        value = self.values[f"query {f.wire}"]
        if f.type.kind == "list":
            return f"implode(',', {value})" if f.required else f"{value} === null ? null : implode(',', {value})"
        if self.php.native(f.type):
            return value + ("->value" if f.required or "?->" in value else "?->value")
        return value

    def body_value(self) -> str:
        op = self.op
        if not op.body:
            return ""
        if op.body.kind == "empty":
            return "[]"
        if self.entry.get("flatten"):
            fields = self.php.models[op.body.type.name].fields
            sent = {f.wire: self.php.send(self.values[f"body {f.wire}"], f.type, not f.required, self.scope) for f in fields}
            text = array(sent)
            if all(f.required for f in fields):
                return text
            given = f"array_filter({text}, static fn (mixed $value): bool => $value !== null)"
            return given if op.body.required else f"{given} ?: null"
        name = self.renames().get("body", "request")
        return f"${name}{'' if op.body.required else '?'}->serialise()"


def array(values: dict[str, str]) -> str:
    return "[" + ", ".join(f"'{k}' => {v}" for k, v in values.items()) + "]"


# Files.


def written(php: Php, clients: list[Client]) -> list[Model]:
    """Every type a file is written for, each once: PHP has one file for a class. A body whose fields are arguments has
    no class, unless another call or type uses it."""
    own, shared = placed_models(clients, php.models)
    flat = set()
    used = {named(f.type) for model in php.models.values() for f in model.fields}
    for op in (op for client in clients for area in client.areas for op in (*area.operations, *area.handwritten)):
        names = {named(t) for t in op.types()}
        if php.names.operation(op).get("flatten"):
            flat.add(op.body.type.name)
            names.discard(op.body.type.name)
        used |= names
    return [m for m in (*(m for models in own.values() for m in models), *shared)
            if m.name not in flat - used and not php.entry(m).get("by_hand")]


def constants(names: Names, model: Model, native: bool) -> list[tuple[str, str]]:
    """Each value with its name: a case in PascalCase, or a constant in upper case. A name in upper case in the names
    file is used as it is."""
    given = names.type(model).get("values") or {}
    return [(value, name if native or str(value) in {str(v) for v in given} else "_".join(words(name)).upper())
            for value, name in names.constants(model)]


def render(areas: list[Area], models: dict[str, Model], names: Names, state: dict) -> dict[str, str]:
    php = Php(models, names)
    env = environment()
    # A doc comment ends at the first */, which a cron expression in an example may hold.
    env.filters["comment"] = lambda text, prefix: comment(text.replace("*/", "*\\/"), prefix)
    files, arguments = {}, {}
    clients = names.clients(areas)
    for client in clients:
        if client.operations:
            scope = Scope(client.file.replace("/", "\\"))
            calls = [Caller(php, client, op, scope).call() for op in client.operations]
            files[f"sdk-php/src/{client.file}.php"] = env.get_template("php_trait.jinja").render(
                scope=scope, title=client.title, calls=calls)
            for op in client.operations:
                wrap = names.operation(op).get("wrap")
                if wrap:
                    files[path_of(wrap["class"])] = wrapper(env, php, wrap, op)
    for model in written(php, clients):
        scope = Scope(model.name)
        entry = php.entry(model)
        native = entry.get("kind") == "enum"
        if model.values:
            text = env.get_template("php_enum.jinja").render(scope=scope, model=model, native=native,
                                                             constants=constants(names, model, native))
        else:
            found = properties(php, model, state.get(model.name, []), scope)
            arguments[model.name] = [p.field.wire for p in found]
            helpers = [scope.name(name) for name in entry.get("uses") or []]
            text = env.get_template("php_model.jinja").render(scope=scope, model=model, properties=found,
                                                              helpers=helpers, check=entry.get("check"))
        files[path_of(model.name)] = text
    if set(names.clients_by_area) <= {area.name for area in areas}:
        state.clear()  # Every area is on, so what is left over is of types that are gone.
    merged = sorted((state | arguments).items())
    state.clear()
    state.update(merged)
    return files


def wrapper(env: object, php: Php, wrap: dict, op: Operation) -> str:
    """The class that holds a bare list."""
    scope = Scope(wrap["class"])
    model = Model(wrap["class"], f"The answer of {op.id}.", [Field(wrap["field"], op.result.type, True)],
                  received=True)
    return env.get_template("php_model.jinja").render(scope=scope, model=model, helpers=[], check=None,
                                                      properties=properties(php, model, [], scope))
