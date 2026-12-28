"""In-memory Custd test double with real RS256 token minting and full app-server routes."""

from __future__ import annotations

import base64
import functools
import hashlib
import json
import math
import re
import secrets
import time
import urllib.parse
import uuid
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any

from ._testing_steps_2_to_6 import FakeSteps2To6Router
from .application_token_verifier import (
    APPLICATION_ACCESS_TOKEN_PURPOSE,
    APPLICATION_PRINCIPAL_KIND,
    ApplicationTokenVerifier,
    ApplicationTokenVerifierConfig,
    application_audience_group,
)
from .client import CustdClient
from .transport import TransportResult

__all__ = [
    "FAKE_CUSTD_API_URL",
    "FAKE_CUSTD_AUDIENCE",
    "FAKE_CUSTD_ENVIRONMENT_ID",
    "FAKE_CUSTD_ISSUER",
    "FakeCustd",
    "FakeCustdUnsupportedRouteError",
    "FakePerson",
    "FakeRecordedRequest",
    "FakeSentNotification",
    "FakeStoredFile",
]

FAKE_CUSTD_API_URL = "https://api.custd.test"
FAKE_CUSTD_ISSUER = "https://login.custd.test"
FAKE_CUSTD_ENVIRONMENT_ID = "0190f1a2-0000-7000-8000-0000000000e1"
FAKE_CUSTD_AUDIENCE = "fake-app-api"

_SHA256_DIGEST_INFO_PREFIX = bytes.fromhex("3031300d060960864801650304020105000420")
_SMALL_PRIMES: tuple[int, ...] = tuple(
    n for n in range(3, 1000, 2) if all(n % d != 0 for d in range(3, int(n**0.5) + 1, 2))
)


class FakeCustdUnsupportedRouteError(NotImplementedError):
    """Raised when a test hits an HTTP method/path that :class:`FakeCustd` does not implement."""

    def __init__(self, method: str, path: str) -> None:
        self.method = method
        self.path = path
        super().__init__(f"custd fake: unsupported route {method} {path}")


@dataclass(frozen=True, slots=True)
class _RSATestKeyPair:
    kid: str
    n: int
    e: int
    p: int
    q: int
    dp: int
    dq: int
    qinv: int
    byte_length: int

    def jwk(self) -> dict[str, str]:
        return {
            "kty": "RSA",
            "kid": self.kid,
            "use": "sig",
            "alg": "RS256",
            "n": _b64url_encode(_int_to_bytes(self.n)),
            "e": _b64url_encode(_int_to_bytes(self.e)),
        }

    def sign_rs256(self, signing_input: bytes) -> bytes:
        digest_info = _SHA256_DIGEST_INFO_PREFIX + hashlib.sha256(signing_input).digest()
        ps_len = self.byte_length - len(digest_info) - 3
        em = b"\x00\x01" + (b"\xff" * ps_len) + b"\x00" + digest_info
        m = int.from_bytes(em, "big")
        # Chinese Remainder Theorem signing is ~4x faster than pow(m, d, n).
        m1 = pow(m % self.p, self.dp, self.p)
        m2 = pow(m % self.q, self.dq, self.q)
        h = (self.qinv * (m1 - m2)) % self.p
        s = m2 + h * self.q
        return s.to_bytes(self.byte_length, "big")


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _int_to_bytes(value: int) -> bytes:
    length = max(1, (value.bit_length() + 7) // 8)
    return value.to_bytes(length, "big")


def _is_probable_prime(n: int, rounds: int = 12) -> bool:
    if n < 2 or n % 2 == 0:
        return n == 2
    for prime in _SMALL_PRIMES:
        if n == prime:
            return True
        if n % prime == 0:
            return False
    d = n - 1
    r = 0
    while d % 2 == 0:
        d //= 2
        r += 1
    for _ in range(rounds):
        a = secrets.randbelow(n - 3) + 2
        x = pow(a, d, n)
        if x == 1 or x == n - 1:
            continue
        for _ in range(r - 1):
            x = pow(x, 2, n)
            if x == n - 1:
                break
        else:
            return False
    return True


def _generate_prime(bits: int) -> int:
    while True:
        candidate = secrets.randbits(bits) | (1 << (bits - 1)) | 1
        if _is_probable_prime(candidate):
            return candidate


def _generate_rsa_test_keypair(kid: str, bits: int = 2048) -> _RSATestKeyPair:
    e = 65537
    half = bits // 2
    while True:
        p = _generate_prime(half)
        q = _generate_prime(half)
        if p == q:
            continue
        phi = (p - 1) * (q - 1)
        if math.gcd(e, phi) != 1:
            continue
        n = p * q
        if (n.bit_length() + 7) // 8 >= 256:
            break
    dp = pow(e, -1, p - 1)
    dq = pow(e, -1, q - 1)
    qinv = pow(q, -1, p)
    return _RSATestKeyPair(
        kid=kid,
        n=n,
        e=e,
        p=p,
        q=q,
        dp=dp,
        dq=dq,
        qinv=qinv,
        byte_length=(n.bit_length() + 7) // 8,
    )


@functools.lru_cache(maxsize=1)
def _default_test_keypair() -> _RSATestKeyPair:
    return _generate_rsa_test_keypair("fake-key-1")


@dataclass
class FakePerson:
    """A signed-in person registered in :class:`FakeCustd`."""

    subject: str
    organisation_id: str
    role: str = "member"
    roles: list[str] = field(default_factory=list)
    permissions: list[str] = field(default_factory=list)
    email: str = ""
    authorized: bool = True
    revocation_reason: str = "ok"


@dataclass(frozen=True, slots=True)
class FakeRecordedRequest:
    """One HTTP request handled by :class:`FakeCustd`."""

    method: str
    url: str
    path: str
    headers: dict[str, str]
    body: Any


@dataclass
class FakeStoredFile:
    """One private file stored in :class:`FakeCustd`."""

    record: dict[str, Any]
    data: bytes
    idempotency_key: str | None = None


@dataclass(frozen=True, slots=True)
class FakeSentNotification:
    """One app notification recorded by :class:`FakeCustd`."""

    slug: str
    source_key: str
    channel: str
    template_key: str
    payload: dict[str, Any]
    result: dict[str, Any]


def _iso_utc(dt: datetime) -> str:
    return dt.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


class FakeCustd:
    """In-memory Custd backend + RS256 signer for deterministic application tests.

    Covers signed-in people & roles, private files & grants, app notifications, live realtime
    updates, and audit/usage recording. Any unhandled route raises
    :class:`FakeCustdUnsupportedRouteError` naming the unsupported method and path.
    """

    def __init__(
        self,
        *,
        api_url: str = FAKE_CUSTD_API_URL,
        issuer: str = FAKE_CUSTD_ISSUER,
        environment_id: str = FAKE_CUSTD_ENVIRONMENT_ID,
        audience: str = FAKE_CUSTD_AUDIENCE,
        api_audience: str = "custd",
        client_id: str = "fake-app-server",
        client_secret: str = "fake-app-secret",
        project_id: str = "0190f1a2-0000-7000-8000-0000000000aa",
        company_id: str = "0190f1a2-0000-7000-8000-0000000000cc",
        now: Callable[[], float] | None = None,
    ) -> None:
        """Create a fake. ``now`` returns the Unix seconds the fake writes times from; the system clock by default."""
        self._now: Callable[[], float] = now or time.time
        self.api_url = api_url.rstrip("/")
        self.issuer = issuer.rstrip("/")
        self.environment_id = environment_id
        self.audience = audience
        self.api_audience = api_audience
        self.client_id = client_id
        self.client_secret = client_secret
        self.project_id = project_id
        self.company_id = company_id

        initial_key = _default_test_keypair()
        self._active_kid = initial_key.kid
        self._keys: dict[str, _RSATestKeyPair] = {initial_key.kid: initial_key}
        self._tokens: dict[str, str] = {}

        self.people: dict[str, FakePerson] = {}
        self.roles: list[dict[str, Any]] = []
        self.files: dict[tuple[str, str], FakeStoredFile] = {}
        self._download_grants: dict[str, tuple[tuple[str, str], str]] = {}
        self._file_quotas: dict[str, int] = {}
        self.sent_notifications: list[FakeSentNotification] = []
        self._notification_deliveries: dict[tuple[str, str], dict[str, Any]] = {}
        self._notification_templates: dict[tuple[str, str], dict[str, Any]] = {}
        self.live_updates: list[dict[str, Any]] = []
        self.realtime_grants: list[dict[str, Any]] = []
        self.audit_events: list[dict[str, Any]] = []
        self.usage_facts: list[dict[str, Any]] = []
        self.requests: list[FakeRecordedRequest] = []
        self.jwks_fetches: int = 0
        self._seq = 0
        self._steps_2_to_6 = FakeSteps2To6Router(self.audit_events, self._utc_now)

    def add_org_member(self, organisation_id: str, member: dict[str, Any]) -> None:
        """Seed an organisation member for Steps 2–6 team tests."""
        self._steps_2_to_6.add_org_member(organisation_id, member)

    def _utc_now(self) -> datetime:
        return datetime.fromtimestamp(self._now(), UTC)

    def set_job_status(self, job_id: str, status: str) -> None:
        """Put a durable job in a status only Custd's runner sets, so a test can retry a ``needs_attention`` one."""
        self._steps_2_to_6.set_job_status(job_id, status)

    def environment(self) -> dict[str, str]:
        """Return ``CUSTD_*`` environment variables pointing at this fake."""
        return {
            "CUSTD_API_URL": self.api_url,
            "CUSTD_TOKEN_URL": f"{self.api_url}/oauth/token",
            "CUSTD_API_AUDIENCE": self.api_audience,
            "CUSTD_APP_CLIENT_ID": self.client_id,
            "CUSTD_APP_CLIENT_SECRET": self.client_secret,
            "CUSTD_ENVIRONMENT_ID": self.environment_id,
            "CUSTD_ISSUER": self.issuer,
            "CUSTD_APPLICATION_AUDIENCE": self.audience,
        }

    def client(self) -> CustdClient:
        """Build a :class:`CustdClient` wired directly to this in-memory fake."""
        return CustdClient.from_environment(
            self.environment(),
            transport=self.ingest_transport,
            admin_transport=self.admin_transport,
            token_transport=self.token_transport,
            jwks_fetcher=self.jwks_fetcher,
        )

    def verifier(self, *, now: Any = None) -> ApplicationTokenVerifier:
        """Build an :class:`ApplicationTokenVerifier` wired to this fake's JWKS."""
        return ApplicationTokenVerifier(
            ApplicationTokenVerifierConfig(
                issuer=self.issuer,
                audience=self.audience,
                environment_id=self.environment_id,
                jwks_fetcher=self.jwks_fetcher,
                now=now,
            )
        )

    def add_person(
        self,
        subject: str,
        *,
        organisation_id: str,
        role: str = "member",
        roles: Sequence[str] | None = None,
        permissions: Sequence[str] | None = None,
        email: str = "",
        authorized: bool = True,
    ) -> FakePerson:
        """Register or update a signed-in person in the fake directory."""
        person = FakePerson(
            subject=subject,
            organisation_id=organisation_id,
            role=role,
            roles=list(roles) if roles is not None else ([role] if role else []),
            permissions=list(permissions) if permissions is not None else [],
            email=email or f"{subject}@example.test",
            authorized=authorized,
            revocation_reason="ok" if authorized else "principal_suspended",
        )
        self.people[subject] = person
        return person

    def revoke_person(self, subject: str, *, reason: str = "principal_suspended") -> None:
        """Mark ``subject`` unauthorized so online authority checks deny their tokens."""
        person = self.people.get(subject)
        if person is None:
            self.people[subject] = FakePerson(
                subject=subject,
                organisation_id="",
                authorized=False,
                revocation_reason=reason,
            )
            return
        person.authorized = False
        person.revocation_reason = reason

    def rotate_signing_key(self, kid: str | None = None) -> str:
        """Generate and publish a new RS256 signing key, replacing previous keys in JWKS."""
        new_kid = kid or f"fake-key-{len(self._keys) + 1}-{self._next_seq()}"
        keypair = _generate_rsa_test_keypair(new_kid)
        self._keys = {new_kid: keypair}
        self._active_kid = new_kid
        return new_kid

    def mint_token(
        self,
        *,
        subject: str = "0190f1a2-0000-7000-8000-000000000001",
        organisation_id: str = "0190f1a2-0000-7000-8000-0000000000bb",
        role: str = "member",
        roles: Sequence[str] | None = None,
        permissions: Sequence[str] | None = None,
        environment_id: str | None = None,
        audience: str | list[str] | None = None,
        issuer: str | None = None,
        acr: str = "",
        amr: Sequence[str] | None = None,
        auth_time: int | None = None,
        groups: Sequence[str] | None = None,
        expires_in: int = 270,
        not_before: int | None = None,
        now: float | None = None,
        kid: str | None = None,
        extra_ext: dict[str, Any] | None = None,
        extra_claims: dict[str, Any] | None = None,
    ) -> str:
        """Sign a real RS256 application access token verifiable by :class:`ApplicationTokenVerifier`."""
        ts = int(self._now() if now is None else now)
        resolved_env = self.environment_id if environment_id is None else environment_id
        resolved_issuer = self.issuer if issuer is None else issuer
        resolved_aud: str | list[str] = [self.audience] if audience is None else audience
        primary_aud = resolved_aud if isinstance(resolved_aud, str) else (resolved_aud[0] if resolved_aud else "")
        resolved_groups = (
            list(groups)
            if groups is not None
            else ([application_audience_group(resolved_env, primary_aud)] if primary_aud else [])
        )
        person = self.people.get(subject)
        resolved_roles = (
            list(roles)
            if roles is not None
            else (list(person.roles) if person is not None else ([role] if role else []))
        )
        resolved_permissions = (
            list(permissions) if permissions is not None else (list(person.permissions) if person is not None else [])
        )
        if person is None:
            self.add_person(
                subject,
                organisation_id=organisation_id,
                role=role,
                roles=resolved_roles,
                permissions=resolved_permissions,
            )

        ext: dict[str, Any] = {
            "project_id": self.project_id,
            "environment_id": resolved_env,
            "organisation_id": organisation_id,
            "principal_kind": APPLICATION_PRINCIPAL_KIND,
            "application_principal_id": subject,
            "application_role": role,
            "application_roles": resolved_roles,
            "permissions": resolved_permissions,
            "groups": resolved_groups,
            "token_purpose": APPLICATION_ACCESS_TOKEN_PURPOSE,
        }
        if extra_ext:
            ext.update(extra_ext)

        claims: dict[str, Any] = {
            "iss": resolved_issuer,
            "sub": subject,
            "aud": resolved_aud,
            "iat": ts,
            "nbf": ts if not_before is None else not_before,
            "exp": ts + expires_in,
            "ext": ext,
        }
        if acr:
            claims["acr"] = acr
        if amr is not None:
            claims["amr"] = list(amr)
        if auth_time is not None:
            claims["auth_time"] = auth_time
        if extra_claims:
            claims.update(extra_claims)

        keypair = self._keys[self._active_kid]
        header = {"alg": "RS256", "kid": kid or keypair.kid, "typ": "JWT"}
        signing_input = (
            _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
            + "."
            + _b64url_encode(json.dumps(claims, separators=(",", ":")).encode("utf-8"))
        )
        signature = keypair.sign_rs256(signing_input.encode("ascii"))
        token = f"{signing_input}.{_b64url_encode(signature)}"
        self._tokens[token] = subject
        return token

    def jwks_payload(self) -> dict[str, Any]:
        return {"keys": [key.jwk() for key in self._keys.values()]}

    def jwks_fetcher(self, url: str, _timeout: float) -> tuple[int, bytes]:
        self.jwks_fetches += 1
        self.requests.append(
            FakeRecordedRequest(
                method="GET",
                url=url,
                path=urllib.parse.urlsplit(url).path,
                headers={"accept": "application/json"},
                body=None,
            )
        )
        return 200, json.dumps(self.jwks_payload()).encode("utf-8")

    def token_transport(self, token_url: str, form: dict[str, Any], _timeout: float) -> dict[str, Any]:
        self.requests.append(
            FakeRecordedRequest(
                method="POST",
                url=token_url,
                path=urllib.parse.urlsplit(token_url).path,
                headers={"content-type": "application/x-www-form-urlencoded"},
                body=dict(form),
            )
        )
        return {
            "access_token": f"fake-machine-token-{self._next_seq()}",
            "token_type": "Bearer",
            "expires_in": 3600,
        }

    def ingest_transport(
        self,
        url: str,
        payload: dict[str, Any] | bytes,
        headers: dict[str, str],
        _timeout: float,
    ) -> TransportResult:
        return self.admin_transport("POST", url, payload, headers, _timeout)

    def admin_transport(
        self,
        method: str,
        url: str,
        payload: dict[str, Any] | bytes | None,
        headers: dict[str, str],
        _timeout: float,
    ) -> TransportResult:
        parsed = urllib.parse.urlsplit(url)
        path = parsed.path
        query = urllib.parse.parse_qs(parsed.query)
        lower_headers = {k.lower(): v for k, v in headers.items()}
        self.requests.append(
            FakeRecordedRequest(
                method=method.upper(),
                url=url,
                path=path,
                headers=lower_headers,
                body=payload,
            )
        )
        upper = method.upper()
        if _refuses_application_user(path, lower_headers.get("authorization", "")):
            return _problem_response(401, "unauthorized", "caller token is invalid or withdrawn")
        if upper == "GET" and path == "/.well-known/jwks.json":
            self.jwks_fetches += 1
            return _json_response(200, self.jwks_payload())
        if upper == "POST" and path == "/oauth/authority-check":
            return self._handle_authority_check(payload)

        for handler in (
            self._handle_files,
            self._handle_notifications,
            self._handle_realtime,
            self._handle_app_writes_and_authority,
            self._handle_roles_and_principals,
            self._steps_2_to_6.handle,
        ):
            response = handler(upper, path, query, payload, lower_headers)
            if response is not None:
                return response

        raise FakeCustdUnsupportedRouteError(upper, path)

    def _handle_authority_check(self, payload: dict[str, Any] | bytes | None) -> TransportResult:
        token = payload.get("accessToken", "") if isinstance(payload, dict) else ""
        subject = self._tokens.get(str(token))
        if subject is None:
            return _json_response(200, {"authorized": False, "reason": "token_unknown"})
        person = self.people.get(subject)
        if person is None or not person.authorized:
            reason = person.revocation_reason if person is not None else "principal_not_found"
            return _json_response(200, {"authorized": False, "reason": reason})
        return _json_response(200, {"authorized": True, "reason": "ok"})

    def _handle_files(
        self,
        method: str,
        path: str,
        query: dict[str, list[str]],
        payload: dict[str, Any] | bytes | None,
        headers: dict[str, str],
    ) -> TransportResult | None:
        if match := re.fullmatch(r"/api/v1/files/downloads/([^/]+)", path):
            if method == "GET":
                grant_token = urllib.parse.unquote(match.group(1))
                target, disposition = self._download_grants.get(grant_token, (None, ""))
                if target is None or target not in self.files:
                    return _problem_response(404, "not_found", "download grant not found")
                stored = self.files[target]
                return {
                    "status": 200,
                    "body": stored.data,
                    "headers": {
                        "content-type": stored.record["declaredContentType"],
                        "content-disposition": _content_disposition(disposition, stored.record["originalFilename"]),
                    },
                }

        if match := re.fullmatch(r"/api/v1/files/organisations/([^/]+)/files", path):
            org_id = urllib.parse.unquote(match.group(1))
            if method == "POST":
                data = payload if isinstance(payload, bytes) else b""
                idem_key = headers.get("idempotency-key")
                if idem_key:
                    for stored in self.files.values():
                        if stored.record["organisationId"] == org_id and stored.idempotency_key == idem_key:
                            return _json_response(200, stored.record)
                file_id = str(uuid.uuid4())
                now_iso = _iso_utc(self._utc_now())
                filename = _first_query(query, "filename") or f"file-{self._next_seq()}.bin"
                content_type = _first_query(query, "declaredContentType") or "application/octet-stream"
                profile = _first_query(query, "profile") or "default"
                record = {
                    "fileId": file_id,
                    "companyId": self.company_id,
                    "projectId": self.project_id,
                    "environmentId": self.environment_id,
                    "organisationId": org_id,
                    "profile": profile,
                    "originalFilename": filename,
                    "declaredContentType": content_type,
                    "detectedContentType": content_type,
                    "byteSize": len(data),
                    "sha256Hex": hashlib.sha256(data).hexdigest(),
                    "currentVersionId": str(uuid.uuid4()),
                    "createdBySubject": self.client_id,
                    "createdAt": now_iso,
                    "updatedAt": now_iso,
                }
                self.files[(org_id, file_id)] = FakeStoredFile(record=record, data=data, idempotency_key=idem_key)
                return _json_response(201, record)
            if method == "GET":
                profile_filter = _first_query(query, "profile")
                matching = [
                    stored.record
                    for (stored_org, _), stored in self.files.items()
                    if stored_org == org_id and (not profile_filter or stored.record["profile"] == profile_filter)
                ]
                return _json_response(200, {"files": matching, "total": len(matching)})

        if match := re.fullmatch(r"/api/v1/files/organisations/([^/]+)/files/lookup-idempotency", path):
            org_id = urllib.parse.unquote(match.group(1))
            if method == "POST":
                keys = payload.get("idempotencyKeys", []) if isinstance(payload, dict) else []
                key_set = {str(k) for k in keys}
                matches = [
                    {"idempotencyKey": stored.idempotency_key, "file": stored.record}
                    for (stored_org, _), stored in self.files.items()
                    if stored_org == org_id and stored.idempotency_key in key_set
                ]
                return _json_response(200, {"matches": matches})

        if match := re.fullmatch(r"/api/v1/files/organisations/([^/]+)/files/([^/]+)/content", path):
            org_id = urllib.parse.unquote(match.group(1))
            file_id = urllib.parse.unquote(match.group(2))
            if method == "PUT":
                existing_file = self.files.get((org_id, file_id))
                if existing_file is None:
                    return _problem_response(404, "not_found", "file not found")
                data = payload if isinstance(payload, bytes) else b""
                existing_file.data = data
                existing_file.record["byteSize"] = len(data)
                existing_file.record["sha256Hex"] = hashlib.sha256(data).hexdigest()
                existing_file.record["currentVersionId"] = str(uuid.uuid4())
                existing_file.record["updatedAt"] = _iso_utc(self._utc_now())
                return _json_response(200, existing_file.record)

        if match := re.fullmatch(r"/api/v1/files/organisations/([^/]+)/files/([^/]+)/grants", path):
            org_id = urllib.parse.unquote(match.group(1))
            file_id = urllib.parse.unquote(match.group(2))
            if method == "POST":
                if (org_id, file_id) not in self.files:
                    return _problem_response(404, "not_found", "file not found")
                grant_token = f"fake-grant-{self._next_seq()}-{secrets.token_hex(8)}"
                disposition = (
                    str(payload.get("disposition", "attachment")) if isinstance(payload, dict) else "attachment"
                )
                self._download_grants[grant_token] = ((org_id, file_id), disposition)
                expires_at = _iso_utc(self._utc_now() + timedelta(minutes=5))
                return _json_response(
                    201,
                    {
                        "grantToken": grant_token,
                        "downloadUrl": f"{self.api_url}/api/v1/files/downloads/{grant_token}",
                        "disposition": disposition,
                        "expiresAt": expires_at,
                    },
                )

        if match := re.fullmatch(r"/api/v1/files/organisations/([^/]+)/files/([^/]+)", path):
            org_id = urllib.parse.unquote(match.group(1))
            file_id = urllib.parse.unquote(match.group(2))
            if method == "GET":
                found_file = self.files.get((org_id, file_id))
                if found_file is None:
                    return _problem_response(404, "not_found", "file not found")
                return _json_response(200, found_file.record)
            if method == "DELETE":
                if self.files.pop((org_id, file_id), None) is None:
                    return _problem_response(404, "not_found", "file not found")
                return {"status": 204, "body": "", "headers": {}}

        if match := re.fullmatch(r"/api/v1/files/organisations/([^/]+)/(usage|quota)", path):
            org_id = urllib.parse.unquote(match.group(1))
            kind = match.group(2)
            if kind == "quota" and method == "PUT" and isinstance(payload, dict):
                self._file_quotas[org_id] = int(payload.get("quotaBytes", 100 * 1024 * 1024))
            if (kind == "usage" and method == "GET") or (kind == "quota" and method == "PUT"):
                org_files = [s for (o, _), s in self.files.items() if o == org_id]
                used = sum(len(s.data) for s in org_files)
                quota = self._file_quotas.get(org_id, 100 * 1024 * 1024)
                return _json_response(
                    200,
                    {
                        "organisationId": org_id,
                        "usedBytes": used,
                        "fileCount": len(org_files),
                        "quotaBytes": quota,
                        "packageMinBytes": 1024 * 1024,
                        "packageMaxBytes": 10 * 1024 * 1024 * 1024,
                    },
                )

        return None

    def _handle_notifications(
        self,
        method: str,
        path: str,
        _query: dict[str, list[str]],
        payload: dict[str, Any] | bytes | None,
        _headers: dict[str, str],
    ) -> TransportResult | None:
        if match := re.fullmatch(r"/v1/notifications/environments/([^/]+)/send", path):
            if method == "POST" and isinstance(payload, dict):
                env_id = urllib.parse.unquote(match.group(1))
                source_key = str(payload.get("sourceKey") or f"src-{self._next_seq()}")
                default_channel = (
                    "sms" if payload.get("recipientPhone") and not payload.get("recipientEmail") else "email"
                )
                channel = str(payload.get("channel") or default_channel)
                template_key = str(payload.get("templateKey") or "default")
                now_iso = _iso_utc(self._utc_now())
                result: dict[str, Any] = {
                    "messageUuid": str(uuid.uuid4()),
                    "deliveryUuid": str(uuid.uuid4()),
                    "sourceKey": source_key,
                    "channel": channel,
                    "templateKey": template_key,
                    "templateVersion": int(payload.get("templateVersion") or 1),
                    "state": "scheduled" if payload.get("scheduledAt") else "queued",
                }
                if payload.get("scheduledAt"):
                    result["scheduledAt"] = str(payload["scheduledAt"])
                self.sent_notifications.append(
                    FakeSentNotification(
                        slug=env_id,
                        source_key=source_key,
                        channel=channel,
                        template_key=template_key,
                        payload=dict(payload),
                        result=result,
                    )
                )
                self._notification_deliveries[(env_id, source_key)] = {
                    "messageUuid": result["messageUuid"],
                    "deliveryUuid": result["deliveryUuid"],
                    "sourceKey": source_key,
                    "environmentId": env_id,
                    "channel": channel,
                    "state": result["state"],
                    "attemptCount": 0,
                    "createdAt": now_iso,
                    "updatedAt": now_iso,
                    "attempts": [],
                }
                return _json_response(202, result)

        if match := re.fullmatch(r"/v1/notifications/environments/([^/]+)/deliveries/([^/]+)", path):
            if method == "GET":
                env_id = urllib.parse.unquote(match.group(1))
                source_key = urllib.parse.unquote(match.group(2))
                delivery = self._notification_deliveries.get((env_id, source_key))
                if delivery is None:
                    return _problem_response(404, "not_found", "notification delivery not found")
                return _json_response(200, delivery)

        if match := re.fullmatch(r"/v1/notifications/environments/([^/]+)/cancel", path):
            if method == "POST" and isinstance(payload, dict):
                env_id = urllib.parse.unquote(match.group(1))
                source_key = str(payload.get("sourceKey") or "")
                delivery = self._notification_deliveries.get((env_id, source_key))
                if delivery is None:
                    return _problem_response(404, "not_found", "notification delivery not found")
                cancelled_at = _iso_utc(self._utc_now())
                delivery["state"] = "cancelled"
                delivery["cancelledAt"] = cancelled_at
                return _json_response(
                    200,
                    {
                        "messageUuid": delivery["messageUuid"],
                        "deliveryUuid": delivery["deliveryUuid"],
                        "sourceKey": source_key,
                        "state": "cancelled",
                        "cancelledAt": cancelled_at,
                    },
                )

        if match := re.fullmatch(r"/v1/notifications/environments/([^/]+)/captured-messages", path):
            env_id = urllib.parse.unquote(match.group(1))
            if method == "GET":
                expires = _iso_utc(self._utc_now() + timedelta(hours=24))
                messages = [
                    {
                        "id": item.result["messageUuid"],
                        "environmentId": env_id,
                        "channel": item.channel,
                        "recipient": str(
                            item.payload.get("recipientEmail") or item.payload.get("recipientPhone") or ""
                        ),
                        "templateKey": item.template_key,
                        "sourceKey": item.source_key,
                        "createdAt": _iso_utc(self._utc_now()),
                        "expiresAt": expires,
                    }
                    for item in self.sent_notifications
                    if item.slug == env_id
                ]
                return _json_response(200, {"messages": messages})
            if method == "DELETE":
                before = len(self.sent_notifications)
                self.sent_notifications = [item for item in self.sent_notifications if item.slug != env_id]
                return _json_response(200, {"deletedCount": before - len(self.sent_notifications)})

        if match := re.fullmatch(r"/v1/notifications/environments/([^/]+)/captured-messages/([^/]+)", path):
            if method == "GET":
                env_id = urllib.parse.unquote(match.group(1))
                msg_id = urllib.parse.unquote(match.group(2))
                for item in self.sent_notifications:
                    if item.slug == env_id and item.result["messageUuid"] == msg_id:
                        return _json_response(
                            200,
                            {
                                "id": msg_id,
                                "environmentId": env_id,
                                "channel": item.channel,
                                "recipient": str(
                                    item.payload.get("recipientEmail") or item.payload.get("recipientPhone") or ""
                                ),
                                "templateKey": item.template_key,
                                "sourceKey": item.source_key,
                                "createdAt": _iso_utc(self._utc_now()),
                                "expiresAt": _iso_utc(self._utc_now() + timedelta(hours=24)),
                            },
                        )
                return _problem_response(404, "not_found", "captured message not found")

        if match := re.fullmatch(r"/v1/notifications/environments/([^/]+)/templates", path):
            env_id = urllib.parse.unquote(match.group(1))
            if method == "POST" and isinstance(payload, dict):
                template_key = str(payload.get("templateKey") or f"tpl-{self._next_seq()}")
                now_iso = _iso_utc(self._utc_now())
                tpl = {
                    "id": str(uuid.uuid4()),
                    "projectId": self.project_id,
                    "environmentId": env_id,
                    "templateKey": template_key,
                    "version": 1,
                    "channel": str(payload.get("channel") or "email"),
                    "subjectTemplate": str(payload.get("subjectTemplate") or ""),
                    "bodyTemplate": str(payload.get("bodyTemplate") or ""),
                    "declaredVariables": list(payload.get("declaredVariables") or []),
                    "digestSha256": "0" * 64,
                    "createdAt": now_iso,
                }
                self._notification_templates[(env_id, template_key)] = tpl
                return _json_response(201, tpl)
            if method == "GET":
                items = [tpl for (s, _), tpl in self._notification_templates.items() if s == env_id]
                return _json_response(200, {"templates": items})

        return None

    def _handle_realtime(
        self,
        method: str,
        path: str,
        _query: dict[str, list[str]],
        payload: dict[str, Any] | bytes | None,
        _headers: dict[str, str],
    ) -> TransportResult | None:
        if match := re.fullmatch(r"/api/v1/realtime/environments/([^/]+)/changes", path):
            if method == "POST" and isinstance(payload, dict):
                env_id = urllib.parse.unquote(match.group(1))
                changes = payload.get("changes", [])
                if not isinstance(changes, list):
                    changes = []
                for change in changes:
                    if isinstance(change, dict):
                        self.live_updates.append({"slug": env_id, **change})
                return _json_response(202, {"accepted": len(changes)})

        if match := re.fullmatch(r"/api/v1/realtime/environments/([^/]+)/grants", path):
            if method == "POST" and isinstance(payload, dict):
                env_id = urllib.parse.unquote(match.group(1))
                ttl = int(payload.get("ttlSeconds") or 300)
                grant = {
                    "token": f"fake-rt-grant-{self._next_seq()}-{secrets.token_hex(8)}",
                    "expiresAt": _iso_utc(self._utc_now() + timedelta(seconds=ttl)),
                }
                self.realtime_grants.append({"slug": env_id, "channels": payload.get("channels", []), **grant})
                return _json_response(200, grant)

        if match := re.fullmatch(r"/api/v1/realtime/environments/([^/]+)/status", path):
            if method == "GET":
                env_id = urllib.parse.unquote(match.group(1))
                count = sum(1 for item in self.live_updates if item.get("slug") == env_id)
                return _json_response(
                    200,
                    {
                        "state": "live" if count > 0 else "idle",
                        "accepted": {"lastHour": count, "last24Hours": count},
                        "rateLimited": {"lastHour": 0, "last24Hours": 0},
                        "refused": {"lastHour": 0, "last24Hours": 0},
                        "connections": 0,
                        "subscriptions": 0,
                        "limits": {
                            "changesPerBatch": 100,
                            "publishRatePerApp": 50,
                            "publishBurstPerApp": 100,
                            "publishRatePerTenant": 200,
                            "grantRatePerApp": 50,
                            "channelsPerGrant": 16,
                            "minGrantTtlSeconds": 60,
                            "maxGrantTtlSeconds": 900,
                            "maxChannelSubscriptions": 100,
                        },
                    },
                )

        if match := re.fullmatch(r"/api/v1/processing/environments/([^/]+)/status", path):
            if method == "GET":
                env_id = urllib.parse.unquote(match.group(1))
                return _json_response(200, {"environmentId": env_id, "status": "ready", "workerCount": 1})

        return None

    def _handle_app_writes_and_authority(
        self,
        method: str,
        path: str,
        _query: dict[str, list[str]],
        payload: dict[str, Any] | bytes | None,
        _headers: dict[str, str],
    ) -> TransportResult | None:
        if match := re.fullmatch(r"/api/v1/admin/(?:apps|environments)/([^/]+)/audit-events", path):
            if method == "POST" and isinstance(payload, dict):
                slug = urllib.parse.unquote(match.group(1))
                events = payload.get("events", [])
                if not isinstance(events, list):
                    events = []
                recorded = 0
                duplicates = 0
                seen_ids = {
                    str(e.get("eventId")) for e in self.audit_events if e.get("slug") == slug and e.get("eventId")
                }
                for event in events:
                    if not isinstance(event, dict):
                        continue
                    event_id = event.get("eventId")
                    if event_id and str(event_id) in seen_ids:
                        duplicates += 1
                        continue
                    if event_id:
                        seen_ids.add(str(event_id))
                    self.audit_events.append({"slug": slug, **event})
                    recorded += 1
                return _json_response(202, {"recorded": recorded, "duplicates": duplicates})

        if match := re.fullmatch(r"/api/v1/admin/(?:apps|environments)/([^/]+)/usage", path):
            if method == "POST" and isinstance(payload, dict):
                slug = urllib.parse.unquote(match.group(1))
                facts = payload.get("facts", [])
                if not isinstance(facts, list):
                    facts = []
                for fact in facts:
                    if isinstance(fact, dict):
                        self.usage_facts.append({"slug": slug, **fact})
                return _json_response(202, {"recorded": len(facts), "duplicates": 0})

        if match := re.fullmatch(r"/api/v1/admin/(?:apps|environments)/([^/]+)/principal-authority", path):
            if method == "POST" and isinstance(payload, dict):
                subject = str(payload.get("principalId") or payload.get("applicationPrincipalId") or "")
                person = self.people.get(subject)
                if person is None or not person.authorized:
                    reason = person.revocation_reason if person is not None else "principal_not_found"
                    return _json_response(200, {"authorized": False, "reason": reason})
                return _json_response(200, {"authorized": True, "reason": "ok"})

        return None

    def _handle_roles_and_principals(
        self,
        method: str,
        path: str,
        _query: dict[str, list[str]],
        payload: dict[str, Any] | bytes | None,
        _headers: dict[str, str],
    ) -> TransportResult | None:
        if match := re.fullmatch(r"/api/v1/admin/auth-projects/([^/]+)/environments/([^/]+)/roles", path):
            project_id = urllib.parse.unquote(match.group(1))
            env_id = urllib.parse.unquote(match.group(2))
            if method == "GET":
                return _json_response(
                    200,
                    {
                        "projectId": project_id,
                        "environmentId": env_id,
                        "roles": list(self.roles),
                    },
                )
            if method == "POST" and isinstance(payload, dict):
                now_iso = _iso_utc(self._utc_now())
                role_entry = {
                    "id": str(uuid.uuid4()),
                    "environmentId": env_id,
                    "slug": str(payload.get("slug") or f"role-{self._next_seq()}"),
                    "name": str(payload.get("name") or "Role"),
                    "isSystem": False,
                    "permissions": list(payload.get("permissions") or []),
                    "createdAt": now_iso,
                }
                if payload.get("organisationId"):
                    role_entry["organisationId"] = str(payload["organisationId"])
                self.roles.append(role_entry)
                return _json_response(201, role_entry)

        if re.fullmatch(r"/api/v1/admin/auth-projects/[^/]+/environments/[^/]+/principals", path):
            if method == "GET":
                items = [
                    {
                        "applicationPrincipalId": person.subject,
                        "email": person.email,
                        "status": "active" if person.authorized else "suspended",
                    }
                    for person in self.people.values()
                ]
                return _json_response(200, {"principals": items})

        return None

    def _next_seq(self) -> int:
        self._seq += 1
        return self._seq


_SERVER_CREDENTIAL_ROUTES = ("/api/v1/admin/", "/v1/notifications/", "/api/v1/processing/")


def _refuses_application_user(path: str, authorization: str) -> bool:
    """Mirror real Custd: these routes refuse an app user's own token and accept only a server credential."""
    parts = authorization.split(".")
    if not path.startswith(_SERVER_CREDENTIAL_ROUTES) or len(parts) != 3:
        return False
    try:
        claims = json.loads(base64.urlsafe_b64decode(parts[1] + "=" * (-len(parts[1]) % 4)))
    except ValueError:
        return False
    ext = claims.get("ext") if isinstance(claims, dict) else None
    return isinstance(ext, dict) and ext.get("principal_kind") == APPLICATION_PRINCIPAL_KIND


def _first_query(query: dict[str, list[str]], key: str) -> str:
    values = query.get(key)
    return values[0] if values else ""


def _json_response(status: int, body: dict[str, Any]) -> TransportResult:
    return {
        "status": status,
        "body": json.dumps(body),
        "headers": {"content-type": "application/json"},
    }


def _problem_response(status: int, code: str, detail: str) -> TransportResult:
    return {
        "status": status,
        "body": json.dumps({"status": status, "code": code, "title": code, "detail": detail}),
        "headers": {"content-type": "application/problem+json"},
    }


def _content_disposition(disposition: str, filename: str) -> str:
    """Write the header as Custd's files API does (RFC 6266): plain, quoted, or percent-encoded UTF-8."""
    if re.search(r"[^\t -~]", filename):
        return f"{disposition}; filename*=utf-8''{urllib.parse.quote(filename, safe='!#$&+^`{|}')}"
    if not re.fullmatch(r"[\w!#$%&'*+.^`{|}~-]+", filename):
        filename = '"' + re.sub(r'(["\\])', r"\\\1", filename) + '"'
    return f"{disposition}; filename={filename}"
