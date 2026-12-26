"""What the generated clients share: send one call, and turn its answer into the described type.

``send`` puts one call on a ``Caller``'s transport and turns a refusal into a ``RequestError``. ``decode``
checks that an answer is a JSON object and reads it as the named type: a JSON null list becomes an empty
list, a secret is hidden from ``repr``, and a dataclass type is built and checked.
"""

import dataclasses
import functools
import json
import types
import typing
import urllib.parse
from collections.abc import Mapping, Sequence
from typing import Any, Final, NotRequired, Protocol, TypedDict, TypeVar, Union, cast

from .errors import problem_request_error
from .transport import AdminTransport, TransportResult, assert_secure_or_local_http, default_admin_transport
from .version import IDENTITY

__all__ = ["AdminRequestOptions"]

T = TypeVar("T")

QueryValue = str | int | float | bool | Sequence[str] | None

PUBLIC_TIMEOUT_SECONDS = 10.0
SECRET: Final = "secret"
_MASK = "[REDACTED]"
_SCALARS = {str: "a string", int: "an integer", bool: "a boolean", float: "a number"}


class AdminRequestOptions(TypedDict, total=False):
    """Optional metadata applied to one authenticated request."""

    idempotency_key: str
    # The platform user a machine credential acts for, sent as
    # X-Custd-Owning-User-UUID. The /admin/auth-projects surface requires it for
    # a machine caller; a human administrator's own token subject is the actor
    # and leaves it unset.
    owning_user_uuid: str
    # Optional per-request timeout in seconds; overrides the client default when set.
    timeout: float


class Caller(Protocol):
    """What a client sends its calls through: it adds the address, the credential and the timeout."""

    def exchange(
        self,
        method: str,
        path: str,
        body: dict[str, Any] | bytes | None = None,
        headers: Mapping[str, str] | None = None,
        options: AdminRequestOptions | None = None,
    ) -> TransportResult: ...


class PublicCaller:
    """Sends calls that carry their own authority, such as a link token, and never a bearer token."""

    def __init__(self, api_base_url: str, timeout: float, transport: AdminTransport | None) -> None:
        self._base_url = api_base_url.rstrip("/")
        assert_secure_or_local_http(self._base_url, "api_base_url")
        self._timeout = timeout
        self._transport = transport or default_admin_transport

    def exchange(
        self,
        method: str,
        path: str,
        body: dict[str, Any] | bytes | None = None,
        headers: Mapping[str, str] | None = None,
        options: AdminRequestOptions | None = None,
    ) -> TransportResult:
        sent = {"X-Custd-Sdk": IDENTITY, **(headers or {})}
        if isinstance(body, dict):
            sent["Content-Type"] = "application/json"
        timeout = (options or {}).get("timeout")
        effective_timeout = self._timeout if timeout is None else timeout
        return self._transport(method, self._base_url + path, body, sent, effective_timeout)


def send(
    api: Caller,
    method: str,
    path: str,
    *,
    query: Mapping[str, QueryValue] | None = None,
    body: object = None,
    headers: Mapping[str, str] | None = None,
    options: AdminRequestOptions | None = None,
) -> object:
    """Send one call and return its decoded JSON answer, or None when it has none."""
    for name, value in (headers or {}).items():
        if not value.strip():
            raise ValueError(f"custd: this operation requires a value for {name}")
    payload = None if body is None else cast(dict[str, Any], plain(body))
    result = api.exchange(method, path + query_string(query), payload, headers, options)
    return answer(int(result["status"]), result.get("body"), path)


def answer(status: int, body: object, path: str) -> object:
    """Decode a JSON answer; an error status becomes a RequestError."""
    if status >= 400:
        raise problem_request_error(status, body, path)
    if status == 204 or body in (None, "", b""):
        return None
    if isinstance(body, bytes):
        body = body.decode("utf-8")
    return json.loads(body) if isinstance(body, str) else body


def answer_bytes(result: TransportResult, path: str) -> bytes:
    """The bytes of a downloaded file; an error status becomes a RequestError."""
    status, body = int(result["status"]), result.get("body")
    if status >= 400:
        raise problem_request_error(status, body, path)
    return body.encode("utf-8") if isinstance(body, str) else bytes(body or b"")


def query_string(query: Mapping[str, QueryValue] | None) -> str:
    """Encode the present query values; None and empty strings are omitted and a list is joined by commas."""
    sent = {key: _query_text(value) for key, value in (query or {}).items() if value is not None and value != ""}
    encoded = urllib.parse.urlencode(sent)
    return "?" + encoded if encoded else ""


def _query_text(value: str | int | float | Sequence[str]) -> str:
    if isinstance(value, bool):
        return "true" if value else "false"
    return str(value) if isinstance(value, str | int | float) else ",".join(value)


def segment(value: str | int) -> str:
    """Escape one path value, so it cannot reach another route."""
    value = str(value)
    if value.strip() in ("", ".", ".."):
        raise ValueError("custd: a value in the request path must not be blank, '.' or '..'")
    return urllib.parse.quote(value, safe="")


def require_idempotency(options: AdminRequestOptions | None) -> AdminRequestOptions:
    """Reject a call whose retry identity is missing before anything is sent."""
    key = (options or {}).get("idempotency_key")
    if not isinstance(key, str) or not key.strip():
        raise ValueError("custd: this operation requires an idempotency key")
    return options or {}


def present(body: Mapping[str, object]) -> dict[str, object]:
    """The body without the arguments the caller left out."""
    return {key: value for key, value in body.items() if value is not None}


def plain(value: object) -> object:
    """The JSON form of a body. An optional dataclass field with its default is left out."""
    if dataclasses.is_dataclass(value) and not isinstance(value, type):
        return {
            f.name: plain(getattr(value, f.name))
            for f in dataclasses.fields(value)
            if f.default is dataclasses.MISSING or getattr(value, f.name) != f.default
        }
    if isinstance(value, Mapping):
        return {key: plain(child) for key, child in value.items()}
    if isinstance(value, Sequence) and not isinstance(value, str | bytes):
        return [plain(child) for child in value]
    return value


def decode(dto: type[T], value: object) -> T:
    """Read ``value`` as the named type."""
    if not isinstance(value, dict):
        raise ValueError(f"custd: {getattr(dto, '__name__', dto)} response must be a JSON object")
    return cast(T, _fill(dto, value))


def decode_list(item: type[T], value: object) -> list[T]:
    """Read a bare JSON list of the named type; null is an empty list."""
    if value is not None and not isinstance(value, list):
        raise ValueError(f"custd: {getattr(item, '__name__', item)} response must be a JSON array")
    return [cast(T, _fill(item, child)) for child in value or []]


def decode_known(dto: type[T], value: object) -> T:
    """Read ``value`` as the named type and drop what the type does not name, so nothing private passes on."""
    return known(dto, decode(dto, value))


def decode_strict(dto: type[T], value: object) -> T:
    """Read ``value`` as the named type and refuse it when a field is missing or mistyped."""
    if isinstance(value, dict):
        strict(dto, cast(T, value), getattr(dto, "__name__", ""))
    return decode(dto, value)


class SecretDict(dict[str, Any]):
    """An answer that holds a secret: a plain dict whose ``repr`` hides it."""

    def __init__(self, value: Mapping[str, Any], secrets: frozenset[str]) -> None:
        super().__init__(value)
        self._secrets = secrets

    def __repr__(self) -> str:
        return repr({key: _MASK if key in self._secrets and value else value for key, value in self.items()})


def masked(value: object) -> str:
    """The ``repr`` of a dataclass that holds a secret."""
    fields, secrets = _fields(cast(Any, type(value)))
    shown = {name: getattr(value, name) for name in fields}
    shown = {name: _MASK if name in secrets and held else held for name, held in shown.items()}
    return f"{type(value).__name__}({', '.join(f'{name}={held!r}' for name, held in shown.items())})"


def known(dto: type[T], value: Mapping[str, Any] | T) -> T:
    """``value`` without the fields the type does not name, at any depth."""
    return cast(T, _known(dto, value))


def _known(hint: Any, value: Any) -> Any:
    hint = _bare(hint)
    if typing.is_typeddict(hint) and isinstance(value, Mapping):
        kept = {key: _known(child, value[key]) for key, child in _fields(hint)[0].items() if key in value}
        return SecretDict(kept, value._secrets) if isinstance(value, SecretDict) else kept
    if typing.get_origin(hint) is list and isinstance(value, list):
        return [_known(typing.get_args(hint)[0], child) for child in value]
    return value


def strict(dto: type[T], value: T, name: str) -> T:
    """Refuse a value whose fields do not hold what the type says. An unknown field is allowed."""
    _strict(dto, value, name)
    return value


def _strict(hint: Any, value: Any, place: str) -> None:
    origin = typing.get_origin(hint)
    if value is None and origin is not list and hint is not Any and type(None) not in typing.get_args(hint):
        raise ValueError(f"custd: {place} must not be null")
    hint = _bare(hint)
    if value is None or hint is Any:
        return
    origin = typing.get_origin(hint)
    if typing.is_typeddict(hint) and isinstance(value, dict):
        for key, child in _fields(hint)[0].items():
            if key in value:
                _strict(child, value[key], f"{place} {key}")
            elif key in getattr(hint, "__required_keys__", ()):
                raise ValueError(f"custd: {place} {key} is missing")
    elif origin is list and isinstance(value, list):
        for child in value:
            _strict(typing.get_args(hint)[0], child, place)
    elif origin is dict and isinstance(value, dict):
        for child in value.values():
            _strict(typing.get_args(hint)[1], child, place)
    elif not _is_scalar(value, str if origin is typing.Literal else hint):
        raise ValueError(f"custd: {place} is not what the service describes")


def _bare(hint: Any) -> Any:
    """The type without its `| None`."""
    if typing.get_origin(hint) not in (Union, types.UnionType):
        return hint
    members = [member for member in typing.get_args(hint) if member is not type(None)]
    return members[0] if len(members) == 1 else Any


def _fill(hint: Any, value: Any) -> Any:
    """Walk ``value`` along ``hint`` and return it as that type."""
    origin = typing.get_origin(hint)
    if origin in (Union, types.UnionType):
        members = [member for member in typing.get_args(hint) if member is not type(None)]
        return value if value is None or len(members) != 1 else _fill(members[0], value)
    if origin is list:
        (item,) = typing.get_args(hint)
        return [_fill(item, child) for child in value] if isinstance(value, list) else [] if value is None else value
    if origin is dict:
        item = typing.get_args(hint)[1]
        return {key: _fill(item, child) for key, child in value.items()} if isinstance(value, dict) else value
    if dataclasses.is_dataclass(hint) and isinstance(hint, type):
        return _build(hint, value)
    if isinstance(hint, type) and typing.is_typeddict(hint) and isinstance(value, dict):
        return _fill_dict(hint, value)
    return value


def _fill_dict(dto: type, value: dict[str, Any]) -> dict[str, Any]:
    fields, secrets = _fields(dto)
    for key, hint in fields.items():
        if key in value:
            value[key] = _fill(hint, value[key])
        elif typing.get_origin(hint) is list and key in getattr(dto, "__required_keys__", ()):
            value[key] = []
    return SecretDict(value, secrets) if secrets else value


def _build(dto: type, value: object) -> object:
    """Build a dataclass from its JSON object, refusing a missing or mistyped field."""
    if not isinstance(value, dict):
        raise ValueError(f"custd: {dto.__name__} must be a JSON object")
    fields, _ = _fields(dto)
    found: dict[str, Any] = {}
    for f in dataclasses.fields(cast(Any, dto)):
        hint, sent = fields[f.name], value.get(f.name)
        if sent is None and f.default is not dataclasses.MISSING:
            continue
        if f.name not in value:
            raise ValueError(f"custd: {dto.__name__} field {f.name} is required")
        if hint in _SCALARS and not _is_scalar(sent, hint):
            raise ValueError(f"custd: {dto.__name__} field {f.name} must be {_SCALARS[hint]}")
        found[f.name] = _fill(hint, sent)
    return dto(**found)


def _is_scalar(value: object, hint: Any) -> bool:
    if hint not in _SCALARS:
        return False
    if isinstance(value, bool):
        return hint is bool
    return isinstance(value, int | float) if hint is float else isinstance(value, hint)


@functools.cache
def _fields(dto: type) -> tuple[dict[str, Any], frozenset[str]]:
    """The bare type of each field, and the names of the secret ones."""
    fields: dict[str, Any] = {}
    secrets: set[str] = set()
    for name, hint in typing.get_type_hints(dto, include_extras=True).items():
        while typing.get_origin(hint) in (NotRequired, typing.Required, typing.Annotated):
            if SECRET in getattr(hint, "__metadata__", ()):
                secrets.add(name)
            hint = typing.get_args(hint)[0]
        fields[name] = hint
    return fields, frozenset(secrets)
