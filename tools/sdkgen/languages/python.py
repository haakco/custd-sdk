"""The Python SDK: one module per client with its calls and types, one for the types several clients share, and the
package's exports."""

from __future__ import annotations

import ast
import keyword
import re
from dataclasses import dataclass, field
from pathlib import Path

import jinja2

from description import Field, Model, Operation, Type, Unsupported, pascal
from languages.common import environment, snake
from names import Area, Client, Names, placed_models

PACKAGE = "sdk-python/src/custd"
SOURCES = (f"{PACKAGE}/*.py",)
FORMATTERS = {".py": [["ruff", "check", "--quiet", "--fix", "--select", "I,F401", "--stdin-filename", "{path}", "-"],
                      ["ruff", "format", "--quiet", "--stdin-filename", "{path}", "-"]]}
SHARED = "shared_types"
SCALARS = {"string": "str", "datetime": "str", "bytes": "str", "integer": "int", "number": "float", "boolean": "bool",
           "any": "Any"}
ROOT = Path(__file__).resolve().parents[3]
OPTION_HEADERS = {"Idempotency-Key", "X-Custd-Owning-User-UUID"}  # `options` carries them.
CLIENT_HEADERS = {"X-Custd-Effective-Company"}  # The client's acting company sets it.
# A generated read asks for the whole answer, and the query already names the company.
UNSENT_HEADERS = {"If-None-Match", "X-Custd-Company-Id"}


def method_name(op: Operation) -> str:
    return snake(op.id)


def type_name(model: Model, names: Names) -> str:
    return model.owner + pascal(model.owner_field) if model.owner else model.name


@dataclass
class Argument:
    """One argument of a method."""

    name: str
    type: str
    default: str = ""
    doc: str = ""

    def __str__(self) -> str:
        return f"{self.name}: {self.type}" + (f" = {self.default}" if self.default else "")


@dataclass
class Call:
    """One method or function, ready to write."""

    name: str
    doc: str
    positional: list[Argument]
    keyword: list[Argument]
    returns: str
    sends: list[str]  # The arguments of `send`.
    result: str  # The answer, with {} for the request.
    before: list[str] = field(default_factory=list)

    @property
    def arguments(self) -> str:
        return ", ".join([*map(str, self.positional), *(["*", *map(str, self.keyword)] if self.keyword else [])])

    @property
    def documented(self) -> list[Argument]:
        return [a for a in (*self.positional, *self.keyword) if a.doc]


@dataclass
class Group:
    """A TypedDict argument that carries several path and query parameters."""

    name: str
    fields: dict[str, Field]  # By the key the caller writes.


@dataclass
class Module:
    """One file."""

    name: str
    title: str
    client: Client | None = None
    calls: list[Call] = field(default_factory=list)
    models: list[Model] = field(default_factory=list)
    groups: list[Group] = field(default_factory=list)
    lists: list[tuple[str, str, str]] = field(default_factory=list)  # Name, field and item of a wrapped bare list.
    hooks: set[str] = field(default_factory=set)
    imports: list[str] = field(default_factory=list)

    @property
    def functions(self) -> bool:
        return bool(self.client and self.client.entry.get("functions"))

    @property
    def public(self) -> list[str]:
        """What the package exports of it. A client with a `base` name is the base class of a handwritten one."""
        names = [m.name for m in self.models] + [g.name for g in self.groups] + [name for name, _, _ in self.lists]
        if self.functions:
            names += [call.name for call in self.calls]
        elif self.client and self.calls and not self.client.name.endswith("Calls"):
            names.append(self.client.name)
        return names


def quoted(text: str) -> str:
    return '"' + text.replace("\\", "\\\\").replace('"', '\\"') + '"'


def annotation(t: Type, later: frozenset[str] = frozenset()) -> str:
    """The Python type. A name defined later in the file is a string, as the class body runs before it."""
    if t.kind == "list":
        return f"list[{annotation(t.item, later)}]"
    if t.kind == "map":
        return f"dict[str, {annotation(t.item, later)}]"
    if t.kind in SCALARS:
        return SCALARS[t.kind]
    return quoted(t.name) if t.name in later else t.name


def member(f: Field, later: frozenset[str] = frozenset(), takes: dict | None = None) -> str:
    """The type of a TypedDict key. A null list is read as an empty one."""
    text = (takes or {}).get(f.wire) or annotation(f.type, later)
    if f.nullable and f.type.kind not in ("list", "any"):
        text = f'"{f.type.name} | None"' if text.startswith('"') else f"{text} | None"
    if f.secret:
        text = f"Annotated[{text}, SECRET]"
    return text if f.required else f"NotRequired[{text}]"


def attribute(f: Field, defaults: dict) -> str:
    """A dataclass field with its default, which is not sent. That is an empty text, what the names file gives as
    the server's own default, or None."""
    text = annotation(f.type)
    default = ""
    if (f.nullable and f.type.kind != "list") or (not f.required and text != "str" and f.type.kind != "enum"):
        text, default = f"{text} | None", "None"
    elif not f.required:
        default = '""'
        text = f'{text} | Literal[""]' if f.type.kind == "enum" else text
    if f.wire in defaults:
        given = defaults[f.wire]
        text, default = annotation(f.type), quoted(given) if isinstance(given, str) else repr(given)
    if f.required:
        default = ""
    if f.secret:
        text = f"Annotated[{text}, SECRET]"
    return f"{f.wire}: {text}" + (f" = {default}" if default else "")


def argument_type(f: Field) -> str:
    """The type a caller passes. A list is any sequence, as a method called `list` hides the built-in one."""
    if f.type.kind == "list":
        return f"Sequence[{annotation(f.type.item)}]"
    if f.type.kind == "map":
        return f"Mapping[str, {annotation(f.type.item)}]"
    return annotation(f.type)


def plain_name(wire: str) -> bool:
    return wire.isidentifier() and not keyword.iskeyword(wire)


def is_dataclass(model: Model, names: Names) -> bool:
    return names.type(model).get("kind") == "dataclass"


def described(f: Field) -> str:
    return " ".join(part for part in (f.doc.strip(), f.limits) if part)


def ordered(models: list[Model]) -> tuple[list[Model], dict[str, frozenset[str]]]:
    """The models with each after the ones it names, and the names a model uses before they are defined."""
    by_name = {m.name: m for m in models}
    done: list[Model] = []
    visiting: set[str] = set()

    def visit(model: Model) -> None:
        if model.name in visiting:
            return
        visiting.add(model.name)
        for f in model.fields:
            t = f.type
            while t.item:
                t = t.item
            if t.name in by_name:
                visit(by_name[t.name])
        done.append(model)

    for model in sorted(models, key=lambda m: not m.values):
        visit(model)
    position = {m.name: i for i, m in enumerate(done)}
    return done, {m.name: frozenset(n for n, i in position.items() if i >= position[m.name]) for m in done}


class Writer:
    """Turns one client's operations into calls."""

    def __init__(self, module: Module, names: Names, groups: dict[str, Group], models: dict[str, Model]) -> None:
        self.module, self.names, self.groups, self.models = module, names, groups, models
        # Each call follows the entry of its own area, as one client may hold several.
        self.entries = {op.id: names.clients_by_area[area.name]
                        for area in module.client.areas for op in area.operations}

    def tokens(self, op: Operation) -> list[str]:
        """The argument list: the names file's, or path, body, `options` and the optional query by keyword."""
        entry, client = self.names.operation(op), self.entries[op.id]
        if "args" in entry:
            return entry["args"]
        found = [f"{safe(p.wire)}={p.wire}" for p in op.path_params]
        found += [f"{safe(q.wire)}={q.wire}" for q in op.query if q.required]
        if op.body and op.body.kind == "json":
            found.append(f"{client.get('body', 'body')}=body")
        if client.get("options") or any(h.wire == "Idempotency-Key" for h in op.headers):
            found.append("options")
        optional = [q for q in op.query if not q.required]
        return found + (["*", *(f"{safe(q.wire)}={q.wire}" for q in optional)] if optional else [])

    def call(self, op: Operation) -> Call:
        self.supported(op)
        entry = self.names.operation(op)
        taken: dict[str, str] = {}  # Wire name to the expression that holds its value.
        sides: tuple[list[Argument], list[Argument]] = ([], [])
        body, options, before, keyword_only, flat = None, None, [], False, {}
        wires = {f.wire: f for f in (*op.path_params, *op.query, *op.headers)}
        fields = {f.wire: f for f in self.models[op.body.type.name].fields} if op.body and op.body.type else {}
        by_name = {snake(wire): wire for wire in (*fields, *wires)}
        for token in entry.get("args") or self.tokens(op):
            if token == "*":
                keyword_only = True
                continue
            needed, may_omit, token = token.endswith("!"), token.endswith("?"), token.rstrip("!?")
            name, _, wire = token.partition("=")
            if name == "body" and not wire:
                wire = "body"
            wire = wire or by_name.get(name, name)
            group = self.group_of(op, name)
            if group:
                used, optional = self.group_values(op, group, name)
                taken |= used
                argument = Argument(name, group.name + (" | None" if optional else ""), "None" if optional else "")
                if optional:
                    before.append(f"{name} = {name} or {{}}")
            elif wire == "options":
                argument = Argument("options", "AdminRequestOptions | None", "None")
                options = "options"
            elif wire == "body":
                body = name
                optional = may_omit or not op.body.required
                if may_omit:
                    before.append(f"{name} = {name} or {{}}")
                argument = Argument(name, op.body.type.name + (" | None" if optional else ""),
                                    "None" if optional else "")
            elif wire in wires or wire in fields:
                f = wires.get(wire) or fields[wire]
                optional = not f.required and not needed
                kind = (entry.get("takes") or {}).get(name, argument_type(f))
                argument = Argument(name, kind + (" | None" if optional else ""),
                                    "None" if optional else "", described(f))
                if wire in wires:
                    taken[wire] = name
                else:
                    flat[wire] = (name, optional)
            else:
                raise Unsupported(f"{op.id} ({op.method} {op.path}): argument {token} in {self.names.file} names no "
                                  "parameter or field")
            sides[keyword_only].append(argument)
        for f in (*op.path_params, *(q for q in op.query if q.required)):
            if f.wire not in taken and body and f.wire in fields:
                taken[f.wire] = f'{body}["{f.wire}"]'
            if f.wire not in taken:
                raise Unsupported(f"{op.id}: {self.names.file} leaves out the required {f.wire}")
        if left := [q.wire for q in op.query if q.wire not in taken]:
            raise Unsupported(f"{op.id}: args in {self.names.file} leave out {', '.join(left)}")
        sends = self.sends(op, entry, taken, body, flat, options)
        returns, result = self.answer(op, entry, body)
        return Call(op.name, op.summary.rstrip("."), *sides, returns, sends, result, before)

    def supported(self, op: Operation) -> None:
        problems = [f"a {op.body.kind} body" for _ in [0] if op.body and op.body.kind not in ("json", "empty")]
        problems += [f"a {op.result.kind} answer" for _ in [0] if op.result.kind not in ("json", "none")]
        if problems:
            raise Unsupported(f"{op.id} ({op.method} {op.path}): the Python templates do not support "
                              f"{' or '.join(problems)}")

    def group_of(self, op: Operation, argument: str) -> Group | None:
        own = self.names.operation(op).get("group") or {}
        shared = (self.entries[op.id].get("groups") or {}).get(argument)
        name = own.get("type") if own.get("argument") == argument else shared and shared["type"]
        return self.groups[name] if name else None

    def group_values(self, op: Operation, group: Group, argument: str) -> tuple[dict[str, str], bool]:
        used = {}
        needed = False
        own = {f.wire: f for f in (*op.path_params, *op.query)}
        for key, f in group.fields.items():
            if f.wire in own:
                needed |= f.required
                used[f.wire] = f'{argument}["{key}"]' if f.required else f'{argument}.get("{key}")'
        return used, not needed

    def sends(self, op: Operation, entry: dict, taken: dict[str, str], body: str | None, flat: dict, options: str | None
              ) -> list[str]:
        path = re.sub(r"{(\w+)}", lambda m: "{segment(" + taken[m[1]] + ")}", op.path)
        found = [quoted(op.method), f'{"f" if op.path_params else ""}{path_literal(path)}']
        wires = {q.wire for q in op.query}
        queried = [(wire, value) for wire, value in taken.items() if wire in wires]  # In the order of the arguments.
        prepare = entry.get("prepare")
        if prepare:
            self.module.hooks.add(prepare)
        checked = f"{prepare}({{}})" if prepare else "{}"
        if queried:
            text = "{" + ", ".join(f"{quoted(w)}: {v}" for w, v in queried) + "}"
            found.append(f"query={text if body or flat else checked.format(text)}")
        if body:
            found.append(f"body={checked.format(body)}")
        elif flat:
            text = "{" + ", ".join(f"{quoted(w)}: {name}" for w, (name, _) in flat.items()) + "}"
            if any(optional for _, optional in flat.values()):
                text = f"present({text})"
            if not op.body.required and all(optional for _, optional in flat.values()):
                text += " or None"
            found.append(f"body={checked.format(text)}")
        elif op.body and op.body.required:
            found.append("body={}")
        headers = {h.wire: taken[h.wire] for h in op.headers if h.wire in taken}
        if headers:
            found.append("headers={" + ", ".join(f"{quoted(w)}: {v}" for w, v in headers.items()) + "}")
        carried = set(headers) | CLIENT_HEADERS | UNSENT_HEADERS | (OPTION_HEADERS if options else set())
        if left := [h.wire for h in op.headers if h.wire not in carried]:
            raise Unsupported(f"{op.id}: args in {self.names.file} leave out the header {', '.join(left)}")
        if options:
            required = any(h.wire == "Idempotency-Key" and h.required for h in op.headers)
            found.append("options=require_idempotency(options)" if required else "options=options")
        return found

    def answer(self, op: Operation, entry: dict, body: str | None) -> tuple[str, str]:
        t, wrap = op.result.type, entry.get("wrap")
        if op.result.kind == "none" or not t:
            return "None", "{}"
        if wrap:
            item = annotation(t.item)
            self.module.lists.append((wrap["type"], wrap["field"], item))
            return wrap["type"], f"return {{{{{quoted(wrap['field'])}: decode_list({item}, {{}})}}}}"
        returns = annotation(t)
        read = f"decode_{entry['answer']}" if "answer" in entry else "decode"
        result = f"{read}({returns}, {{}})"
        if entry.get("check"):
            self.module.hooks.add(entry["check"])
            result = f"{entry['check']}({result}{f', {body}' if entry.get('check_sent') else ''})"
        return returns, f"return {result}"


def safe(wire: str) -> str:
    name = snake(wire)
    return name + "_" if keyword.iskeyword(name) else name


def path_literal(path: str) -> str:
    """The path in double quotes; a group's key inside it takes single ones, as Python 3.11 needs."""
    return '"' + path.replace('"', "'") + '"'


def grouped(clients: list[Client], names: Names) -> dict[str, tuple[str, Group]]:
    """Each TypedDict of parameters with the file it belongs to: the union over the calls that take it."""
    found: dict[str, tuple[str, Group]] = {}
    for client in clients:
        for area, op in ((held, op) for held in client.areas for op in held.operations):
            entry = names.operation(op)
            own = [entry["group"]] if "group" in entry else []
            shared = names.clients_by_area[area.name].get("groups") or {}
            uses = own + [group for name, group in shared.items() if name in entry.get("args", [])]
            for use in uses:
                keys = {wire: key for key, wire in (use.get("fields") or {}).items()}
                _, group = found.setdefault(use["type"], (client.file, Group(use["type"], {})))
                if use in own:  # What another group of the call holds stays there.
                    others = {wire for name, group in shared.items() if name in entry["args"]
                              for wire in group["fields"].values()}
                else:
                    others = set()
                named = {part for token in entry.get("args", []) for part in token.rstrip("!?").split("=")}
                for f in (*op.path_params, *op.query):
                    if f.wire in keys or use in own and f.wire not in others and not {safe(f.wire), f.wire} & named:
                        group.fields.setdefault(keys.get(f.wire, f.wire), f)
    return found


def constants(model: Model, names: Names) -> list[tuple[str, str]]:
    """The constants of an enum whose entry gives them a prefix."""
    prefix = names.type(model).get("constants")
    given = names.type(model).get("values") or {}
    return [(f"{prefix}_{given.get(v) or '_'.join(re.findall('[a-z0-9]+', v.lower())).upper()}", v)
            for v in model.values] if prefix else []


def render(areas: list[Area], models: dict[str, Model], names: Names, state: dict) -> dict[str, str]:
    clients = names.clients(areas)
    group_homes = grouped(clients, names)
    groups = {name: group for name, (_, group) in group_homes.items()}
    own, shared = placed_models(clients, models)
    modules = {client.file: Module(client.file, title(client), client) for client in clients}
    modules[SHARED] = Module(SHARED, "Types that several clients share.")
    for file, placed in (own | {SHARED: shared}).items():
        modules[file].models = placed
    home = {model.name: module.name for module in modules.values() for model in module.models}
    for name, (file, group) in group_homes.items():
        if name in models_named(models):
            raise Unsupported(f"group {name} in {names.file} has the name of a type")
        modules[file].groups.append(group)
    for module in modules.values():
        if module.client:
            writer = Writer(module, names, groups, models)
            module.calls = [writer.call(op) for op in module.client.operations]
    env = environment(member=member, attribute=attribute, quoted=quoted, described=described)
    files = {}
    for module in modules.values():
        if module.calls or module.models:
            files[f"{PACKAGE}/{module.name}.py"] = write(env, module, home, names)
    files[f"{PACKAGE}/__init__.py"] = env.get_template("python_init.jinja").render(
        exports=exports([m for m in modules.values() if m.calls or m.models], names))
    return files


def title(client: Client) -> str:
    """What the client is about: the title of its largest area."""
    return max(client.areas, key=lambda area: len(area.operations)).title


def models_named(models: dict[str, Model]) -> set[str]:
    return {model.name for model in models.values()}


def write(env: jinja2.Environment, module: Module, home: dict[str, str], names: Names) -> str:
    models, later = ordered(module.models)
    module.imports = imports(module, home)
    return env.get_template("python.jinja").render(
        module=module, models=models, later=later, plain=lambda m: all(plain_name(f.wire) for f in m.fields),
        dataclass=lambda m: is_dataclass(m, names), hook=lambda m: names.type(m).get("check"),
        takes=lambda m: names.type(m).get("takes"), defaults=lambda m: names.type(m).get("defaults") or {},
        type_hooks=sorted({c for m in models if (c := names.type(m).get("check"))}),
        constants=lambda m: constants(m, names))


def imports(module: Module, home: dict[str, str]) -> list[str]:
    """The shared types to import. The formatter removes the ones this file does not name."""
    if module.name == SHARED:
        return []
    shared = sorted(name for name, file in home.items() if file == SHARED)
    return [f"from .{SHARED} import {', '.join(shared)}"]


def exports(modules: list[Module], names: Names) -> list[tuple[str, list[str]]]:
    """What the package offers: the generated names, and `__all__` of each handwritten module."""
    found = {}
    owner: dict[str, str] = {}
    for module in modules:
        extra = [name for m in module.models for name, _ in constants(m, names)]
        found[module.name] = [*module.public, *extra]
    for path in sorted((ROOT / PACKAGE).glob("*.py")):
        if path.stem not in found and path.stem != "__init__" and (public := handwritten_all(path)):
            found[path.stem] = public
    for file, offered in found.items():
        for name in offered:
            if owner.setdefault(name, file) != file:
                raise Unsupported(f"both {owner[name]}.py and {file}.py of the Python SDK define {name}")
    return [(file, sorted(set(offered))) for file, offered in sorted(found.items()) if offered]


def handwritten_all(path: Path) -> list[str]:
    for node in ast.parse(path.read_text(encoding="utf-8")).body:
        if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == "__all__" for t in node.targets):
            return ast.literal_eval(node.value)
    return []
