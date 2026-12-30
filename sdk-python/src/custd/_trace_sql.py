"""Turns a database query into text without its values."""

from __future__ import annotations

import re

__all__: list[str] = []

# Longer queries are cut to this before they are kept or read, so a large insert costs no memory or time.
MAX_INPUT_BYTES = 8192
_MAX_CHARACTERS = 300
_CUT_MARK = "..."

# Each pattern also takes a part that never ends, because a value must not stay when the text was cut in it.
_PATTERN = rb"""
    (?P<comment> /\* )
    | (?P<space> \s++ | --[^\n]*+ %(line_comment)b )
    | (?P<name> %(name)b )
    | (?<![\w$]) \$ (?P<tag> (?: [a-z_]\w*+ )? ) \$ .*? (?: \$ (?-i:(?P=tag)) \$ | \Z )
    | (?<!\w) e' (?: [^'\\]++ | \\. | '' )*+ (?: ' | \Z | \\\Z )
    | (?: (?<!\w) (?: [nbx] | u& ) )? %(string)b
    | (?<!\w) [0-9a-f]{8} (?: -[0-9a-f]{4} ){3} -[0-9a-f]{12} (?!\w)
    | (?<![\w$]) (?: \$\d++ | (?<!:) :[a-z_]\w*+ | %% (?: \(\w++\) )? s\b )
    | (?<![\w$]) \.?\d (?: [\w.] | (?<=e) [+-] )*+
"""
_FLAGS = re.IGNORECASE | re.DOTALL | re.VERBOSE
_STANDARD = re.compile(
    _PATTERN
    % {
        b"line_comment": b"",
        b"name": rb'"(?: [^"]++ | "" )*+"',
        b"string": rb"""(?: ' (?: [^']++ | '' )*+ (?: ' | \Z ) | " .* )""",
    },
    _FLAGS,
)
_MYSQL = re.compile(
    _PATTERN
    % {
        b"line_comment": rb"| \#[^\n]*+",
        b"name": rb"`[^`]*+`",
        b"string": rb"""(?: ' (?: [^'\\]++ | \\. | '' )*+ (?: ' | \Z | \\\Z )
            | " (?: [^"\\]++ | \\. | "" )*+ (?: " | \Z | \\\Z ) | ` .* )""",
    },
    _FLAGS,
)
# How each SQL system quotes. MySQL's \ escapes, its " starts a string and its # starts a comment.
_QUOTING = {
    "postgresql": _STANDARD,
    "sqlite": _STANDARD,
    "microsoft.sql_server": _STANDARD,
    "mysql": _MYSQL,
    "mariadb": _MYSQL,
}
_COMMENT_MARK = re.compile(rb"/\*|\*/")
_LIST = re.compile(rb"\bin\s*\(\s*\?(?:\s*,\s*\?)*+\s*\)", re.IGNORECASE)


def query_text(system: str, sql: bytes) -> str:
    """The query with ? for each value. Empty for a system whose quoting is not known: a guess could leave a value."""
    pattern = _QUOTING.get(system)
    if pattern is None:
        return ""
    text = _LIST.sub(b"IN (?)", _without_values(pattern, sql[:MAX_INPUT_BYTES])).strip(b" \n\r\t\v\0")
    decoded = text.decode("utf-8", "replace")
    if len(decoded) <= _MAX_CHARACTERS:
        return decoded
    return decoded[: _MAX_CHARACTERS - len(_CUT_MARK)] + _CUT_MARK


def _without_values(pattern: re.Pattern[bytes], sql: bytes) -> bytes:
    parts: list[bytes] = []
    position = 0
    while match := pattern.search(sql, position):
        if match.start() > position:
            parts.append(sql[position : match.start()])
        position = match.end()
        if match.lastgroup == "comment":
            position = _comment_end(sql, position)
        if match.lastgroup == "name":
            parts.append(match[0])
        elif match.lastgroup not in ("comment", "space"):
            parts.append(b"?")
        elif not parts or parts[-1] != b" ":
            parts.append(b" ")
    parts.append(sql[position:])
    return b"".join(parts)


def _comment_end(sql: bytes, position: int) -> int:
    """Where the comment ends that is open at position. Comments nest, as they do in PostgreSQL."""
    depth = 1
    for mark in _COMMENT_MARK.finditer(sql, position):
        depth += 1 if mark[0] == b"/*" else -1
        if depth == 0:
            return mark.end()
    return len(sql)
