"""What the language modules share."""

from __future__ import annotations

import textwrap
from pathlib import Path

import jinja2

from description import pascal, words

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
