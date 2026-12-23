"""What the language modules share."""

from __future__ import annotations

import textwrap
from pathlib import Path

import jinja2

from description import Model, Operation, Type, Unsupported, pascal, reached, words
from names import Area

TEMPLATES = Path(__file__).resolve().parent.parent / "templates"


def snake(name: str) -> str:
    return "_".join(words(name))


def camel(name: str) -> str:
    first, *rest = words(name)
    return first + "".join(w.capitalize() for w in rest)


def comment(text: str, prefix: str, width: int = 110) -> str:
    """Wraps documentation so every line carries the language's comment prefix."""
    return ("\n" + prefix).join(textwrap.wrap(text, width - len(prefix)))


def environment(**filters: object) -> jinja2.Environment:
    """The templates, with the shared filters and the language's own."""
    env = jinja2.Environment(loader=jinja2.FileSystemLoader(TEMPLATES), trim_blocks=True, lstrip_blocks=True,
                             undefined=jinja2.StrictUndefined, keep_trailing_newline=True)
    env.filters.update(snake=snake, camel=camel, pascal=pascal, comment=comment, **filters)
    return env


def models_of(areas: list[Area], models: dict[str, Model]) -> list[Model]:
    """The models the areas' operations reach, those of handwritten calls included."""
    operations = (op for area in areas for op in (*area.operations, *area.handwritten))
    names = reached((t for op in operations for t in op.types()), models)
    return [model for name, model in models.items() if name in names]


def require_plain(language: str, areas: list[Area], models: dict[str, Model]) -> None:
    """Stops at the first operation that needs more than the first templates send and read: text in the path, optional
    text in the query, a flat JSON body, and a JSON object or nothing as the answer. A language drops this call, or
    checks less itself, once its templates do more."""
    for area in areas:
        for op in (*area.operations, *area.handwritten):
            for unsupported in beyond_plain(op, models) if op in area.operations else beyond_plain_types(op, models):
                raise Unsupported(f"{op.id} ({op.method} {op.path}): the {language} templates do not support {unsupported}")


def beyond_plain(op: Operation, models: dict[str, Model]) -> list[str]:
    found = [f"path parameter {p.wire} of type {p.type.kind}" for p in op.path_params if p.type.kind != "string"]
    found += [f"query parameter {q.wire}, which is not optional text" for q in op.query
              if q.type.kind != "string" or q.required]
    found += [f"the header or cookie {p.wire}" for p in (*op.headers, *op.cookies)]
    if op.auth != "bearer":
        found.append(f"a call that signs in with {op.auth}")
    if op.body and (op.body.kind != "json" or not op.body.required):
        found.append(f"a {op.body.kind} body" if op.body.required else "an optional body")
    if op.result.kind not in ("json", "none") or (op.result.type and op.result.type.kind != "ref"):
        found.append(f"a {op.result.type.kind if op.result.type else op.result.kind} answer")
    if op.other_results or op.result_headers:
        found.append("an answer with other content types or headers")
    return found + beyond_plain_types(op, models)


def beyond_plain_types(op: Operation, models: dict[str, Model]) -> list[str]:
    sent = reached(op.sent_types(), models)
    return [unsupported for name in sorted(reached(op.types(), models))
            for unsupported in beyond_plain_model(models[name], name in sent)]


def beyond_plain_model(model: Model, sent: bool) -> list[str]:
    def kinds(t: Type) -> set[str]:
        return {t.kind} | (kinds(t.item) if t.item else set())
    found = [f"{model.name}, of which only one field may be set"] if model.one_of else []
    for f in model.fields:
        if kinds(f.type) & {"any", "bytes", "map"}:
            found.append(f"{model.name}.{f.wire} of type {f.type.kind}")
        elif sent and (f.type.kind == "ref" or (f.type.item and f.type.item.kind != "string")):
            found.append(f"{model.name}.{f.wire} inside a request")
    return found
