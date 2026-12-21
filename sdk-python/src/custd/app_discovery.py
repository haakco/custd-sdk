"""Hosted-app public discovery and conditional-read types."""

from __future__ import annotations

import json
import urllib.parse
from typing import Any, Generic, NotRequired, TypedDict, TypeVar, cast

from .client import AdminTransport, default_admin_transport, problem_request_error
from .native_sign_in import NativeSignInBlock

APP_READ_MODIFIED = "modified"
APP_READ_NOT_MODIFIED = "not_modified"

APP_DISCOVERY_PATH = "/api/v1/app-hosts/{host}/discovery"
DEFAULT_APP_TIMEOUT_SECONDS = 10.0

T = TypeVar("T")


class AppConditionalRead(TypedDict, Generic[T]):
    """A read that may be answered from the caller's copy: ``data`` is present only when modified."""

    status: str
    etag: NotRequired[str]
    data: NotRequired[T]


class AppDiscoverySignIn(TypedDict):
    issuer: str
    authorizationEndpoint: str
    tokenEndpoint: str
    endSessionEndpoint: str
    clientId: str
    audience: str
    redirectUri: str
    postLogoutRedirectUri: str


class AppDiscoveryDocument(TypedDict):
    """A hosted app's public discovery document, the source of its ``/.well-known/custd.json``."""

    apiBaseUrl: str
    appServerUrl: NotRequired[str]
    """Where the app's own server answers; absent when the app has no server."""
    host: str
    siteUuid: str
    browserKey: str
    environment: str
    capabilities: list[str]
    identityMode: str
    allowedOrigins: list[str]
    signIn: NotRequired[AppDiscoverySignIn]
    nativeSignIn: NotRequired[NativeSignInBlock]
    pageViewSchemaVersion: NotRequired[str]


def read_app_discovery(
    api_base_url: str,
    host: str,
    *,
    timeout: float = DEFAULT_APP_TIMEOUT_SECONDS,
    transport: AdminTransport | None = None,
) -> AppDiscoveryDocument:
    """Read the public discovery document of the hosted app served on ``host``; no credential."""
    path = APP_DISCOVERY_PATH.format(host=urllib.parse.quote(host, safe=""))
    send = transport or default_admin_transport
    result = send("GET", api_base_url.rstrip("/") + path, None, {}, timeout)
    status = int(result["status"])
    if status >= 400:
        raise problem_request_error(status, result.get("body"), "app")
    return cast(AppDiscoveryDocument, _object(result.get("body"), path))


_NULLABLE_LIST_FIELDS = frozenset({"allowedOrigins", "capabilities"})


def _object(body: object, path: str) -> dict[str, Any]:
    if body in (None, "", b""):
        return {}
    decoded = json.loads(body) if isinstance(body, str | bytes) else body
    if not isinstance(decoded, dict):
        raise ValueError(f"custd: {path} response must be a JSON object")
    for key in _NULLABLE_LIST_FIELDS:
        if key in decoded and decoded[key] is None:
            decoded[key] = []
    return decoded
