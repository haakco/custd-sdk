"""Per-organisation database handle router backed by Hosting's live credentials mount."""

from __future__ import annotations

import hashlib
import json
import os
import re
import threading
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Generic, TypeVar

from .application_token_verifier import ApplicationPrincipal

__all__ = [
    "DEFAULT_HOSTING_DATABASE_CREDENTIALS_DIR",
    "DEFAULT_ORG_DB_IDLE_TTL_SECONDS",
    "DEFAULT_ORG_DB_REFRESH_INTERVAL_SECONDS",
    "ENV_HOSTING_DATABASE_CREDENTIALS_DIR",
    "ORG_DATABASE_SCHEMA_VERSION",
    "OrgDBRouter",
    "OrgDBRouterConfig",
    "OrgDatabaseCredential",
    "OrgDatabaseError",
    "OrgDatabaseInvalidKeyError",
    "OrgDatabaseMeta",
    "OrgDatabaseRouterClosedError",
    "OrgDatabaseUnavailableError",
    "default_org_db_router_config",
    "read_org_database_meta",
    "validate_org_database_key",
]

DEFAULT_HOSTING_DATABASE_CREDENTIALS_DIR = "/run/hosting/databases"
ENV_HOSTING_DATABASE_CREDENTIALS_DIR = "HOSTING_DATABASE_CREDENTIALS_DIR"
DEFAULT_ORG_DB_IDLE_TTL_SECONDS = 300.0
DEFAULT_ORG_DB_REFRESH_INTERVAL_SECONDS = 2.0
ORG_DATABASE_SCHEMA_VERSION = 1

_ORG_DATABASE_KEY_PATTERN = re.compile(r"^[a-z][a-z0-9_]{0,62}\Z")

T = TypeVar("T")


class OrgDatabaseError(RuntimeError):
    """Base error for per-organisation database routing failures."""


class OrgDatabaseUnavailableError(OrgDatabaseError):
    """Raised when an organisation's database credential is missing, malformed, or cannot be opened."""


class OrgDatabaseInvalidKeyError(OrgDatabaseError, ValueError):
    """Raised when a mapped database key violates the Hosting key grammar."""


class OrgDatabaseRouterClosedError(OrgDatabaseError):
    """Raised when a lookup arrives after :meth:`OrgDBRouter.close`."""


@dataclass(frozen=True, slots=True)
class OrgDatabaseCredential:
    """One ``<dir>/<key>.json`` record in the Hosting live mounted credentials directory.

    ``password`` and ``url`` are secrets and are never included in ``str()`` or ``repr()``.
    """

    schema_version: int
    key: str
    database_uuid: str
    engine: str
    host: str
    port: int
    database: str
    user: str
    password: str = field(repr=False)
    url: str = field(repr=False)
    tls_ca_path: str = ""
    credential_version: int = 0
    desired_generation: int = 0

    def __repr__(self) -> str:
        return (
            "OrgDatabaseCredential("
            f"key={self.key!r}, database_uuid={self.database_uuid!r}, engine={self.engine!r}, "
            f"host={self.host!r}, port={self.port!r}, database={self.database!r}, user={self.user!r}, "
            f"credential_version={self.credential_version!r}, desired_generation={self.desired_generation!r})"
        )

    def __str__(self) -> str:
        return repr(self)


@dataclass(frozen=True, slots=True)
class OrgDatabaseMeta:
    """Metadata read from ``<dir>/_meta.json`` in the Hosting database credentials directory."""

    schema_version: int
    desired_generation: int
    credential_revision: int
    keys: list[str]
    digest: str


@dataclass(frozen=True, slots=True)
class OrgDBRouterConfig:
    """Configuration for :class:`OrgDBRouter`."""

    dir: str = ""
    idle_ttl: float = DEFAULT_ORG_DB_IDLE_TTL_SECONDS
    refresh_interval: float = 0.0
    key_for_organisation: Callable[[str], str] | None = None
    now: Callable[[], float] | None = None


def default_org_db_router_config() -> OrgDBRouterConfig:
    """Return production defaults for :class:`OrgDBRouter`."""
    return OrgDBRouterConfig(
        dir=_resolve_org_db_dir(""),
        idle_ttl=DEFAULT_ORG_DB_IDLE_TTL_SECONDS,
        refresh_interval=DEFAULT_ORG_DB_REFRESH_INTERVAL_SECONDS,
    )


def validate_org_database_key(key: str) -> None:
    """Validate that ``key`` matches Hosting's strict grammar (``^[a-z][a-z0-9_]{0,62}$``)."""
    if not isinstance(key, str) or _ORG_DATABASE_KEY_PATTERN.match(key) is None:
        raise OrgDatabaseInvalidKeyError(f"custd: invalid organisation database key: {key!r}")


def read_org_database_meta(directory: str = "") -> OrgDatabaseMeta:
    """Read and validate ``<dir>/_meta.json`` without leaking file contents."""
    resolved = _resolve_org_db_dir(directory)
    path = Path(resolved) / "_meta.json"
    try:
        raw = path.read_bytes()
    except OSError as err:
        raise OrgDatabaseUnavailableError(f"custd: organisation database unavailable: read metadata: {err}") from err
    try:
        decoded = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise OrgDatabaseUnavailableError(
            "custd: organisation database unavailable: invalid metadata payload"
        ) from None
    if not isinstance(decoded, dict):
        raise OrgDatabaseUnavailableError("custd: organisation database unavailable: invalid metadata payload")
    schema_version = decoded.get("schemaVersion")
    if (
        isinstance(schema_version, bool)
        or not isinstance(schema_version, int)
        or schema_version != ORG_DATABASE_SCHEMA_VERSION
    ):
        raise OrgDatabaseUnavailableError(
            f"custd: organisation database unavailable: unsupported metadata schema version {schema_version!r}"
        )
    raw_keys = decoded.get("keys")
    keys = [item for item in raw_keys if isinstance(item, str)] if isinstance(raw_keys, list) else []
    desired_gen = decoded.get("desiredGeneration", 0)
    cred_rev = decoded.get("credentialRevision", 0)
    digest = decoded.get("digest", "")
    return OrgDatabaseMeta(
        schema_version=schema_version,
        desired_generation=desired_gen if isinstance(desired_gen, int) and not isinstance(desired_gen, bool) else 0,
        credential_revision=cred_rev if isinstance(cred_rev, int) and not isinstance(cred_rev, bool) else 0,
        keys=keys,
        digest=digest if isinstance(digest, str) else "",
    )


class _OrgDBSlot(Generic[T]):
    __slots__ = ("lock", "has_handle", "handle", "version", "digest", "last_used", "checked_at")

    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.has_handle: bool = False
        self.handle: T | None = None
        self.version: int = 0
        self.digest: bytes = b""
        self.last_used: float = 0.0
        self.checked_at: float = 0.0


class OrgDBRouter(Generic[T]):
    """Lazily opens, caches, hot-rotates, and evicts per-organisation database handles.

    Backed by Hosting's live mounted database credentials directory. Thread-safe with per-key
    locking so opening one organisation's database never blocks another.
    """

    def __init__(
        self,
        config: OrgDBRouterConfig,
        open_fn: Callable[[OrgDatabaseCredential], T],
        close_fn: Callable[[T], Any] | None = None,
    ) -> None:
        if not callable(open_fn):
            raise ValueError("custd: open function is required")
        if config.idle_ttl < 0:
            raise ValueError("custd: idle TTL must not be negative")
        if config.refresh_interval < 0:
            raise ValueError("custd: refresh interval must not be negative")
        self._dir = _resolve_org_db_dir(config.dir)
        self._idle_ttl = config.idle_ttl if config.idle_ttl > 0 else DEFAULT_ORG_DB_IDLE_TTL_SECONDS
        self._refresh_interval = config.refresh_interval
        self._key_for_organisation: Callable[[str], str] = config.key_for_organisation or _default_key_for_organisation
        self._now: Callable[[], float] = config.now or time.time
        self._open_fn = open_fn
        self._close_fn = close_fn
        self._lock = threading.Lock()
        self._closed = False
        self._slots: dict[str, _OrgDBSlot[T]] = {}

    def __repr__(self) -> str:
        return f"OrgDBRouter(dir={self._dir!r}, closed={self._closed!r})"

    def __enter__(self) -> OrgDBRouter[T]:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()

    def meta(self) -> OrgDatabaseMeta:
        """Read ``<dir>/_meta.json`` from the router's credentials directory."""
        return read_org_database_meta(self._dir)

    def for_principal(self, principal: ApplicationPrincipal | None) -> T:
        """Return the handle for ``principal.organisation_id``, failing closed when missing."""
        if principal is None or not principal.organisation_id.strip():
            raise OrgDatabaseUnavailableError(
                "custd: organisation database unavailable: missing organisation principal"
            )
        return self.for_organisation(principal.organisation_id)

    def for_organisation(self, organisation_id: str) -> T:
        """Resolve ``organisation_id``, verify the mounted credential file, and return a live handle."""
        if self._is_closed():
            raise OrgDatabaseRouterClosedError("custd: organisation database router closed")
        key = self._resolve_key(organisation_id)
        slot = self._slot_for_key(key)
        with slot.lock:
            if self._is_closed():
                raise OrgDatabaseRouterClosedError("custd: organisation database router closed")
            now = self._now()
            if slot.has_handle and self._refresh_interval > 0 and (now - slot.checked_at) < self._refresh_interval:
                slot.last_used = now
                return slot.handle  # type: ignore[return-value]
            return self._refresh_and_get_locked(key, slot, now)

    def evict_idle(self, now: float | None = None) -> int:
        """Close and remove cached handles unused for longer than ``idle_ttl``."""
        current = self._now() if now is None else now
        evicted = 0
        for slot in self._snapshot_slots():
            with slot.lock:
                if slot.has_handle and (current - slot.last_used) > self._idle_ttl:
                    self._evict_slot_locked(slot, ignore_errors=True)
                    evicted += 1
        return evicted

    def close(self) -> None:
        """Close every cached handle and reject subsequent lookups."""
        with self._lock:
            if self._closed:
                return
            self._closed = True
            slots = list(self._slots.values())
            self._slots = {}
        first_error: Exception | None = None
        for slot in slots:
            with slot.lock:
                try:
                    self._evict_slot_locked(slot, ignore_errors=False)
                except Exception as err:
                    if first_error is None:
                        first_error = err
        if first_error is not None:
            raise first_error

    def _refresh_and_get_locked(self, key: str, slot: _OrgDBSlot[T], now: float) -> T:
        try:
            cred, digest = self._read_credential_file(key)
        except Exception:
            self._evict_slot_locked(slot, ignore_errors=True)
            raise

        if slot.has_handle and slot.version == cred.credential_version and slot.digest == digest:
            slot.last_used = now
            slot.checked_at = now
            return slot.handle  # type: ignore[return-value]

        try:
            new_handle = self._open_fn(cred)
        except Exception as err:
            # Never propagate raw exception text that might contain the URL or password.
            raise OrgDatabaseUnavailableError(
                f"custd: organisation database unavailable: open handle for key {key!r}"
            ) from type(err)("open handle failed")

        if self._is_closed():
            self._close_handle(new_handle, ignore_errors=True)
            raise OrgDatabaseRouterClosedError("custd: organisation database router closed")

        old_handle = slot.handle
        had_old = slot.has_handle
        slot.handle = new_handle
        slot.has_handle = True
        slot.version = cred.credential_version
        slot.digest = digest
        slot.last_used = now
        slot.checked_at = now

        if had_old and old_handle is not None:
            self._close_handle(old_handle, ignore_errors=True)
        return new_handle

    def _read_credential_file(self, key: str) -> tuple[OrgDatabaseCredential, bytes]:
        path = Path(self._dir) / f"{key}.json"
        try:
            raw = path.read_bytes()
        except FileNotFoundError:
            raise OrgDatabaseUnavailableError(
                f"custd: organisation database unavailable: credential file missing for key {key!r}"
            ) from None
        except OSError:
            raise OrgDatabaseUnavailableError(
                f"custd: organisation database unavailable: read credential file for key {key!r}"
            ) from None
        try:
            decoded = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise OrgDatabaseUnavailableError(
                f"custd: organisation database unavailable: invalid credential json for key {key!r}"
            ) from None
        if not isinstance(decoded, dict):
            raise OrgDatabaseUnavailableError(
                f"custd: organisation database unavailable: invalid credential json for key {key!r}"
            )
        cred = _parse_and_validate_credential(key, decoded)
        return cred, hashlib.sha256(raw).digest()

    def _resolve_key(self, organisation_id: str) -> str:
        if not isinstance(organisation_id, str) or not organisation_id.strip():
            raise OrgDatabaseInvalidKeyError("custd: invalid organisation database key: empty organisation id")
        key = self._key_for_organisation(organisation_id)
        validate_org_database_key(key)
        return key

    def _slot_for_key(self, key: str) -> _OrgDBSlot[T]:
        with self._lock:
            if self._closed:
                raise OrgDatabaseRouterClosedError("custd: organisation database router closed")
            slot = self._slots.get(key)
            if slot is None:
                slot = _OrgDBSlot()
                self._slots[key] = slot
            return slot

    def _snapshot_slots(self) -> list[_OrgDBSlot[T]]:
        with self._lock:
            if self._closed:
                return []
            return list(self._slots.values())

    def _is_closed(self) -> bool:
        with self._lock:
            return self._closed

    def _evict_slot_locked(self, slot: _OrgDBSlot[T], *, ignore_errors: bool) -> None:
        if not slot.has_handle:
            return
        old = slot.handle
        slot.handle = None
        slot.has_handle = False
        slot.version = 0
        slot.digest = b""
        slot.last_used = 0.0
        slot.checked_at = 0.0
        if old is not None:
            self._close_handle(old, ignore_errors=ignore_errors)

    def _close_handle(self, handle: T, *, ignore_errors: bool) -> None:
        if self._close_fn is None:
            return
        try:
            self._close_fn(handle)
        except Exception:
            if not ignore_errors:
                raise


def _parse_and_validate_credential(expected_key: str, decoded: dict[str, Any]) -> OrgDatabaseCredential:
    schema_version = decoded.get("schemaVersion")
    if (
        isinstance(schema_version, bool)
        or not isinstance(schema_version, int)
        or schema_version != ORG_DATABASE_SCHEMA_VERSION
    ):
        raise OrgDatabaseUnavailableError(
            f"custd: organisation database unavailable: unsupported schema version {schema_version!r} "
            f"for key {expected_key!r}"
        )
    key = decoded.get("key")
    if not isinstance(key, str) or key != expected_key:
        raise OrgDatabaseUnavailableError(
            f"custd: organisation database unavailable: credential key mismatch for key {expected_key!r}"
        )
    url = decoded.get("url")
    if not isinstance(url, str) or not url.strip():
        raise OrgDatabaseUnavailableError(
            f"custd: organisation database unavailable: missing database url for key {expected_key!r}"
        )
    port = decoded.get("port", 0)
    cred_version = decoded.get("credentialVersion", 0)
    desired_gen = decoded.get("desiredGeneration", 0)
    return OrgDatabaseCredential(
        schema_version=schema_version,
        key=key,
        database_uuid=str(decoded.get("databaseUuid") or ""),
        engine=str(decoded.get("engine") or ""),
        host=str(decoded.get("host") or ""),
        port=port if isinstance(port, int) and not isinstance(port, bool) else 0,
        database=str(decoded.get("database") or ""),
        user=str(decoded.get("user") or ""),
        password=str(decoded.get("password") or ""),
        url=url,
        tls_ca_path=str(decoded.get("tlsCaPath") or ""),
        credential_version=cred_version if isinstance(cred_version, int) and not isinstance(cred_version, bool) else 0,
        desired_generation=desired_gen if isinstance(desired_gen, int) and not isinstance(desired_gen, bool) else 0,
    )


def _default_key_for_organisation(organisation_id: str) -> str:
    validate_org_database_key(organisation_id)
    return organisation_id


def _resolve_org_db_dir(directory: str) -> str:
    trimmed = directory.strip()
    if trimmed:
        return trimmed
    env_dir = os.environ.get(ENV_HOSTING_DATABASE_CREDENTIALS_DIR, "").strip()
    if env_dir:
        return env_dir
    return DEFAULT_HOSTING_DATABASE_CREDENTIALS_DIR
