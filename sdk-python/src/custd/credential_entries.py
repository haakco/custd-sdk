"""One sign-in credential kept in a credential store whose entries have a size limit.

Windows Credential Manager allows 2560 bytes for one entry, which is 1280 characters for the
stores that write UTF-16. A token signed with a 4096-bit key is larger, so a large credential
is split across numbered part entries.

The account's own entry is the commit point. It holds either the credential itself or a
manifest naming a slot and the checksum of its parts. A save writes the slot the manifest does
not name and only then replaces the manifest, so a crash at any moment leaves the old
credential or the new one, never a mix.

Savers hold the account's lock (credential_lock). Version 3.203.0 has no lock and may be
writing either of its slots at any moment, so a save never writes or removes those; only
clearing the credential does.
"""

from __future__ import annotations

import base64
import contextlib
import hashlib
import json
import sys
from dataclasses import asdict, dataclass
from typing import Any, Protocol

_MAX_ENTRY_LENGTH = 1200
_SLOTS = ("c", "d")
_LEGACY_SLOTS = ("a", "b")
# Covers a load that meets another process replacing the credential.
_LOAD_ATTEMPTS = 3
_GO_KEYRING_BASE64_PREFIX = "go-keyring-base64:"
_GO_KEYRING_HEX_PREFIX = "go-keyring-encoded:"


class _Keyring(Protocol):
    def get_password(self, service: str, account: str) -> str | None: ...

    def set_password(self, service: str, account: str, value: str) -> None: ...

    def delete_password(self, service: str, account: str) -> None: ...


@dataclass(frozen=True)
class _Manifest:
    slot: str
    parts: int
    sha256: str


def windows_credential_target(service: str, account: str) -> str:
    """Return the canonical Windows Credential Manager target name shared by every Custd SDK.

    Matches ``github.com/zalando/go-keyring``, which always uses ``{service}:{account}``.
    """
    return f"{service}:{account}"


class CredentialEntries:
    """The entries of one account in one service of a keyring."""

    def __init__(self, keyring: _Keyring, service: str, account: str) -> None:
        self._keyring = keyring
        self._service = service
        self._account = account

    def load(self) -> str | None:
        """Return the stored credential.

        One whose parts are missing or do not match their checksum counts as not stored: the
        person signs in again, which replaces it.
        """
        for _ in range(_LOAD_ATTEMPTS):
            stored = self._get(self._account)
            if stored is None:
                return None
            manifest = _parse_manifest(stored)
            if manifest is None:
                return stored
            credential = self._join(manifest)
            if credential is not None:
                return credential
        return None

    def save(self, credential: str) -> None:
        """Replace the stored credential."""
        if len(credential.encode()) <= _MAX_ENTRY_LENGTH:
            self._set(self._account, credential)
            self._remove_replaced(_SLOTS)
            return
        current = _parse_manifest(self._get(self._account) or "")
        slot, replaced = _SLOTS
        if current is not None and current.slot == slot:
            slot, replaced = replaced, slot
        manifest = self._write_parts(slot, credential)
        self._set(self._account, json.dumps(asdict(manifest)))
        self._remove_replaced((replaced,))

    def clear(self) -> None:
        """Remove the credential and every part of it."""
        self._remove(self._account)
        for slot in _SLOTS + _LEGACY_SLOTS:
            self._clear_slot(slot)

    def _join(self, manifest: _Manifest) -> str | None:
        parts = [self._get(self._part(manifest.slot, index)) for index in range(manifest.parts)]
        encoded = "".join(part or "" for part in parts)
        if _checksum(encoded) != manifest.sha256:
            return None
        return base64.b64decode(encoded).decode()

    def _write_parts(self, slot: str, credential: str) -> _Manifest:
        encoded = base64.b64encode(credential.encode()).decode()
        starts = range(0, len(encoded), _MAX_ENTRY_LENGTH)
        for index, start in enumerate(starts):
            self._set(self._part(slot, index), encoded[start : start + _MAX_ENTRY_LENGTH])
        return _Manifest(slot=slot, parts=len(starts), sha256=_checksum(encoded))

    def _remove_replaced(self, slots: tuple[str, ...]) -> None:
        # The new credential is already stored, so a failure here must not fail the sign-in; the
        # next save or clear removes what is left.
        for slot in slots:
            with contextlib.suppress(Exception):
                self._clear_slot(slot)

    def _clear_slot(self, slot: str) -> None:
        # The last part goes first, so an interrupted clear never leaves a gap that would hide
        # the remaining parts from the next one.
        count = 0
        while self._get(self._part(slot, count)) is not None:
            count += 1
        for index in reversed(range(count)):
            self._remove(self._part(slot, index))

    def _part(self, slot: str, index: int) -> str:
        return f"{self._account}#{slot}#{index}"

    def _target(self, account: str) -> tuple[str, str]:
        if sys.platform == "win32":
            return (windows_credential_target(self._service, account), account)
        return (self._service, account)

    def _get(self, account: str) -> str | None:
        service, username = self._target(account)
        raw = self._keyring.get_password(service, username)
        if raw is None and sys.platform == "win32":
            raw = self._keyring.get_password(self._service, account)
        return None if raw is None else _unwrap_go_keyring_value(raw)

    def _set(self, account: str, value: str) -> None:
        service, username = self._target(account)
        self._keyring.set_password(service, username, value)

    def _remove(self, account: str) -> None:
        # Deleting a missing entry is an error in most backends.
        service, username = self._target(account)
        if self._keyring.get_password(service, username) is not None:
            self._keyring.delete_password(service, username)
        if sys.platform == "win32" and self._keyring.get_password(self._service, account) is not None:
            self._keyring.delete_password(self._service, account)


def _checksum(encoded: str) -> str:
    return hashlib.sha256(encoded.encode()).hexdigest()


def _unwrap_go_keyring_value(raw: str) -> str:
    """Unwrap values written by github.com/zalando/go-keyring on macOS."""
    if raw.startswith(_GO_KEYRING_BASE64_PREFIX):
        try:
            return base64.b64decode(raw[len(_GO_KEYRING_BASE64_PREFIX) :]).decode()
        except (ValueError, UnicodeDecodeError):
            return raw
    if raw.startswith(_GO_KEYRING_HEX_PREFIX):
        try:
            return bytes.fromhex(raw[len(_GO_KEYRING_HEX_PREFIX) :]).decode()
        except (ValueError, UnicodeDecodeError):
            return raw
    return raw


def _parse_manifest(stored: str) -> _Manifest | None:
    try:
        value: Any = json.loads(stored)
    except ValueError:
        return None
    match value:
        case {"slot": str(slot), "parts": int(parts), "sha256": str(sha256)}:
            return _Manifest(slot=slot, parts=parts, sha256=sha256)
    return None
