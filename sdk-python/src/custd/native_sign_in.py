"""Native sign-in for a hosted app's desktop and CLI clients.

The app declares native sign-in and Custd publishes the registration in its discovery
document's ``nativeSignIn`` block: a second public client (no secret, PKCE, refresh
rotation, device grant) beside the web client. :class:`NativeSignIn` owns the whole
session: stored refresh first, then the browser loopback flow or the device flow,
refresh before expiry, and sign-out by clearing the stored credential. Tokens live in
the operating system's credential store by default (the ``keyring`` package), never in a
plain file and never in memory the caller must remember to persist; with no keychain at
runtime, sign-in refuses before any browser opens instead of keeping a credential
insecurely.
"""

from __future__ import annotations

import base64
import hashlib
import json
import math
import secrets
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable
from contextlib import AbstractContextManager
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Protocol, TypedDict, cast, runtime_checkable

from .credential_entries import CredentialEntries
from .credential_lock import credential_lock, lock_path
from .shared_types import NativeSignInBlock

__all__ = [
    "KeyringNativeTokenStore",
    "MemoryNativeTokenStore",
    "NativeDeviceInstructions",
    "NativeSignIn",
    "NativeStoredTokens",
    "NativeTokenLocker",
    "NativeTokenStore",
    "Opener",
]


_DEFAULT_SCOPES = ("openid", "profile", "offline_access")
_REFRESH_SKEW_SECONDS = 30
_DEVICE_GRANT = "urn:ietf:params:oauth:grant-type:device_code"
# Larger than a real access token signed with a 4096-bit key, so the probe meets the same size
# limits as the credential it stands for.
_PROBE_TOKEN_LENGTH = 4096


class NativeStoredTokens(TypedDict):
    """One native client's tokens, as stored. The refresh token rotates on every exchange."""

    accessToken: str
    expiresAt: float
    refreshToken: str


class NativeTokenStore(Protocol):
    """Where native sign-in keeps its tokens. The default is the OS credential store."""

    def load(self, account: str) -> NativeStoredTokens | None:
        """Read the stored tokens, or None when nobody has signed in on this machine."""
        ...

    def save(self, account: str, tokens: NativeStoredTokens) -> None:
        """Store the tokens."""
        ...

    def clear(self, account: str) -> None:
        """Remove the stored credential, if any."""
        ...


@runtime_checkable
class NativeTokenLocker(Protocol):
    """A token store whose logins other processes can reach.

    :class:`NativeSignIn` locks a store without this method inside the process only.
    """

    def lock_account(self, account: str) -> AbstractContextManager[None]:
        """Hold the account's lock, after waiting a bounded time for it.

        The lock must not outlive a process that dies.
        """
        ...


class MemoryNativeTokenStore:
    """Tokens in process memory. Explicit opt-in only, for tests and embeddings that own storage."""

    def __init__(self) -> None:
        self._entries: dict[str, NativeStoredTokens] = {}
        self._lock = threading.Lock()

    def load(self, account: str) -> NativeStoredTokens | None:
        with self._lock:
            stored = self._entries.get(account)
            return _copy_tokens(stored) if stored is not None else None

    def save(self, account: str, tokens: NativeStoredTokens) -> None:
        with self._lock:
            self._entries[account] = _copy_tokens(tokens)

    def clear(self, account: str) -> None:
        with self._lock:
            self._entries.pop(account, None)


class KeyringNativeTokenStore:
    """Tokens in the operating system's credential store via the ``keyring`` package.

    One entry per native client id; a credential too large for one entry is split across
    several. Importing :mod:`keyring` is lazy: without the package
    (install the SDK's ``native`` extra) every operation raises a clear error instead of
    falling back to insecure storage.
    """

    def __init__(self, service: str = "custd-sdk") -> None:
        self._service = service

    def _keyring(self) -> Any:
        try:
            # keyring is an optional extra; it is absent from typecheck-only environments.
            import keyring  # type: ignore[import-not-found]
        except ImportError as error:
            raise RuntimeError(
                "custd: keyring is not installed; install the SDK's native extra "
                "(pip install 'custd-sdk[native]') or pass an explicit NativeTokenStore"
            ) from error
        return keyring

    def _entries(self, account: str) -> CredentialEntries:
        return CredentialEntries(self._keyring(), self._service, account)

    def load(self, account: str) -> NativeStoredTokens | None:
        """Read the stored tokens.

        A credential that cannot be read counts as signed out: the next sign-in replaces it.
        """
        encoded = self._entries(account).load()
        return None if encoded is None else _decode_tokens(encoded)

    def save(self, account: str, tokens: NativeStoredTokens) -> None:
        self._entries(account).save(_encode_tokens(tokens))

    def clear(self, account: str) -> None:
        self._entries(account).clear()

    def lock_account(self, account: str) -> AbstractContextManager[None]:
        """Hold the lock that every Custd SDK on this machine shares for the account."""
        return credential_lock(f"{self._service}\n{account}", lock_path(self._service, account))


def _encode_tokens(tokens: NativeStoredTokens) -> str:
    """Write the format every SDK shares; expiresAt is in whole Unix seconds."""
    stored: dict[str, str | int] = {"accessToken": tokens["accessToken"]}
    if tokens.get("refreshToken"):
        stored["refreshToken"] = tokens["refreshToken"]
    stored["expiresAt"] = int(tokens["expiresAt"])
    return json.dumps(stored)


def _decode_tokens(encoded: str) -> NativeStoredTokens | None:
    """Read the shared format and what each SDK stored up to v3.203.0.

    JavaScript kept milliseconds, this SDK kept fractions of a second and Rust used its own
    names. Returns None for a credential that cannot be read.
    """
    try:
        stored = json.loads(encoded)
    except ValueError:
        return None
    if not isinstance(stored, dict):
        return None
    access_token = stored.get("accessToken", stored.get("access_token"))
    refresh_token = stored.get("refreshToken", stored.get("refresh_token")) or ""
    expires_at = stored.get("expiresAt", stored.get("expires_at_unix"))
    if expires_at is None and isinstance(stored.get("expiresAtMs"), int | float):
        expires_at = stored["expiresAtMs"] / 1000
    if not isinstance(access_token, str) or not access_token or not isinstance(refresh_token, str):
        return None
    if not isinstance(expires_at, int | float) or not math.isfinite(expires_at):
        return None
    return NativeStoredTokens(
        accessToken=access_token, expiresAt=float(math.floor(expires_at)), refreshToken=refresh_token
    )


def _copy_tokens(tokens: NativeStoredTokens) -> NativeStoredTokens:
    return NativeStoredTokens(
        accessToken=tokens["accessToken"],
        expiresAt=tokens["expiresAt"],
        refreshToken=tokens["refreshToken"],
    )


@dataclass(frozen=True)
class NativeDeviceInstructions:
    """What a device-code sign-in shows the person: where to approve and the code to enter."""

    verification_uri: str
    user_code: str
    expires_in: float


# An opener with the urllib OpenerDirector.open signature (Request, timeout) -> response.
Opener = Callable[..., Any]


class _OAuthHTTPError(RuntimeError):
    """HTTP error from an OAuth endpoint, keeping status and parsed RFC 6749 error code."""

    def __init__(self, status: int, body: str) -> None:
        self.status = status
        self.oauth_error = _oauth_error_field(body)
        text = self.oauth_error or body.strip()
        super().__init__(f"custd: HTTP {status}: {text}")


class _NotSignedInError(RuntimeError):
    def __init__(self) -> None:
        super().__init__("custd: not signed in: call sign_in first")


class _NoRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req: Any, fp: Any, code: Any, msg: Any, headers: Any, newurl: Any) -> None:
        return None


def _default_opener() -> Opener:
    return urllib.request.build_opener(_NoRedirects()).open


@dataclass
class NativeSignIn:
    """A native sign-in session for one hosted app: its native client plus its token store."""

    native: NativeSignInBlock
    store: NativeTokenStore = field(default_factory=KeyringNativeTokenStore)
    opener: Opener = field(default_factory=_default_opener)
    scopes: tuple[str, ...] = _DEFAULT_SCOPES
    timeout: float = 180.0
    _now: Callable[[], float] = field(default=time.time, repr=False)

    @classmethod
    def open(
        cls,
        app_origin: str,
        *,
        store: NativeTokenStore | None = None,
        opener: Opener | None = None,
    ) -> NativeSignIn:
        """Read the app's discovery document and open its native sign-in session."""
        session = cls(
            native=cast(NativeSignInBlock, {}),
            store=store or KeyringNativeTokenStore(),
            opener=opener or _default_opener(),
        )
        origin = app_origin.rstrip("/")
        document = session._get_json(f"{origin}/.well-known/custd.json")
        native = document.get("nativeSignIn")
        if not isinstance(native, dict):
            raise RuntimeError(f"custd: the app at {app_origin} has no native sign-in declared")
        session.native = cast(NativeSignInBlock, native)
        return session

    @property
    def _account(self) -> str:
        return self.native["clientId"]

    @property
    def _probe_account(self) -> str:
        return f"{self._account}-probe"

    def _lock(self) -> AbstractContextManager[None]:
        """The stored login's lock. It must not be held while a person is signing in."""
        if isinstance(self.store, NativeTokenLocker):
            return self.store.lock_account(self._account)
        return credential_lock(self._account)

    def sign_in(self, announce: Callable[[str], None]) -> str:
        """Ensure a usable session exists and return the access token.

        A stored refresh token is exchanged first; only when there is none does the
        browser flow run — ``announce`` receives the authorization URL to open. With no
        browser available, call :meth:`sign_in_device` instead.
        """
        with self._lock():
            self._probe_store()
            stored = self.store.load(self._account)
            if stored is not None and stored.get("refreshToken"):
                try:
                    return self._refresh_or_recover(stored)
                except _NotSignedInError:
                    pass
                except _OAuthHTTPError as error:
                    if not _is_invalid_grant(error):
                        raise
        return self._sign_in_browser(announce)

    def sign_in_device(self, announce: Callable[[NativeDeviceInstructions], None]) -> str:
        """Device-code sign-in (RFC 8628) for machines with no browser."""
        with self._lock():
            self._probe_store()
        metadata = self._get_json(f"{self.native['issuer'].rstrip('/')}/.well-known/openid-configuration")
        endpoint = self.native.get("deviceEndpoint") or metadata.get("device_authorization_endpoint")
        if not endpoint:
            raise RuntimeError("custd: the issuer does not advertise device authorization")
        authorization = self._post_form(
            endpoint,
            {
                "client_id": self._account,
                "audience": self.native["audience"],
                "scope": " ".join(self.scopes),
            },
        )
        announce(
            NativeDeviceInstructions(
                verification_uri=str(authorization["verification_uri"]),
                user_code=str(authorization["user_code"]),
                expires_in=float(authorization["expires_in"]),
            )
        )
        interval = max(1.0, float(authorization.get("interval") or 5))
        deadline = self._now() + float(authorization["expires_in"])
        while True:
            try:
                token = self._post_form(
                    self.native["tokenEndpoint"],
                    {
                        "grant_type": _DEVICE_GRANT,
                        "device_code": str(authorization["device_code"]),
                        "client_id": self._account,
                    },
                )
            except RuntimeError as error:
                code = _oauth_error_code(error)
                if code == "authorization_pending":
                    pass
                elif code == "slow_down":
                    interval += 5
                elif code == "access_denied":
                    raise RuntimeError("custd: device sign-in was declined") from error
                elif code == "expired_token":
                    raise RuntimeError("custd: device sign-in expired; start again with a new code") from error
                else:
                    raise
            else:
                return self._store_sign_in(token)
            if self._now() > deadline:
                raise RuntimeError("custd: device sign-in expired; start again with a new code")
            time.sleep(interval)

    def access_token(self) -> str:
        """The current access token, refreshed first when it is expired or about to be."""
        stored = self.store.load(self._account)
        if stored is None:
            raise _NotSignedInError
        if not self._expiring(stored):
            return stored["accessToken"]
        with self._lock():
            stored = self.store.load(self._account)
            if stored is None:
                raise _NotSignedInError
            if not self._expiring(stored):
                return stored["accessToken"]
            return self._refresh_or_recover(stored)

    def is_signed_in(self) -> bool:
        """Whether a credential is stored. It may still be expired; access_token refreshes it."""
        return self.store.load(self._account) is not None

    def sign_out(self) -> None:
        """Sign out: clear the stored credential."""
        with self._lock():
            self.store.clear(self._account)

    def _expiring(self, stored: NativeStoredTokens) -> bool:
        return self._now() + _REFRESH_SKEW_SECONDS >= float(stored["expiresAt"])

    def _refresh_or_recover(self, stored: NativeStoredTokens) -> str:
        """Exchange the stored login's refresh token, with the lock held.

        The answer is saved only over that same login: a version of this SDK without the lock may
        have signed out or signed in meanwhile.
        """
        attempted_refresh = stored.get("refreshToken", "")
        try:
            token = self._refresh(attempted_refresh)
        except _OAuthHTTPError as error:
            if not _is_invalid_grant(error):
                raise
            latest = self.store.load(self._account)
            recovered = self._recovered_access_token(stored, attempted_refresh, latest)
            if recovered is not None:
                return recovered
            if latest is not None and latest.get("refreshToken", "") == attempted_refresh:
                self.store.clear(self._account)
            raise
        latest = self.store.load(self._account)
        if latest is not None and latest.get("refreshToken", "") == attempted_refresh:
            return self._store_token(token)
        recovered = self._recovered_access_token(stored, attempted_refresh, latest)
        if recovered is None:
            raise _NotSignedInError
        return recovered

    def _recovered_access_token(
        self,
        attempted: NativeStoredTokens,
        attempted_refresh: str,
        reloaded: NativeStoredTokens | None,
    ) -> str | None:
        if reloaded is None or not reloaded.get("accessToken"):
            return None
        reloaded_refresh = reloaded.get("refreshToken", "")
        if reloaded_refresh and reloaded_refresh != attempted_refresh:
            return reloaded["accessToken"]
        if not self._expiring(reloaded) and reloaded["accessToken"] != attempted.get("accessToken", ""):
            return reloaded["accessToken"]
        return None

    def _refresh(self, refresh_token: str) -> dict[str, Any]:
        if not refresh_token:
            raise _NotSignedInError
        token = self._post_form(
            self.native["tokenEndpoint"],
            {"grant_type": "refresh_token", "refresh_token": refresh_token, "client_id": self._account},
        )
        token.setdefault("refresh_token", refresh_token)
        return token

    def _store_sign_in(self, token: dict[str, Any]) -> str:
        """Store the login of a finished browser or device sign-in."""
        with self._lock():
            return self._store_token(token)

    def _store_token(self, token: dict[str, Any]) -> str:
        stored: NativeStoredTokens = {
            "accessToken": str(token["access_token"]),
            "refreshToken": str(token.get("refresh_token", "")),
            "expiresAt": self._now() + float(token["expires_in"]),
        }
        self.store.save(self._account, stored)
        return stored["accessToken"]

    def _probe_store(self) -> None:
        # Use a dedicated probe key so probing never touches or overwrites a live login.
        probe_account = self._probe_account
        self.store.load(probe_account)
        probe: NativeStoredTokens = {
            "accessToken": "probe" + "-" * _PROBE_TOKEN_LENGTH,
            "expiresAt": 0.0,
            "refreshToken": "",
        }
        self.store.save(probe_account, probe)
        self.store.clear(probe_account)

    def _sign_in_browser(self, announce: Callable[[str], None]) -> str:
        outcome: dict[str, str] = {}
        state = secrets.token_urlsafe(32)
        verifier = secrets.token_urlsafe(32)
        digest = hashlib.sha256(verifier.encode("ascii")).digest()
        challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")

        class _Callback(BaseHTTPRequestHandler):
            def do_GET(self) -> None:  # noqa: N802 - http.server names do_GET.
                parsed = urllib.parse.urlsplit(self.path)
                params = urllib.parse.parse_qs(parsed.query)
                if parsed.path == "/callback" and params.get("state", [""])[0] == state:
                    if "error" in params:
                        outcome["error"] = params["error"][0]
                    else:
                        outcome["code"] = params.get("code", [""])[0]
                    self.send_response(200)
                    self.end_headers()
                    self.wfile.write(b"Signed in. You can close this tab.")
                else:
                    self.send_response(404)
                    self.end_headers()

            def log_message(self, *args: Any) -> None:
                pass

        server = ThreadingHTTPServer(("127.0.0.1", 0), _Callback)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            port = server.server_address[1]
            redirect_uri = f"http://localhost:{port}/callback"
            query = urllib.parse.urlencode(
                {
                    "response_type": "code",
                    "client_id": self._account,
                    "redirect_uri": redirect_uri,
                    "scope": " ".join(self.scopes),
                    "state": state,
                    "code_challenge": challenge,
                    "code_challenge_method": "S256",
                    "audience": self.native["audience"],
                }
            )
            announce(f"{self.native['authorizationEndpoint']}?{query}")
            deadline = self._now() + self.timeout
            while "code" not in outcome and "error" not in outcome:
                if self._now() > deadline:
                    raise RuntimeError("custd: browser sign-in timed out waiting for the callback")
                time.sleep(0.05)
            if "error" in outcome:
                raise RuntimeError(f"custd: sign-in was refused ({outcome['error']})")
            token = self._post_form(
                self.native["tokenEndpoint"],
                {
                    "grant_type": "authorization_code",
                    "code": outcome["code"],
                    "code_verifier": verifier,
                    "client_id": self._account,
                    "redirect_uri": redirect_uri,
                },
            )
            return self._store_sign_in(token)
        finally:
            server.shutdown()
            server.server_close()

    def _get_json(self, url: str) -> dict[str, Any]:
        request = urllib.request.Request(url, headers={"Accept": "application/json"})
        body = self._open(request)
        return cast(dict[str, Any], json.loads(body))

    def _post_form(self, endpoint: str, form: dict[str, str]) -> dict[str, Any]:
        data = urllib.parse.urlencode(form).encode("ascii")
        request = urllib.request.Request(
            endpoint,
            data=data,
            headers={"Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json"},
            method="POST",
        )
        return cast(dict[str, Any], json.loads(self._open(request)))

    def _open(self, request: urllib.request.Request) -> bytes:
        try:
            with self.opener(request, timeout=30) as response:
                return cast(bytes, response.read())
        except urllib.error.HTTPError as error:
            try:
                body = error.read().decode("utf-8", "replace")
            finally:
                error.close()
            raise _OAuthHTTPError(error.code, body) from error


def _oauth_error_field(body: str) -> str:
    try:
        parsed = json.loads(body)
    except (TypeError, ValueError):
        return ""
    error = parsed.get("error") if isinstance(parsed, dict) else None
    return error.strip() if isinstance(error, str) else ""


def _oauth_error_code(error: RuntimeError) -> str:
    if isinstance(error, _OAuthHTTPError):
        return error.oauth_error
    message = str(error)
    return message.rsplit(": ", 1)[-1].strip() if ": " in message else message


def _is_invalid_grant(error: BaseException) -> bool:
    return isinstance(error, _OAuthHTTPError) and 400 <= error.status < 500 and error.oauth_error == "invalid_grant"
