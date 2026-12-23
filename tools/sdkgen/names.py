"""What one language calls things (names/<language>.yaml), and the operations and models it generates."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field, replace
from types import ModuleType

from description import Body, Field, Model, Operation, Result, Type, Unsupported, named, pascal, reached

SECTIONS = ("clients", "operations", "types", "handwritten")
# Not a name for a constant in at least one language.
RESERVED = ("Self", "Class")


@dataclass
class Area:
    """A group of operations, from areas.yaml."""

    name: str
    service: str
    title: str
    operations: list[Operation] = field(default_factory=list)
    # Operations whose call is written by hand in this language, so without a method name. Their types are generated.
    handwritten: list[Operation] = field(default_factory=list)


@dataclass
class Client:
    """One public client class and the generated operations it holds, or one file of it when it spans several."""

    name: str
    file: str
    title: str
    areas: list[Area]  # Each with only the operations of this client.
    entry: dict  # The entry of the first area that names it and its file, for a language's extra keys.

    @property
    def operations(self) -> list[Operation]:
        """The calls to generate. Empty when all are written by hand; only their types are generated then."""
        return [op for area in self.areas for op in area.operations]


@dataclass
class Contract:
    """What every language shares: the described operations by area, and their models by "service:Schema"."""

    areas: dict[str, Area]
    models: dict[str, Model]
    refused: dict[str, str]  # operationId to why the reader cannot read it.
    refused_in: dict[str, list[str]]  # Area to its refused operations.
    waiting: dict[str, str]  # operationId to what Custd must correct in its description.
    schemas: set[str]  # Every schema by name, read or not.
    complete: bool = False

    @property
    def operation_ids(self) -> set[str]:
        return {op.id for area in self.areas.values() for op in area.operations} | set(self.refused)


class Names:
    """One names file. An entry for an unknown name stops the run, so the file cannot go stale."""

    def __init__(self, language: str, data: dict | None, contract: Contract) -> None:
        self.file = f"names/{language}.yaml"
        data = data or {}
        self.clients_by_area, self.operations, self.types, self.handwritten = \
            (data.get(section) or {} for section in SECTIONS)
        types = {key: value if isinstance(value, dict) else {"name": value} for key, value in self.types.items()}
        self.types = types
        for what, unknown in (
            ("section", set(data) - set(SECTIONS)),
            ("area", set(self.clients_by_area) - set(contract.areas)),
            ("operation", (set(self.operations) | set(self.handwritten)) - contract.operation_ids),
            ("type", set(types) - set(contract.models) - contract.schemas),
        ):
            if unknown:
                raise Unsupported(f"{self.file} names an unknown {what}: {', '.join(sorted(unknown))}")
        for area, entry in self.clients_by_area.items():
            if not isinstance(entry, dict) or not entry.get("client") or not entry.get("file"):
                raise Unsupported(f"{self.file}: area {area} needs a client and a file")
        self.first_files: dict[str, str] = {}  # By client.
        self.homes = self.client_homes(contract)
        for op_id, reason in self.handwritten.items():
            if not isinstance(reason, str) or not reason.strip():
                raise Unsupported(f"{self.file}: handwritten {op_id} needs a reason")
            if op_id in self.operations:
                raise Unsupported(f"{self.file}: {op_id} is both handwritten and named")

    def operation(self, op: Operation) -> dict:
        """The operation's entry, for a language's extra keys."""
        return self.operations.get(op.id) or {}

    def type(self, model: Model) -> dict:
        """The type's entry, for a language's extra keys."""
        return next((self.types[key] for key in model.schemas if key in self.types), {})

    def constants(self, model: Model) -> list[tuple[str, str]]:
        """Each value of an enum with its constant name in PascalCase: `values` in the type's entry, or derived."""
        given = {str(value): name for value, name in (self.type(model).get("values") or {}).items()}
        found = [(value, given.get(value) or pascal(value)) for value in model.values]
        names = [name for _, name in found]
        for value, name in found:
            if not name or name[0].isdigit() or name in RESERVED or names.count(name) > 1:
                raise Unsupported(f"{model.schemas[0]}: enum value {value!r} has no distinct constant name; give it "
                                  f"one under `values` in {self.file}")
        if set(given) - set(model.values):
            raise Unsupported(f"{self.file}: {model.schemas[0]} has no value {sorted(set(given) - set(model.values))}")
        return found

    def clients(self, areas: list[Area]) -> list[Client]:
        """The clients that hold the areas' operations, in the order of areas.yaml. An operation is in the client and
        file of its area, unless its own entry names another. The types of a handwritten call go with its area. A client
        in several files is returned once for each, with only what that file holds."""
        found: dict[tuple[str, str], Client] = {}
        for area in areas:
            own = self.home(area.name)
            held: dict[tuple[str, str], list[Operation]] = {own: []}
            for op in area.operations:
                held.setdefault(self.home(area.name, op), []).append(op)
            for home, operations in held.items():
                name, file = home
                if not file:
                    raise Unsupported(f"{self.file}: client {name} needs a file; no area names it, so give it beside "
                                      f"`client` in the entry of {operations[0].id}")
                title, entry = self.homes[home]
                client = found.setdefault(home, Client(name, file, title, [], entry))
                handwritten = area.handwritten if home == own else []
                client.areas.append(replace(area, operations=operations, handwritten=handwritten))
        return [client for client in found.values()
                if client.operations or any(has_models(op) for area in client.areas for op in area.handwritten)]

    def home(self, area: str, op: Operation | None = None) -> tuple[str, str]:
        """The client and file of an area, or of one of its operations. An operation that names only another client is
        in that client's first file."""
        entry, own = self.clients_by_area[area], self.operation(op) if op else {}
        client = own.get("client") or entry["client"]
        file = entry["file"] if client == entry["client"] else self.first_files.get(client, "")
        return client, own.get("file") or file

    def client_homes(self, contract: Contract) -> dict[tuple[str, str], tuple[str, dict]]:
        """The title and entry of each client's file: of the first area there, or else of the area of its first
        operation."""
        homes: dict[tuple[str, str], tuple[str, dict]] = {}
        for area, entry in self.clients_by_area.items():
            homes.setdefault(self.home(area), (entry.get("title", contract.areas[area].title), entry))
            self.first_files.setdefault(entry["client"], entry["file"])
        held = [(area, op) for area in contract.areas.values() if area.name in self.clients_by_area
                for op in area.operations]
        for _, op in held:
            own = self.operation(op)
            if own.get("client") and own.get("file"):
                self.first_files.setdefault(own["client"], own["file"])
        for area, op in held:
            client, file = self.home(area.name, op)
            entry = self.clients_by_area[area.name] | {"client": client, "file": file}
            homes.setdefault((client, file), (area.title, entry))
        files: dict[str, str] = {}
        for client, file in homes:
            other = files.setdefault(file, client) if file else client
            if other != client:
                raise Unsupported(f"{self.file}: clients {other} and {client} name the same file {file}")
        return homes


def placed_models(clients: list[Client], models: dict[str, Model]) -> tuple[dict[str, list[Model]], list[Model]]:
    """The models only one file needs, by file, and those that several need: write these once, in a shared place."""
    files: dict[str, set[str]] = defaultdict(set)
    for client in clients:
        types = (t for area in client.areas for op in (*area.operations, *area.handwritten) for t in op.types())
        for name in reached(types, models):
            files[name].add(client.file)
    own = {client.file: [m for name, m in models.items() if files[name] == {client.file}] for client in clients}
    return own, [m for name, m in models.items() if len(files[name]) > 1]


def has_models(op: Operation) -> bool:
    return any(named(t) for t in op.types())


def select(contract: Contract, names: Names, module: ModuleType) -> tuple[list[Area], dict[str, Model]]:
    """The areas and models one language generates, under their public names. Copies, so a language can change them."""
    public = public_names(contract, names, module)
    ready = getattr(module, "READY", None)
    if set(ready or ()) - set(names.clients_by_area):
        raise Unsupported(f"READY of {names.file[6:-5]} has areas that {names.file} gives no client: "
                          f"{', '.join(sorted(set(ready) - set(names.clients_by_area)))}")
    if contract.complete:
        require_complete(contract, names, ready)
    areas = [generated_area(contract, area, names, module, public) for name, area in contract.areas.items()
             if name in (names.clients_by_area if ready is None else ready)]
    check_methods(names.clients(areas), names)
    return areas, public_models(contract, areas, names, public)


def public_names(contract: Contract, names: Names, module: ModuleType) -> dict[str, str]:
    """Every model's public name. An owner is named before its inline enums, so a language can build on its name."""
    public: dict[str, str] = {}
    for key, model in sorted(contract.models.items(), key=lambda item: bool(item[1].owner)):
        model = replace(model, owner=public[model.owner]) if model.owner else model
        public[key] = names.types.get(key, {}).get("name") or module.type_name(model, names)
    return public


def generated_area(contract: Contract, area: Area, names: Names, module: ModuleType, public: dict[str, str]) -> Area:
    for op_id in contract.refused_in.get(area.name, []):
        if op_id not in names.handwritten and op_id not in contract.waiting:
            raise Unsupported(f"{op_id} in area {area.name} cannot be read. {contract.refused[op_id]}")
    operations, handwritten = [], []
    for op in area.operations:
        if op.id in names.handwritten:
            handwritten.append(renamed(op, "", public))
        else:
            operations.append(renamed(op, names.operation(op).get("method") or module.method_name(op), public))
    return replace(area, operations=operations, handwritten=handwritten)


def require_complete(contract: Contract, names: Names, ready: tuple[str, ...] | None) -> None:
    """The finished state, which `complete: true` in areas.yaml enforces."""
    if ready is not None:
        raise Unsupported(f"the language module of {names.file} still generates only its READY areas; remove READY")
    off = [name for name, area in contract.areas.items() if name not in names.clients_by_area
           and any(op.id not in names.handwritten or has_models(op) for op in area.operations)]
    if off:
        raise Unsupported(f"{names.file} must name a client for every area; missing: {', '.join(off)}")
    if contract.waiting:
        raise Unsupported(f"areas.yaml still waits for Custd: {', '.join(sorted(contract.waiting))}")


def check_methods(clients: list[Client], names: Names) -> None:
    """A method name is used once in a client, across all its files."""
    taken: dict[tuple[str, str], str] = {}
    for client in clients:
        for op in client.operations:
            other = taken.setdefault((client.name, op.name), op.id)
            if other != op.id:
                raise Unsupported(f"{names.file}: {client.name}.{op.name} would be both {other} and {op.id}; name one "
                                  "under `operations`")


def renamed(op: Operation, name: str, public: dict[str, str]) -> Operation:
    def fields(items: list[Field]) -> list[Field]:
        return [public_field(f, public) for f in items]

    def result(r: Result) -> Result:
        return replace(r, type=public_type(r.type, public) if r.type else None)

    body: Body | None = op.body and replace(op.body, type=public_type(op.body.type, public) if op.body.type else None)
    return replace(op, name=name, body=body, path_params=fields(op.path_params), query=fields(op.query),
                   headers=fields(op.headers), cookies=fields(op.cookies), result=result(op.result),
                   other_results=[result(r) for r in op.other_results], result_headers=fields(op.result_headers))


def public_type(type_: Type, public: dict[str, str]) -> Type:
    return replace(type_, name=public[type_.name] if type_.name else "",
                   item=public_type(type_.item, public) if type_.item else None)


def public_field(f: Field, public: dict[str, str]) -> Field:
    return replace(f, type=public_type(f.type, public))


def shape(model: Model) -> tuple:
    """What must be equal for two schemas to be one public type: everything but the documentation."""
    return (tuple(model.values), tuple(sorted(model.one_of)),
            tuple(sorted((f.wire, repr(f.type), f.required, f.nullable, f.secret) for f in model.fields)))


def public_models(contract: Contract, areas: list[Area], names: Names, public: dict[str, str]) -> dict[str, Model]:
    """Every model the operations reach, handwritten ones included, by its public name and in the order of the schema
    names. Schemas that share a name must share a shape."""
    keys: dict[str, set[str]] = defaultdict(set)
    generated = {op.id for area in areas for op in (*area.operations, *area.handwritten)}
    for direction in ("sent", "received"):
        types = (t for area in contract.areas.values() for op in area.operations if op.id in generated
                 for t in getattr(op, f"{direction}_types")())
        for key in reached(types, contract.models):
            keys[key].add(direction)
    found: dict[str, Model] = {}
    for key in sorted(keys):
        source = contract.models[key]
        model = replace(source, name=public[key], fields=[public_field(f, public) for f in source.fields],
                        schemas=list(source.schemas), areas=list(source.areas),
                        owner=public[source.owner] if source.owner else "")
        same = found.setdefault(model.name, model)
        if same is not model:
            if shape(same) != shape(model):
                raise Unsupported(f"{names.file}: {same.schemas[0]} and {key} would both be {model.name} but differ; "
                                  "name one under `types`")
            same.schemas.append(key)
            same.areas = sorted({*same.areas, *model.areas})
        same.sent |= "sent" in keys[key]
        same.received |= "received" in keys[key]
    return found
