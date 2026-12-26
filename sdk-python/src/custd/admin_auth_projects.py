"""Uploads, app live updates and realm setup of auth projects; the other calls are generated."""

from __future__ import annotations

import csv
import io
import urllib.parse
import uuid
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any, Literal, NotRequired, TypedDict, cast

from ._wire import AdminRequestOptions, answer, answer_bytes, decode, segment, send
from .admin_auth_project_calls import (
    AppReleaseUploadedFile,
    AuthProjectBrandLogo,
    AuthProjectCalls,
    AuthProjectClientSyncReport,
    AuthProjectDesiredStateRequest,
    AuthProjectOperation,
    AuthProjectStatus,
    ClientReleaseUploadedFile,
    PrincipalImportResponse,
    PrincipalImportRow,
)

if TYPE_CHECKING:
    from .client import AdminClient

__all__ = [
    "APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT",
    "APP_REALTIME_STATE_IDLE",
    "APP_REALTIME_STATE_LIMITED",
    "APP_REALTIME_STATE_LIVE",
    "APP_REALTIME_STATE_UNAVAILABLE",
    "AppRealtimeChange",
    "AppRealtimeGrant",
    "AppRealtimeGrantRequest",
    "AppRealtimeLimits",
    "AppRealtimePublishBatch",
    "AppRealtimePublishResult",
    "AppRealtimeState",
    "AppRealtimeStatus",
    "AppRealtimeWindowCounts",
    "AuthProjectAdminClient",
    "AuthProjectRealmNotConvergedError",
    "AuthProjectRealmProvisionError",
    "AuthProjectRealmProvisionReceipt",
    "AuthProjectRealmProvisionRequest",
    "AuthProjectRealmStep",
    "ProcessingCSVExportRequest",
    "ProcessingCSVExportResult",
    "parse_principal_import_csv",
]


class ProcessingCSVExportRequest(TypedDict):
    """Request to export rows as formula-safe RFC-4180 CSV."""

    filename: NotRequired[str]
    columns: list[str]
    rows: list[dict[str, Any]]
    neutralizeFormulas: bool


@dataclass(frozen=True, slots=True)
class ProcessingCSVExportResult:
    """Exported CSV text and response content type."""

    content_type: str
    csv: str


AppRealtimeState = Literal["idle", "live", "limited", "unavailable"]
APP_REALTIME_STATE_IDLE: AppRealtimeState = "idle"
APP_REALTIME_STATE_LIVE: AppRealtimeState = "live"
APP_REALTIME_STATE_LIMITED: AppRealtimeState = "limited"
APP_REALTIME_STATE_UNAVAILABLE: AppRealtimeState = "unavailable"
# Recommended short timeout (seconds) when publishing channel changes so publishing never blocks
# an app's own write path.
APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT: float = 2.0


class AppRealtimeChange(TypedDict):
    """One channel revision change published by the app server (``revision > 0``)."""

    channel: str
    revision: int


class AppRealtimePublishBatch(TypedDict):
    """1 to 100 channel changes published together."""

    changes: list[AppRealtimeChange]


class AppRealtimePublishResult(TypedDict):
    """Number of changes accepted by the server (202)."""

    accepted: int


class AppRealtimeGrantRequest(TypedDict):
    """Request for a short-lived listen-only grant (1 to 16 channels, 60 to 900 seconds)."""

    channels: list[str]
    ttlSeconds: int


class AppRealtimeGrant(TypedDict):
    """Opaque listen-only grant handed to a browser or native client."""

    token: str
    expiresAt: str


class AppRealtimeWindowCounts(TypedDict):
    """Event counts over the last hour and last 24 hours."""

    lastHour: int
    last24Hours: int


class AppRealtimeLimits(TypedDict):
    """Active publish, grant and subscription limits for an app environment."""

    changesPerBatch: int
    publishRatePerApp: int
    publishBurstPerApp: int
    publishRatePerTenant: int
    grantRatePerApp: int
    channelsPerGrant: int
    minGrantTtlSeconds: int
    maxGrantTtlSeconds: int
    maxChannelSubscriptions: int


class AppRealtimeStatus(TypedDict):
    """Visible realtime live-update state for an app environment."""

    state: AppRealtimeState
    lastPublishedAt: NotRequired[str]
    accepted: AppRealtimeWindowCounts
    rateLimited: AppRealtimeWindowCounts
    refused: AppRealtimeWindowCounts
    connections: int
    subscriptions: int
    limits: AppRealtimeLimits


AuthProjectRealmStep = Literal["apply", "directory_enable", "client_reconcile", "status"]
# The service bounds an Idempotency-Key at 8 to 128 characters. A realm provision
# derives one key per mutating step by appending a suffix to the caller's base key,
# so the base is bounded here to keep every derived key legal.
_AUTH_PROJECT_REALM_MIN_KEY_LENGTH = 8
_AUTH_PROJECT_REALM_MAX_KEY_LENGTH = 128
# ":directory-enable" and ":client-reconcile" are both 17 characters.
_AUTH_PROJECT_REALM_LONGEST_SUFFIX = ":directory-enable"


class AuthProjectRealmProvisionRequest(TypedDict):
    """One environment's realm setup: the desired state to apply and the directory to enable.

    It carries no directory revision: the helper names the revision each write just
    produced, which it derives from the previous step rather than trusting a caller
    to read.
    """

    desiredStateRequest: AuthProjectDesiredStateRequest
    directoryPoolId: str


class AuthProjectRealmProvisionReceipt(TypedDict):
    """What a realm provision wrote and, on failure, which step stopped it."""

    projectId: str
    environmentId: str
    apply: NotRequired[AuthProjectOperation]
    directory: NotRequired[AuthProjectOperation]
    reconcile: NotRequired[AuthProjectClientSyncReport]
    status: NotRequired[AuthProjectStatus]
    failedStep: NotRequired[AuthProjectRealmStep]


class AuthProjectRealmProvisionError(RuntimeError):
    """Raised when a realm provision stops early, carrying the failed step and receipt."""

    def __init__(self, failed_step: AuthProjectRealmStep, receipt: AuthProjectRealmProvisionReceipt) -> None:
        super().__init__(f"custd: realm provision failed at step {failed_step}")
        self.failed_step = failed_step
        self.receipt = receipt


class AuthProjectRealmNotConvergedError(AuthProjectRealmProvisionError):
    """Raised when every step ran but the realm's provider registration is not current.

    It is the honest answer for a provision that is not finished: the receipt's
    ``status.reconciled`` is false and ``reconcileNote`` carries the reason.
    """

    def __init__(self, receipt: AuthProjectRealmProvisionReceipt, reconcile_note: str) -> None:
        super().__init__("status", receipt)
        self.reconcile_note = reconcile_note


class AuthProjectAdminClient(AuthProjectCalls):
    """Auth projects: their environments, principals, releases and live updates."""

    def __init__(self, admin: AdminClient) -> None:
        super().__init__(admin)
        self._admin = admin

    def upload_app_release_file(
        self,
        project_id: str,
        environment_id: str,
        release_id: str,
        file_path: str,
        data: bytes,
        options: AdminRequestOptions | None = None,
    ) -> AppReleaseUploadedFile:
        """Store one manifest file; bytes whose size or sha256 differ from the manifest are refused."""
        path = (
            _release_path(project_id, environment_id, release_id)
            + "/files?"
            + urllib.parse.urlencode({"path": file_path})
        )
        return decode(
            AppReleaseUploadedFile,
            self._upload(path, data, "application/octet-stream", options),
        )

    def set_brand_logo(
        self,
        project_id: str,
        environment_id: str,
        filename: str,
        data: bytes,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectBrandLogo:
        """Upload the realm logo as one multipart "logo" part; the server checks the real format."""
        body, content_type = _brand_image_form("logo", filename, data)
        path = f"{_environment_path(project_id, environment_id)}/brand/logo"
        return decode(AuthProjectBrandLogo, self._upload(path, body, content_type, options))

    def set_brand_favicon(
        self,
        project_id: str,
        environment_id: str,
        filename: str,
        data: bytes,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectBrandLogo:
        """Upload the realm's browser-tab icon; a realm without one shows its logo."""
        body, content_type = _brand_image_form("favicon", filename, data)
        path = f"{_environment_path(project_id, environment_id)}/brand/favicon"
        return decode(AuthProjectBrandLogo, self._upload(path, body, content_type, options))

    def publish_app_realtime_changes(
        self,
        environment_id: str,
        batch: AppRealtimePublishBatch,
        options: AdminRequestOptions | None = None,
        *,
        timeout: float | None = None,
    ) -> AppRealtimePublishResult:
        """Publish channel revision changes for the environment.

        Call it with the app's server credential holding ``apps.realtime.publish``.
        Defaults to :data:`APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT` (capped by the
        client's configured timeout) so publishing never blocks an app write.
        """
        resolved_options: AdminRequestOptions = options.copy() if options is not None else {}
        if timeout is not None:
            if isinstance(timeout, bool) or timeout <= 0:
                raise ValueError("custd: publish timeout must be positive")
            resolved_options["timeout"] = float(timeout)
        elif "timeout" not in resolved_options:
            client_timeout = self._admin._client.timeout
            resolved_options["timeout"] = min(client_timeout, APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT)
        path = f"/api/v1/realtime/environments/{segment(environment_id)}/changes"
        return decode(
            AppRealtimePublishResult,
            send(self._api, "POST", path, body=dict(batch), options=resolved_options),
        )

    def create_app_realtime_grant(
        self,
        environment_id: str,
        request: AppRealtimeGrantRequest,
        options: AdminRequestOptions | None = None,
    ) -> AppRealtimeGrant:
        """Mint a short-lived listen-only grant for up to 16 channels.

        Call it with the app's server credential holding ``apps.realtime.publish``.
        """
        path = f"/api/v1/realtime/environments/{segment(environment_id)}/grants"
        return decode(
            AppRealtimeGrant,
            send(self._api, "POST", path, body=dict(request), options=options),
        )

    def get_app_realtime_status(
        self,
        environment_id: str,
        options: AdminRequestOptions | None = None,
    ) -> AppRealtimeStatus:
        """Read visible realtime live-update state for the environment."""
        path = f"/api/v1/realtime/environments/{segment(environment_id)}/status"
        return decode(
            AppRealtimeStatus,
            send(self._api, "GET", path, options=options),
        )

    def export_processing_csv(
        self,
        environment_id: str,
        organisation_id: str,
        request: ProcessingCSVExportRequest,
        options: AdminRequestOptions | None = None,
    ) -> ProcessingCSVExportResult:
        """Export rows as RFC-4180 CSV with optional formula neutralization."""
        path = (
            f"/api/v1/processing/environments/{segment(environment_id)}"
            f"/organisations/{segment(organisation_id)}/exports/csv"
        )
        result = self._api.exchange("POST", path, body=dict(request), options=options)
        raw_bytes = answer_bytes(result, path)
        headers = result.get("headers") or {}
        content_type = "text/csv; charset=utf-8"
        for k, v in headers.items():
            if k.lower() == "content-type":
                content_type = v
                break
        return ProcessingCSVExportResult(content_type=content_type, csv=raw_bytes.decode("utf-8"))

    def import_application_principals_csv(
        self,
        project_id: str,
        environment_id: str,
        csv_text: str,
        options: AdminRequestOptions | None = None,
    ) -> PrincipalImportResponse:
        """Parse a CSV string into :class:`PrincipalImportRow` entries and import them."""
        rows = parse_principal_import_csv(csv_text)
        return self.import_application_principals(project_id, environment_id, {"rows": rows}, options=options)

    def upload_client_release_file(
        self,
        project_id: str,
        environment_id: str,
        release_id: str,
        os_name: str,
        arch: str,
        name: str,
        data: bytes,
        options: AdminRequestOptions | None = None,
    ) -> ClientReleaseUploadedFile:
        """Store one manifest file; bytes whose size or sha256 differ are refused."""
        path = (
            _client_release_path(project_id, environment_id, release_id)
            + "/files/"
            + segment(os_name)
            + "/"
            + segment(arch)
            + "/"
            + segment(name)
        )
        return decode(
            ClientReleaseUploadedFile,
            self._upload(path, data, "application/octet-stream", options),
        )

    def provision_realm(
        self,
        project_id: str,
        environment_id: str,
        request: AuthProjectRealmProvisionRequest,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectRealmProvisionReceipt:
        """Set one environment's identity realm up in the order the service requires.

        The order matters because each write advances the environment's authority
        revision:

        1. Apply the desired state (which also registers the clients it implies).
        2. Enable the directory credential store, naming the revision the apply
           produced rather than the caller's stale read.
        3. Reconcile the environment's clients at the revision the directory enable
           produced, because the enable moved the revision past the observation the
           apply recorded.
        4. Read status and refuse to report success while the provider is not known
           to hold the configured registrations.

        Each mutating step derives a stable key from the base ``idempotency_key`` in
        options, so retrying the whole call with the same base key resumes rather
        than duplicating. The base must be 8 to 111 characters, so every derived key
        stays within the service's 8 to 128 bound. On a failed step it raises
        :class:`AuthProjectRealmProvisionError` with the failed step and every
        completed step's receipt; when every step ran but status is unreconciled it
        raises :class:`AuthProjectRealmNotConvergedError`.
        """
        resolved, base = _realm_base_key(options)
        receipt: AuthProjectRealmProvisionReceipt = {"projectId": project_id, "environmentId": environment_id}

        try:
            receipt["apply"] = self.apply_environment_desired_state(
                project_id,
                environment_id,
                request["desiredStateRequest"],
                {**resolved, "idempotency_key": f"{base}:apply"},
            )
        except Exception as error:
            receipt["failedStep"] = "apply"
            raise AuthProjectRealmProvisionError("apply", receipt) from error

        # The enable names the revision the apply committed; the service compares it
        # against the environment's current revision, which the apply just advanced.
        try:
            receipt["directory"] = self.act_on_directory(
                project_id,
                environment_id,
                "enable",
                {"poolId": request["directoryPoolId"], "expectedRevision": receipt["apply"]["revision"]},
                {**resolved, "idempotency_key": f"{base}:directory-enable"},
            )
        except Exception as error:
            receipt["failedStep"] = "directory_enable"
            raise AuthProjectRealmProvisionError("directory_enable", receipt) from error

        try:
            receipt["reconcile"] = self.reconcile_environment_clients(
                project_id,
                environment_id,
                {"expectedRevision": receipt["directory"]["revision"]},
                {**resolved, "idempotency_key": f"{base}:client-reconcile"},
            )
        except Exception as error:
            receipt["failedStep"] = "client_reconcile"
            raise AuthProjectRealmProvisionError("client_reconcile", receipt) from error

        try:
            # Status is a read, so it does not carry the workflow's write key.
            read_options: AdminRequestOptions = {}
            owning_user_uuid = resolved.get("owning_user_uuid")
            if owning_user_uuid is not None:
                read_options["owning_user_uuid"] = owning_user_uuid
            receipt["status"] = self.get_environment_status(project_id, environment_id, read_options)
        except Exception as error:
            receipt["failedStep"] = "status"
            raise AuthProjectRealmProvisionError("status", receipt) from error

        if not receipt["status"]["reconciled"]:
            receipt["failedStep"] = "status"
            raise AuthProjectRealmNotConvergedError(receipt, receipt["status"]["reconcileNote"])

        return receipt

    def _upload(self, path: str, data: bytes, content_type: str, options: AdminRequestOptions | None) -> object:
        path = "/api/v1/admin" + path
        result = self._admin.exchange("POST", path, data, {"Content-Type": content_type}, options)
        return answer(int(result["status"]), result.get("body"), path)


def _realm_base_key(options: AdminRequestOptions | None) -> tuple[AdminRequestOptions, str]:
    """Validate the workflow's base key before any request is sent.

    A caller gets one clear error instead of a service rejection on a derived key
    whose suffix pushed it past the bound.
    """
    resolved = options or {}
    base = (resolved.get("idempotency_key") or "").strip()
    if base == "":
        raise ValueError("custd: auth-project realm provision requires a base idempotency key")
    if len(base) < _AUTH_PROJECT_REALM_MIN_KEY_LENGTH:
        raise ValueError(
            "custd: auth-project realm base idempotency key must be at least "
            f"{_AUTH_PROJECT_REALM_MIN_KEY_LENGTH} characters"
        )
    max_base = _AUTH_PROJECT_REALM_MAX_KEY_LENGTH - len(_AUTH_PROJECT_REALM_LONGEST_SUFFIX)
    if len(base) > max_base:
        raise ValueError(
            "custd: auth-project realm base idempotency key must be at most "
            f"{max_base} characters so every per-step key stays within {_AUTH_PROJECT_REALM_MAX_KEY_LENGTH}"
        )
    return resolved, base


def _environment_path(project_id: str, environment_id: str) -> str:
    """Address one environment under one project."""
    return f"/auth-projects/{segment(project_id)}/environments/{segment(environment_id)}"


def _release_path(project_id: str, environment_id: str, release_id: str) -> str:
    return f"{_environment_path(project_id, environment_id)}/releases/{segment(release_id)}"


def _client_releases_path(project_id: str, environment_id: str) -> str:
    return f"{_environment_path(project_id, environment_id)}/client-releases"


def _client_release_path(project_id: str, environment_id: str, release_id: str) -> str:
    return f"{_client_releases_path(project_id, environment_id)}/{segment(release_id)}"


def _brand_image_form(field: str, filename: str, data: bytes) -> tuple[bytes, str]:
    """Pack one image under one multipart field with its boundary-bearing content type."""
    if any(char in filename for char in '"\r\n'):
        raise ValueError("custd: brand image filename must not contain quotes or line breaks")
    boundary = uuid.uuid4().hex
    head = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="{field}"; filename="{filename}"\r\n'
        "Content-Type: application/octet-stream\r\n\r\n"
    ).encode()
    return head + data + f"\r\n--{boundary}--\r\n".encode(), f"multipart/form-data; boundary={boundary}"


_PRINCIPAL_CSV_ALIASES = {
    "email": "email",
    "firstname": "firstName",
    "first_name": "firstName",
    "lastname": "lastName",
    "last_name": "lastName",
    "passwordhash": "passwordHash",
    "password_hash": "passwordHash",
    "role": "role",
    "roles": "roles",
    "organisationid": "organisationId",
    "organisation_id": "organisationId",
    "organisationslug": "organisationSlug",
    "organisation_slug": "organisationSlug",
}


def parse_principal_import_csv(csv_text: str) -> list[PrincipalImportRow]:
    """Parse CSV text into :class:`PrincipalImportRow` dicts for principal import."""
    reader = csv.DictReader(io.StringIO(csv_text.lstrip("\ufeff")))
    if not reader.fieldnames:
        raise ValueError("custd: principal import CSV must include a header row with email")
    normalized_headers = {
        raw: _PRINCIPAL_CSV_ALIASES.get(raw.strip().lower(), "") for raw in reader.fieldnames if raw is not None
    }
    if "email" not in normalized_headers.values():
        raise ValueError("custd: principal import CSV must include an email column")

    rows: list[PrincipalImportRow] = []
    for row_number, raw_row in enumerate(reader, start=1):
        mapped: dict[str, Any] = {}
        for raw_key, value in raw_row.items():
            if raw_key is None or value is None:
                continue
            target = normalized_headers.get(raw_key, "")
            if not target:
                continue
            trimmed = value.strip()
            if not trimmed:
                continue
            if target == "roles":
                parsed_roles = [part.strip() for part in trimmed.replace(";", ",").split(",") if part.strip()]
                if parsed_roles:
                    mapped["roles"] = parsed_roles
            else:
                mapped[target] = trimmed
        email = mapped.get("email", "")
        if not email:
            raise ValueError(f"custd: principal import CSV row {row_number} is missing email")
        rows.append(cast(PrincipalImportRow, mapped))
    return rows
