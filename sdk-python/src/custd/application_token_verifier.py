"""Offline RS256 verification for Custd application access tokens (pure Python stdlib)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
import threading
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from .transport import assert_secure_or_local_http

__all__ = [
    "APPLICATION_ACCESS_TOKEN_PURPOSE",
    "APPLICATION_AUDIENCE_SLUG_MAX",
    "APPLICATION_GROUP_PREFIX",
    "APPLICATION_KEYS_FETCH_TIMEOUT_SECONDS",
    "APPLICATION_PRINCIPAL_KIND",
    "APPLICATION_TOKEN_MAX_BYTES",
    "ApplicationPrincipal",
    "ApplicationTokenError",
    "ApplicationTokenKeysUnavailableError",
    "ApplicationTokenRefusedError",
    "ApplicationTokenVerifier",
    "ApplicationTokenVerifierConfig",
    "DEFAULT_APPLICATION_KEYS_INTERVAL_SECONDS",
    "DEFAULT_APPLICATION_TOKEN_LEEWAY_SECONDS",
    "JWKSFetcher",
    "MAX_APPLICATION_TOKEN_LEEWAY_SECONDS",
    "MIN_APPLICATION_KEYS_REFETCH_SECONDS",
    "application_audience_group",
]

APPLICATION_ACCESS_TOKEN_PURPOSE = "application_access"
APPLICATION_PRINCIPAL_KIND = "application"
APPLICATION_GROUP_PREFIX = "custd-group-"
APPLICATION_AUDIENCE_SLUG_MAX = 48
APPLICATION_TOKEN_MAX_BYTES = 16 * 1024
DEFAULT_APPLICATION_TOKEN_LEEWAY_SECONDS = 30.0
MAX_APPLICATION_TOKEN_LEEWAY_SECONDS = 120.0
DEFAULT_APPLICATION_KEYS_INTERVAL_SECONDS = 15 * 60.0
MIN_APPLICATION_KEYS_REFETCH_SECONDS = 3.0
APPLICATION_KEYS_FETCH_TIMEOUT_SECONDS = 5.0

_JWKS_MAX_BYTES = 1024 * 1024
_BASE64URL_PATTERN = re.compile(r"^[A-Za-z0-9_-]+$")
# RFC 8017 Section 9.2 DER DigestInfo prefix for SHA-256 (19 bytes).
_SHA256_DIGEST_INFO_PREFIX = bytes.fromhex("3031300d060960864801650304020105000420")

# Fetches a JWKS URL with timeout in seconds, returning (http_status, body_bytes).
JWKSFetcher = Callable[[str, float], tuple[int, bytes]]


class ApplicationTokenError(RuntimeError):
    """Base error for application access token verification failures."""


class ApplicationTokenRefusedError(ApplicationTokenError):
    """Raised when an application access token is malformed, invalid, expired, or mis-scoped."""


class ApplicationTokenKeysUnavailableError(ApplicationTokenError):
    """Raised when the issuer's signing keys cannot be read, so the token cannot be checked."""


@dataclass(frozen=True, slots=True)
class ApplicationTokenVerifierConfig:
    """Identifies the one application a server accepts tokens for.

    ``issuer``, ``audience``, and ``environment_id`` are required.
    """

    issuer: str
    audience: str
    environment_id: str
    jwks_url: str | None = None
    key_refresh_interval: float = DEFAULT_APPLICATION_KEYS_INTERVAL_SECONDS
    leeway: float = DEFAULT_APPLICATION_TOKEN_LEEWAY_SECONDS
    jwks_fetcher: JWKSFetcher | None = None
    now: Callable[[], float] | None = None


@dataclass(frozen=True, slots=True)
class ApplicationPrincipal:
    """The signed-in person a verified application access token acts for.

    ``subject`` is the stable application principal ID: key accounts by ``(issuer, subject)``.
    ``organisation_id`` is the one organisation this token was issued for.
    """

    subject: str
    environment_id: str
    organisation_id: str
    role: str
    roles: list[str]
    permissions: list[str]
    acr: str
    auth_time: datetime | None
    amr: list[str]
    groups: list[str]
    expires_at: datetime

    def has_permission(self, permission: str) -> bool:
        """Report whether the principal holds ``permission``."""
        return bool(permission) and permission in self.permissions

    def has_any_permission(self, *permissions: str) -> bool:
        """Report whether the principal holds at least one permission in ``permissions``."""
        return any(self.has_permission(permission) for permission in permissions)

    def has_all_permissions(self, *permissions: str) -> bool:
        """Report whether the principal holds every permission in ``permissions``."""
        return all(self.has_permission(permission) for permission in permissions)


@dataclass(frozen=True, slots=True)
class _RSAPublicKey:
    n: int
    e: int
    byte_length: int


def application_audience_group(environment_id: str, audience: str) -> str:
    """Derive the Custd audience group for one environment and audience.

    Matches Custd's derivation: ``custd-group-<lower(env)>-<slug>``, where an audience over
    48 characters is truncated to 48 characters (trimming ``-``) and suffixed with ``-`` plus
    the first 8 lowercase hex characters of SHA-256(audience).
    """
    slug = audience
    if len(audience) > APPLICATION_AUDIENCE_SLUG_MAX:
        digest = hashlib.sha256(audience.encode("utf-8")).digest()[:4].hex()
        slug = audience[:APPLICATION_AUDIENCE_SLUG_MAX].strip("-") + "-" + digest
    return f"{APPLICATION_GROUP_PREFIX}{environment_id.lower()}-{slug}"


def _default_jwks_fetcher(url: str, timeout: float) -> tuple[int, bytes]:
    request = urllib.request.Request(url, headers={"Accept": "application/json"}, method="GET")
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return int(response.status), response.read(_JWKS_MAX_BYTES + 1)
    except urllib.error.HTTPError as err:
        with err:
            return int(err.code), err.read(4096)
    except urllib.error.URLError as err:
        raise ApplicationTokenKeysUnavailableError(f"custd: application token signing keys unavailable: {err}") from err
    except OSError as err:
        raise ApplicationTokenKeysUnavailableError(f"custd: application token signing keys unavailable: {err}") from err


def _b64url_decode(segment: str) -> bytes | None:
    """Strict unpadded base64url decode matching Go's ``base64.RawURLEncoding``."""
    if not segment or len(segment) % 4 == 1 or _BASE64URL_PATTERN.fullmatch(segment) is None:
        return None
    padded = segment + ("=" * ((-len(segment)) % 4))
    try:
        raw = base64.urlsafe_b64decode(padded.encode("ascii"))
    except ValueError:
        return None
    if base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii") != segment:
        return None
    return raw


def _parse_rsa_jwk(jwk: object) -> tuple[str, _RSAPublicKey] | None:
    if not isinstance(jwk, dict):
        return None
    kty = jwk.get("kty")
    kid = jwk.get("kid")
    use = jwk.get("use", "")
    n_raw = jwk.get("n")
    e_raw = jwk.get("e")
    if kty != "RSA" or not isinstance(kid, str) or not kid:
        return None
    if not isinstance(use, str) or (use != "" and use != "sig"):
        return None
    if not isinstance(n_raw, str) or not isinstance(e_raw, str):
        return None
    modulus_bytes = _b64url_decode(n_raw)
    exponent_bytes = _b64url_decode(e_raw)
    if (
        modulus_bytes is None
        or exponent_bytes is None
        or len(modulus_bytes) < 256
        or len(exponent_bytes) == 0
        or len(exponent_bytes) > 4
    ):
        return None
    n = int.from_bytes(modulus_bytes, "big")
    e = int.from_bytes(exponent_bytes, "big")
    if n <= 0 or e < 3 or e % 2 == 0:
        return None
    byte_length = (n.bit_length() + 7) // 8
    if byte_length < 256:
        return None
    return kid, _RSAPublicKey(n=n, e=e, byte_length=byte_length)


class _ApplicationSigningKeys:
    """Caches RSA signing keys with TTL refresh and 3-second unknown-kid refetch floor."""

    def __init__(
        self,
        url: str,
        fetcher: JWKSFetcher,
        interval: float,
        now: Callable[[], float],
    ) -> None:
        self._url = url
        self._fetcher = fetcher
        self._interval = interval if interval > 0 else DEFAULT_APPLICATION_KEYS_INTERVAL_SECONDS
        self._now = now
        self._lock = threading.Lock()
        self._keys: dict[str, _RSAPublicKey] | None = None
        self._loaded_at: float = 0.0
        self._attempted_at: float | None = None
        self._fetch_err: ApplicationTokenKeysUnavailableError | None = None

    def key(self, key_id: str) -> _RSAPublicKey:
        with self._lock:
            now = self._now()
            known_key = self._keys.get(key_id) if self._keys is not None else None
            stale = self._keys is None or (now - self._loaded_at) >= self._interval
            can_refetch = (
                self._attempted_at is None or (now - self._attempted_at) >= MIN_APPLICATION_KEYS_REFETCH_SECONDS
            )
            if (stale or known_key is None) and can_refetch:
                self._attempted_at = now
                try:
                    fetched = self._fetch()
                except ApplicationTokenKeysUnavailableError as err:
                    self._fetch_err = err
                else:
                    self._keys = fetched
                    self._loaded_at = now
                    self._fetch_err = None
                known_key = self._keys.get(key_id) if self._keys is not None else None

            if known_key is not None:
                return known_key
            if self._fetch_err is not None:
                raise self._fetch_err
            raise ApplicationTokenRefusedError("custd: application token refused: token signing key is not published")

    def _fetch(self) -> dict[str, _RSAPublicKey]:
        try:
            status, body = self._fetcher(self._url, APPLICATION_KEYS_FETCH_TIMEOUT_SECONDS)
        except ApplicationTokenKeysUnavailableError:
            raise
        except Exception as err:
            raise ApplicationTokenKeysUnavailableError(
                f"custd: application token signing keys unavailable: {err}"
            ) from err
        if status != 200:
            raise ApplicationTokenKeysUnavailableError(
                f"custd: application token signing keys unavailable: JWKS answered HTTP {status}"
            )
        if len(body) > _JWKS_MAX_BYTES:
            raise ApplicationTokenKeysUnavailableError(
                "custd: application token signing keys unavailable: JWKS payload too large"
            )
        try:
            decoded = json.loads(body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as err:
            raise ApplicationTokenKeysUnavailableError(
                f"custd: application token signing keys unavailable: decode JWKS: {err}"
            ) from err
        raw_keys = decoded.get("keys") if isinstance(decoded, dict) else None
        if not isinstance(raw_keys, list):
            raise ApplicationTokenKeysUnavailableError(
                "custd: application token signing keys unavailable: JWKS has no RSA signing keys"
            )
        keys: dict[str, _RSAPublicKey] = {}
        for item in raw_keys:
            parsed = _parse_rsa_jwk(item)
            if parsed is not None:
                kid, rsa_key = parsed
                keys[kid] = rsa_key
        if not keys:
            raise ApplicationTokenKeysUnavailableError(
                "custd: application token signing keys unavailable: JWKS has no RSA signing keys"
            )
        return keys


def _verify_rs256(key: _RSAPublicKey, signing_input: bytes, signature_segment: str) -> None:
    signature = _b64url_decode(signature_segment)
    if signature is None:
        raise ApplicationTokenRefusedError("custd: application token refused: token signature is malformed")
    if len(signature) != key.byte_length:
        raise ApplicationTokenRefusedError("custd: application token refused: token signature is invalid")
    sig_int = int.from_bytes(signature, "big")
    if sig_int >= key.n:
        raise ApplicationTokenRefusedError("custd: application token refused: token signature is invalid")
    em = pow(sig_int, key.e, key.n).to_bytes(key.byte_length, "big")
    digest_info = _SHA256_DIGEST_INFO_PREFIX + hashlib.sha256(signing_input).digest()
    ps_len = key.byte_length - len(digest_info) - 3
    if ps_len < 8:
        raise ApplicationTokenRefusedError("custd: application token refused: token signature is invalid")
    expected_em = b"\x00\x01" + (b"\xff" * ps_len) + b"\x00" + digest_info
    if not hmac.compare_digest(em, expected_em):
        raise ApplicationTokenRefusedError("custd: application token refused: token signature is invalid")


def _split_application_token(token: str) -> tuple[list[str], str]:
    trimmed = token.strip()
    if not trimmed or len(trimmed.encode("utf-8")) > APPLICATION_TOKEN_MAX_BYTES:
        raise ApplicationTokenRefusedError("custd: application token refused: token is empty or too large")
    parts = trimmed.split(".")
    if len(parts) != 3:
        raise ApplicationTokenRefusedError("custd: application token refused: token is not a signed JWT")
    raw_header = _b64url_decode(parts[0])
    if raw_header is None:
        raise ApplicationTokenRefusedError("custd: application token refused: token header is malformed")
    try:
        header = json.loads(raw_header.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise ApplicationTokenRefusedError("custd: application token refused: token header is malformed") from None
    if not isinstance(header, dict):
        raise ApplicationTokenRefusedError("custd: application token refused: token header is malformed")
    alg = header.get("alg")
    kid = header.get("kid")
    if alg != "RS256" or not isinstance(kid, str) or not kid:
        raise ApplicationTokenRefusedError("custd: application token refused: token must be RS256 with a key ID")
    return parts, kid


def _decode_claims(payload_segment: str) -> dict[str, Any]:
    raw_payload = _b64url_decode(payload_segment)
    if raw_payload is None:
        raise ApplicationTokenRefusedError("custd: application token refused: token claims are malformed")
    try:
        claims = json.loads(raw_payload.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise ApplicationTokenRefusedError("custd: application token refused: token claims are malformed") from None
    if not isinstance(claims, dict):
        raise ApplicationTokenRefusedError("custd: application token refused: token claims are malformed")
    return claims


def _optional_int(value: object) -> int | None:
    if value is None:
        return 0
    if isinstance(value, bool) or not isinstance(value, int):
        return None
    return value


def _string_list(value: object) -> list[str]:
    if not isinstance(value, list):
        return []
    return [item for item in value if isinstance(item, str)]


def _parse_audiences(value: object) -> list[str] | None:
    if isinstance(value, str):
        return [value]
    if isinstance(value, list) and all(isinstance(item, str) for item in value):
        return list(value)
    return None


class ApplicationTokenVerifier:
    """Checks Custd application access tokens offline against the issuer's signing keys.

    Thread-safe. Use ``CustdClient.check_application_authority`` when a withdrawal must take
    effect before token expiry.
    """

    def __init__(self, config: ApplicationTokenVerifierConfig) -> None:
        issuer = config.issuer.strip().rstrip("/")
        audience = config.audience.strip()
        environment_id = config.environment_id.strip().lower()
        if not issuer or not audience or not environment_id:
            raise ValueError("custd: application token verifier requires issuer, audience and environment_id")
        jwks_url = (config.jwks_url or "").strip() or f"{issuer}/.well-known/jwks.json"
        assert_secure_or_local_http(issuer, "issuer")
        assert_secure_or_local_http(jwks_url, "jwks_url")
        leeway = config.leeway if config.leeway > 0 else DEFAULT_APPLICATION_TOKEN_LEEWAY_SECONDS
        if leeway > MAX_APPLICATION_TOKEN_LEEWAY_SECONDS:
            raise ValueError(
                f"custd: application token leeway must be at most {int(MAX_APPLICATION_TOKEN_LEEWAY_SECONDS)}s"
            )
        self._issuer = issuer
        self._audience = audience
        self._environment_id = environment_id
        self._required_group = application_audience_group(environment_id, audience)
        self._leeway = leeway
        self._now: Callable[[], float] = config.now or time.time
        self._keys = _ApplicationSigningKeys(
            url=jwks_url,
            fetcher=config.jwks_fetcher or _default_jwks_fetcher,
            interval=config.key_refresh_interval,
            now=lambda: self._now(),
        )

    @property
    def issuer(self) -> str:
        return self._issuer

    @property
    def audience(self) -> str:
        return self._audience

    @property
    def environment_id(self) -> str:
        return self._environment_id

    @property
    def required_group(self) -> str:
        return self._required_group

    def verify(self, token: str) -> ApplicationPrincipal:
        """Verify ``token`` and return its :class:`ApplicationPrincipal`.

        Raises :class:`ApplicationTokenRefusedError` for invalid/unacceptable tokens and
        :class:`ApplicationTokenKeysUnavailableError` when the issuer's JWKS cannot be read.
        Neither error ever includes the token.
        """
        parts, kid = _split_application_token(token)
        key = self._keys.key(kid)
        signing_input = f"{parts[0]}.{parts[1]}".encode("ascii")
        _verify_rs256(key, signing_input, parts[2])
        claims = _decode_claims(parts[1])
        reason = self._refusal(claims)
        if reason:
            raise ApplicationTokenRefusedError(f"custd: application token refused: {reason}")
        return _extract_principal(claims)

    def _refusal(self, claims: dict[str, Any]) -> str:
        now = self._now()
        iss = claims.get("iss")
        if not isinstance(iss, str) or iss.rstrip("/") != self._issuer:
            return "issuer mismatch"
        audiences = _parse_audiences(claims.get("aud"))
        if audiences != [self._audience]:
            return "audience mismatch"
        exp = _optional_int(claims.get("exp"))
        if exp is None or exp == 0 or now > exp + self._leeway:
            return "token expired"
        nbf = _optional_int(claims.get("nbf"))
        if nbf is None or (nbf != 0 and now + self._leeway < nbf):
            return "token not yet valid"
        ext = claims.get("ext")
        if not isinstance(ext, dict):
            return "not an application access token"
        if (
            ext.get("principal_kind") != APPLICATION_PRINCIPAL_KIND
            or ext.get("token_purpose") != APPLICATION_ACCESS_TOKEN_PURPOSE
        ):
            return "not an application access token"
        env_id = ext.get("environment_id")
        if not isinstance(env_id, str) or env_id.lower() != self._environment_id:
            return "environment mismatch"
        groups = _string_list(ext.get("groups"))
        if self._required_group not in groups:
            return "audience group missing"
        subject = claims.get("sub")
        principal_id = ext.get("application_principal_id")
        org_id = ext.get("organisation_id")
        if (
            not isinstance(subject, str)
            or not subject
            or not isinstance(principal_id, str)
            or subject != principal_id
            or not isinstance(org_id, str)
            or not org_id
        ):
            return "principal incomplete"
        return ""


def _extract_principal(claims: dict[str, Any]) -> ApplicationPrincipal:
    ext = claims["ext"]
    amr = _string_list(claims.get("amr")) or _string_list(ext.get("amr"))
    role = ext.get("application_role") if isinstance(ext.get("application_role"), str) else ""
    roles = _string_list(ext.get("application_roles")) or _string_list(claims.get("application_roles"))
    if not roles and role:
        roles = [role]
    permissions = _string_list(ext.get("permissions")) or _string_list(claims.get("permissions"))
    top_acr = claims.get("acr") if isinstance(claims.get("acr"), str) else ""
    ext_acr = ext.get("acr") if isinstance(ext.get("acr"), str) else ""
    acr = top_acr or ext_acr
    top_auth_time = _optional_int(claims.get("auth_time")) or 0
    ext_auth_time = _optional_int(ext.get("auth_time")) or 0
    auth_time_unix = top_auth_time if top_auth_time > 0 else ext_auth_time
    auth_time = datetime.fromtimestamp(auth_time_unix, tz=UTC) if auth_time_unix > 0 else None
    expires_at = datetime.fromtimestamp(int(claims["exp"]), tz=UTC)
    return ApplicationPrincipal(
        subject=str(claims["sub"]),
        environment_id=str(ext["environment_id"]),
        organisation_id=str(ext["organisation_id"]),
        role=role,
        roles=list(roles),
        permissions=list(permissions),
        acr=acr,
        auth_time=auth_time,
        amr=list(amr),
        groups=_string_list(ext.get("groups")),
        expires_at=expires_at,
    )
