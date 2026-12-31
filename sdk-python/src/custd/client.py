"""The Custd client: it sends events and holds one client for each part of the API."""

import base64
import gzip
import json
import os
import random
import re
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from collections.abc import Callable, Mapping
from pathlib import Path
from typing import Any, NotRequired, TypedDict

from ._checks import valid_data_scope_code
from ._wire import AdminRequestOptions, answer_bytes, query_string, segment, send
from .account_help import AccountHelpClient
from .accounting import AccountingClient
from .admin_access import ImpersonationAdminClient
from .admin_accounting_evidence import AccountingEvidenceAdminClient
from .admin_audit import AuditAdminClient
from .admin_auth_projects import AuthProjectAdminClient
from .admin_calls import AdminCalls
from .admin_campaign_email import CampaignEmailAdminClient
from .admin_company_domains import CompanyDomainAdminClient
from .admin_company_roles import CompanyRoleAdminClient
from .admin_data_labels import DataLabelAdminClient
from .admin_data_scopes import DataScopeAdminClient
from .admin_domain_releases import DomainReleaseAdminClient
from .admin_email_relay import EmailRelayAdminClient
from .admin_environment_policy import EnvironmentPolicyAdminClient
from .admin_error_issues import ErrorIssueAdminClient
from .admin_event_types import EventTypeAdminClient
from .admin_ingest_claims import IngestClaimAdminClient
from .admin_machine_access import MachineAccessAdminClient
from .admin_managed_audit import ManagedAuditAdminClient
from .admin_mcp_approvals import MCPApprovalAdminClient
from .admin_notification_destinations import NotificationDestinationAdminClient
from .admin_notification_webhooks import NotificationWebhookAdminClient
from .admin_oauth_admissions import OAuthClientAdmissionAdminClient
from .admin_oauth_clients import OAuthClientAdminClient
from .admin_offboarding import OffboardingClient
from .admin_predictions import PredictionAdminClient
from .admin_privacy import PrivacyAdminClient
from .admin_privacy_erasures import PrivacyErasureClient
from .admin_protected_domain_sync import ProtectedDomainSyncClient
from .admin_protected_domains import ProtectedDomainAdminClient
from .admin_reporting_packs import ReportingPacksAdminClient
from .admin_retention import RetentionClient
from .admin_rls import RLSAdminClient
from .admin_schema_actions import SchemaActionAdminClient
from .admin_schemas import SchemaAdminClient
from .admin_sdk_usage import SDKUsageAdminClient
from .admin_site_domains import SiteDomainAdminClient
from .admin_sites import SiteAdminClient
from .admin_storage_alerts import StorageAlertAdminClient
from .admin_subject_exports import SubjectExportClient
from .admin_superusers import SuperuserAdminClient
from .admin_system import SystemAdminClient
from .admin_tenant_manifest import TenantManifestAdminClient
from .admin_tenant_storage import TenantStorageClient
from .admin_tenants import TenantAdminClient
from .admin_timeplans import TimePlanAdminClient
from .admin_usage import UsageAdminClient
from .admin_users import AdminUserAdminClient
from .admin_workflow_timings import WorkflowTimingAdminClient
from .alerts import AlertsClient
from .analytics_events import AnalyticsEventClient
from .app_client import AppClient, ApplicationAuthorityDecision, ApplicationAuthorityRequest
from .app_files import FilesClient
from .app_hosting import AppHostingClient
from .app_notifications import AppNotificationsClient
from .application_token_verifier import JWKSFetcher
from .dashboards import DashboardsClient
from .data_space_provisioning import DataSpaceProvisioningClient
from .errors import RequestError, RetryableError, ValidationError, ingest_request_error, problem_request_error
from .ingest_admin import IngestAdminClient
from .ingest_types import RawIngestResult
from .measurement import MeasurementAdminClient, MeasurementClient
from .parsers import ParserClient
from .producer_provisioning import ProducerProvisioningClient
from .producer_reservations import ProducerReservationsClient
from .project_secrets import ProjectSecretsClient
from .reporting import ReportingClient
from .reviews import ReviewsClient
from .storefront import StorefrontClient
from .support import SupportClient
from .transport import (
    AdminStream,
    AdminStreamTransport,
    AdminTransport,
    TransportResult,
    assert_secure_or_local_http,
    default_admin_stream_transport,
    default_admin_transport,
    no_redirect_transport,
    read_refusal,
    record_request_id,
    recording_admin_transport,
    recording_stream_transport,
)
from .uncertainty_models import UncertaintyModelAdminClient
from .version import IDENTITY
from .workflows import WorkflowsClient

__all__ = [
    "AdminClient",
    "BatchRequestError",
    "CustdClient",
    "EFFECTIVE_COMPANY_HEADER",
    "FileQueueStorage",
    "MemoryQueueStorage",
    "QueueFullError",
    "QueueStorageError",
    "RawAcceptanceUnknownError",
    "RawIngestRequest",
    "RawRequestIdempotencyKey",
    "RawSourceTarget",
    "create_dogfood_event",
    "create_raw_ingest_request",
    "create_raw_request_idempotency_key",
    "make_default_transport",
    "normalize_compression",
    "redacted_provisioned_producer",
    "validate_event",
]

INGEST_ENDPOINT = "/api/v1/events"
INGEST_BATCH_ENDPOINT = "/api/v1/events/batch"
RAW_INGEST_ENDPOINT = "/api/v1/raw"
DEFAULT_RETRY_STATUSES = (408, 429, 500, 502, 503, 504)
DEFAULT_COMPRESSION_THRESHOLD_BYTES = 1024
EVENT_LABEL_KEY_PATTERN = re.compile(r"^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$")
RAW_PARSER_UUID_PATTERN = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
# EventEnvelope is one event. companySlug is optional: Custd uses the credential's own company, and
# refuses a different one. The client's acting_company_slug does not apply to events.
EventEnvelope = dict[str, Any]
# TransportBody is what a transport may be asked to send: a JSON event, or the
# verbatim bytes of one raw, line-delimited upload.
TransportBody = EventEnvelope | bytes
Transport = Callable[[str, TransportBody, dict[str, str], float], TransportResult]


def _recording_transport(transport: "Transport") -> "Transport":
    def send(url: str, event: TransportBody, headers: dict[str, str], timeout: float) -> TransportResult:
        result = transport(url, event, headers, timeout)
        record_request_id(result.get("headers"))
        return result

    return send


class RawSourceTarget(TypedDict):
    """The declarative default data-scope target for one raw upload.

    Both fields are registered immutable CODES supplied as a pair, never numeric
    platform identities. They are a default the backend applies to a record with
    no canonical selection and refuses to let override an explicit selection.
    """

    subClient: str
    resource: str


# A standard raw-upload idempotency key: ``<unix-milliseconds>:<uuid-v4>``. The
# same key and the same body/parser/target let the backend return the accepted
# receipt again instead of landing a second copy; a changed intent under the
# same key is refused with a conflict. It carries no payload or credential.
RawRequestIdempotencyKey = str


class RawIngestRequest(TypedDict):
    """One raw, line-delimited upload for the bound parser.

    ``idempotencyKey`` opts the upload into stable admission. Absent means the
    existing one-shot unkeyed behavior with no safe replay.
    """

    content: str
    # parserUuid binds the parser executed for every line (X-Parser-UUID).
    parserUuid: str
    target: NotRequired[RawSourceTarget]
    idempotencyKey: NotRequired[RawRequestIdempotencyKey]


def create_raw_request_idempotency_key() -> RawRequestIdempotencyKey:
    """Mint a fresh key from the current time and a random UUIDv4.

    Mint it ONCE per request object so a resend reuses the key; a genuinely
    repeated occurrence needs a new request object and therefore a new key.
    """
    return f"{int(time.time() * 1000)}:{uuid.uuid4()}"


def create_raw_ingest_request(
    content: str,
    parser_uuid: str,
    target: RawSourceTarget | None = None,
) -> RawIngestRequest:
    """Build one raw request with a fresh, retained idempotency key."""
    request = RawIngestRequest(
        content=content,
        parserUuid=parser_uuid,
        idempotencyKey=create_raw_request_idempotency_key(),
    )
    if target is not None:
        request["target"] = target
    return request


def _raw_ingest_url_and_body(base_url: str, request: RawIngestRequest) -> tuple[str, bytes]:
    """Validate the client inputs and build the raw upload URL and body.

    A missing/malformed parser UUID and a partial or malformed target are
    rejected locally before a round trip; both codes reuse the shared data-scope
    code rule rather than a second spelling. No backend parsing is shadowed.
    """
    parser_uuid = request.get("parserUuid")
    if not isinstance(parser_uuid, str) or RAW_PARSER_UUID_PATTERN.match(parser_uuid) is None:
        raise ValueError("custd: raw ingest requires a parser UUID")
    content = request.get("content")
    if not isinstance(content, str):
        raise ValueError("custd: raw ingest content must be a string")

    params: dict[str, str] = {}
    target = request.get("target")
    if target is not None:
        sub_client = target.get("subClient")
        resource = target.get("resource")
        if (
            not isinstance(sub_client, str)
            or not isinstance(resource, str)
            or not valid_data_scope_code(sub_client)
            or not valid_data_scope_code(resource)
        ):
            raise ValueError("custd: raw source target requires subClient and resource as a pair of valid codes")
        params = {"subClient": sub_client, "resource": resource}

    url = base_url.rstrip("/") + RAW_INGEST_ENDPOINT
    if params:
        url += "?" + urllib.parse.urlencode(params)
    return url, content.encode("utf-8")


def _decode_raw_ingest_result(body: object, operation_key: str | None = None) -> RawIngestResult:
    """Decode the acceptance body strictly.

    A successful response must be an object carrying a boolean ``success`` and
    non-negative integer ``processed`` and ``failed``. An empty, null,
    non-object, or incomplete body, a wrong type, and a negative or fractional
    count all raise :class:`RawAcceptanceUnknownError` rather than defaulting or
    coercing a missing count; legitimate partial counts are returned unchanged.
    """
    try:
        decoded = _raw_response_object(body, operation_key)
        return RawIngestResult(
            success=_raw_response_bool(decoded, "success", operation_key),
            processed=_raw_response_non_negative_int(decoded, "processed", operation_key),
            failed=_raw_response_non_negative_int(decoded, "failed", operation_key),
        )
    except RawAcceptanceUnknownError:
        raise
    except (ValueError, TypeError) as error:
        raise RawAcceptanceUnknownError(operation_key) from error


def _raw_response_object(body: object, operation_key: str | None = None) -> dict[str, Any]:
    if isinstance(body, str):
        decoded: object = json.loads(body) if body != "" else None
    elif isinstance(body, bytes | bytearray):
        decoded = json.loads(bytes(body).decode("utf-8"))
    elif isinstance(body, dict):
        decoded = body
    else:
        decoded = None
    if not isinstance(decoded, dict):
        raise RawAcceptanceUnknownError(operation_key)
    return decoded


def _raw_response_bool(payload: dict[str, Any], key: str, operation_key: str | None = None) -> bool:
    value = payload.get(key)
    if not isinstance(value, bool):
        raise RawAcceptanceUnknownError(operation_key)
    return value


def _raw_response_non_negative_int(payload: dict[str, Any], key: str, operation_key: str | None = None) -> int:
    value = payload.get(key)
    # bool is an int subclass; exclude it so a boolean is not read as a count.
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        raise RawAcceptanceUnknownError(operation_key)
    return value


TokenProvider = Callable[[], str]
OAuthTokenTransport = Callable[[str, dict[str, Any], float], dict[str, Any]]


class RawAcceptanceUnknownError(RequestError):
    """A raw upload's acceptance could not be determined.

    Raised when the connection failed before a response arrived, the 202 body
    was missing or malformed, or the response carried a status that does not
    prove rejection. The request may or may not have landed, so this error is
    non-retryable and recommends no replay: there is no verified occurrence
    identity, and resubmitting could double-land accepted records. Its cause
    carries no request payload or token.
    """

    def __init__(self, operation_key: str | None = None) -> None:
        super().__init__(
            "custd: raw upload acceptance is unknown; the request may or may not have landed and must not be replayed",
            code="raw_acceptance_unknown",
            retryability="none",
            next_action={"action": "escalate"},
        )
        # The original operation key, when the request carried one, so a caller
        # can retry with the SAME key once the backend dedup protocol is proven.
        self.operation_key = operation_key

    @property
    def unavailable(self) -> bool:
        # Not a retryable unavailability: acceptance is unknown, not absent.
        return False


class QueueStorageError(RuntimeError):
    pass


class QueueFullError(QueueStorageError):
    pass


class BatchRequestError(RequestError):
    def __init__(self, message: str, acknowledged_event_uuids: set[str]) -> None:
        super().__init__(message)
        self.acknowledged_event_uuids = frozenset(acknowledged_event_uuids)


class MemoryQueueStorage:
    def __init__(self) -> None:
        self._events: list[EventEnvelope] = []

    def load(self) -> list[EventEnvelope]:
        return [dict(event) for event in self._events]

    def save(self, events: list[EventEnvelope]) -> None:
        self._events = [dict(event) for event in events]

    def clear(self) -> None:
        self._events = []


DEFAULT_QUEUE_MAX_BYTES = 10 * 1024 * 1024


class FileQueueStorage:
    """Persist queued events through an atomic, private JSON file replacement."""

    def __init__(self, path: str | os.PathLike[str], *, max_bytes: int = DEFAULT_QUEUE_MAX_BYTES) -> None:
        if not isinstance(max_bytes, int) or isinstance(max_bytes, bool) or max_bytes <= 0:
            raise ValueError("custd: queue max_bytes must be a positive integer")
        self.path = Path(path)
        self.max_bytes = max_bytes

    def load(self) -> list[EventEnvelope]:
        self._assert_safe_path()
        if not self.path.exists():
            return []
        try:
            raw = self.path.read_bytes()
        except OSError as error:
            raise QueueStorageError(f"custd: failed to load queue file {self.path}") from error
        if len(raw) > self.max_bytes:
            raise QueueFullError(f"custd: queue file exceeds max_bytes ({len(raw)} > {self.max_bytes})")
        try:
            decoded = json.loads(raw)
        except json.JSONDecodeError as error:
            raise QueueStorageError(f"custd: failed to load queue file {self.path}") from error
        if not isinstance(decoded, list) or not all(isinstance(event, dict) for event in decoded):
            raise QueueStorageError(f"custd: queue file {self.path} must contain an event list")
        return [dict(event) for event in decoded]

    def save(self, events: list[EventEnvelope]) -> None:
        try:
            raw = json.dumps(events, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")
        except (TypeError, ValueError) as error:
            raise QueueStorageError("custd: queued events must be JSON serializable") from error
        if len(raw) > self.max_bytes:
            raise QueueFullError(f"custd: queue file exceeds max_bytes ({len(raw)} > {self.max_bytes})")

        directory = self.path.parent
        try:
            directory.mkdir(mode=0o700, parents=True, exist_ok=True)
            self._assert_safe_path()
            descriptor, temporary = tempfile.mkstemp(prefix=f".{self.path.name}.", dir=directory)
            try:
                with os.fdopen(descriptor, "wb") as handle:
                    os.fchmod(handle.fileno(), 0o600)
                    handle.write(raw)
                    handle.flush()
                    os.fsync(handle.fileno())
                os.replace(temporary, self.path)
                self._sync_directory(directory)
            except Exception:
                self._remove_temporary(temporary)
                raise
        except QueueStorageError:
            raise
        except OSError as error:
            raise QueueStorageError(f"custd: failed to save queue file {self.path}") from error

    def clear(self) -> None:
        self._assert_safe_path()
        if not self.path.exists():
            return
        try:
            self.path.unlink(missing_ok=True)
            self._sync_directory(self.path.parent)
        except OSError as error:
            raise QueueStorageError(f"custd: failed to clear queue file {self.path}") from error

    def _assert_safe_path(self) -> None:
        if self.path.is_symlink() or (self.path.exists() and not self.path.is_file()):
            raise QueueStorageError(f"custd: unsafe queue file path {self.path}")

    @staticmethod
    def _remove_temporary(path: str) -> None:
        try:
            os.unlink(path)
        except FileNotFoundError:
            pass

    @staticmethod
    def _sync_directory(directory: Path) -> None:
        descriptor = os.open(directory, os.O_RDONLY)
        try:
            os.fsync(descriptor)
        finally:
            os.close(descriptor)


class CustdClient:
    _REQUIRED_ENV_VARS: tuple[str, ...] = (
        "CUSTD_API_URL",
        "CUSTD_TOKEN_URL",
        "CUSTD_API_AUDIENCE",
        "CUSTD_APP_CLIENT_ID",
        "CUSTD_APP_CLIENT_SECRET",
        "CUSTD_ENVIRONMENT_ID",
    )

    def __init__(
        self,
        *,
        base_url: str,
        token: str | None = None,
        oauth: dict[str, Any] | None = None,
        retry: dict[str, Any] | None = None,
        batch: dict[str, Any] | None = None,
        queue: dict[str, Any] | None = None,
        compression: dict[str, Any] | None = None,
        environment: str | None = None,
        transport: Transport | None = None,
        admin_transport: AdminTransport | None = None,
        admin_stream_transport: AdminStreamTransport | None = None,
        timeout: float = 15,
        acting_company_slug: str | None = None,
        environment_id: str | None = None,
        issuer: str | None = None,
        application_audience: str | None = None,
        application_native_audience: str | None = None,
        error_write_key: str | None = None,
        jwks_url: str | None = None,
        jwks_fetcher: JWKSFetcher | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        # The client company a system administrator's requests target. Admin and billing routes read the
        # tenant from the companySlug query, so a call that names none gets this one (see
        # with_acting_company). The ingest cleanup-job calls read it only from a header and
        # send it as X-Custd-Effective-Company, which needs a support grant for that company.
        # Ordinary tenant callers leave it unset.
        self.acting_company_slug = (acting_company_slug or "").strip()
        assert_secure_or_local_http(self.base_url, "base_url")
        # One credential serves every environment, so this is the process
        # default for events that do not declare their own.
        validate_environment_value(environment or "")
        self.environment = environment
        self._oauth = oauth
        self._oauth_token: tuple[str, float] | None = None
        self._token_transport = (oauth or {}).get("transport") or fetch_oauth_token
        if oauth is not None:
            assert_secure_or_local_http(str(oauth.get("token_url", "")), "token_url")
            self._token_provider = self._producer_token
        elif token is not None:
            self._token_provider = lambda: token
        else:
            raise ValueError("custd: token or oauth config is required")
        self.retry = normalize_retry(retry)
        self.batch = batch
        queue_config = queue or {}
        self.queue_enabled = bool(queue_config.get("enabled", batch is not None))
        queue_storage: Any = queue_config.get("storage")
        if queue_storage is None and queue_config.get("path"):
            queue_storage = FileQueueStorage(
                queue_config["path"],
                max_bytes=int(queue_config.get("max_bytes", DEFAULT_QUEUE_MAX_BYTES)),
            )
        self.queue_storage: Any = queue_storage or MemoryQueueStorage()
        self.queue: list[EventEnvelope] = self.queue_storage.load() if self.queue_enabled else []
        self.max_queue_size = int(queue_config.get("max_queue_size", 1000))
        if self.max_queue_size <= 0:
            raise ValueError("custd: queue max_queue_size must be a positive integer")
        self.compression = normalize_compression(compression)
        # Every transport records the answer's request ID for record_metadata.
        self.transport = _recording_transport(transport or make_default_transport(self.compression))
        recorded_admin_transport = recording_admin_transport(admin_transport or default_admin_transport)
        self._application_transport = (
            recording_admin_transport(admin_transport) if admin_transport is not None else no_redirect_transport
        )
        self.timeout = timeout
        self.environment_id = (environment_id or "").strip()
        self.issuer = (issuer or "").strip()
        self.application_audience = (application_audience or "").strip()
        self.application_native_audience = (application_native_audience or "").strip()
        self.error_write_key = (error_write_key or "").strip()
        self.admin = AdminClient(
            self,
            recorded_admin_transport,
            recording_stream_transport(admin_stream_transport or default_admin_stream_transport),
        )
        self.provisioning = ProvisioningClient(self.admin)
        self.reporting = ReportingClient(self.admin)
        self.analytics = AnalyticsEventClient(self.admin)
        self.app_hosting = AppHostingClient(self.admin)
        self.storefronts = StorefrontClient(self.admin)
        self.parsers = ParserClient(self.admin)
        self.measurement = MeasurementClient(self.admin)
        self.files = FilesClient(self.admin)
        self.app_notifications = AppNotificationsClient(self.admin)
        self.accounting = AccountingClient(self.admin)
        self.reviews = ReviewsClient(self.admin)
        self.workflows = WorkflowsClient(self.admin)
        self.alerts = AlertsClient(self.admin)
        self.dashboards = DashboardsClient(self.admin)
        self.project_secrets = ProjectSecretsClient(self.admin)
        self.support = SupportClient(self.admin)
        self.account_help = AccountHelpClient(self.admin)
        self.app = AppClient(
            self,
            environment_id=self.environment_id,
            issuer=self.issuer,
            application_audience=self.application_audience,
            application_native_audience=self.application_native_audience,
            jwks_url=(jwks_url or "").strip(),
            jwks_fetcher=jwks_fetcher,
        )

    @classmethod
    def from_environment(
        cls,
        env: Mapping[str, str] | None = None,
        *,
        transport: Transport | None = None,
        admin_transport: AdminTransport | None = None,
        admin_stream_transport: AdminStreamTransport | None = None,
        token_transport: OAuthTokenTransport | None = None,
        jwks_fetcher: JWKSFetcher | None = None,
        timeout: float = 15,
    ) -> "CustdClient":
        """Build an application server client from the standard ``CUSTD_*`` environment variables.

        Names every missing required variable in a single ``ValueError`` so deployment drift is
        immediately actionable.
        """
        source: Mapping[str, str] = os.environ if env is None else env
        missing = [name for name in cls._REQUIRED_ENV_VARS if not str(source.get(name, "")).strip()]
        if missing:
            raise ValueError(f"custd: missing required environment variables: {', '.join(missing)}")

        oauth: dict[str, Any] = {
            "client_id": source["CUSTD_APP_CLIENT_ID"].strip(),
            "client_secret": source["CUSTD_APP_CLIENT_SECRET"].strip(),
            "token_url": source["CUSTD_TOKEN_URL"].strip(),
            "audience": source["CUSTD_API_AUDIENCE"].strip(),
        }
        if token_transport is not None:
            oauth["transport"] = token_transport

        return cls(
            base_url=source["CUSTD_API_URL"].strip(),
            oauth=oauth,
            transport=transport,
            admin_transport=admin_transport,
            admin_stream_transport=admin_stream_transport,
            timeout=timeout,
            environment_id=source["CUSTD_ENVIRONMENT_ID"].strip(),
            issuer=source.get("CUSTD_ISSUER", "").strip(),
            application_audience=source.get("CUSTD_APPLICATION_AUDIENCE", "").strip(),
            application_native_audience=source.get("CUSTD_APPLICATION_NATIVE_AUDIENCE", "").strip(),
            error_write_key=source.get("CUSTD_ERROR_WRITE_KEY", "").strip(),
            jwks_url=source.get("CUSTD_JWKS_URL", "").strip(),
            jwks_fetcher=jwks_fetcher,
        )

    def check_application_authority(self, request: ApplicationAuthorityRequest) -> ApplicationAuthorityDecision:
        """Read current authority using only the supplied application access token.

        Never mints or forwards the client's machine token. Does not replace offline signature,
        issuer, audience, group, or expiry checks.
        """
        token = request.access_token.strip()
        if not token:
            raise ValueError("custd: application access token is required")
        assert_secure_or_local_http(self.base_url, "base_url")
        url = self.base_url.removesuffix("/api/v1") + "/oauth/authority-check"
        headers = {
            "Content-Type": "application/json",
            "X-Custd-Sdk": IDENTITY,
            "Authorization": f"Bearer {token}",
        }
        result = self._application_transport("POST", url, {"accessToken": token}, headers, self.timeout)
        status = int(result["status"])
        body = result.get("body")
        if status >= 400:
            raise problem_request_error(status, body, "/oauth/authority-check")
        decoded = _decode_json_body(body)
        if not isinstance(decoded, dict):
            raise RequestError("custd: decode application authority decision: expected JSON object", status=status)
        authorized = decoded.get("authorized")
        reason = decoded.get("reason")
        if not isinstance(authorized, bool) or not isinstance(reason, str):
            raise RequestError("custd: application authority decision requires authorized and reason", status=status)
        return ApplicationAuthorityDecision(authorized=authorized, reason=reason)

    @classmethod
    def from_provisioned_producer(cls, credentials: dict[str, Any]) -> "CustdClient":
        """Build an event-producing client directly from a provisioned producer bundle."""
        if not credentials.get("client_secret") and not credentials.get("clientSecret"):
            raise ValueError("custd: provisioned producer bundle is missing the client secret")
        return cls(
            base_url=str(credentials.get("baseUrl", "")),
            oauth={
                "client_id": credentials.get("clientId", ""),
                "client_secret": credentials.get("clientSecret", ""),
                "token_url": credentials.get("tokenUrl", ""),
                "audience": credentials.get("audience", ""),
                "scopes": credentials.get("scopes", []),
            },
        )

    def ingest_event(self, event: EventEnvelope) -> TransportResult:
        prepared = prepare_event(event)
        validate_event(prepared)
        apply_environment_label(prepared, self.environment)
        return self._send_with_retry(prepared)

    def record_http_endpoint_timing(self, input_data: Mapping[str, Any]) -> TransportResult | None:
        from .http_endpoint_timing import record_http_endpoint_timing

        return record_http_endpoint_timing(self, input_data)

    def ingest_raw_lines(self, request: RawIngestRequest) -> RawIngestResult:
        """Upload raw, line-delimited content for the bound parser.

        X-Parser-UUID binds the parser exactly as direct collectors do. When a
        ``target`` is supplied its paired subClient/resource codes are appended
        as query parameters. A non-empty ``idempotencyKey`` is sent as the
        standard ``Idempotency-Key`` header, so a resend of the same request is
        deduplicated by the backend rather than landing twice. The route answers
        202 Accepted, so read ``processed``/``failed`` on the result rather than
        the status.

        A transport failure or an unusable 202 body cannot prove whether the
        upload landed, so it raises :class:`RawAcceptanceUnknownError` (which
        carries no retry guidance) rather than a retryable error: replaying the
        POST could double-land accepted records, and this method never retries
        automatically.
        """
        url, body = _raw_ingest_url_and_body(self.base_url, request)
        operation_key: str | None = request.get("idempotencyKey") or None
        headers = self._headers()
        headers["Content-Type"] = "text/plain; charset=utf-8"
        headers["X-Parser-UUID"] = request["parserUuid"]
        if operation_key:
            headers["Idempotency-Key"] = operation_key
        try:
            result = self.transport(url, body, headers, self.timeout)
        except RawAcceptanceUnknownError:
            raise
        except Exception as error:
            # A disconnect cannot prove whether the upload landed; offer no retry.
            raise RawAcceptanceUnknownError(operation_key) from error
        status = int(result["status"])
        if status in self.retry["retry_statuses"]:
            raise RawAcceptanceUnknownError(operation_key)
        if status >= 400:
            raise ingest_request_error(status, result.get("body"))
        return _decode_raw_ingest_result(result.get("body"), operation_key)

    def track(self, event: EventEnvelope) -> TransportResult | None:
        prepared = prepare_event(event)
        validate_event(prepared)
        apply_environment_label(prepared, self.environment)
        if not self.queue_enabled:
            return self._send_with_retry(prepared)

        self._enqueue(prepared)
        if self.batch is not None:
            max_batch_size = int(self.batch.get("max_batch_size", 0))
            if max_batch_size > 0 and len(self.queue) >= max_batch_size:
                self.flush()
        else:
            self.flush()
        return None

    def flush(self) -> None:
        if not self.queue_enabled or not self.queue:
            return

        max_batch_size = len(self.queue)
        if self.batch is not None:
            max_batch_size = int(self.batch.get("max_batch_size", max_batch_size))

        batch = self.queue[:max_batch_size]
        remaining = self.queue[max_batch_size:]

        try:
            self._send_batch_with_retry(batch)
        except BatchRequestError as error:
            self.queue = [
                event for event in batch if event.get("eventUuid") not in error.acknowledged_event_uuids
            ] + remaining
            self.queue_storage.save(self.queue)
            raise
        except Exception:
            self.queue = batch + remaining
            self.queue_storage.save(self.queue)
            raise

        self.queue = remaining
        self.queue_storage.save(self.queue)

    def close(self) -> None:
        self.flush()

    def _enqueue(self, event: EventEnvelope) -> None:
        if len(self.queue) >= self.max_queue_size:
            raise QueueFullError(f"custd: queue max_queue_size reached ({self.max_queue_size})")
        next_queue = [*self.queue, event]
        self.queue_storage.save(next_queue)
        self.queue = next_queue

    def _send_with_retry(self, event: EventEnvelope) -> TransportResult:
        max_attempts = int(self.retry["max_attempts"])
        attempt = 0
        while True:
            attempt += 1
            try:
                return self._send(event)
            except RetryableError:
                if attempt >= max_attempts:
                    raise
                time.sleep(backoff_delay(self.retry, attempt) / 1000)

    def _send_batch_with_retry(self, events: list[EventEnvelope]) -> TransportResult:
        max_attempts = int(self.retry["max_attempts"])
        attempt = 0
        while True:
            attempt += 1
            try:
                return self._send_batch(events)
            except RetryableError:
                if attempt >= max_attempts:
                    raise
                time.sleep(backoff_delay(self.retry, attempt) / 1000)

    def _send(self, event: EventEnvelope) -> TransportResult:
        result = self.transport(self._endpoint(), event, self._headers(), self.timeout)
        status = int(result["status"])
        if status in self.retry["retry_statuses"]:
            raise RetryableError(f"custd: retryable status {status}")
        if status >= 400:
            raise ingest_request_error(status, result.get("body"))
        return result

    def _send_batch(self, events: list[EventEnvelope]) -> TransportResult:
        result = self.transport(self._batch_endpoint(), {"events": events}, self._headers(), self.timeout)
        status = int(result["status"])
        if status in self.retry["retry_statuses"]:
            raise RetryableError(f"custd: retryable status {status}")
        if status >= 400:
            raise ingest_request_error(status, result.get("body"))

        body = result.get("body")
        if not (isinstance(body, str) and body):
            return result
        decoded = json.loads(body)
        if isinstance(decoded, dict):
            results = decoded.get("results")
            acknowledged = acknowledged_event_uuids(results, events)
            failure = batch_rejection_message(status, results)
            if failure is not None:
                raise BatchRequestError(failure, acknowledged)
            if isinstance(results, list) and len(acknowledged) != len(events):
                raise BatchRequestError("custd: batch response did not acknowledge every event", acknowledged)
            if decoded.get("success") is False and not isinstance(results, list):
                raise BatchRequestError("custd: batch request failed without per-event results", set())
            return result
        raise BatchRequestError("custd: batch response was not a JSON object", set())

    def _endpoint(self) -> str:
        return self.base_url + INGEST_ENDPOINT

    def _batch_endpoint(self) -> str:
        return self.base_url + INGEST_BATCH_ENDPOINT

    def _headers(self) -> dict[str, str]:
        return {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self._token_provider()}",
            "X-Custd-Sdk": IDENTITY,
        }

    def _producer_token(self) -> str:
        now = time.time()
        if self._oauth_token is not None and self._oauth_token[1] > now + 30:
            return self._oauth_token[0]
        oauth = self._oauth or {}
        request = {
            "grant_type": "client_credentials",
            "client_id": oauth.get("client_id", ""),
            "client_secret": oauth.get("client_secret", ""),
            "audience": oauth.get("audience", ""),
            "scope": " ".join(oauth.get("scopes", [])),
        }
        token = self._token_transport(str(oauth.get("token_url", "")), request, self.timeout)
        access_token = token.get("access_token")
        if not access_token:
            raise RequestError("custd: token response missing access_token")
        expires_at = now + int(token.get("expires_in", 300))
        self._oauth_token = (str(access_token), expires_at)
        return str(access_token)


# The ingest routes that read their tenant only from a header, so the acting company goes there.
CLEANUP_JOBS_PATH = "/api/v1/cleanup/jobs"
EFFECTIVE_COMPANY_HEADER = "X-Custd-Effective-Company"

# The admin-api and billing routes that select their tenant with the companySlug query.
ACTING_COMPANY_ROUTES = (
    "/api/v1/admin/",
    "/api/v1/domains",
    "/api/v1/site-domains",
    "/api/v1/sites/",
    "/api/v1/error-issues",
    "/api/v1/error-sourcemaps",
    "/api/v1/releases/",
    "/api/v1/releases/commits",
    "/api/v1/notification-destinations",
    "/api/v1/billing/",
    "/api/v1/storefronts/",
)


def redacted_provisioned_producer(credentials: dict[str, Any]) -> dict[str, Any]:
    """Return the display-safe view of a provisioned producer bundle.

    Omits the client secret so the result is safe to render on dashboards.
    """
    return {key: value for key, value in credentials.items() if key != "clientSecret"}


BATCH_REJECTION_LIST_LIMIT = 10


def acknowledged_event_uuids(results: Any, events: list[EventEnvelope]) -> set[str]:
    if not isinstance(results, list):
        return set()
    expected = {
        event["eventUuid"] for event in events if isinstance(event.get("eventUuid"), str) and event["eventUuid"]
    }
    acknowledged: set[str] = set()
    for result in results:
        if not isinstance(result, dict) or result.get("success") is not True:
            continue
        event_uuid = result.get("eventUuid") or result.get("event_uuid")
        if isinstance(event_uuid, str) and event_uuid in expected:
            acknowledged.add(event_uuid)
    return acknowledged


def batch_rejection_message(status: int, results: Any) -> str | None:
    """Return an error message when a batch carries failed per-event results.

    Each result is {eventUuid|event_uuid, success, status, error?} where error
    is an RFC 9457 problem object (or a plain string). Returns None when every
    result succeeded.
    """
    if not isinstance(results, list):
        return None
    failed = [r for r in results if isinstance(r, dict) and r.get("success") is False]
    if not failed:
        return None

    parts = [describe_failed_result(result, status) for result in failed[:BATCH_REJECTION_LIST_LIMIT]]
    if len(failed) > BATCH_REJECTION_LIST_LIMIT:
        parts.append(f"+{len(failed) - BATCH_REJECTION_LIST_LIMIT} more")
    return f"custd: batch rejected {len(failed)} of {len(results)} event(s): {'; '.join(parts)}"


def describe_failed_result(result: dict[str, Any], status: int) -> str:
    event_uuid = result.get("eventUuid") or result.get("event_uuid") or "unknown"
    result_status = result.get("status") or status
    reason = describe_result_error(result.get("error"))
    return f"{event_uuid} [status {result_status}] {reason}"


def describe_result_error(error: Any) -> str:
    if isinstance(error, dict):
        title = error.get("title")
        detail = error.get("detail")
        parts = [str(value) for value in (title, detail) if value]
        if parts:
            return ": ".join(parts)
    if isinstance(error, str) and error:
        return error
    return "no error detail"


def validate_event(event: EventEnvelope) -> None:
    missing: list[str] = []
    for field in (
        "eventUuid",
        "eventTypeSlug",
        "schemaVersion",
        "timestamp",
        "sessionId",
        "anonymousId",
        "context",
        "payload",
    ):
        if event.get(field) in (None, ""):
            missing.append(field)

    raw_context = event.get("context")
    context = raw_context if isinstance(raw_context, dict) else {}
    raw_device = context.get("device")
    device = raw_device if isinstance(raw_device, dict) else {}
    if not device.get("type"):
        missing.append("context.device.type")

    if missing:
        raise ValidationError(f"custd: missing required fields: {', '.join(missing)}")
    validate_environment_value(str(event.get("environment") or ""))
    validate_event_labels(event)


def validate_event_labels(event: EventEnvelope) -> None:
    if "resolvedLabels" in event or "vocabularyFingerprint" in event:
        raise ValidationError("custd: server-owned label fields are not accepted")
    if "labels" not in event:
        return
    labels = event["labels"]
    if not isinstance(labels, dict) or not all(
        isinstance(key, str) and isinstance(value, str) for key, value in labels.items()
    ):
        raise ValidationError("custd: labels must be an object of strings")
    if len(labels) > 16:
        raise ValidationError("custd: labels may contain at most 16 entries")
    for key, value in labels.items():
        if len(key.encode("utf-8")) > 64 or EVENT_LABEL_KEY_PATTERN.fullmatch(key) is None or key.startswith("custd."):
            raise ValidationError(f"custd: labels.{key} has an invalid key")
        if not value or value != value.strip() or len(value.encode("utf-8")) > 128:
            raise ValidationError(f"custd: labels.{key} has an invalid value")


ENVIRONMENT_LABEL_KEY = "custd.environment"
UNCLASSIFIED_ENVIRONMENT = "unclassified"
ENVIRONMENT_VALUE_PATTERN = re.compile(r"^[a-z][a-z0-9-]{0,31}$")


def validate_environment_value(value: str) -> None:
    """Check a declared environment against the contract ingest applies."""
    if not value:
        return
    if value != value.strip() or ENVIRONMENT_VALUE_PATTERN.fullmatch(value) is None:
        raise ValidationError(
            f"custd: environment {value!r} must be lowercase letters, digits and hyphens, at most 32 characters"
        )
    if value == UNCLASSIFIED_ENVIRONMENT:
        raise ValidationError("custd: environment 'unclassified' is reserved")


def apply_environment_label(event: EventEnvelope, client_environment: str | None) -> None:
    """Stamp the effective environment onto the envelope labels.

    An event-level declaration wins over the client default, and a label the
    caller already set is never overwritten. This runs after label validation
    because the label key is reserved: callers declare the environment through
    the field, not through labels.
    """
    effective = str(event.get("environment") or client_environment or "")
    if not effective:
        return
    labels = event.get("labels")
    if not isinstance(labels, dict):
        labels = {}
        event["labels"] = labels
    labels.setdefault(ENVIRONMENT_LABEL_KEY, effective)


def prepare_event(event: EventEnvelope) -> EventEnvelope:
    prepared = dict(event)
    prepared["eventUuid"] = prepared.get("eventUuid") or str(uuid.uuid4())
    prepared["sessionId"] = prepared.get("sessionId") or str(uuid.uuid4())
    prepared["anonymousId"] = prepared.get("anonymousId") or str(uuid.uuid4())
    return prepared


def create_dogfood_event(input: dict[str, Any]) -> EventEnvelope:
    missing = [
        name
        for name in (
            "eventTypeSlug",
            "schemaVersion",
            "sourceSystem",
            "sourceCompany",
            "environment",
        )
        if input.get(name) in (None, "")
    ]
    if missing:
        raise ValidationError(f"custd: missing dogfood fields: {', '.join(missing)}")

    payload = sanitize_dogfood_payload(dict(input.get("payload") or {}))
    payload["sourceSystem"] = input["sourceSystem"]
    payload["sourceCompany"] = input["sourceCompany"]
    payload["environment"] = input["environment"]
    payload["schemaVersion"] = input["schemaVersion"]
    if input.get("correlationId"):
        payload["correlationId"] = input["correlationId"]

    event: EventEnvelope = {
        "eventTypeSlug": input["eventTypeSlug"],
        "schemaVersion": input["schemaVersion"],
        "timestamp": iso_now(),
        "context": {"device": {"type": "server"}},
        "payload": payload,
    }
    if input.get("companySlug"):
        event["companySlug"] = input["companySlug"]
    return prepare_event(event)


DOGFOOD_PROTECTED_PAYLOAD_FIELDS = {
    "sourcesystem",
    "sourcecompany",
    "environment",
    "schemaversion",
    "correlationid",
}
DOGFOOD_FORBIDDEN_PAYLOAD_FIELDS = {
    "apikey",
    "authorization",
    "password",
    "rawapiresponse",
    "token",
    "signedurl",
    "rawprompt",
    "oauthcode",
    "devicesecret",
    "providercredential",
}


def sanitize_dogfood_payload(payload: dict[str, Any]) -> dict[str, Any]:
    cleaned: dict[str, Any] = {}
    for key, value in payload.items():
        if not dogfood_payload_field_allowed(key):
            continue
        if isinstance(value, dict):
            cleaned[key] = sanitize_dogfood_payload(value)
        else:
            cleaned[key] = value
    return cleaned


def dogfood_payload_field_allowed(key: str) -> bool:
    normalized = key.lower().replace("_", "")
    return normalized not in DOGFOOD_PROTECTED_PAYLOAD_FIELDS and normalized not in DOGFOOD_FORBIDDEN_PAYLOAD_FIELDS


def iso_now() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def fetch_oauth_token(token_url: str, form: dict[str, Any], timeout: float) -> dict[str, Any]:
    client_id = str(form.get("client_id", ""))
    client_secret = str(form.get("client_secret", ""))
    basic = base64.b64encode(f"{client_id}:{client_secret}".encode()).decode("ascii")
    body = urllib.parse.urlencode(
        {key: value for key, value in form.items() if value and key not in {"client_id", "client_secret"}}
    ).encode("utf-8")
    request = urllib.request.Request(
        token_url,
        data=body,
        headers={
            "Content-Type": "application/x-www-form-urlencoded",
            "Authorization": f"Basic {basic}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            decoded = json.loads(response.read().decode("utf-8"))
            return decoded if isinstance(decoded, dict) else {}
    except urllib.error.HTTPError as err:
        raise RequestError(f"custd: token request failed with status {err.code}") from err
    except urllib.error.URLError as err:
        raise RetryableError(f"custd: token request failed: {err}") from err


def normalize_retry(retry: dict[str, Any] | None) -> dict[str, Any]:
    retry = retry or {}
    return {
        "max_attempts": int(retry.get("max_attempts", 3)),
        "base_delay_ms": int(retry.get("base_delay_ms", 200)),
        "max_delay_ms": int(retry.get("max_delay_ms", 2000)),
        "jitter": float(retry.get("jitter", 0.2)),
        "retry_statuses": tuple(retry.get("retry_statuses", DEFAULT_RETRY_STATUSES)),
    }


def backoff_delay(retry: dict[str, Any], attempt: int) -> int:
    base = retry["base_delay_ms"]
    capped = min(base * (2 ** (attempt - 1)), retry["max_delay_ms"])
    jitter = capped * retry["jitter"] * (random.random() * 2 - 1)
    return max(0, int(capped + jitter))


def normalize_compression(compression: dict[str, Any] | None) -> dict[str, Any]:
    compression = compression or {}
    return {
        "enabled": bool(compression.get("enabled", True)),
        "threshold_bytes": int(compression.get("threshold_bytes", DEFAULT_COMPRESSION_THRESHOLD_BYTES)),
    }


def make_default_transport(compression: dict[str, Any]) -> Transport:
    def transport(
        url: str,
        event: TransportBody,
        headers: dict[str, str],
        timeout: float,
    ) -> TransportResult:
        # A raw upload is sent verbatim; only JSON events are compressed.
        if isinstance(event, bytes | bytearray):
            body = bytes(event)
        else:
            body = json.dumps(event).encode("utf-8")
            if compression["enabled"] and len(body) >= compression["threshold_bytes"]:
                body = gzip.compress(body)
                headers = {**headers, "Content-Encoding": "gzip"}
        request = urllib.request.Request(url, data=body, headers=headers, method="POST")
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return {
                    "status": response.status,
                    "body": response.read().decode("utf-8"),
                    "headers": dict(response.headers.items()),
                }
        except urllib.error.HTTPError as err:
            return {"status": err.code, "body": err.read().decode("utf-8"), "headers": dict(err.headers.items())}
        except urllib.error.URLError as err:
            raise RetryableError(f"custd: request failed: {err}") from err

    return transport


default_transport = make_default_transport(normalize_compression(None))


class AdminClient(AdminCalls):
    """The administration API. Every client of the package sends its signed-in calls through this one."""

    def __init__(self, client: CustdClient, transport: AdminTransport, stream_transport: AdminStreamTransport) -> None:
        super().__init__(self)
        self._client = client
        self._transport = transport
        self._stream_transport = stream_transport
        self.tenants = TenantAdminClient(self)
        self.oauth_clients = OAuthClientAdminClient(self)
        self.sites = SiteAdminClient(self)
        self.measurement = MeasurementAdminClient(self)
        self.schemas = SchemaAdminClient(self)
        self.tenant_storage = TenantStorageClient(self)
        self.subject_exports = SubjectExportClient(self)
        self.privacy_erasures = PrivacyErasureClient(self)
        self.retention = RetentionClient(self)
        self.offboarding = OffboardingClient(self)
        self.predictions = PredictionAdminClient(self)
        self.data_labels = DataLabelAdminClient(self)
        self.data_scopes = DataScopeAdminClient(self)
        self.reporting_packs = ReportingPacksAdminClient(self)
        self.time_plans = TimePlanAdminClient(self)
        self.audit = AuditAdminClient(self)
        self.usage = UsageAdminClient(self)
        self.site_domains = SiteDomainAdminClient(self)
        self.auth_projects = AuthProjectAdminClient(self)
        self.workflow_timings = WorkflowTimingAdminClient(self)
        self.users = AdminUserAdminClient(self)
        self.impersonation = ImpersonationAdminClient(self)
        self.oauth_client_admissions = OAuthClientAdmissionAdminClient(self)
        self.uncertainty_models = UncertaintyModelAdminClient(self)
        self.company_roles = CompanyRoleAdminClient(self)
        self.superusers = SuperuserAdminClient(self)
        self.privacy = PrivacyAdminClient(self)
        self.ingest = IngestAdminClient(self)
        self.system = SystemAdminClient(self)
        self.rls = RLSAdminClient(self)
        self.environment_policy = EnvironmentPolicyAdminClient(self)
        self.sdk_usage = SDKUsageAdminClient(self)
        self.storage_alerts = StorageAlertAdminClient(self)
        self.accounting_evidence = AccountingEvidenceAdminClient(self)
        self.event_types = EventTypeAdminClient(self)
        self.ingest_claims = IngestClaimAdminClient(self)
        self.tenant_manifest = TenantManifestAdminClient(self)
        self.error_issues = ErrorIssueAdminClient(self)
        self.managed_audit = ManagedAuditAdminClient(self)
        self.webhooks = NotificationWebhookAdminClient(self)
        self.notification_destinations = NotificationDestinationAdminClient(self)
        self.email_relay = EmailRelayAdminClient(self)
        self.mcp_approvals = MCPApprovalAdminClient(self)
        self.campaign_email = CampaignEmailAdminClient(self)
        self.schema_actions = SchemaActionAdminClient(self)
        self.machine_access = MachineAccessAdminClient(self)
        self.protected_domains = ProtectedDomainAdminClient(self)
        self.protected_domain_sync = ProtectedDomainSyncClient(self)
        self.domains = CompanyDomainAdminClient(self)
        self.domain_releases = DomainReleaseAdminClient(self)

    def exchange(
        self,
        method: str,
        path: str,
        body: dict[str, Any] | bytes | None = None,
        headers: Mapping[str, str] | None = None,
        options: AdminRequestOptions | None = None,
    ) -> TransportResult:
        """Send one authenticated call and return the raw answer."""
        sent = self._option_headers(options)
        company = self._client.acting_company_slug
        if company and path.startswith(CLEANUP_JOBS_PATH):
            sent[EFFECTIVE_COMPANY_HEADER] = company
        url = self._client.base_url.removesuffix("/api/v1") + with_acting_company(company, path)
        return self._transport(method, url, body, {**sent, **(headers or {})}, self._option_timeout(options))

    def request(
        self,
        method: str,
        path: str,
        payload: dict[str, Any] | None = None,
        options: AdminRequestOptions | None = None,
    ) -> Any:
        """Send a call this package has no method for; ``path`` follows ``/api/v1/admin``."""
        return send(self, method, "/api/v1/admin" + path, body=payload, options=options)

    def open_stream(self, path: str) -> AdminStream:
        """GET ``path`` and return the accepted answer unread; the caller closes its body.

        An error answer is read (bounded), closed and raised as the request error.
        """
        stream = self.stream(path)
        if stream.status < 400:
            return stream
        raise problem_request_error(stream.status, read_refusal(stream), "download")

    def stream(self, path: str) -> AdminStream:
        """GET ``path`` and return its answer unread, whatever its status; the caller closes its body."""
        return self._stream_transport(
            "GET",
            self._client.base_url.removesuffix("/api/v1") + with_acting_company(self._client.acting_company_slug, path),
            self._client._headers(),
            self._client.timeout,
        )

    def download_error_issue_export(self, export_uuid: str, *, company_slug: str | None = None) -> bytes:
        """Download a completed error issue export archive."""
        path = f"/api/v1/error-issues/exports/{segment(export_uuid)}/download"
        return answer_bytes(self.exchange("GET", path + query_string({"companySlug": company_slug})), path)

    def _option_headers(self, options: AdminRequestOptions | None) -> dict[str, str]:
        headers = self._client._headers()
        options = options or {}
        idempotency_key = options.get("idempotency_key")
        if isinstance(idempotency_key, str) and idempotency_key.strip():
            headers["Idempotency-Key"] = idempotency_key.strip()
        owning_user_uuid = options.get("owning_user_uuid")
        if isinstance(owning_user_uuid, str) and owning_user_uuid.strip():
            headers["X-Custd-Owning-User-UUID"] = owning_user_uuid.strip()
        return headers

    def _option_timeout(self, options: AdminRequestOptions | None) -> float:
        override = (options or {}).get("timeout")
        if override is None:
            return self._client.timeout
        if isinstance(override, bool) or override <= 0:
            raise ValueError("custd: request timeout must be positive")
        return float(override)


class ProvisioningClient:
    """Data spaces, their producers and the slugs reserved for them."""

    def __init__(self, admin: AdminClient) -> None:
        self.data_spaces = DataSpaceProvisioningClient(admin)
        self.producers = ProducerProvisioningClient(admin)
        self.reservations = ProducerReservationsClient(admin)


def _decode_json_body(body: object) -> object:
    if isinstance(body, bytes):
        body = body.decode("utf-8")
    if isinstance(body, str):
        if not body.strip():
            return None
        try:
            return json.loads(body)
        except json.JSONDecodeError as err:
            raise RequestError("custd: decode application authority decision: invalid JSON") from err
    return body


def with_acting_company(company: str, path: str) -> str:
    """Name the configured acting company in ``path``'s companySlug query when the call names none.

    This is ordinary tenant selection, so it never adds the support-context header.
    """
    route, _, query = path.partition("?")
    if not company or not route.startswith(ACTING_COMPANY_ROUTES):
        return path
    if route.startswith("/api/v1/sites/") and route.endswith("/config"):
        return path
    if any(key == "companySlug" and value for key, value in urllib.parse.parse_qsl(query)):
        return path
    return path + ("&" if query else "?") + urllib.parse.urlencode({"companySlug": company})
