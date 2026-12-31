"""Route and decode conformance of the Python SDK against the Custd operation snapshot.

ROUTES has one case per operation the SDK implements. Each case calls the public method through the
default urllib transports with urlopen patched, and asserts the HTTP method and path it sends. The
keys must equal contract-fixtures/api/coverage/python.json, so that file never claims more than this
test proves. Every required query parameter in the snapshot must be sent by the route case, and
every declared one by the route case, the acting company or a QUERY_CASES call. A JSON body must
carry every required field in the snapshot and none it does not list. NULL_LISTS proves
that a JSON null list in a minimal example comes back as an empty list. test_response_fields.py
decodes every example and checks each response DTO's fields.
"""

import contextlib
import io
import json
import pathlib
import re
import sys
import unittest
from collections.abc import Callable
from datetime import timedelta
from typing import Any, NamedTuple
from unittest import mock
from urllib.parse import parse_qsl, urlsplit

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import (
    TELEMETRY_DEFAULT_TIME,
    CustdClient,
    PutProjectSecretRequest,
    RequestError,
    SiteDMARCReportRequest,
    SiteMailComplaintRequest,
    SitePostmasterReadingRequest,
)
from custd.admin_site_status_page import (
    confirm_public_status_page_subscription,
    read_public_status_page,
    subscribe_to_public_status_page,
    unsubscribe_from_public_status_page,
)
from custd.admin_timeplans import (
    TimePlanAnnotationInput,
    TimePlanCommandRequest,
    TimePlanDefinition,
    TimePlanDefinitionBlock,
    TimePlanDraftRequest,
    TimePlanDraftRevisionRequest,
    TimePlanRedactionRequest,
    TimePlanRevisionRequest,
    TimePlanRunRequest,
)
from custd.app_discovery import read_app_discovery
from custd.app_profile import CurrentAppProfileClient
from custd.auth_domain_monitoring import read_auth_domain_monitoring_inventory
from custd.ingest_operations import (
    ErrorCaptureClient,
    MobileErrorCaptureClient,
    collect_event,
    collect_events,
)
from custd.shared_dashboards import query_shared_dashboard_panel, read_shared_dashboard
from custd.shared_site_reports import read_shared_site_report
from custd.site_ai_owner import SiteAIOwnerClient, redeem_site_ai_owner_handoff
from custd.site_monitor_reports import (
    SiteMonitorDestination,
    get_private_uptime_work,
    submit_private_uptime,
    submit_site_heartbeat,
)

API = pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures" / "api"
BASE_URL = "http://localhost:8080"
U = "11111111-1111-4111-8111-111111111111"
TARGET = {"projectId": U, "environmentId": U, "directoryId": U, "providerSubject": U}
OPT: Any = {"idempotency_key": "idem-key-0001"}
GRANT: Any = {
    "principal": {"kind": "human", "userUuid": U},
    "target": {"kind": "sub_client", "scopeUuid": U},
    "action": "read",
}
PARSER: Any = {
    "code": "nginx",
    "name": "Nginx",
    "parserType": "regex",
    "pattern": "(?P<path>.*)",
    "timestampFormat": "rfc3339",
    "fieldMapping": {},
}
EVENT: Any = {
    "eventUuid": U,
    "eventTypeSlug": "page_view",
    "schemaVersion": 1,
    "timestamp": "2026-11-01T00:00:00Z",
    "sessionId": "session-1",
    "anonymousId": "anonymous-1",
    "companySlug": "acme",
    "context": {"device": {"type": "desktop"}},
    "payload": {"path": "/"},
}
SCHEMA: Any = {
    "slug": "page_view",
    "name": "Page view",
    "version": "1.0.0",
    "jsonSchema": "{}",
    "enabled": True,
    "isActive": True,
}
HEARTBEAT: Any = {"name": "nightly", "schedule": {"cron": "0 2 * * *", "graceMinutes": 10, "timezone": "UTC"}}
MAINTENANCE: Any = {"windowUuid": U, "startsAt": "2026-11-01T00:00:00Z", "endsAt": "2026-11-01T01:00:00Z"}
IMAGE_OVERRIDE: Any = {
    "component": "hydra",
    "imageDigest": "sha256:0",
    "incidentReference": "INC-1",
    "expiresAt": "2026-11-01T00:00:00Z",
}
TIMING_OBSERVATION: Any = {
    "workflowKey": "deploy",
    "externalRunId": "run-1",
    "idempotencyKey": "deploy-run-1-started",
    "fact": {"kind": "run_started", "occurredAt": "2026-11-01T00:00:00Z"},
}
TIMING_DECLARATION: Any = {"workflowKey": "deploy", "name": "Deploy", "steps": []}
PROFILE_UPDATE: Any = {"values": [{"fieldKey": "name", "value": "Ada"}]}
APP_SIGN_IN: Any = {"mode": "open", "expectedRevision": 1}
ENTITLEMENT: Any = {"enabled": True, "maxActiveDataSpaces": 1, "maxActiveProducersPerDataSpace": 1}
STORAGE_LIMIT: Any = {
    "includedStorageBytes": 1,
    "purchasedStorageBytes": 0,
    "warnPercent": 80,
    "hardLimitEnabled": False,
}


ERROR_EVENT: Any = {
    "platform": "javascript",
    "exceptionType": "TypeError",
    "frames": [{"filename": "app.js", "lineno": 1}],
    "mode": "handled",
}


TELEMETRY_WINDOW: Any = {"from": "2026-11-01T00:00:00Z", "to": "2026-11-02T00:00:00Z"}
TRACE_FILTER: Any = {
    **TELEMETRY_WINDOW,
    "serviceName": "api",
    "httpRoute": "",
    "minDurationMs": 0,
    "errorsOnly": False,
    "limit": 10,
    "cursor": "",
}
LOG_FILTER: Any = {
    **TELEMETRY_WINDOW,
    "serviceName": "api",
    "severity": "",
    "traceId": "",
    "route": "",
    "contains": "",
    "limit": 10,
    "cursor": "",
}
LOG_CONTEXT: Any = {
    "serviceName": "api",
    "traceId": "",
    "anchor": "2026-11-01T00:00:00Z",
    "window": timedelta(0),
    "limit": 10,
}
INCIDENT: Any = {
    **TELEMETRY_WINDOW,
    "traceId": "",
    "issueUuid": U,
    "siteUuid": U,
    "service": "api",
    "route": "",
}
SAVED_QUERY: Any = {
    "queryUuid": "",
    "queryName": "Errors",
    "signalKind": "logs",
    "filter": {"severity": "error"},
    "createdAt": TELEMETRY_DEFAULT_TIME,
    "updatedAt": TELEMETRY_DEFAULT_TIME,
}
MOBILE_REPORT: Any = {
    "platform": "ios",
    "exceptionType": "TypeError",
    "frames": [{"filename": "src/app.js", "lineno": 1}],
    "mode": "unhandled",
    "environment": "production",
}


def _mobile_error_capture() -> MobileErrorCaptureClient:
    return MobileErrorCaptureClient(BASE_URL, mobile_key="site_mk_" + "k" * 32)


def _monitor(prefix: str) -> SiteMonitorDestination:
    return SiteMonitorDestination(base_url=BASE_URL, report_path=f"{prefix}acme/{U}", write_token="w" * 64)


def _ai_owner() -> SiteAIOwnerClient:
    return SiteAIOwnerClient({"origin": BASE_URL, "cookie": "c" * 26})


AUDIENCE_GRANT: Any = {"directoryId": U, "organisationId": U, "audience": "https://api.example.com"}
DATA_LABEL: Any = {
    "displayName": "Domain",
    "description": "Business domain",
    "intendedUse": "Reporting",
    "sensitivity": "internal",
    "propagationPolicy": "none",
    "allowedScopes": ["event_type"],
    "synonyms": [],
}
MEASUREMENT_SERIES: Any = {
    "seriesCode": "s1",
    "name": "Signups",
    "unitSlug": "count",
    "completionDirection": "up",
    "source": "manual",
}
MEASUREMENT_TARGET: Any = {"targetCode": "t1", "name": "Goal", "targetValue": 100, "state": "active"}
TIME_PLAN = TimePlanDefinition(
    horizonMs=3_600_000,
    redistributionMode="proportional",
    blocks=[
        TimePlanDefinitionBlock(uuid=U, semanticKey="build", title="Build", basis="absolute", durationMs=3_600_000)
    ],
)
REPORT_QUERY: Any = {"template": "overview", "metrics": ["events"]}
PACK: Any = {"key": "web", "displayName": "Web", "version": 1}
PACK_PREVIEW: Any = {"tenantSlug": "acme", "definition": PACK, "query": REPORT_QUERY}
COMPLETED_RUN: Any = {"contractVersion": "1", "identity": {"runId": U, "planId": U}}
STATUS_DRAFT: Any = {"title": "Acme status", "components": [{"domainUuid": U, "label": "Website"}]}
SCHEMA_DRAFT: Any = {
    "tenantSlug": "acme",
    "eventTypeSlug": "page_view",
    "dialect": "https://json-schema.org/draft/2020-12/schema",
    "schemaJson": "{}",
}
JOURNEY: Any = {"name": "Welcome", "definition": {"entry": {"kind": "subscribed"}, "steps": []}}
CAMPAIGN_RUN: Any = {"id": U, "scheduledAt": "2026-11-01T00:00:00Z", "campaign": {"revision": "r1", "values": {}}}
PROTECTED_DOMAIN: Any = {"name": "example.com", "reason": "Bank"}
AI_HANDOFF: Any = {"code": "c" * 26, "redeemUrl": BASE_URL + "/api/v1/site-ai-owner/redeem"}
AI_SETTINGS: Any = {"aiMode": "off", "monthlyCapUsdMicros": 0}
HEARTBEAT_REPORT: Any = {"scheduledFor": "2026-11-20T06:00:00Z", "outcome": "succeeded"}
UPTIME_REPORT: Any = {"reportUuid": U, "observedAt": "2026-11-01T00:00:00Z", "responseMs": 1}
HEARTBEAT_REPORTS = "/api/v1/site-heartbeat-reports/"
UPTIME_REPORTS = "/api/v1/site-private-uptime-reports/"


def _error_capture() -> ErrorCaptureClient:
    return ErrorCaptureClient(BASE_URL, write_key="site_pk_" + "k" * 32, environment="production")


def _profile() -> CurrentAppProfileClient:
    return CurrentAppProfileClient(BASE_URL, "user-token")


# Errors a decoder raises when the fake {} body is not a valid response. The request was already
# sent, which is all a route case asserts; a validation error before sending leaves no request.
DECODE_ERRORS = (ValueError, KeyError, AttributeError, RequestError)


class RouteCase(NamedTuple):
    path: str
    call: Callable[[CustdClient], object]
    # Only for an ANY operation: the method the SDK sends.
    method: str | None = None


class FakeResponse:
    status = 200
    headers: dict[str, str] = {}

    def __init__(self, body: bytes) -> None:
        self.stream = io.BytesIO(body)

    def read(self, size: int | None = -1) -> bytes:
        return self.stream.read(size)

    def close(self) -> None:
        self.stream.close()

    def __enter__(self) -> "FakeResponse":
        return self

    def __exit__(self, *_: object) -> bool:
        return False


class RecordingUrlopen:
    def __init__(self, body: bytes = b"{}") -> None:
        self.body = body
        self.requests: list[tuple[str, str]] = []
        self.bodies: list[bytes] = []

    def __call__(self, request: Any, timeout: float | None = None) -> FakeResponse:
        self.requests.append((request.get_method(), request.full_url))
        self.bodies.append(request.data or b"")
        return FakeResponse(self.body)


def _track_in_batch() -> object:
    client = CustdClient(base_url=BASE_URL, token="token", batch={"max_batch_size": 1})
    return client.track(dict(EVENT))


APP_HOSTING_ROUTE = "/api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}"
APP_HOSTING_ENV: Any = {"companySlug": "acme", "projectEnvironmentUuid": "env-1"}

DMARC_REPORT: SiteDMARCReportRequest = {
    "reportKey": "google-1",
    "policyDomain": "example.com",
    "reporter": "google.com",
    "periodStart": "2026-12-07T00:00:00Z",
    "periodEnd": "2026-12-08T00:00:00Z",
    "sources": [],
}

MAIL_COMPLAINT_REPORT: SiteMailComplaintRequest = {
    "reportKey": "yahoo-1",
    "provider": "yahoo",
    "incidents": 3,
    "reportedDomains": ["mail.example.com"],
    "reportedAt": "2026-12-12T09:30:00Z",
}

POSTMASTER_READING: SitePostmasterReadingRequest = {
    "metricDate": "2026-12-11",
    "status": "ok",
    "spamRate": 0.002,
    "polledAt": "2026-12-12T10:00:00Z",
}

ACCOUNTING_MAPPING: Any = {
    "delimiter": ",",
    "columns": ["Date", "Amount"],
    "hasHeader": True,
    "day": {"column": 0, "format": "YYYY-MM-DD"},
    "money": {"style": "signed", "decimalMark": ".", "amount": 1},
    "text": {},
}
ACCOUNTING_INVOICE: Any = {
    "reference": "inv-1",
    "number": "INV-1",
    "clientName": "Example Client",
    "currency": "ZAR",
    "owed": "100.00",
    "revision": 1,
}

ROUTES: dict[str, RouteCase] = {
    f"app-delivery PUT {APP_HOSTING_ROUTE}/declaration": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/declaration",
        lambda c: c.app_hosting.declare(
            APP_HOSTING_ENV,
            {
                "server": {
                    "repositorySelectionUuid": "sel-1",
                    "runCommand": ["node", "server.js"],
                    "runtime": "node",
                    "healthPath": "/health",
                    "resources": {"cpuRequestMillicores": 100, "memoryRequestMib": 128},
                    "port": 8080,
                }
            },
        ),
    ),
    "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments",
        lambda c: c.app_hosting.list("acme"),
    ),
    f"app-delivery PUT {APP_HOSTING_ROUTE}/secrets/{{name}}": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/secrets/API_KEY",
        lambda c: c.app_hosting.set_secret(APP_HOSTING_ENV, "API_KEY", "value"),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/server-credential": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/server-credential",
        lambda c: c.app_hosting.give_server_credential(APP_HOSTING_ENV),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/github": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/github",
        lambda c: c.app_hosting.github(APP_HOSTING_ENV),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/declaration": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/declaration",
        lambda c: c.app_hosting.declaration(APP_HOSTING_ENV),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/github/repository": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/github/repository",
        lambda c: c.app_hosting.repository(APP_HOSTING_ENV),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/deploys": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/deploys",
        lambda c: c.app_hosting.deploy(APP_HOSTING_ENV),
    ),
    f"app-delivery DELETE {APP_HOSTING_ROUTE}": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1",
        lambda c: c.app_hosting.remove(APP_HOSTING_ENV, "env-1"),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/status": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/status",
        lambda c: c.app_hosting.status(APP_HOSTING_ENV),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/logs": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/logs",
        lambda c: c.app_hosting.logs(APP_HOSTING_ENV),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/resources": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/resources",
        lambda c: c.app_hosting.resources(APP_HOSTING_ENV),
    ),
    "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environment-limit": RouteCase(
        "/api/v1/app-hosting/companies/acme/environment-limit",
        lambda c: c.app_hosting.environment_limit("acme"),
    ),
    "app-delivery PUT /api/v1/app-hosting/companies/{companySlug}/environment-limit": RouteCase(
        "/api/v1/app-hosting/companies/acme/environment-limit",
        lambda c: c.app_hosting.set_environment_limit("acme", {"limit": 3}),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/database-exports": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/database-exports",
        lambda c: c.app_hosting.request_database_export(APP_HOSTING_ENV),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/database-exports": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/database-exports",
        lambda c: c.app_hosting.database_exports(APP_HOSTING_ENV),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/database-exports/{{exportId}}/download": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/database-exports/exp-1/download",
        lambda c: c.app_hosting.download_database_export(APP_HOSTING_ENV, "exp-1"),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/site-copies": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies",
        lambda c: c.app_hosting.create_site_copy(APP_HOSTING_ENV, {"expiresInMinutes": 60}),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/site-copies": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies",
        lambda c: c.app_hosting.site_copies(APP_HOSTING_ENV),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/site-copies/{{siteCopyUuid}}": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1",
        lambda c: c.app_hosting.site_copy(APP_HOSTING_ENV, "copy-1"),
    ),
    f"app-delivery DELETE {APP_HOSTING_ROUTE}/site-copies/{{siteCopyUuid}}": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1",
        lambda c: c.app_hosting.delete_site_copy(APP_HOSTING_ENV, "copy-1"),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/site-copies/{{siteCopyUuid}}/access-credential": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/access-credential",
        lambda c: c.app_hosting.issue_site_copy_access_credential(APP_HOSTING_ENV, "copy-1"),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/site-copies/{{siteCopyUuid}}/captured-mail": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/captured-mail",
        lambda c: c.app_hosting.site_copy_captured_mail(APP_HOSTING_ENV, "copy-1", search="reset", limit=20),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/site-copies/{{siteCopyUuid}}/captured-mail/{{messageId}}": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/captured-mail/msg-1",
        lambda c: c.app_hosting.site_copy_captured_mail_message(APP_HOSTING_ENV, "copy-1", "msg-1"),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/site-copies/{{siteCopyUuid}}/file-replacements": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/file-replacements",
        lambda c: c.app_hosting.replace_site_copy_files(
            APP_HOSTING_ENV,
            "copy-1",
            {
                "files": [
                    {"path": "wp-content/a.php", "expectedSha256": "0123456789abcdef", "contentBase64": "PD9waHA="}
                ]
            },
        ),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/site-copies/{{siteCopyUuid}}/file-replacements/{{taskUuid}}": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/file-replacements/task-1",
        lambda c: c.app_hosting.site_copy_file_replacement(APP_HOSTING_ENV, "copy-1", "task-1"),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/site-copies/{{siteCopyUuid}}/imports": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/imports",
        lambda c: c.app_hosting.open_site_copy_import(
            APP_HOSTING_ENV, "copy-1", {"files": [{"name": "site.zip", "bytes": 1024}]}
        ),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/site-copies/{{siteCopyUuid}}/imports/{{importUuid}}": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/imports/imp-1",
        lambda c: c.app_hosting.site_copy_import(APP_HOSTING_ENV, "copy-1", "imp-1"),
    ),
    f"app-delivery DELETE {APP_HOSTING_ROUTE}/site-copies/{{siteCopyUuid}}/imports/{{importUuid}}": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/imports/imp-1",
        lambda c: c.app_hosting.discard_site_copy_import(APP_HOSTING_ENV, "copy-1", "imp-1"),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/site-copies/{{siteCopyUuid}}/imports/{{importUuid}}/files": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/imports/imp-1/files",
        lambda c: c.app_hosting.upload_site_copy_import_file(APP_HOSTING_ENV, "copy-1", "imp-1", "site.zip", b"PK"),
    ),
    f"app-delivery PUT {APP_HOSTING_ROUTE}/site-copies/{{siteCopyUuid}}/imports/{{importUuid}}/settings": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/imports/imp-1/settings",
        lambda c: c.app_hosting.update_site_copy_import_settings(
            APP_HOSTING_ENV,
            "copy-1",
            "imp-1",
            {"tablePrefix": "wp_", "oldAddress": "https://old.example", "checkOldLinks": True},
        ),
    ),
    (
        f"app-delivery POST {APP_HOSTING_ROUTE}"
        "/site-copies/{siteCopyUuid}/imports/{importUuid}/retry-staging"
    ): RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/imports/imp-1/retry-staging",
        lambda c: c.app_hosting.retry_site_copy_import_staging(APP_HOSTING_ENV, "copy-1", "imp-1"),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/site-copies/{{siteCopyUuid}}/imports/{{importUuid}}/confirm": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/imports/imp-1/confirm",
        lambda c: c.app_hosting.confirm_site_copy_import(APP_HOSTING_ENV, "copy-1", "imp-1", {"phpVersion": "8.3"}),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/site-copies/{{siteCopyUuid}}/recoveries/{{recoveryUuid}}": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/recoveries/rec-1",
        lambda c: c.app_hosting.site_copy_recovery(APP_HOSTING_ENV, "copy-1", "rec-1"),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/site-copies/{{siteCopyUuid}}/recoveries/{{recoveryUuid}}/cancel": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/recoveries/rec-1/cancel",
        lambda c: c.app_hosting.cancel_site_copy_recovery(APP_HOSTING_ENV, "copy-1", "rec-1"),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/site-copies/{{siteCopyUuid}}/recoveries/{{recoveryUuid}}/retry": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/recoveries/rec-1/retry",
        lambda c: c.app_hosting.retry_site_copy_recovery(APP_HOSTING_ENV, "copy-1", "rec-1"),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/site-copies/{{siteCopyUuid}}/page-checks": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/page-checks",
        lambda c: c.app_hosting.check_site_copy_pages(
            APP_HOSTING_ENV, "copy-1", {"pages": ["home", "checkout"], "checkoutPath": "/checkout"}
        ),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/site-copies/{{siteCopyUuid}}/page-checks/{{taskUuid}}": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/site-copies/copy-1/page-checks/task-1",
        lambda c: c.app_hosting.site_copy_page_check(APP_HOSTING_ENV, "copy-1", "task-1"),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/domains": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/domains",
        lambda c: c.app_hosting.domains(APP_HOSTING_ENV),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/domains": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/domains",
        lambda c: c.app_hosting.add_domain(APP_HOSTING_ENV, {"hostname": "app.example.com", "target": "pages"}),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/domains/{{domainId}}/check": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/domains/dom-1/check",
        lambda c: c.app_hosting.check_domain(APP_HOSTING_ENV, "dom-1"),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/domains/{{domainId}}/main": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/domains/dom-1/main",
        lambda c: c.app_hosting.make_domain_main(APP_HOSTING_ENV, "dom-1"),
    ),
    f"app-delivery DELETE {APP_HOSTING_ROUTE}/domains/{{domainId}}": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/domains/dom-1",
        lambda c: c.app_hosting.remove_domain(APP_HOSTING_ENV, "dom-1"),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/github/connect": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/github/connect",
        lambda c: c.app_hosting.connect_github(APP_HOSTING_ENV),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/github/callback": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/github/callback",
        lambda c: c.app_hosting.complete_github(APP_HOSTING_ENV, {"state": "s", "code": "c", "installationId": 7}),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/github/repository": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/github/repository",
        lambda c: c.app_hosting.select_repository(APP_HOSTING_ENV, {"installationId": 7, "repositoryId": 9}),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/log-history": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/log-history",
        lambda c: c.app_hosting.log_history(
            APP_HOSTING_ENV, {"start": "2026-12-08T10:00:00Z", "end": "2026-12-08T11:00:00Z", "limit": 50}
        ),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/usage": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/usage",
        lambda c: c.app_hosting.usage(APP_HOSTING_ENV, "24h"),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/usage/live": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/usage/live",
        lambda c: c.app_hosting.usage_live(APP_HOSTING_ENV, "fastest"),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/database-restores": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/database-restores",
        lambda c: c.app_hosting.request_database_restore(APP_HOSTING_ENV, {"exportId": "exp-1", "confirm": True}),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/database-restores/{{restoreId}}": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/database-restores/res-1",
        lambda c: c.app_hosting.database_restore(APP_HOSTING_ENV, "res-1"),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/schedules": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/schedules",
        lambda c: c.app_hosting.schedules(APP_HOSTING_ENV),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/schedules/runs/{{runName}}/log": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/schedules/runs/run-1/log",
        lambda c: c.app_hosting.schedule_run_log(APP_HOSTING_ENV, "run-1"),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/schedules/{{key}}/pause": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/schedules/cleanup/pause",
        lambda c: c.app_hosting.pause_schedule(APP_HOSTING_ENV, "cleanup"),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/schedules/{{key}}/resume": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/schedules/cleanup/resume",
        lambda c: c.app_hosting.resume_schedule(APP_HOSTING_ENV, "cleanup"),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/schedules/{{key}}/run": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/schedules/cleanup/run",
        lambda c: c.app_hosting.run_schedule_now(APP_HOSTING_ENV, "cleanup"),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/bucket/versions": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/bucket/versions",
        lambda c: c.app_hosting.list_bucket_versions(
            APP_HOSTING_ENV,
            {"prefix": "uploads/", "keyMarker": "uploads/a", "versionIdMarker": "v0", "limit": 25},
        ),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/bucket/restore": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/bucket/restore",
        lambda c: c.app_hosting.restore_bucket_object(
            APP_HOSTING_ENV,
            {"key": "uploads/a", "versionId": "v1", "confirm": True},
        ),
    ),
    "billing DELETE /api/v1/billing/merchant": RouteCase(
        "/api/v1/billing/merchant",
        lambda c: c.storefronts.revoke_merchant({"expectedRevision": 1}),
    ),
    "billing DELETE /api/v1/billing/storefronts/{storefront}/analytics-destination": RouteCase(
        "/api/v1/billing/storefronts/shop/analytics-destination",
        lambda c: c.storefronts.disable_analytics_destination("shop"),
    ),
    "billing DELETE /api/v1/storefronts/{storefront}/usage-enrollments/{enrollment}/scheduled-issuance": RouteCase(
        "/api/v1/storefronts/shop/usage-enrollments/enrollment/scheduled-issuance",
        lambda c: c.storefronts.cancel_usage_schedule("shop", "enrollment"),
    ),
    "billing GET /api/v1/billing/accounting-export": RouteCase(
        "/api/v1/billing/accounting-export",
        lambda c: c.storefronts.read_accounting_export(
            {"month": "2026-11", "businessTimeZone": "UTC", "after": "sample-after"}
        ),
    ),
    "billing GET /api/v1/billing/merchant": RouteCase(
        "/api/v1/billing/merchant",
        lambda c: c.storefronts.get_merchant(),
    ),
    "billing GET /api/v1/billing/partners": RouteCase(
        "/api/v1/billing/partners",
        lambda c: c.storefronts.list_billing_partners({"after": "sample-after"}),
    ),
    "billing GET /api/v1/billing/partners/referral-reviews": RouteCase(
        "/api/v1/billing/partners/referral-reviews",
        lambda c: c.storefronts.list_referral_reviews({"before": "sample-before"}),
    ),
    "billing GET /api/v1/billing/partners/sellers": RouteCase(
        "/api/v1/billing/partners/sellers",
        lambda c: c.storefronts.list_billing_partner_sellers({"after": "sample-after"}),
    ),
    "billing GET /api/v1/billing/partners/sellers/{seller}/settlement-preference": RouteCase(
        "/api/v1/billing/partners/sellers/seller/settlement-preference",
        lambda c: c.storefronts.get_seller_settlement_preference("seller"),
    ),
    "billing GET /api/v1/billing/partners/sellers/{seller}/tax-disclosure": RouteCase(
        "/api/v1/billing/partners/sellers/seller/tax-disclosure",
        lambda c: c.storefronts.get_seller_tax_disclosure("seller"),
    ),
    "billing GET /api/v1/billing/partners/{partner}/fee-balance": RouteCase(
        "/api/v1/billing/partners/partner/fee-balance",
        lambda c: c.storefronts.get_partner_fee_balance("partner", {"asOf": "2026-11-01"}),
    ),
    "billing GET /api/v1/billing/partners/{partner}/payouts": RouteCase(
        "/api/v1/billing/partners/partner/payouts",
        lambda c: c.storefronts.list_partner_payouts({"partnerCompanyUuid": "partner", "before": "sample-before"}),
    ),
    "billing GET /api/v1/billing/partners/{partner}/referral-terms": RouteCase(
        "/api/v1/billing/partners/partner/referral-terms",
        lambda c: c.storefronts.list_partner_referral_terms("partner", {"before": "sample-before"}),
    ),
    "billing GET /api/v1/billing/partners/{partner}/settlement-preference": RouteCase(
        "/api/v1/billing/partners/partner/settlement-preference",
        lambda c: c.storefronts.get_partner_settlement_preference("partner"),
    ),
    "billing GET /api/v1/billing/partners/{partner}/tax-disclosure": RouteCase(
        "/api/v1/billing/partners/partner/tax-disclosure",
        lambda c: c.storefronts.get_partner_tax_disclosure("partner"),
    ),
    "billing GET /api/v1/billing/storefronts": RouteCase(
        "/api/v1/billing/storefronts",
        lambda c: c.storefronts.list_owned_storefronts(),
    ),
    "billing GET /api/v1/billing/storefronts/{storefront}/analytics-destination": RouteCase(
        "/api/v1/billing/storefronts/shop/analytics-destination",
        lambda c: c.storefronts.get_analytics_destination("shop"),
    ),
    "billing GET /api/v1/billing/storefronts/{storefront}/invoices": RouteCase(
        "/api/v1/billing/storefronts/shop/invoices",
        lambda c: c.storefronts.list_seller_invoices({"storefront": "shop", "before": "sample-before"}),
    ),
    "billing GET /api/v1/billing/storefronts/{storefront}/offers/{offer}/partner-terms": RouteCase(
        "/api/v1/billing/storefronts/shop/offers/offer/partner-terms",
        lambda c: c.storefronts.list_partner_product_terms(
            {"storefront": "shop", "offerUuid": "offer", "before": "sample-before"}
        ),
    ),
    "billing GET /api/v1/billing/storefronts/{storefront}/partners/{partner}/statement": RouteCase(
        "/api/v1/billing/storefronts/shop/partners/partner/statement",
        lambda c: c.storefronts.get_partner_statement(
            {"storefront": "shop", "partnerCompanyUuid": "partner", "month": "2026-11", "cursor": "sample-cursor"}
        ),
    ),
    "billing GET /api/v1/billing/storefronts/{storefront}/purchase-handoffs/{handoff}": RouteCase(
        "/api/v1/billing/storefronts/shop/purchase-handoffs/handoff",
        lambda c: c.storefronts.get_purchase_handoff("shop", "handoff"),
    ),
    "billing GET /api/v1/billing/storefronts/{storefront}/receipt-template": RouteCase(
        "/api/v1/billing/storefronts/shop/receipt-template",
        lambda c: c.storefronts.get_receipt_template("shop"),
    ),
    "billing GET /api/v1/storefronts/{storefront}/purchases/{invoice}/set-off": RouteCase(
        "/api/v1/storefronts/shop/purchases/invoice/set-off",
        lambda c: c.storefronts.get_storefront_set_off_eligibility("shop", "invoice"),
    ),
    "billing GET /api/v1/storefronts/{storefront}/usage-enrollments": RouteCase(
        "/api/v1/storefronts/shop/usage-enrollments",
        lambda c: c.storefronts.list_usage_enrollments({"storefront": "shop", "before": "sample-before"}),
    ),
    "billing GET /api/v1/storefronts/{storefront}/usage-enrollments/{enrollment}/scheduled-issuance": RouteCase(
        "/api/v1/storefronts/shop/usage-enrollments/enrollment/scheduled-issuance",
        lambda c: c.storefronts.get_usage_schedule("shop", "enrollment"),
    ),
    "billing GET /api/v1/storefronts/{storefront}/usage-tariffs": RouteCase(
        "/api/v1/storefronts/shop/usage-tariffs",
        lambda c: c.storefronts.list_usage_tariffs({"storefront": "shop", "before": "sample-before"}),
    ),
    "billing GET /api/v1/storefronts/{storefront}/usage-tariffs/{revision}": RouteCase(
        "/api/v1/storefronts/shop/usage-tariffs/revision",
        lambda c: c.storefronts.get_usage_tariff("shop", "revision"),
    ),
    "billing POST /api/v1/billing/merchant/test": RouteCase(
        "/api/v1/billing/merchant/test",
        lambda c: c.storefronts.verify_merchant({"appUuid": "example", "invoiceUuid": "example"}),
    ),
    "billing POST /api/v1/billing/partners/invitations": RouteCase(
        "/api/v1/billing/partners/invitations",
        lambda c: c.storefronts.create_billing_partner_invitation(),
    ),
    "billing POST /api/v1/billing/partners/invitations/accept": RouteCase(
        "/api/v1/billing/partners/invitations/accept",
        lambda c: c.storefronts.accept_billing_partner_invitation({"code": "example"}),
    ),
    "billing POST /api/v1/billing/partners/referral-reviews/{attribution}/retry": RouteCase(
        "/api/v1/billing/partners/referral-reviews/attribution/retry",
        lambda c: c.storefronts.retry_referral_review("attribution"),
    ),
    "billing POST /api/v1/billing/partners/sellers/{seller}/settlement-preference": RouteCase(
        "/api/v1/billing/partners/sellers/seller/settlement-preference",
        lambda c: c.storefronts.record_partner_settlement_preference(
            "seller", {"preferenceUuid": "example", "mode": "payout"}
        ),
    ),
    "billing POST /api/v1/billing/partners/sellers/{seller}/tax-disclosure": RouteCase(
        "/api/v1/billing/partners/sellers/seller/tax-disclosure",
        lambda c: c.storefronts.record_partner_tax_disclosure(
            "seller", {"disclosureUuid": "example", "status": "registered", "jurisdiction": "example"}
        ),
    ),
    "billing POST /api/v1/billing/partners/{partner}/payouts": RouteCase(
        "/api/v1/billing/partners/partner/payouts",
        lambda c: c.storefronts.record_partner_payout(
            "partner",
            {
                "externalReference": "example",
                "amount": {"currency": "ZAR", "amountMinor": "9007199254740993"},
                "paidAt": "2026-11-01T00:00:00Z",
            },
        ),
    ),
    "billing POST /api/v1/billing/partners/{partner}/referral-terms": RouteCase(
        "/api/v1/billing/partners/partner/referral-terms",
        lambda c: c.storefronts.publish_partner_referral_terms(
            "partner",
            {
                "code": "example",
                "effectiveFrom": "example",
                "agreementDate": "example",
                "agreementReference": "example",
                "signedAgreementAttested": True,
                "share": "example",
                "months": 1,
                "holdDays": 1,
            },
        ),
    ),
    "billing POST /api/v1/billing/storefronts": RouteCase(
        "/api/v1/billing/storefronts",
        lambda c: c.storefronts.register_storefront({"slug": "example", "appUuid": "example"}),
    ),
    "billing POST /api/v1/billing/storefronts/{storefront}/capacity-offers": RouteCase(
        "/api/v1/billing/storefronts/shop/capacity-offers",
        lambda c: c.storefronts.publish_capacity_offer(
            "shop",
            {
                "offerUuid": "example",
                "name": "example",
                "billingInterval": "example",
                "unitPrice": {"currency": "ZAR", "amount": "25.50"},
                "taxRate": "example",
                "taxLabel": "example",
                "dataSpaceCapacity": {"extraSpacesPerUnit": 1, "extraProducersPerSpacePerUnit": 1},
            },
        ),
    ),
    "billing POST /api/v1/billing/storefronts/{storefront}/offers/{offer}/partner-terms": RouteCase(
        "/api/v1/billing/storefronts/shop/offers/offer/partner-terms",
        lambda c: c.storefronts.publish_partner_product_terms(
            "shop",
            "offer",
            {
                "partnerCompanyUuid": "example",
                "effectiveFrom": "example",
                "agreementDate": "example",
                "agreementReference": "example",
                "signedAgreementAttested": True,
                "unitCost": "example",
                "sellerCut": "example",
            },
        ),
    ),
    "billing POST /api/v1/billing/storefronts/{storefront}/purchase-handoffs": RouteCase(
        "/api/v1/billing/storefronts/shop/purchase-handoffs",
        lambda c: c.storefronts.create_purchase_handoff(
            "shop",
            {
                "orderReference": "example",
                "offerUuid": "example",
                "amount": {"currency": "ZAR", "amountMinor": "9007199254740993"},
            },
        ),
    ),
    "billing POST /api/v1/billing/storefronts/{storefront}/purchase-handoffs/{handoff}/cancel": RouteCase(
        "/api/v1/billing/storefronts/shop/purchase-handoffs/handoff/cancel",
        lambda c: c.storefronts.cancel_purchase_handoff("shop", "handoff"),
    ),
    "billing POST /api/v1/storefronts/{storefront}/invoices/{invoice}/refund": RouteCase(
        "/api/v1/storefronts/shop/invoices/invoice/refund",
        lambda c: c.storefronts.request_refund("shop", "invoice", {"reason": "example"}),
    ),
    "billing POST /api/v1/storefronts/{storefront}/invoices/{invoice}/refund/reconcile": RouteCase(
        "/api/v1/storefronts/shop/invoices/invoice/refund/reconcile",
        lambda c: c.storefronts.reconcile_refund("shop", "invoice"),
    ),
    "billing POST /api/v1/storefronts/{storefront}/purchase-handoffs/{handoff}/redeem": RouteCase(
        "/api/v1/storefronts/shop/purchase-handoffs/handoff/redeem",
        lambda c: c.storefronts.redeem_purchase_handoff("shop", "handoff"),
    ),
    "billing POST /api/v1/storefronts/{storefront}/purchases/{invoice}/set-off": RouteCase(
        "/api/v1/storefronts/shop/purchases/invoice/set-off",
        lambda c: c.storefronts.apply_storefront_set_off("shop", "invoice"),
    ),
    "billing POST /api/v1/storefronts/{storefront}/quotes/{quote}/invoice": RouteCase(
        "/api/v1/storefronts/shop/quotes/quote/invoice",
        lambda c: c.storefronts.issue_storefront_invoice("shop", "quote"),
    ),
    "billing POST /api/v1/storefronts/{storefront}/usage-enrollments": RouteCase(
        "/api/v1/storefronts/shop/usage-enrollments",
        lambda c: c.storefronts.enroll_usage(
            "shop",
            {
                "tariffRevisionUuid": "example",
                "periodStart": "2026-11-01T00:00:00Z",
                "closeNotBefore": "2026-11-01T00:00:00Z",
            },
        ),
    ),
    "billing POST /api/v1/storefronts/{storefront}/usage-enrollments/{enrollment}/issue": RouteCase(
        "/api/v1/storefronts/shop/usage-enrollments/enrollment/issue",
        lambda c: c.storefronts.issue_usage_invoice("shop", "enrollment"),
    ),
    "billing POST /api/v1/storefronts/{storefront}/usage-enrollments/{enrollment}/scheduled-issuance": RouteCase(
        "/api/v1/storefronts/shop/usage-enrollments/enrollment/scheduled-issuance",
        lambda c: c.storefronts.schedule_usage_invoice("shop", "enrollment", {"invoiceOnlyAttested": True}),
    ),
    "billing POST /api/v1/storefronts/{storefront}/usage-tariffs": RouteCase(
        "/api/v1/storefronts/shop/usage-tariffs",
        lambda c: c.storefronts.publish_usage_tariff(
            "shop",
            {
                "tariffRevisionUuid": "example",
                "productUuid": "example",
                "description": "example",
                "meter": {"slug": "example", "version": 1, "unit": "example"},
                "effectiveFrom": "2026-11-01T00:00:00Z",
                "rate": {"currency": "example", "majorAmount": "example", "perUnits": "example"},
                "tax": {"label": "example", "rate": "example"},
            },
        ),
    ),
    "billing PUT /api/v1/billing/merchant": RouteCase(
        "/api/v1/billing/merchant",
        lambda c: c.storefronts.configure_merchant(
            {
                "merchantId": "example",
                "expectedRevision": 1,
                "businessTimeZone": "example",
                "refundsEnabled": True,
                "checkoutSecretKey": "example",
                "paymentsReadToken": "example",
            }
        ),
    ),
    "billing PUT /api/v1/billing/storefronts/{storefront}/analytics-destination": RouteCase(
        "/api/v1/billing/storefronts/shop/analytics-destination",
        lambda c: c.storefronts.select_analytics_destination("shop", {"siteUuid": "example"}),
    ),
    "billing PUT /api/v1/billing/storefronts/{storefront}/receipt-template": RouteCase(
        "/api/v1/billing/storefronts/shop/receipt-template",
        lambda c: c.storefronts.select_receipt_template("shop", {"revision": "example"}),
    ),
    "billing GET /api/v1/storefronts/{storefront}/offers": RouteCase(
        "/api/v1/storefronts/shop/offers", lambda c: c.storefronts.list_offers("shop")
    ),
    "billing POST /api/v1/storefronts/{storefront}/offers": RouteCase(
        "/api/v1/storefronts/shop/offers",
        lambda c: c.storefronts.publish_offer(
            "shop",
            {
                "name": "Starter",
                "billingInterval": "month",
                "unitPrice": {"currency": "ZAR", "amount": "15.25"},
                "taxRate": "0.15",
                "taxLabel": "VAT",
            },
        ),
    ),
    "billing POST /api/v1/storefronts/{storefront}/carts": RouteCase(
        "/api/v1/storefronts/shop/carts", lambda c: c.storefronts.create_cart("shop")
    ),
    "billing GET /api/v1/storefronts/{storefront}/carts/{cart}": RouteCase(
        "/api/v1/storefronts/shop/carts/cart-1", lambda c: c.storefronts.get_cart("shop", "cart-1")
    ),
    "billing PUT /api/v1/storefronts/{storefront}/carts/{cart}/lines/{offer}": RouteCase(
        "/api/v1/storefronts/shop/carts/cart-1/lines/offer-1",
        lambda c: c.storefronts.update_line("shop", "cart-1", "offer-1", {"quantity": "2.50"}),
    ),
    "billing POST /api/v1/storefronts/{storefront}/carts/{cart}/quotes": RouteCase(
        "/api/v1/storefronts/shop/carts/cart-1/quotes", lambda c: c.storefronts.create_quote("shop", "cart-1")
    ),
    "billing GET /api/v1/storefronts/{storefront}/quotes/{quote}": RouteCase(
        "/api/v1/storefronts/shop/quotes/quote-1", lambda c: c.storefronts.get_quote("shop", "quote-1")
    ),
    "billing POST /api/v1/storefronts/{storefront}/quotes/{quote}/checkout": RouteCase(
        "/api/v1/storefronts/shop/quotes/quote-1/checkout", lambda c: c.storefronts.checkout("shop", "quote-1")
    ),
    "billing GET /api/v1/storefronts/{storefront}/purchases/{invoice}": RouteCase(
        "/api/v1/storefronts/shop/purchases/invoice-1", lambda c: c.storefronts.get_purchase("shop", "invoice-1")
    ),
    "billing POST /api/v1/storefronts/{storefront}/purchases/{invoice}/payment": RouteCase(
        "/api/v1/storefronts/shop/purchases/invoice-1/payment",
        lambda c: c.storefronts.start_payment("shop", "invoice-1"),
    ),
    "billing POST /api/v1/storefronts/{storefront}/invoices/{invoice}/credit-note": RouteCase(
        "/api/v1/storefronts/shop/invoices/invoice-1/credit-note",
        lambda c: c.storefronts.issue_credit_note("shop", "invoice-1", {"reason": "Duplicate sale"}),
    ),
    "admin-api GET /api/v1/public-status-pages/{key}": RouteCase(
        "/api/v1/public-status-pages/page-key", lambda c: read_public_status_page(BASE_URL, "page-key")
    ),
    "admin-api POST /api/v1/public-status-pages/{key}/subscribe": RouteCase(
        "/api/v1/public-status-pages/page-key/subscribe",
        lambda c: subscribe_to_public_status_page(BASE_URL, "page-key", {"email": "ada@example.com"}),
    ),
    "admin-api POST /api/v1/public-status-pages/{key}/confirm-subscription": RouteCase(
        "/api/v1/public-status-pages/page-key/confirm-subscription",
        lambda c: confirm_public_status_page_subscription(BASE_URL, "page-key", "sealed"),
    ),
    "admin-api POST /api/v1/public-status-pages/{key}/unsubscribe": RouteCase(
        "/api/v1/public-status-pages/page-key/unsubscribe",
        lambda c: unsubscribe_from_public_status_page(BASE_URL, "page-key", "sealed"),
    ),
    "admin-api POST /api/v1/site-heartbeat-reports/{companySlug}/{monitorUuid}": RouteCase(
        f"{HEARTBEAT_REPORTS}acme/{U}", lambda c: submit_site_heartbeat(_monitor(HEARTBEAT_REPORTS), HEARTBEAT_REPORT)
    ),
    "admin-api POST /api/v1/site-private-uptime-reports/{companySlug}/{monitorUuid}": RouteCase(
        f"{UPTIME_REPORTS}acme/{U}", lambda c: submit_private_uptime(_monitor(UPTIME_REPORTS), UPTIME_REPORT)
    ),
    "admin-api GET /api/v1/site-private-uptime-reports/{companySlug}/{monitorUuid}": RouteCase(
        f"{UPTIME_REPORTS}acme/{U}", lambda c: get_private_uptime_work(_monitor(UPTIME_REPORTS))
    ),
    "admin-api POST /api/v1/site-ai-owner/redeem": RouteCase(
        "/api/v1/site-ai-owner/redeem", lambda c: redeem_site_ai_owner_handoff(AI_HANDOFF, "https://hub.example")
    ),
    "admin-api GET /api/v1/site-ai-owner/settings": RouteCase(
        "/api/v1/site-ai-owner/settings", lambda c: _ai_owner().get_settings()
    ),
    "admin-api PUT /api/v1/site-ai-owner/settings": RouteCase(
        "/api/v1/site-ai-owner/settings", lambda c: _ai_owner().set_settings("binding", AI_SETTINGS)
    ),
    "admin-api POST /api/v1/site-ai-owner/keys": RouteCase(
        "/api/v1/site-ai-owner/keys", lambda c: _ai_owner().add_key("binding", {"provider": "openai", "apiKey": "k"})
    ),
    "admin-api DELETE /api/v1/site-ai-owner/keys/{keyUuid}": RouteCase(
        "/api/v1/site-ai-owner/keys/a1", lambda c: _ai_owner().remove_key("binding", "a1")
    ),
    "admin-api POST /api/v1/site-ai-owner/keys/{keyUuid}/check": RouteCase(
        "/api/v1/site-ai-owner/keys/a1/check", lambda c: _ai_owner().check_key("binding", "a1")
    ),
    "admin-api PUT /api/v1/site-ai-owner/consent": RouteCase(
        "/api/v1/site-ai-owner/consent", lambda c: _ai_owner().set_consent("binding", {"action": "revoke"})
    ),
    "admin-api POST /api/v1/site-domains/ai-owner-handoffs": RouteCase(
        "/api/v1/site-domains/ai-owner-handoffs",
        lambda c: c.admin.site_domains.create_ai_owner_handoff({"tenantSlug": "acme", "ownerSubject": "owner-1"}),
    ),
    ("admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/organisations"): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/organisations",
        lambda c: c.admin.auth_projects.list_environment_organisations(U, U),
    ),
    (
        "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/directories"
        "/{directoryId}/principals/{providerSubject}/sessions"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/directories/{U}/principals/sample/sessions",
        lambda c: c.admin.auth_projects.list_principal_sessions(U, U, U, "sample"),
    ),
    (
        "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/directories"
        "/{directoryId}/principals/{providerSubject}/export"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/directories/{U}/principals/{U}/export",
        lambda c: c.admin.auth_projects.export_principal(TARGET),
    ),
    (
        "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/directories"
        "/{directoryId}/principals/{providerSubject}/memberships"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/directories/{U}/principals/{U}/memberships",
        lambda c: c.admin.auth_projects.list_principal_memberships(TARGET),
    ),
    (
        "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/directories"
        "/{directoryId}/principals/{providerSubject}/profile"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/directories/{U}/principals/{U}/profile",
        lambda c: c.admin.auth_projects.get_principal_profile(TARGET),
    ),
    (
        "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/directories"
        "/{directoryId}/principals/{providerSubject}/contacts"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/directories/{U}/principals/{U}/contacts",
        lambda c: c.admin.auth_projects.list_principal_contacts(TARGET),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/directories"
        "/{directoryId}/principals/{providerSubject}/contacts/emails"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/directories/{U}/principals/{U}/contacts/emails",
        lambda c: c.admin.auth_projects.add_principal_email(TARGET, {"email": "a@example.com"}),
    ),
    (
        "admin-api DELETE /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/directories"
        "/{directoryId}/principals/{providerSubject}/contacts/emails/{linkId}"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/directories/{U}/principals/{U}/contacts/emails/{U}",
        lambda c: c.admin.auth_projects.remove_principal_email(TARGET, U),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/directories"
        "/{directoryId}/principals/{providerSubject}/contacts/emails/{linkId}/primary"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/directories/{U}/principals/{U}/contacts/emails/{U}/primary",
        lambda c: c.admin.auth_projects.promote_principal_email(TARGET, U),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/directories"
        "/{directoryId}/principals/{providerSubject}/contacts/phones"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/directories/{U}/principals/{U}/contacts/phones",
        lambda c: c.admin.auth_projects.add_principal_phone(TARGET, {"phone": "+27821234567", "region": "ZA"}),
    ),
    (
        "admin-api DELETE /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/directories"
        "/{directoryId}/principals/{providerSubject}/contacts/phones/{linkId}"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/directories/{U}/principals/{U}/contacts/phones/{U}",
        lambda c: c.admin.auth_projects.remove_principal_phone(TARGET, U),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/directories"
        "/{directoryId}/principals/{providerSubject}/contacts/phones/{linkId}/primary"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/directories/{U}/principals/{U}/contacts/phones/{U}/primary",
        lambda c: c.admin.auth_projects.promote_principal_phone(TARGET, U),
    ),
    (
        "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/principals"
        "/{providerSubject}/audiences"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/principals/{U}/audiences",
        lambda c: c.admin.auth_projects.list_principal_audiences(TARGET),
    ),
    ("admin-api GET /api/v1/admin/measurement/predictions/definitions/{definitionUuid}/threshold-events"): RouteCase(
        f"/api/v1/admin/measurement/predictions/definitions/{U}/threshold-events",
        lambda c: c.admin.predictions.list_threshold_events("acme", U),
    ),
    (
        "admin-api GET /api/v1/admin/measurement/predictions/definitions/{definitionUuid}/versions/{versionUuid}"
    ): RouteCase(
        f"/api/v1/admin/measurement/predictions/definitions/{U}/versions/{U}",
        lambda c: c.admin.predictions.get_version("acme", U, U),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/directories/{action}"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/directories/enable",
        lambda c: c.admin.auth_projects.act_on_directory(
            U, U, "enable", {"poolId": "pool-1", "expectedRevision": 1}, OPT
        ),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}"
        "/directories/{directoryId}/principals/{providerSubject}/sessions/revoke"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/directories/{U}/principals/{U}/sessions/revoke",
        lambda c: c.admin.auth_projects.revoke_principal_session(U, U, U, U, {"sessionId": "session-1"}, OPT),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}"
        "/directories/{directoryId}/principals/{providerSubject}/sessions/revoke-all"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/directories/{U}/principals/{U}/sessions/revoke-all",
        lambda c: c.admin.auth_projects.revoke_principal_sessions(U, U, U, U, {"confirm": True}, OPT),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}"
        "/directories/{directoryId}/principals/{providerSubject}/erase"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/directories/{U}/principals/{U}/erase",
        lambda c: c.admin.auth_projects.erase_principal(TARGET, {"confirm": True}, OPT),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}"
        "/directories/{directoryId}/principals/{providerSubject}/memberships/revoke"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/directories/{U}/principals/sample/memberships/revoke",
        lambda c: c.admin.auth_projects.revoke_principal_membership(U, U, U, "sample", {"organisationId": U}),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}"
        "/directories/{directoryId}/principals/{providerSubject}/profile"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/directories/{U}/principals/{U}/profile",
        lambda c: c.admin.auth_projects.set_principal_profile(TARGET, {}, OPT),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}"
        "/directories/{directoryId}/principals/{providerSubject}/restore"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/directories/{U}/principals/{U}/restore",
        lambda c: c.admin.auth_projects.restore_principal(TARGET, OPT),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}"
        "/directories/{directoryId}/principals/{providerSubject}/suspend"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/directories/{U}/principals/{U}/suspend",
        lambda c: c.admin.auth_projects.suspend_principal(TARGET, OPT),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/invitations/redeliver"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/invitations/redeliver",
        lambda c: c.admin.auth_projects.redeliver_invitation(U, U, {"invitationId": U}, OPT),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/invitations/revoke"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/invitations/revoke",
        lambda c: c.admin.auth_projects.revoke_invitation(U, U, {"invitationId": U}, OPT),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/clients/reconcile"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/clients/reconcile",
        lambda c: c.admin.auth_projects.reconcile_environment_clients(U, U, {"expectedRevision": 1}, OPT),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/principals"
        "/{providerSubject}/audiences/grant"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/principals/{U}/audiences/grant",
        lambda c: c.admin.auth_projects.grant_principal_audience(TARGET, AUDIENCE_GRANT, OPT),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/principals"
        "/{providerSubject}/audiences/revoke"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/principals/{U}/audiences/revoke",
        lambda c: c.admin.auth_projects.revoke_principal_audience(TARGET, AUDIENCE_GRANT, OPT),
    ),
    "admin-api DELETE /api/v1/admin/data-label-assignments/schema-fields/{assignmentUuid}": RouteCase(
        f"/api/v1/admin/data-label-assignments/schema-fields/{U}",
        lambda c: c.admin.data_labels.remove_schema_field_assignment(U),
    ),
    "admin-api DELETE /api/v1/admin/event-types/{slug}/data-label-defaults/{definitionUuid}": RouteCase(
        f"/api/v1/admin/event-types/acme/data-label-defaults/{U}",
        lambda c: c.admin.data_labels.remove_event_type_default("acme", U),
    ),
    "admin-api DELETE /api/v1/admin/sites/{siteUuid}": RouteCase(
        f"/api/v1/admin/sites/{U}", lambda c: c.admin.sites.delete(U)
    ),
    "admin-api DELETE /api/v1/admin/oauth-clients/{clientId}": RouteCase(
        f"/api/v1/admin/oauth-clients/{U}", lambda c: c.admin.oauth_clients.delete(U)
    ),
    "admin-api DELETE /api/v1/admin/retention/policies/{tenantSlug}": RouteCase(
        "/api/v1/admin/retention/policies/acme", lambda c: c.admin.retention.delete("acme")
    ),
    "admin-api DELETE /api/v1/admin/tenants/{slug}": RouteCase(
        "/api/v1/admin/tenants/acme", lambda c: c.admin.tenants.delete("acme")
    ),
    "admin-api DELETE /api/v1/data-spaces/{slug}": RouteCase(
        "/api/v1/data-spaces/acme", lambda c: c.provisioning.data_spaces.revoke("acme")
    ),
    "admin-api POST /api/v1/data-spaces/{slug}/campaign-email-revisions": RouteCase(
        "/api/v1/data-spaces/acme/campaign-email-revisions",
        lambda c: c.provisioning.data_spaces.publish_owned_campaign_email_revision(
            "acme", {"artifactJson": "x", "ownerSubject": "actor", "revision": "a" * 64}
        ),
    ),
    "admin-api POST /api/v1/data-spaces/{slug}/campaign-email-drafts/preview": RouteCase(
        "/api/v1/data-spaces/acme/campaign-email-drafts/preview",
        lambda c: c.provisioning.data_spaces.preview_owned_campaign_email_draft(
            "acme",
            {
                "ownerSubject": "actor",
                "source": {
                    "sourceFormat": "mjml",
                    "markup": "<mjml/>",
                    "subject": "Subject",
                    "previewText": "Preview",
                    "text": "Text",
                    "variables": {},
                },
                "values": {},
            },
        ),
    ),
    "admin-api POST /api/v1/data-spaces/{slug}/campaign-email-revisions/{revision}/preview": RouteCase(
        f"/api/v1/data-spaces/acme/campaign-email-revisions/{'a' * 64}/preview",
        lambda c: c.provisioning.data_spaces.preview_owned_campaign_email_revision(
            "acme", "a" * 64, {"ownerSubject": "actor", "slots": {}}
        ),
    ),
    "admin-api POST /api/v1/data-spaces/{slug}/erasure": RouteCase(
        "/api/v1/data-spaces/acme/erasure", lambda c: c.provisioning.data_spaces.erase("acme")
    ),
    "admin-api GET /api/v1/data-spaces/{slug}/erasure": RouteCase(
        "/api/v1/data-spaces/acme/erasure", lambda c: c.provisioning.data_spaces.get_erasure("acme")
    ),
    "admin-api PUT /api/v1/producer-provisioning/{clientId}/signing-keys": RouteCase(
        f"/api/v1/producer-provisioning/{U}/signing-keys",
        lambda c: c.provisioning.producers.set_signing_keys(U, {"publicKeys": ["AAAA"]}),
    ),
    "admin-api GET /api/v1/producer-provisioning/{clientId}/signing-keys": RouteCase(
        f"/api/v1/producer-provisioning/{U}/signing-keys", lambda c: c.provisioning.producers.get_signing_keys(U)
    ),
    "admin-api GET /api/v1/data-spaces/{slug}/retention": RouteCase(
        "/api/v1/data-spaces/acme/retention", lambda c: c.provisioning.data_spaces.get_retention("acme")
    ),
    "admin-api PUT /api/v1/data-spaces/{slug}/retention": RouteCase(
        "/api/v1/data-spaces/acme/retention",
        lambda c: c.provisioning.data_spaces.set_retention("acme", {"keepUntilDeleted": True, "maxAgeSeconds": 1}),
    ),
    "admin-api POST /api/v1/data-spaces/{slug}/privacy-erasures": RouteCase(
        "/api/v1/data-spaces/acme/privacy-erasures",
        lambda c: c.provisioning.data_spaces.create_privacy_erasure(
            "acme",
            {
                "selector": {"type": "userUuid", "value": "u1"},
                "reason": "request",
                "forceNow": False,
                "redactionId": "r1",
            },
        ),
    ),
    "admin-api GET /api/v1/data-spaces/{slug}/privacy-erasures/{requestUuid}": RouteCase(
        f"/api/v1/data-spaces/acme/privacy-erasures/{U}",
        lambda c: c.provisioning.data_spaces.get_privacy_erasure("acme", U),
    ),
    "admin-api GET /api/v1/data-spaces/{slug}/signing-status": RouteCase(
        "/api/v1/data-spaces/acme/signing-status", lambda c: c.provisioning.data_spaces.get_signing_status("acme")
    ),
    "admin-api POST /api/v1/data-spaces/{slug}/sites/{siteUuid}/adopt": RouteCase(
        f"/api/v1/data-spaces/acme/sites/{U}/adopt", lambda c: c.provisioning.data_spaces.adopt_site("acme", U)
    ),
    "admin-api DELETE /api/v1/site-domains/keyword-lists": RouteCase(
        "/api/v1/site-domains/keyword-lists", lambda c: c.admin.site_domains.delete_keyword_list("sample")
    ),
    "admin-api DELETE /api/v1/site-domains/{domainUuid}/analytics/ga4": RouteCase(
        f"/api/v1/site-domains/{U}/analytics/ga4", lambda c: c.admin.site_domains.disconnect_analytics(U)
    ),
    "admin-api DELETE /api/v1/site-domains/{domainUuid}/attestation": RouteCase(
        f"/api/v1/site-domains/{U}/attestation", lambda c: c.admin.site_domains.unattest(U)
    ),
    "admin-api DELETE /api/v1/site-domains/{domainUuid}/saved-reports/{reportUuid}": RouteCase(
        f"/api/v1/site-domains/{U}/saved-reports/{U}", lambda c: c.admin.site_domains.delete_saved_report(U, U)
    ),
    "admin-api DELETE /api/v1/site-domains/{domainUuid}/search/{provider}": RouteCase(
        f"/api/v1/site-domains/{U}/search/google", lambda c: c.admin.site_domains.disconnect_search(U, "google")
    ),
    "admin-api DELETE /api/v1/site-domains/{domainUuid}/indexnow": RouteCase(
        f"/api/v1/site-domains/{U}/indexnow", lambda c: c.admin.site_domains.disable_indexnow(U)
    ),
    "admin-api DELETE /api/v1/site-domains/{domainUuid}/rankings/keywords/{keywordUuid}": RouteCase(
        f"/api/v1/site-domains/{U}/rankings/keywords/{U}", lambda c: c.admin.site_domains.untrack_keyword(U, U)
    ),
    "admin-api DELETE /api/v1/site-domains/{domainUuid}/report-shares/{shareUuid}": RouteCase(
        f"/api/v1/site-domains/{U}/report-shares/{U}", lambda c: c.admin.site_domains.revoke_report_share(U, U)
    ),
    "admin-api DELETE /api/v1/site-domains/{domainUuid}/status-page": RouteCase(
        f"/api/v1/site-domains/{U}/status-page", lambda c: c.admin.site_domains.unpublish_status_page(U)
    ),
    "admin-api DELETE /api/v1/site-domains/{domainUuid}": RouteCase(
        f"/api/v1/site-domains/{U}", lambda c: c.admin.site_domains.delete(U)
    ),
    "admin-api DELETE /api/v1/producer-provisioning/{clientId}": RouteCase(
        f"/api/v1/producer-provisioning/{U}", lambda c: c.provisioning.producers.revoke(U)
    ),
    "admin-api GET /api/v1/admin/audit/events/export": RouteCase(
        "/api/v1/admin/audit/events/export", lambda c: c.admin.audit.export_events(io.BytesIO())
    ),
    "admin-api GET /api/v1/admin/audit/events/{eventId}": RouteCase(
        f"/api/v1/admin/audit/events/{U}", lambda c: c.admin.audit.get_event(U)
    ),
    "admin-api GET /api/v1/admin/audit/events": RouteCase(
        "/api/v1/admin/audit/events", lambda c: c.admin.audit.list_events()
    ),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/capability": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/capability",
        lambda c: c.admin.auth_projects.get_environment_capability(U, U),
    ),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/directories": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/directories",
        lambda c: c.admin.auth_projects.list_directories(U, U),
    ),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/invitations": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/invitations",
        lambda c: c.admin.auth_projects.list_invitations(U, U),
    ),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/principals": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/principals",
        lambda c: c.admin.auth_projects.list_principals(U, U),
    ),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/status": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/status",
        lambda c: c.admin.auth_projects.get_environment_status(U, U),
    ),
    "admin-api GET /api/v1/admin/auth-projects": RouteCase(
        "/api/v1/admin/auth-projects", lambda c: c.admin.auth_projects.list_projects()
    ),
    "admin-api GET /api/v1/admin/data-scope-grants": RouteCase(
        "/api/v1/admin/data-scope-grants", lambda c: c.admin.data_scopes.list_grants({"kind": "human", "userUuid": U})
    ),
    "admin-api GET /api/v1/admin/data-scopes/{scopeUuid}/resources/{resourceUuid}": RouteCase(
        f"/api/v1/admin/data-scopes/{U}/resources/{U}", lambda c: c.admin.data_scopes.get_resource(U, U)
    ),
    "admin-api GET /api/v1/admin/data-scopes/{scopeUuid}/resources": RouteCase(
        f"/api/v1/admin/data-scopes/{U}/resources", lambda c: c.admin.data_scopes.list_resources(U)
    ),
    "admin-api GET /api/v1/admin/data-scopes/{scopeUuid}": RouteCase(
        f"/api/v1/admin/data-scopes/{U}", lambda c: c.admin.data_scopes.get_scope(U)
    ),
    "admin-api GET /api/v1/admin/data-scopes": RouteCase(
        "/api/v1/admin/data-scopes", lambda c: c.admin.data_scopes.list_scopes()
    ),
    "admin-api GET /api/v1/admin/data-label-assignments": RouteCase(
        "/api/v1/admin/data-label-assignments", lambda c: c.admin.data_labels.list_assignments()
    ),
    "admin-api GET /api/v1/admin/data-labels/catalogue": RouteCase(
        "/api/v1/admin/data-labels/catalogue", lambda c: c.admin.data_labels.catalogue()
    ),
    "admin-api GET /api/v1/admin/data-labels/usage": RouteCase(
        "/api/v1/admin/data-labels/usage", lambda c: c.admin.data_labels.list_usage()
    ),
    "admin-api GET /api/v1/admin/data-labels/{definitionUuid}": RouteCase(
        f"/api/v1/admin/data-labels/{U}", lambda c: c.admin.data_labels.get(U)
    ),
    "admin-api GET /api/v1/admin/data-labels": RouteCase(
        "/api/v1/admin/data-labels", lambda c: c.admin.data_labels.list()
    ),
    "admin-api GET /api/v1/admin/site-insights/ai-usage": RouteCase(
        "/api/v1/admin/site-insights/ai-usage", lambda c: c.admin.site_domains.get_platform_ai_usage()
    ),
    "admin-api GET /api/v1/admin/check-locations": RouteCase(
        "/api/v1/admin/check-locations", lambda c: c.admin.site_domains.list_check_locations()
    ),
    "admin-api PUT /api/v1/admin/check-locations/{region}": RouteCase(
        f"/api/v1/admin/check-locations/{U}", lambda c: c.admin.site_domains.set_check_location(U, {"enabled": True})
    ),
    "admin-api GET /api/v1/admin/site-insights/tasks": RouteCase(
        "/api/v1/admin/site-insights/tasks", lambda c: c.admin.site_domains.list_site_insights_tasks()
    ),
    "admin-api GET /api/v1/admin/sites/{siteUuid}": RouteCase(
        f"/api/v1/admin/sites/{U}", lambda c: c.admin.sites.get(U)
    ),
    "admin-api GET /api/v1/admin/sites": RouteCase("/api/v1/admin/sites", lambda c: c.admin.sites.list()),
    "admin-api GET /api/v1/admin/measurement/predictions/definitions/{definitionUuid}/evaluations": RouteCase(
        f"/api/v1/admin/measurement/predictions/definitions/{U}/evaluations",
        lambda c: c.admin.predictions.get_evaluation("acme", U),
    ),
    "admin-api GET /api/v1/admin/measurement/predictions/definitions/{definitionUuid}/outcomes": RouteCase(
        f"/api/v1/admin/measurement/predictions/definitions/{U}/outcomes",
        lambda c: c.admin.predictions.list_outcomes("acme", U),
    ),
    "admin-api GET /api/v1/admin/measurement/predictions/definitions/{definitionUuid}/runs": RouteCase(
        f"/api/v1/admin/measurement/predictions/definitions/{U}/runs",
        lambda c: c.admin.predictions.list_runs("acme", U),
    ),
    "admin-api GET /api/v1/admin/measurement/predictions/definitions/{definitionUuid}": RouteCase(
        f"/api/v1/admin/measurement/predictions/definitions/{U}",
        lambda c: c.admin.predictions.get_definition("acme", U),
    ),
    "admin-api GET /api/v1/admin/measurement/predictions/definitions": RouteCase(
        "/api/v1/admin/measurement/predictions/definitions", lambda c: c.admin.predictions.list_definitions("acme")
    ),
    "admin-api GET /api/v1/admin/measurement/predictions/sources/{sourceUuid}": RouteCase(
        f"/api/v1/admin/measurement/predictions/sources/{U}", lambda c: c.admin.predictions.get_signal_source("acme", U)
    ),
    "admin-api GET /api/v1/admin/measurement/predictions/sources": RouteCase(
        "/api/v1/admin/measurement/predictions/sources", lambda c: c.admin.predictions.list_signal_sources("acme")
    ),
    "admin-api GET /api/v1/admin/measurement/projects/{projectUuid}": RouteCase(
        f"/api/v1/admin/measurement/projects/{U}", lambda c: c.admin.measurement.projects.get(U)
    ),
    "admin-api GET /api/v1/admin/measurement/projects": RouteCase(
        "/api/v1/admin/measurement/projects", lambda c: c.admin.measurement.projects.list()
    ),
    "admin-api GET /api/v1/admin/oauth-clients/{clientId}": RouteCase(
        f"/api/v1/admin/oauth-clients/{U}", lambda c: c.admin.oauth_clients.get(U)
    ),
    "admin-api GET /api/v1/admin/oauth-clients": RouteCase(
        "/api/v1/admin/oauth-clients", lambda c: c.admin.oauth_clients.list()
    ),
    "admin-api GET /api/v1/admin/offboarding/schedules/{tenantSlug}": RouteCase(
        "/api/v1/admin/offboarding/schedules/acme", lambda c: c.admin.offboarding.get_schedule("acme")
    ),
    "admin-api GET /api/v1/admin/offboarding/schedules": RouteCase(
        "/api/v1/admin/offboarding/schedules", lambda c: c.admin.offboarding.list_schedules()
    ),
    "admin-api GET /api/v1/admin/offboarding/requests/{requestUuid}/download": RouteCase(
        f"/api/v1/admin/offboarding/requests/{U}/download", lambda c: c.admin.offboarding.download(U, io.BytesIO())
    ),
    "admin-api GET /api/v1/admin/offboarding/requests/{requestUuid}/receipt": RouteCase(
        f"/api/v1/admin/offboarding/requests/{U}/receipt", lambda c: c.admin.offboarding.receipt(U)
    ),
    "admin-api GET /api/v1/admin/offboarding/{requestUuid}": RouteCase(
        f"/api/v1/admin/offboarding/{U}", lambda c: c.admin.offboarding.get_request(U)
    ),
    "admin-api GET /api/v1/admin/privacy/erasures/{requestUuid}": RouteCase(
        f"/api/v1/admin/privacy/erasures/{U}", lambda c: c.admin.privacy_erasures.get(U)
    ),
    "admin-api GET /api/v1/admin/privacy/erasures": RouteCase(
        "/api/v1/admin/privacy/erasures", lambda c: c.admin.privacy_erasures.list()
    ),
    "admin-api GET /api/v1/admin/reporting-packs/audit-events": RouteCase(
        "/api/v1/admin/reporting-packs/audit-events", lambda c: c.admin.audit.list_reporting_pack_events("sample-key")
    ),
    "admin-api GET /api/v1/admin/reporting-packs/drafts/{draftId}": RouteCase(
        f"/api/v1/admin/reporting-packs/drafts/{U}", lambda c: c.admin.reporting_packs.get_draft(U)
    ),
    "admin-api GET /api/v1/admin/reporting-packs/drafts": RouteCase(
        "/api/v1/admin/reporting-packs/drafts", lambda c: c.admin.reporting_packs.list_drafts()
    ),
    "admin-api GET /api/v1/admin/reporting-packs/setup-templates": RouteCase(
        "/api/v1/admin/reporting-packs/setup-templates", lambda c: c.admin.reporting_packs.list_setup_templates()
    ),
    "admin-api GET /api/v1/admin/retention/policies/{tenantSlug}/runs": RouteCase(
        "/api/v1/admin/retention/policies/acme/runs", lambda c: c.admin.retention.list_runs("acme")
    ),
    "admin-api GET /api/v1/companies/{slug}/telemetry/retention": RouteCase(
        "/api/v1/companies/acme/telemetry/retention", lambda c: c.admin.retention.get_telemetry_retention("acme")
    ),
    "admin-api GET /api/v1/admin/retention/policies/{tenantSlug}": RouteCase(
        "/api/v1/admin/retention/policies/acme", lambda c: c.admin.retention.get("acme")
    ),
    "admin-api GET /api/v1/admin/retention/policies": RouteCase(
        "/api/v1/admin/retention/policies", lambda c: c.admin.retention.list()
    ),
    "admin-api GET /api/v1/admin/tenants/{slug}": RouteCase(
        "/api/v1/admin/tenants/acme", lambda c: c.admin.tenants.get("acme")
    ),
    "admin-api GET /api/v1/admin/tenants": RouteCase("/api/v1/admin/tenants", lambda c: c.admin.tenants.list()),
    "admin-api GET /api/v1/admin/time-plans/runs/{runUuid}/annotations": RouteCase(
        f"/api/v1/admin/time-plans/runs/{U}/annotations", lambda c: c.admin.time_plans.list_annotations("acme", U)
    ),
    "admin-api GET /api/v1/admin/time-plans/runs/{runUuid}/history": RouteCase(
        f"/api/v1/admin/time-plans/runs/{U}/history", lambda c: c.admin.time_plans.history("acme", U)
    ),
    "admin-api GET /api/v1/admin/time-plans/runs/{runUuid}": RouteCase(
        f"/api/v1/admin/time-plans/runs/{U}", lambda c: c.admin.time_plans.get_run("acme", U)
    ),
    "admin-api GET /api/v1/admin/time-plans/{planUuid}": RouteCase(
        f"/api/v1/admin/time-plans/{U}", lambda c: c.admin.time_plans.get("acme", U)
    ),
    "admin-api GET /api/v1/admin/time-plans": RouteCase(
        "/api/v1/admin/time-plans", lambda c: c.admin.time_plans.list("acme")
    ),
    "admin-api GET /api/v1/admin/usage/me": RouteCase("/api/v1/admin/usage/me", lambda c: c.admin.usage.get()),
    "admin-api GET /api/v1/admin/subject-exports/{requestId}/download": RouteCase(
        f"/api/v1/admin/subject-exports/{U}/download",
        lambda c: c.admin.subject_exports.download(U, "access", io.BytesIO()),
    ),
    "admin-api GET /api/v1/admin/subject-exports/{requestId}": RouteCase(
        f"/api/v1/admin/subject-exports/{U}", lambda c: c.admin.subject_exports.get(U)
    ),
    "admin-api GET /api/v1/admin/subject-exports": RouteCase(
        "/api/v1/admin/subject-exports", lambda c: c.admin.subject_exports.list()
    ),
    "admin-api GET /api/v1/data-spaces": RouteCase("/api/v1/data-spaces", lambda c: c.provisioning.data_spaces.list()),
    "admin-api GET /api/v1/site-domains/ai-settings": RouteCase(
        "/api/v1/site-domains/ai-settings", lambda c: c.admin.site_domains.get_ai_settings()
    ),
    "admin-api GET /api/v1/site-domains/ai-usage": RouteCase(
        "/api/v1/site-domains/ai-usage", lambda c: c.admin.site_domains.get_ai_usage()
    ),
    "admin-api GET /api/v1/site-domains/alert-destination": RouteCase(
        "/api/v1/site-domains/alert-destination", lambda c: c.admin.site_domains.get_alert_destination()
    ),
    "admin-api GET /api/v1/site-domains/alert-destinations": RouteCase(
        "/api/v1/site-domains/alert-destinations", lambda c: c.admin.site_domains.list_alert_destinations()
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/dns-check": RouteCase(
        f"/api/v1/site-domains/{U}/dns-check", lambda c: c.admin.site_domains.get_dns_check(U)
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/dns-check": RouteCase(
        f"/api/v1/site-domains/{U}/dns-check", lambda c: c.admin.site_domains.request_dns_check(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/dns-expectations": RouteCase(
        f"/api/v1/site-domains/{U}/dns-expectations", lambda c: c.admin.site_domains.list_dns_expectations(U)
    ),
    "admin-api PUT /api/v1/site-domains/{domainUuid}/dns-expectations": RouteCase(
        f"/api/v1/site-domains/{U}/dns-expectations",
        lambda c: c.admin.site_domains.set_dns_expectations(U, {"expectations": []}),
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/dns-history": RouteCase(
        f"/api/v1/site-domains/{U}/dns-history", lambda c: c.admin.site_domains.list_dns_history(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/dmarc-reports": RouteCase(
        f"/api/v1/site-domains/{U}/dmarc-reports",
        lambda c: c.admin.site_domains.get_dmarc_reports(U),
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/dmarc-reports": RouteCase(
        f"/api/v1/site-domains/{U}/dmarc-reports",
        lambda c: c.admin.site_domains.add_dmarc_report(U, DMARC_REPORT),
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/mail-check": RouteCase(
        f"/api/v1/site-domains/{U}/mail-check",
        lambda c: c.admin.site_domains.get_mail_check(U),
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/mail-check": RouteCase(
        f"/api/v1/site-domains/{U}/mail-check",
        lambda c: c.admin.site_domains.request_mail_check(U),
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/mail-complaints": RouteCase(
        f"/api/v1/site-domains/{U}/mail-complaints",
        lambda c: c.admin.site_domains.get_mail_complaints(U),
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/mail-complaints": RouteCase(
        f"/api/v1/site-domains/{U}/mail-complaints",
        lambda c: c.admin.site_domains.add_mail_complaint(U, MAIL_COMPLAINT_REPORT),
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/mail-postmaster": RouteCase(
        f"/api/v1/site-domains/{U}/mail-postmaster",
        lambda c: c.admin.site_domains.get_mail_postmaster(U),
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/mail-postmaster": RouteCase(
        f"/api/v1/site-domains/{U}/mail-postmaster",
        lambda c: c.admin.site_domains.add_mail_postmaster_reading(U, POSTMASTER_READING),
    ),
    "admin-api PUT /api/v1/site-domains/{domainUuid}/mail-senders": RouteCase(
        f"/api/v1/site-domains/{U}/mail-senders",
        lambda c: c.admin.site_domains.set_mail_senders(U, {"senders": []}),
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/search/inspections/sitemap": RouteCase(
        f"/api/v1/site-domains/{U}/search/inspections/sitemap",
        lambda c: c.admin.site_domains.request_search_sitemap_inspections(U),
    ),
    "admin-api GET /api/v1/site-domains/content-gap": RouteCase(
        "/api/v1/site-domains/content-gap", lambda c: c.admin.site_domains.get_content_gap()
    ),
    "admin-api GET /api/v1/site-domains/search-account": RouteCase(
        "/api/v1/site-domains/search-account", lambda c: c.admin.site_domains.get_search_account()
    ),
    "admin-api GET /api/v1/site-domains/search-pool/queries": RouteCase(
        "/api/v1/site-domains/search-pool/queries", lambda c: c.admin.site_domains.list_search_pool_queries()
    ),
    "admin-api GET /api/v1/site-domains/search-pool": RouteCase(
        "/api/v1/site-domains/search-pool", lambda c: c.admin.site_domains.get_search_pool()
    ),
    "admin-api GET /api/v1/site-domains/keyword-clusters": RouteCase(
        "/api/v1/site-domains/keyword-clusters", lambda c: c.admin.site_domains.get_keyword_clusters("sample")
    ),
    "admin-api GET /api/v1/site-domains/keyword-lists": RouteCase(
        "/api/v1/site-domains/keyword-lists", lambda c: c.admin.site_domains.list_keyword_lists()
    ),
    "admin-api GET /api/v1/site-domains/portfolio-summary": RouteCase(
        "/api/v1/site-domains/portfolio-summary", lambda c: c.admin.site_domains.get_portfolio_summary()
    ),
    "admin-api GET /api/v1/site-domains/project-context": RouteCase(
        "/api/v1/site-domains/project-context", lambda c: c.admin.site_domains.get_project_context()
    ),
    "admin-api GET /api/v1/site-domains/referring-domains": RouteCase(
        "/api/v1/site-domains/referring-domains", lambda c: c.admin.site_domains.get_referring_domains("sample")
    ),
    "admin-api GET /api/v1/site-domains/regional-trends": RouteCase(
        "/api/v1/site-domains/regional-trends", lambda c: c.admin.site_domains.get_regional_trends()
    ),
    "admin-api GET /api/v1/site-domains/topic-trends": RouteCase(
        "/api/v1/site-domains/topic-trends", lambda c: c.admin.site_domains.get_topic_trends()
    ),
    "admin-api GET /api/v1/site-domains/web-domains": RouteCase(
        "/api/v1/site-domains/web-domains", lambda c: c.admin.site_domains.get_web_domains()
    ),
    "admin-api GET /api/v1/site-domains/web-pages": RouteCase(
        "/api/v1/site-domains/web-pages", lambda c: c.admin.site_domains.list_web_pages("sample")
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/ai-visibility": RouteCase(
        f"/api/v1/site-domains/{U}/ai-visibility", lambda c: c.admin.site_domains.get_ai_visibility(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/analytics": RouteCase(
        f"/api/v1/site-domains/{U}/analytics", lambda c: c.admin.site_domains.get_analytics(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/audit-delta": RouteCase(
        f"/api/v1/site-domains/{U}/audit-delta", lambda c: c.admin.site_domains.get_audit_delta(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/audit-pages": RouteCase(
        f"/api/v1/site-domains/{U}/audit-pages", lambda c: c.admin.site_domains.list_audit_pages(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/saved-reports/{reportUuid}": RouteCase(
        f"/api/v1/site-domains/{U}/saved-reports/{U}", lambda c: c.admin.site_domains.get_saved_report(U, U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/saved-reports": RouteCase(
        f"/api/v1/site-domains/{U}/saved-reports", lambda c: c.admin.site_domains.list_saved_reports(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/campaign-links": RouteCase(
        f"/api/v1/site-domains/{U}/campaign-links", lambda c: c.admin.site_domains.list_campaign_links(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/search-value": RouteCase(
        f"/api/v1/site-domains/{U}/search-value", lambda c: c.admin.site_domains.get_search_value(U, "sample")
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/search/inspections": RouteCase(
        f"/api/v1/site-domains/{U}/search/inspections", lambda c: c.admin.site_domains.list_search_inspections(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/search/rows": RouteCase(
        f"/api/v1/site-domains/{U}/search/rows", lambda c: c.admin.site_domains.list_search_rows(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/search": RouteCase(
        f"/api/v1/site-domains/{U}/search", lambda c: c.admin.site_domains.get_search_performance(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/export/search-metrics": RouteCase(
        f"/api/v1/site-domains/{U}/export/search-metrics", lambda c: c.admin.site_domains.export_search_metrics(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/export": RouteCase(
        f"/api/v1/site-domains/{U}/export", lambda c: c.admin.site_domains.export(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/findings/{findingUuid}/search-impact": RouteCase(
        f"/api/v1/site-domains/{U}/findings/{U}/search-impact",
        lambda c: c.admin.site_domains.get_finding_search_impact(U, U),
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/findings": RouteCase(
        f"/api/v1/site-domains/{U}/findings", lambda c: c.admin.site_domains.list_findings(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/incidents": RouteCase(
        f"/api/v1/site-domains/{U}/incidents", lambda c: c.admin.site_domains.list_incidents(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/indexnow": RouteCase(
        f"/api/v1/site-domains/{U}/indexnow", lambda c: c.admin.site_domains.get_indexnow(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/lighthouse/pages": RouteCase(
        f"/api/v1/site-domains/{U}/lighthouse/pages", lambda c: c.admin.site_domains.get_lighthouse_pages(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/lighthouse": RouteCase(
        f"/api/v1/site-domains/{U}/lighthouse", lambda c: c.admin.site_domains.get_lighthouse_history(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/next-actions": RouteCase(
        f"/api/v1/site-domains/{U}/next-actions", lambda c: c.admin.site_domains.get_next_actions(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/page-search-queries": RouteCase(
        f"/api/v1/site-domains/{U}/page-search-queries",
        lambda c: c.admin.site_domains.get_page_search_queries(U, "sample"),
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/page-facts": RouteCase(
        f"/api/v1/site-domains/{U}/page-facts", lambda c: c.admin.site_domains.get_page_facts(U, "sample")
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/page-rechecks/{recheckUuid}": RouteCase(
        f"/api/v1/site-domains/{U}/page-rechecks/{U}", lambda c: c.admin.site_domains.get_page_recheck(U, U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/page-rechecks": RouteCase(
        f"/api/v1/site-domains/{U}/page-rechecks", lambda c: c.admin.site_domains.list_page_rechecks(U, U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/page-wording": RouteCase(
        f"/api/v1/site-domains/{U}/page-wording",
        lambda c: c.admin.site_domains.compare_page_wording(U, "sample", "sample"),
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/regions": RouteCase(
        f"/api/v1/site-domains/{U}/regions", lambda c: c.admin.site_domains.list_regions(U)
    ),
    "admin-api PUT /api/v1/site-domains/{domainUuid}/regions": RouteCase(
        f"/api/v1/site-domains/{U}/regions", lambda c: c.admin.site_domains.set_regions(U, {"regions": ["uk"]})
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/region-check": RouteCase(
        f"/api/v1/site-domains/{U}/region-check", lambda c: c.admin.site_domains.request_region_check(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/region-check": RouteCase(
        f"/api/v1/site-domains/{U}/region-check", lambda c: c.admin.site_domains.get_region_check(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/certificate-history": RouteCase(
        f"/api/v1/site-domains/{U}/certificate-history", lambda c: c.admin.site_domains.get_certificate_history(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/encryption-check": RouteCase(
        f"/api/v1/site-domains/{U}/encryption-check", lambda c: c.admin.site_domains.get_encryption_check(U)
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/campaign-links/batch": RouteCase(
        f"/api/v1/site-domains/{U}/campaign-links/batch",
        lambda c: c.admin.site_domains.create_campaign_links_batch(
            U, {"url": "https://example.com/", "campaign": "launch", "sources": [{"source": "news"}]}
        ),
    ),
    "admin-api GET /api/v1/site-domains/encryption-advisories": RouteCase(
        "/api/v1/site-domains/encryption-advisories",
        lambda c: c.admin.site_domains.list_encryption_advisories(advisory_id="legacy-tls"),
    ),
    "admin-api POST /api/v1/site-domains/encryption-recheck": RouteCase(
        "/api/v1/site-domains/encryption-recheck",
        lambda c: c.admin.site_domains.recheck_encryption({"advisoryId": "legacy-tls"}),
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/probes": RouteCase(
        f"/api/v1/site-domains/{U}/probes", lambda c: c.admin.site_domains.list_probes(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/rankings": RouteCase(
        f"/api/v1/site-domains/{U}/rankings", lambda c: c.admin.site_domains.get_rankings(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/report-shares": RouteCase(
        f"/api/v1/site-domains/{U}/report-shares", lambda c: c.admin.site_domains.list_report_shares(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/report": RouteCase(
        f"/api/v1/site-domains/{U}/report", lambda c: c.admin.site_domains.get_report(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/status-page": RouteCase(
        f"/api/v1/site-domains/{U}/status-page", lambda c: c.admin.site_domains.get_status_page_settings(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/traffic": RouteCase(
        f"/api/v1/site-domains/{U}/traffic", lambda c: c.admin.site_domains.get_traffic(U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/uptime-history": RouteCase(
        f"/api/v1/site-domains/{U}/uptime-history", lambda c: c.admin.site_domains.get_uptime_history(U, region="uk")
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}": RouteCase(
        f"/api/v1/site-domains/{U}", lambda c: c.admin.site_domains.get(U)
    ),
    "admin-api GET /api/v1/site-domains": RouteCase("/api/v1/site-domains", lambda c: c.admin.site_domains.list()),
    "admin-api GET /api/v1/producer-provisioning": RouteCase(
        "/api/v1/producer-provisioning", lambda c: c.provisioning.producers.list()
    ),
    "admin-api PATCH /api/v1/admin/data-scopes/{scopeUuid}/resources/{resourceUuid}": RouteCase(
        f"/api/v1/admin/data-scopes/{U}/resources/{U}",
        lambda c: c.admin.data_scopes.update_resource(U, U, {"name": "Orders"}),
    ),
    "admin-api PATCH /api/v1/admin/data-scopes/{scopeUuid}": RouteCase(
        f"/api/v1/admin/data-scopes/{U}", lambda c: c.admin.data_scopes.update_scope(U, {"name": "EU"})
    ),
    "admin-api PATCH /api/v1/admin/data-label-values/{valueUuid}": RouteCase(
        f"/api/v1/admin/data-label-values/{U}",
        lambda c: c.admin.data_labels.update_value(U, {"displayName": "Finance", "description": "Finance data"}),
    ),
    "admin-api PATCH /api/v1/admin/data-labels/{definitionUuid}": RouteCase(
        f"/api/v1/admin/data-labels/{U}", lambda c: c.admin.data_labels.update(U, DATA_LABEL)
    ),
    "admin-api PATCH /api/v1/admin/measurement/predictions/definitions/{definitionUuid}": RouteCase(
        f"/api/v1/admin/measurement/predictions/definitions/{U}",
        lambda c: c.admin.predictions.update_definition("acme", U, {"definition_key": "signups", "revision": 1}),
    ),
    "admin-api PATCH /api/v1/admin/time-plans/{planUuid}": RouteCase(
        f"/api/v1/admin/time-plans/{U}",
        lambda c: c.admin.time_plans.revise("acme", U, TimePlanDraftRevisionRequest(1, "daily", "Daily", TIME_PLAN)),
    ),
    "admin-api PATCH /api/v1/producer-provisioning/{clientId}/environment": RouteCase(
        f"/api/v1/producer-provisioning/{U}/environment",
        lambda c: c.provisioning.producers.update_environment(U, "sample"),
    ),
    "admin-api POST /api/v1/admin/access-log-hours/replay": RouteCase(
        "/api/v1/admin/access-log-hours/replay", lambda c: c.admin.site_domains.replay_access_log_hour("sample")
    ),
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/company-binding": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/company-binding", lambda c: c.admin.auth_projects.bind_project_company(U)
    ),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/deletion-preview": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/deletion-preview",
        lambda c: c.admin.auth_projects.preview_project_deletion(U),
    ),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/deletion-preview": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/deletion-preview",
        lambda c: c.admin.auth_projects.preview_environment_deletion(U, U),
    ),
    "admin-api DELETE /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}"
    "/linked-sites/{siteUuid}": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/linked-sites/{U}",
        lambda c: c.admin.auth_projects.delete_environment_linked_site(U, U, U),
    ),
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/delete": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/delete",
        lambda c: c.admin.auth_projects.delete_project(U, {"confirmSlug": "demo"}),
    ),
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/apply": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/apply",
        lambda c: c.admin.auth_projects.apply_environment_desired_state(
            U, U, {"desiredState": {}, "expectedRevision": 1}, OPT
        ),
    ),
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/delete": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/delete",
        lambda c: c.admin.auth_projects.delete_environment(U, U, {"confirmSlug": "production"}),
    ),
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/invitations": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/invitations",
        lambda c: c.admin.auth_projects.issue_invitation(
            U,
            U,
            {
                "organisationId": U,
                "poolId": U,
                "email": "a@example.com",
                "membershipRole": "member",
                "expiresInSeconds": 3600,
            },
            OPT,
        ),
    ),
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/offboard": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/offboard",
        lambda c: c.admin.auth_projects.offboard_environment(U, U, {"confirmSlug": "production"}),
    ),
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/preview": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/preview",
        lambda c: c.admin.auth_projects.preview_environment_desired_state(
            U, U, {"desiredState": {}, "expectedRevision": 1}, OPT
        ),
    ),
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments",
        lambda c: c.admin.auth_projects.create_environment(
            U,
            {
                "slug": "staging",
                "name": "Staging",
                "identityMode": "isolated",
                "audienceEntitlementMode": "explicit_grants",
            },
        ),
    ),
    "admin-api POST /api/v1/admin/auth-projects": RouteCase(
        "/api/v1/admin/auth-projects",
        lambda c: c.admin.auth_projects.create_project(
            {
                "slug": "demo",
                "name": "Demo",
                "environmentSlug": "production",
                "identityMode": "isolated",
                "audienceEntitlementMode": "explicit_grants",
            },
            OPT,
        ),
    ),
    "admin-api POST /api/v1/admin/data-scope-grants/revoke": RouteCase(
        "/api/v1/admin/data-scope-grants/revoke", lambda c: c.admin.data_scopes.revoke_grant(GRANT)
    ),
    "admin-api POST /api/v1/admin/data-scope-grants": RouteCase(
        "/api/v1/admin/data-scope-grants", lambda c: c.admin.data_scopes.create_grant(GRANT)
    ),
    "admin-api POST /api/v1/admin/data-scopes/{scopeUuid}/disable": RouteCase(
        f"/api/v1/admin/data-scopes/{U}/disable", lambda c: c.admin.data_scopes.disable_scope(U)
    ),
    "admin-api POST /api/v1/admin/data-scopes/{scopeUuid}/resources/{resourceUuid}/disable": RouteCase(
        f"/api/v1/admin/data-scopes/{U}/resources/{U}/disable", lambda c: c.admin.data_scopes.disable_resource(U, U)
    ),
    "admin-api POST /api/v1/admin/data-scopes/{scopeUuid}/resources": RouteCase(
        f"/api/v1/admin/data-scopes/{U}/resources",
        lambda c: c.admin.data_scopes.create_resource(U, {"code": "orders", "name": "Orders"}),
    ),
    "admin-api POST /api/v1/admin/data-scopes": RouteCase(
        "/api/v1/admin/data-scopes", lambda c: c.admin.data_scopes.create_scope({"code": "eu", "name": "EU"})
    ),
    "admin-api POST /api/v1/admin/data-label-values/{valueUuid}/disable": RouteCase(
        f"/api/v1/admin/data-label-values/{U}/disable", lambda c: c.admin.data_labels.disable_value(U)
    ),
    "admin-api POST /api/v1/admin/data-labels/{definitionUuid}/disable": RouteCase(
        f"/api/v1/admin/data-labels/{U}/disable", lambda c: c.admin.data_labels.disable(U)
    ),
    "admin-api POST /api/v1/admin/data-labels/{definitionUuid}/values": RouteCase(
        f"/api/v1/admin/data-labels/{U}/values",
        lambda c: c.admin.data_labels.create_value(
            U, {"value": "finance", "displayName": "Finance", "description": "Finance data"}
        ),
    ),
    "admin-api POST /api/v1/admin/data-labels": RouteCase(
        "/api/v1/admin/data-labels", lambda c: c.admin.data_labels.create({**DATA_LABEL, "key": "domain"})
    ),
    "admin-api POST /api/v1/admin/sites/{siteUuid}/rotate-write-key": RouteCase(
        f"/api/v1/admin/sites/{U}/rotate-write-key", lambda c: c.admin.sites.rotate_write_key(U)
    ),
    "admin-api POST /api/v1/admin/sites": RouteCase(
        "/api/v1/admin/sites",
        lambda c: c.admin.sites.create(
            {
                "companySlug": "acme",
                "name": "Shop",
                "environment": "production",
                "allowedOrigins": ["https://example.com"],
                "ingestTarget": {"resourceUuid": U, "scopeUuid": U},
            }
        ),
    ),
    "admin-api POST /api/v1/admin/measurement/predictions/definitions/{definitionUuid}/activate": RouteCase(
        f"/api/v1/admin/measurement/predictions/definitions/{U}/activate",
        lambda c: c.admin.predictions.activate_version("acme", U, {"version_uuid": U}),
    ),
    "admin-api POST /api/v1/admin/measurement/predictions/definitions/{definitionUuid}/archive": RouteCase(
        f"/api/v1/admin/measurement/predictions/definitions/{U}/archive",
        lambda c: c.admin.predictions.archive_definition("acme", U),
    ),
    "admin-api POST /api/v1/admin/measurement/predictions/definitions/{definitionUuid}/pause": RouteCase(
        f"/api/v1/admin/measurement/predictions/definitions/{U}/pause",
        lambda c: c.admin.predictions.pause_definition("acme", U),
    ),
    "admin-api POST /api/v1/admin/measurement/predictions/definitions/{definitionUuid}/publish": RouteCase(
        f"/api/v1/admin/measurement/predictions/definitions/{U}/publish",
        lambda c: c.admin.predictions.publish_version(
            "acme", U, {"created_by": "ada", "definition": {"target": "signups"}}
        ),
    ),
    "admin-api POST /api/v1/admin/measurement/predictions/definitions/{definitionUuid}/resume": RouteCase(
        f"/api/v1/admin/measurement/predictions/definitions/{U}/resume",
        lambda c: c.admin.predictions.resume_definition("acme", U),
    ),
    "admin-api POST /api/v1/admin/measurement/predictions/definitions/{definitionUuid}/run-now": RouteCase(
        f"/api/v1/admin/measurement/predictions/definitions/{U}/run-now",
        lambda c: c.admin.predictions.run_now("acme", U),
    ),
    "admin-api POST /api/v1/admin/measurement/predictions/definitions": RouteCase(
        "/api/v1/admin/measurement/predictions/definitions",
        lambda c: c.admin.predictions.create_definition(
            "acme", {"definition_key": "signups", "display_name": "Signups"}
        ),
    ),
    "admin-api POST /api/v1/admin/measurement/predictions/sources/{sourceUuid}/activate": RouteCase(
        f"/api/v1/admin/measurement/predictions/sources/{U}/activate",
        lambda c: c.admin.predictions.activate_signal_source("acme", U),
    ),
    "admin-api POST /api/v1/admin/measurement/predictions/sources/{sourceUuid}/archive": RouteCase(
        f"/api/v1/admin/measurement/predictions/sources/{U}/archive",
        lambda c: c.admin.predictions.archive_signal_source("acme", U),
    ),
    "admin-api POST /api/v1/admin/measurement/predictions/sources": RouteCase(
        "/api/v1/admin/measurement/predictions/sources",
        lambda c: c.admin.predictions.create_signal_source(
            "acme", {"source_key": "crm", "display_name": "CRM", "source_mode": "push", "configuration": {}}
        ),
    ),
    "admin-api POST /api/v1/admin/measurement/projects/{projectUuid}/observations:bulk": RouteCase(
        f"/api/v1/admin/measurement/projects/{U}/observations:bulk",
        lambda c: c.admin.measurement.projects.submit_observations(U, {"rows": [{}]}),
    ),
    "admin-api POST /api/v1/admin/measurement/projects/{projectUuid}/observations:csv": RouteCase(
        f"/api/v1/admin/measurement/projects/{U}/observations:csv",
        lambda c: c.admin.measurement.projects.import_csv_string(U, "a,b\n1,2", 1),
    ),
    "admin-api POST /api/v1/admin/measurement/projects": RouteCase(
        "/api/v1/admin/measurement/projects",
        lambda c: c.admin.measurement.projects.create(
            {
                "projectCode": "p1",
                "name": "Launch",
                "kind": "forecast",
                "series": [MEASUREMENT_SERIES],
                "target": MEASUREMENT_TARGET,
            }
        ),
    ),
    "admin-api POST /api/v1/admin/oauth-clients/{clientId}/rotate-secret": RouteCase(
        f"/api/v1/admin/oauth-clients/{U}/rotate-secret", lambda c: c.admin.oauth_clients.rotate_secret(U, OPT)
    ),
    "admin-api POST /api/v1/admin/oauth-clients": RouteCase(
        "/api/v1/admin/oauth-clients",
        lambda c: c.admin.oauth_clients.create(
            {"clientId": "client-1", "companySlug": "acme", "profile": "producer", "scopes": ["events.write"]},
            OPT,
        ),
    ),
    "admin-api POST /api/v1/admin/offboarding/schedules/{tenantSlug}/cancel": RouteCase(
        "/api/v1/admin/offboarding/schedules/acme/cancel",
        lambda c: c.admin.offboarding.cancel_schedule("acme", {"reason": "staying"}),
    ),
    "admin-api POST /api/v1/admin/offboarding/schedules": RouteCase(
        "/api/v1/admin/offboarding/schedules",
        lambda c: c.admin.offboarding.schedule(
            {"tenantSlug": "acme", "effectiveAt": "2026-12-01T00:00:00Z", "gracePeriodDays": 30, "reason": "closing"}
        ),
    ),
    "admin-api POST /api/v1/admin/offboarding/requests/{requestUuid}/acknowledge": RouteCase(
        f"/api/v1/admin/offboarding/requests/{U}/acknowledge", lambda c: c.admin.offboarding.acknowledge(U)
    ),
    "admin-api POST /api/v1/admin/offboarding/requests/{requestUuid}/execute": RouteCase(
        f"/api/v1/admin/offboarding/requests/{U}/execute", lambda c: c.admin.offboarding.execute(U)
    ),
    "admin-api POST /api/v1/admin/offboarding/requests/{requestUuid}/export": RouteCase(
        f"/api/v1/admin/offboarding/requests/{U}/export", lambda c: c.admin.offboarding.export(U)
    ),
    "admin-api POST /api/v1/admin/offboarding/requests/{requestUuid}/preview": RouteCase(
        f"/api/v1/admin/offboarding/requests/{U}/preview", lambda c: c.admin.offboarding.preview(U)
    ),
    "admin-api POST /api/v1/admin/offboarding/requests/{requestUuid}/retry": RouteCase(
        f"/api/v1/admin/offboarding/requests/{U}/retry", lambda c: c.admin.offboarding.retry(U)
    ),
    "admin-api POST /api/v1/admin/offboarding/{requestUuid}/cancel": RouteCase(
        f"/api/v1/admin/offboarding/{U}/cancel", lambda c: c.admin.offboarding.cancel_request(U, {"reason": "staying"})
    ),
    "admin-api POST /api/v1/admin/offboarding/{requestUuid}/confirm": RouteCase(
        f"/api/v1/admin/offboarding/{U}/confirm", lambda c: c.admin.offboarding.confirm_request(U)
    ),
    "admin-api POST /api/v1/admin/offboarding": RouteCase(
        "/api/v1/admin/offboarding", lambda c: c.admin.offboarding.request({"confirmation": "acme"})
    ),
    "admin-api POST /api/v1/admin/privacy/erasures/{requestUuid}/force": RouteCase(
        f"/api/v1/admin/privacy/erasures/{U}/force", lambda c: c.admin.privacy_erasures.force(U)
    ),
    "admin-api POST /api/v1/admin/privacy/erasures": RouteCase(
        "/api/v1/admin/privacy/erasures",
        lambda c: c.admin.privacy_erasures.create(
            {
                "companySlug": "acme",
                "redactionId": "r1",
                "reason": "request",
                "forceNow": False,
                "selector": {"type": "user_id", "value": "u1"},
            }
        ),
    ),
    "admin-api POST /api/v1/admin/reporting-packs/drafts/{draftId}/publish": RouteCase(
        f"/api/v1/admin/reporting-packs/drafts/{U}/publish", lambda c: c.admin.reporting_packs.publish(U)
    ),
    "admin-api POST /api/v1/admin/reporting-packs/drafts": RouteCase(
        "/api/v1/admin/reporting-packs/drafts", lambda c: c.admin.reporting_packs.create_draft({"definition": PACK})
    ),
    "admin-api POST /api/v1/admin/reporting-packs/setup-templates/{kind}/bind": RouteCase(
        "/api/v1/admin/reporting-packs/setup-templates/sample/bind",
        lambda c: c.admin.reporting_packs.bind_setup_template(
            "sample", {"bindings": {"eventType": "log", "severityField": "severity", "resourceField": "resource"}}
        ),
    ),
    "admin-api POST /api/v1/admin/reporting-packs/preview": RouteCase(
        "/api/v1/admin/reporting-packs/preview", lambda c: c.admin.reporting_packs.preview(PACK_PREVIEW)
    ),
    "admin-api POST /api/v1/admin/reporting-packs/validate": RouteCase(
        "/api/v1/admin/reporting-packs/validate", lambda c: c.admin.reporting_packs.validate({"definition": PACK})
    ),
    "admin-api POST /api/v1/admin/retention/policies/{tenantSlug}/apply": RouteCase(
        "/api/v1/admin/retention/policies/acme/apply", lambda c: c.admin.retention.apply("acme")
    ),
    "admin-api POST /api/v1/admin/retention/policies/{tenantSlug}/preview": RouteCase(
        "/api/v1/admin/retention/policies/acme/preview", lambda c: c.admin.retention.preview("acme")
    ),
    "admin-api POST /api/v1/admin/tenants": RouteCase(
        "/api/v1/admin/tenants", lambda c: c.admin.tenants.create({"slug": "acme", "companyName": "Acme"})
    ),
    "admin-api POST /api/v1/admin/time-plans/preview": RouteCase(
        "/api/v1/admin/time-plans/preview", lambda c: c.admin.time_plans.preview("acme", TIME_PLAN)
    ),
    "admin-api POST /api/v1/admin/time-plans/runs/{runUuid}/annotations/{annotationUuid}/corrections": RouteCase(
        f"/api/v1/admin/time-plans/runs/{U}/annotations/{U}/corrections",
        lambda c: c.admin.time_plans.correct_annotation("acme", U, U, TimePlanAnnotationInput("note", text="Late")),
    ),
    "admin-api POST /api/v1/admin/time-plans/runs/{runUuid}/annotations/{annotationUuid}/redact": RouteCase(
        f"/api/v1/admin/time-plans/runs/{U}/annotations/{U}/redact",
        lambda c: c.admin.time_plans.redact_annotation("acme", U, U, TimePlanRedactionRequest("personal data")),
    ),
    "admin-api POST /api/v1/admin/time-plans/runs/{runUuid}/annotations": RouteCase(
        f"/api/v1/admin/time-plans/runs/{U}/annotations",
        lambda c: c.admin.time_plans.create_annotation("acme", U, TimePlanAnnotationInput("note", text="Late")),
    ),
    "admin-api POST /api/v1/admin/time-plans/runs/{runUuid}/commands": RouteCase(
        f"/api/v1/admin/time-plans/runs/{U}/commands",
        lambda c: c.admin.time_plans.execute("acme", U, TimePlanCommandRequest(U, "start-1", 0, "start_run")),
    ),
    "admin-api POST /api/v1/admin/time-plans/runs": RouteCase(
        "/api/v1/admin/time-plans/runs", lambda c: c.admin.time_plans.create_run("acme", TimePlanRunRequest(U))
    ),
    "admin-api POST /api/v1/admin/time-plans/{planUuid}/publish": RouteCase(
        f"/api/v1/admin/time-plans/{U}/publish",
        lambda c: c.admin.time_plans.publish("acme", U, TimePlanRevisionRequest(1)),
    ),
    "admin-api POST /api/v1/admin/time-plans/{planUuid}/retire": RouteCase(
        f"/api/v1/admin/time-plans/{U}/retire", lambda c: c.admin.time_plans.retire("acme", U)
    ),
    "admin-api POST /api/v1/admin/time-plans": RouteCase(
        "/api/v1/admin/time-plans",
        lambda c: c.admin.time_plans.create("acme", TimePlanDraftRequest("daily", "Daily", TIME_PLAN)),
    ),
    "admin-api POST /api/v1/admin/subject-exports/{requestId}/cancel": RouteCase(
        f"/api/v1/admin/subject-exports/{U}/cancel", lambda c: c.admin.subject_exports.cancel(U)
    ),
    "admin-api POST /api/v1/admin/subject-exports/{requestId}/force": RouteCase(
        f"/api/v1/admin/subject-exports/{U}/force", lambda c: c.admin.subject_exports.force(U, "acme")
    ),
    "admin-api POST /api/v1/admin/subject-exports": RouteCase(
        "/api/v1/admin/subject-exports",
        lambda c: c.admin.subject_exports.create(
            {"idempotencyKey": "export-1", "opaqueSubjectId": "subject-1", "scope": "both"}
        ),
    ),
    "admin-api POST /api/v1/data-spaces": RouteCase(
        "/api/v1/data-spaces", lambda c: c.provisioning.data_spaces.create({"slug": "acme", "companyName": "Acme"})
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/attestation": RouteCase(
        f"/api/v1/site-domains/{U}/attestation", lambda c: c.admin.site_domains.attest(U)
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/audit": RouteCase(
        f"/api/v1/site-domains/{U}/audit", lambda c: c.admin.site_domains.request_audit(U)
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/saved-reports": RouteCase(
        f"/api/v1/site-domains/{U}/saved-reports", lambda c: c.admin.site_domains.save_report(U, {"name": "Weekly"})
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/campaign-links/{linkUuid}/archive": RouteCase(
        f"/api/v1/site-domains/{U}/campaign-links/{U}/archive",
        lambda c: c.admin.site_domains.archive_campaign_link(U, U),
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/campaign-links": RouteCase(
        f"/api/v1/site-domains/{U}/campaign-links",
        lambda c: c.admin.site_domains.create_campaign_link(
            U, {"url": "https://example.com/", "source": "news", "medium": "email", "campaign": "launch"}
        ),
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/search/inspections": RouteCase(
        f"/api/v1/site-domains/{U}/search/inspections",
        lambda c: c.admin.site_domains.request_search_inspection(U, "sample"),
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/search/{provider}/retry": RouteCase(
        f"/api/v1/site-domains/{U}/search/google/retry", lambda c: c.admin.site_domains.retry_search_import(U, "google")
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/indexnow/submissions": RouteCase(
        f"/api/v1/site-domains/{U}/indexnow/submissions", lambda c: c.admin.site_domains.submit_indexnow(U, "sample")
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/indexnow/verify": RouteCase(
        f"/api/v1/site-domains/{U}/indexnow/verify", lambda c: c.admin.site_domains.verify_indexnow(U)
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/page-check": RouteCase(
        f"/api/v1/site-domains/{U}/page-check", lambda c: c.admin.site_domains.check_page(U, "sample", "sample")
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/page-rechecks": RouteCase(
        f"/api/v1/site-domains/{U}/page-rechecks", lambda c: c.admin.site_domains.request_page_recheck(U, "sample")
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/rankings/keywords": RouteCase(
        f"/api/v1/site-domains/{U}/rankings/keywords",
        lambda c: c.admin.site_domains.track_keyword(U, {"keyword": "custd"}),
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/report-shares": RouteCase(
        f"/api/v1/site-domains/{U}/report-shares", lambda c: c.admin.site_domains.create_report_share(U)
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/robots-test": RouteCase(
        f"/api/v1/site-domains/{U}/robots-test", lambda c: c.admin.site_domains.test_robots(U, "sample", "sample")
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/status-page/preview": RouteCase(
        f"/api/v1/site-domains/{U}/status-page/preview",
        lambda c: c.admin.site_domains.preview_status_page(U, STATUS_DRAFT),
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/status-page/updates": RouteCase(
        f"/api/v1/site-domains/{U}/status-page/updates",
        lambda c: c.admin.site_domains.post_status_page_update(U, {"requestUuid": U, "message": "Fixed"}),
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/verify": RouteCase(
        f"/api/v1/site-domains/{U}/verify", lambda c: c.admin.site_domains.verify(U)
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/wording-compare": RouteCase(
        f"/api/v1/site-domains/{U}/wording-compare",
        lambda c: c.admin.site_domains.compare_wording(U, "sample", "sample"),
    ),
    "admin-api POST /api/v1/site-domains": RouteCase(
        "/api/v1/site-domains", lambda c: c.admin.site_domains.create({"host": "example.com"})
    ),
    "admin-api POST /api/v1/producer-provisioning/{clientId}/rotate-secret": RouteCase(
        f"/api/v1/producer-provisioning/{U}/rotate-secret", lambda c: c.provisioning.producers.rotate_secret(U)
    ),
    "admin-api POST /api/v1/producer-provisioning": RouteCase(
        "/api/v1/producer-provisioning",
        lambda c: c.provisioning.producers.provision({"companySlug": "acme", "producerSlug": "web"}),
    ),
    "admin-api PUT /api/v1/admin/event-schemas/{schemaUuid}/field-data-labels": RouteCase(
        f"/api/v1/admin/event-schemas/{U}/field-data-labels",
        lambda c: c.admin.data_labels.set_schema_field_assignment(
            U, {"definitionUuid": U, "fieldPath": "payload.path", "valueUuid": U}
        ),
    ),
    "admin-api PUT /api/v1/admin/event-types/{slug}/data-label-defaults/{definitionUuid}": RouteCase(
        f"/api/v1/admin/event-types/acme/data-label-defaults/{U}",
        lambda c: c.admin.data_labels.set_event_type_default("acme", U, {"valueUuid": U}),
    ),
    "admin-api PUT /api/v1/admin/reporting-packs/drafts/{draftId}": RouteCase(
        f"/api/v1/admin/reporting-packs/drafts/{U}",
        lambda c: c.admin.reporting_packs.update_draft(U, {"definition": PACK, "expectedRevision": 1}),
    ),
    "admin-api PUT /api/v1/admin/retention/policies/{tenantSlug}": RouteCase(
        "/api/v1/admin/retention/policies/acme",
        lambda c: c.admin.retention.upsert(
            "acme",
            {"scope": "tenant", "retentionClass": "raw", "maxAgeSeconds": 86400, "precedence": 1, "legalHold": False},
        ),
    ),
    "admin-api PUT /api/v1/site-domains/ai-settings/consent": RouteCase(
        "/api/v1/site-domains/ai-settings/consent",
        lambda c: c.admin.site_domains.set_ai_consent({"action": "grant", "termsVersion": "2026-11"}),
    ),
    "admin-api POST /api/v1/site-domains/ai-settings/keys": RouteCase(
        "/api/v1/site-domains/ai-settings/keys",
        lambda c: c.admin.site_domains.add_ai_key({"provider": "openai", "apiKey": "example"}),
    ),
    "admin-api DELETE /api/v1/site-domains/ai-settings/keys/{keyUuid}": RouteCase(
        "/api/v1/site-domains/ai-settings/keys/a1", lambda c: c.admin.site_domains.remove_ai_key("a1")
    ),
    "admin-api POST /api/v1/site-domains/ai-settings/keys/{keyUuid}/check": RouteCase(
        "/api/v1/site-domains/ai-settings/keys/a1/check", lambda c: c.admin.site_domains.check_ai_key("a1")
    ),
    "admin-api PUT /api/v1/site-domains/ai-settings": RouteCase(
        "/api/v1/site-domains/ai-settings", lambda c: c.admin.site_domains.set_ai_settings(AI_SETTINGS)
    ),
    "admin-api PUT /api/v1/site-domains/alert-destination": RouteCase(
        "/api/v1/site-domains/alert-destination", lambda c: c.admin.site_domains.set_alert_destination([])
    ),
    "admin-api PUT /api/v1/site-domains/search-pool": RouteCase(
        "/api/v1/site-domains/search-pool", lambda c: c.admin.site_domains.set_search_pool(False)
    ),
    "admin-api PUT /api/v1/site-domains/keyword-lists": RouteCase(
        "/api/v1/site-domains/keyword-lists",
        lambda c: c.admin.site_domains.save_keyword_list({"name": "Core", "keywords": ["custd"]}),
    ),
    "admin-api PUT /api/v1/site-domains/project-context": RouteCase(
        "/api/v1/site-domains/project-context", lambda c: c.admin.site_domains.set_project_context({})
    ),
    "admin-api PUT /api/v1/site-domains/{domainUuid}/analytics/ga4": RouteCase(
        f"/api/v1/site-domains/{U}/analytics/ga4", lambda c: c.admin.site_domains.connect_analytics(U, U)
    ),
    "admin-api PUT /api/v1/site-domains/{domainUuid}/saved-reports/{reportUuid}": RouteCase(
        f"/api/v1/site-domains/{U}/saved-reports/{U}",
        lambda c: c.admin.site_domains.replace_saved_report(U, U, {"name": "Weekly"}),
    ),
    "admin-api PUT /api/v1/site-domains/{domainUuid}/checks": RouteCase(
        f"/api/v1/site-domains/{U}/checks", lambda c: c.admin.site_domains.set_check_mode(U, "warm")
    ),
    "admin-api PUT /api/v1/site-domains/{domainUuid}/settings": RouteCase(
        f"/api/v1/site-domains/{U}/settings",
        lambda c: c.admin.site_domains.update_settings(U, {"watch": "uptime", "addressKind": "temporary"}),
    ),
    "admin-api PUT /api/v1/site-domains/{domainUuid}/search/{provider}": RouteCase(
        f"/api/v1/site-domains/{U}/search/google",
        lambda c: c.admin.site_domains.connect_search(U, "google", {"property": "sc-domain:example.com"}),
    ),
    "admin-api PUT /api/v1/site-domains/{domainUuid}/indexnow": RouteCase(
        f"/api/v1/site-domains/{U}/indexnow", lambda c: c.admin.site_domains.enable_indexnow(U)
    ),
    "admin-api PUT /api/v1/site-domains/{domainUuid}/lighthouse/pages": RouteCase(
        f"/api/v1/site-domains/{U}/lighthouse/pages", lambda c: c.admin.site_domains.set_lighthouse_pages(U, "sample")
    ),
    "admin-api PUT /api/v1/site-domains/{domainUuid}/probes": RouteCase(
        f"/api/v1/site-domains/{U}/probes", lambda c: c.admin.site_domains.set_probes(U, {})
    ),
    "admin-api PUT /api/v1/site-domains/{domainUuid}/rankings/keywords/{keywordUuid}": RouteCase(
        f"/api/v1/site-domains/{U}/rankings/keywords/{U}",
        lambda c: c.admin.site_domains.update_tracked_keyword(U, U, paused=True),
    ),
    "admin-api PUT /api/v1/site-domains/{domainUuid}/status-page": RouteCase(
        f"/api/v1/site-domains/{U}/status-page", lambda c: c.admin.site_domains.publish_status_page(U, STATUS_DRAFT)
    ),
    "analytics-api GET /api/v1/processing/{receiptUuid}": RouteCase(
        f"/api/v1/processing/{U}", lambda c: c.reporting.receipt(U)
    ),
    "analytics-api GET /api/v1/reporting/dashboards/{key}": RouteCase(
        "/api/v1/reporting/dashboards/sample-key", lambda c: c.reporting.dashboard("sample-key")
    ),
    "analytics-api GET /api/v1/reporting/exports/{exportID}/artifacts/{artifactID}": RouteCase(
        f"/api/v1/reporting/exports/{U}/artifacts/{U}", lambda c: c.reporting.download_export(U, U)
    ),
    "analytics-api GET /api/v1/reporting/exports/{exportID}": RouteCase(
        f"/api/v1/reporting/exports/{U}", lambda c: c.reporting.get_export(U)
    ),
    "analytics-api GET /api/v1/reporting/exports": RouteCase(
        "/api/v1/reporting/exports", lambda c: c.reporting.list_exports()
    ),
    "analytics-api GET /api/v1/reporting/outputs/{outputUuid}": RouteCase(
        f"/api/v1/reporting/outputs/{U}", lambda c: c.reporting.output(U)
    ),
    "analytics-api GET /api/v1/reporting/outputs": RouteCase(
        "/api/v1/reporting/outputs", lambda c: c.reporting.outputs()
    ),
    "analytics-api POST /api/v1/analytics/query-range": RouteCase(
        "/api/v1/analytics/query-range",
        lambda c: c.analytics.query_range(
            {"from": "2026-11-01", "to": "2026-11-02", "eventType": "page_view", "groupBy": "day", "limit": 10}
        ),
    ),
    "analytics-api POST /api/v1/analytics/query": RouteCase(
        "/api/v1/analytics/query",
        lambda c: c.analytics.query({"date": "2026-11-01", "eventType": "page_view", "limit": 10}),
    ),
    "analytics-api POST /api/v1/reporting/exports/{exportID}/cancel": RouteCase(
        f"/api/v1/reporting/exports/{U}/cancel", lambda c: c.reporting.cancel_export(U)
    ),
    "analytics-api POST /api/v1/reporting/exports": RouteCase(
        "/api/v1/reporting/exports",
        lambda c: c.reporting.create_export(
            {"dashboardKey": "overview", "formats": ["csv"], "parameters": {"rangeDays": 7}}
        ),
    ),
    "analytics-api POST /api/v1/reporting/insights/subject": RouteCase(
        "/api/v1/reporting/insights/subject",
        lambda c: c.reporting.subject_insight({"template": "page_summary", "subject": "/", "rangeDays": 7}),
    ),
    "analytics-api POST /api/v1/reporting/outputs/{outputUuid}/query": RouteCase(
        f"/api/v1/reporting/outputs/{U}/query", lambda c: c.reporting.query_output(U, REPORT_QUERY)
    ),
    "analytics-api POST /api/v1/reporting/query": RouteCase(
        "/api/v1/reporting/query", lambda c: c.reporting.query(REPORT_QUERY)
    ),
    "schema-registry DELETE /api/v1/parsers/{uuid}": RouteCase(f"/api/v1/parsers/{U}", lambda c: c.parsers.delete(U)),
    "schema-registry GET /api/v1/parsers/presets": RouteCase(
        "/api/v1/parsers/presets", lambda c: c.parsers.list_presets()
    ),
    "schema-registry GET /api/v1/parsers": RouteCase("/api/v1/parsers", lambda c: c.parsers.list()),
    "schema-registry POST /api/v1/parsers": RouteCase("/api/v1/parsers", lambda c: c.parsers.create(PARSER)),
    "schema-registry PUT /api/v1/parsers/{uuid}": RouteCase(
        f"/api/v1/parsers/{U}", lambda c: c.parsers.update(U, PARSER)
    ),
    "admin-api GET /api/v1/tenant-storage-locations": RouteCase(
        "/api/v1/tenant-storage-locations", lambda c: c.admin.tenant_storage.list()
    ),
    "admin-api POST /api/v1/tenant-storage-locations": RouteCase(
        "/api/v1/tenant-storage-locations", lambda c: c.admin.tenant_storage.create()
    ),
    "admin-api GET /api/v1/tenant-storage-locations/{id}": RouteCase(
        "/api/v1/tenant-storage-locations/7", lambda c: c.admin.tenant_storage.get(7)
    ),
    "admin-api DELETE /api/v1/tenant-storage-locations/{id}": RouteCase(
        "/api/v1/tenant-storage-locations/7", lambda c: c.admin.tenant_storage.revoke(7)
    ),
    "schema-registry GET /api/v1/schemas": RouteCase("/api/v1/schemas", lambda c: c.admin.schemas.list()),
    "schema-registry GET /api/v1/schemas/{eventType}/versions": RouteCase(
        "/api/v1/schemas/page_view/versions", lambda c: c.admin.schemas.list_versions("page_view")
    ),
    "schema-registry GET /api/v1/schemas/{eventType}/{version}": RouteCase(
        "/api/v1/schemas/page_view/1.0.0", lambda c: c.admin.schemas.get("page_view", "1.0.0")
    ),
    "schema-registry POST /api/v1/schemas": RouteCase("/api/v1/schemas", lambda c: c.admin.schemas.register(SCHEMA)),
    "admin-api GET /api/v1/data-spaces/site-checks": RouteCase(
        "/api/v1/data-spaces/site-checks", lambda c: c.provisioning.data_spaces.list_site_checks()
    ),
    "admin-api GET /api/v1/data-spaces/usage": RouteCase(
        "/api/v1/data-spaces/usage", lambda c: c.provisioning.data_spaces.get_usage()
    ),
    "admin-api GET /api/v1/data-spaces/{slug}/producer-reservations": RouteCase(
        "/api/v1/data-spaces/acme/producer-reservations", lambda c: c.provisioning.reservations.list("acme")
    ),
    "admin-api POST /api/v1/data-spaces/{slug}/producer-reservations": RouteCase(
        "/api/v1/data-spaces/acme/producer-reservations",
        lambda c: c.provisioning.reservations.reserve("acme", {"producerSlug": "web", "ttlSeconds": 60}),
    ),
    "admin-api POST /api/v1/data-spaces/{slug}/producer-reservations/{producerSlug}/claim": RouteCase(
        "/api/v1/data-spaces/acme/producer-reservations/web/claim",
        lambda c: c.provisioning.reservations.claim("acme", "web", {"claimedByClientId": U}),
    ),
    "admin-api DELETE /api/v1/data-spaces/{slug}/producer-reservations/{producerSlug}": RouteCase(
        "/api/v1/data-spaces/acme/producer-reservations/web",
        lambda c: c.provisioning.reservations.release("acme", "web"),
    ),
    "admin-api GET /api/v1/producer-provisioning/{clientId}": RouteCase(
        f"/api/v1/producer-provisioning/{U}", lambda c: c.provisioning.producers.get(U)
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/uptime-check": RouteCase(
        f"/api/v1/site-domains/{U}/uptime-check", lambda c: c.admin.site_domains.request_uptime_check(U)
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/incidents/{incidentUuid}/acknowledgment": RouteCase(
        f"/api/v1/site-domains/{U}/incidents/{U}/acknowledgment",
        lambda c: c.admin.site_domains.acknowledge_incident(U, U),
    ),
    "admin-api PUT /api/v1/site-domains/{domainUuid}/browser-collector": RouteCase(
        f"/api/v1/site-domains/{U}/browser-collector",
        lambda c: c.admin.site_domains.set_browser_collector(U, {"mode": "disabled"}),
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/finding-dismissals": RouteCase(
        f"/api/v1/site-domains/{U}/finding-dismissals", lambda c: c.admin.site_domains.list_finding_dismissals(U)
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/finding-dismissals": RouteCase(
        f"/api/v1/site-domains/{U}/finding-dismissals",
        lambda c: c.admin.site_domains.dismiss_finding(U, {"findingUuid": U, "reason": "known", "scope": "rule"}),
    ),
    "admin-api PUT /api/v1/site-domains/{domainUuid}/external-findings": RouteCase(
        f"/api/v1/site-domains/{U}/external-findings",
        lambda c: c.admin.site_domains.sync_external_findings(U, {"reporter": "awthy", "findings": []}),
    ),
    "admin-api DELETE /api/v1/site-domains/{domainUuid}/finding-dismissals/{dismissalUuid}": RouteCase(
        f"/api/v1/site-domains/{U}/finding-dismissals/{U}", lambda c: c.admin.site_domains.restore_finding(U, U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/heartbeats": RouteCase(
        f"/api/v1/site-domains/{U}/heartbeats", lambda c: c.admin.site_domains.list_heartbeats(U)
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/heartbeats": RouteCase(
        f"/api/v1/site-domains/{U}/heartbeats", lambda c: c.admin.site_domains.create_heartbeat(U, HEARTBEAT)
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/heartbeats/{monitorUuid}/credential": RouteCase(
        f"/api/v1/site-domains/{U}/heartbeats/{U}/credential", lambda c: c.admin.site_domains.rotate_heartbeat(U, U)
    ),
    "admin-api DELETE /api/v1/site-domains/{domainUuid}/heartbeats/{monitorUuid}": RouteCase(
        f"/api/v1/site-domains/{U}/heartbeats/{U}", lambda c: c.admin.site_domains.delete_heartbeat(U, U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/private-uptime": RouteCase(
        f"/api/v1/site-domains/{U}/private-uptime", lambda c: c.admin.site_domains.get_private_uptime(U)
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/private-uptime": RouteCase(
        f"/api/v1/site-domains/{U}/private-uptime",
        lambda c: c.admin.site_domains.create_private_uptime(U, {"networkLabel": "office"}),
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/private-uptime/check": RouteCase(
        f"/api/v1/site-domains/{U}/private-uptime/check", lambda c: c.admin.site_domains.request_private_uptime(U)
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/private-uptime/{monitorUuid}/credential": RouteCase(
        f"/api/v1/site-domains/{U}/private-uptime/{U}/credential",
        lambda c: c.admin.site_domains.rotate_private_uptime(U, U),
    ),
    "admin-api DELETE /api/v1/site-domains/{domainUuid}/private-uptime/{monitorUuid}": RouteCase(
        f"/api/v1/site-domains/{U}/private-uptime/{U}", lambda c: c.admin.site_domains.delete_private_uptime(U, U)
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/maintenance": RouteCase(
        f"/api/v1/site-domains/{U}/maintenance", lambda c: c.admin.site_domains.list_maintenance(U)
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/maintenance": RouteCase(
        f"/api/v1/site-domains/{U}/maintenance", lambda c: c.admin.site_domains.schedule_maintenance(U, MAINTENANCE)
    ),
    "admin-api DELETE /api/v1/site-domains/{domainUuid}/maintenance/{windowUuid}": RouteCase(
        f"/api/v1/site-domains/{U}/maintenance/{U}", lambda c: c.admin.site_domains.cancel_maintenance(U, U)
    ),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/app-links": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/app-links",
        lambda c: c.admin.auth_projects.list_environment_app_links(U, U),
    ),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/domain": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/domain",
        lambda c: c.admin.auth_projects.get_environment_domain(U, U),
    ),
    "admin-api PUT /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/domain": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/domain",
        lambda c: c.admin.auth_projects.bind_environment_domain(U, U, {"host": "auth.example.com"}),
    ),
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/domain/mint": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/domain/mint",
        lambda c: c.admin.auth_projects.mint_environment_domain(U, U, {"label": "acme-app"}),
    ),
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/domain/admit": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/domain/admit",
        lambda c: c.admin.auth_projects.admit_environment_domain(U, U),
    ),
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/domain/retry": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/domain/retry",
        lambda c: c.admin.auth_projects.retry_environment_domain(U, U),
    ),
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/domain/disable": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/domain/disable",
        lambda c: c.admin.auth_projects.disable_environment_domain(U, U),
    ),
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/domain/release": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/domain/release",
        lambda c: c.admin.auth_projects.release_environment_domain(U, U),
    ),
    (
        "admin-api PUT /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/domain/image-override"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/domain/image-override",
        lambda c: c.admin.auth_projects.set_environment_domain_image_override(U, U, IMAGE_OVERRIDE),
    ),
    (
        "admin-api DELETE /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/domain/image-override"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/domain/image-override",
        lambda c: c.admin.auth_projects.clear_environment_domain_image_override(U, U),
    ),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/releases": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/releases",
        lambda c: c.admin.auth_projects.list_app_releases(U, U),
    ),
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/releases": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/releases",
        lambda c: c.admin.auth_projects.create_app_release(U, U, {"files": [], "routing": {}}),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/releases/{releaseId}/files"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/releases/{U}/files",
        lambda c: c.admin.auth_projects.upload_app_release_file(U, U, U, "index.html", b"<html>"),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}"
        "/releases/{releaseId}/verify"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/releases/{U}/verify",
        lambda c: c.admin.auth_projects.verify_app_release(U, U, U),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}"
        "/releases/{releaseId}/promote"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/releases/{U}/promote",
        lambda c: c.admin.auth_projects.promote_app_release(U, U, U),
    ),
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/brand/logo": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/brand/logo",
        lambda c: c.admin.auth_projects.set_brand_logo(U, U, "logo.png", b"png"),
    ),
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/brand/favicon": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/brand/favicon",
        lambda c: c.admin.auth_projects.set_brand_favicon(U, U, "favicon.png", b"png"),
    ),
    "admin-api DELETE /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/brand/logo": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/brand/logo",
        lambda c: c.admin.auth_projects.clear_brand_logo(U, U),
    ),
    "admin-api DELETE /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/brand/favicon": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/brand/favicon",
        lambda c: c.admin.auth_projects.clear_brand_favicon(U, U),
    ),
    "ingest-api POST /api/v1/events/batch": RouteCase("/api/v1/events/batch", lambda c: _track_in_batch()),
    "ingest-api POST /api/v1/events": RouteCase("/api/v1/events", lambda c: c.ingest_event(EVENT)),
    "ingest-api POST /api/v1/parser-preview": RouteCase(
        "/api/v1/parser-preview", lambda c: c.parsers.preview({"parser": PARSER, "sample": "line", "maxLines": 1})
    ),
    "ingest-api POST /api/v1/raw": RouteCase(
        "/api/v1/raw", lambda c: c.ingest_raw_lines({"content": "line\n", "parserUuid": U})
    ),
    "admin-api GET /api/v1/app-hosts/{host}/discovery": RouteCase(
        "/api/v1/app-hosts/app.example.com/discovery", lambda c: read_app_discovery(BASE_URL, "app.example.com")
    ),
    "identity-api GET /api/v1/app/profile": RouteCase("/api/v1/app/profile", lambda c: _profile().read()),
    "identity-api PATCH /api/v1/app/profile": RouteCase(
        "/api/v1/app/profile", lambda c: _profile().update(PROFILE_UPDATE)
    ),
    "identity-api POST /api/v1/app/profile": RouteCase(
        "/api/v1/app/profile", lambda c: _profile().initialize(PROFILE_UPDATE)
    ),
    "identity-api GET /api/v1/app/profile/photo": RouteCase(
        "/api/v1/app/profile/photo", lambda c: _profile().read_photo()
    ),
    "identity-api PUT /api/v1/app/profile/photo": RouteCase(
        "/api/v1/app/profile/photo", lambda c: _profile().upload_photo(b"png", "image/png")
    ),
    "identity-api POST /api/v1/app/profile/photo": RouteCase(
        "/api/v1/app/profile/photo", lambda c: _profile().initialize_photo(b"png", "image/webp")
    ),
    "identity-api DELETE /api/v1/app/profile/photo": RouteCase(
        "/api/v1/app/profile/photo", lambda c: _profile().remove_photo()
    ),
    "identity-api GET /api/v1/app/profile/contacts": RouteCase(
        "/api/v1/app/profile/contacts", lambda c: _profile().list_contacts()
    ),
    "identity-api POST /api/v1/app/profile/contacts/emails": RouteCase(
        "/api/v1/app/profile/contacts/emails", lambda c: _profile().add_email({"email": "a@example.com"})
    ),
    "identity-api DELETE /api/v1/app/profile/contacts/emails/{linkId}": RouteCase(
        f"/api/v1/app/profile/contacts/emails/{U}", lambda c: _profile().remove_email(U)
    ),
    "identity-api POST /api/v1/app/profile/contacts/emails/{linkId}/primary": RouteCase(
        f"/api/v1/app/profile/contacts/emails/{U}/primary", lambda c: _profile().promote_email(U)
    ),
    "identity-api POST /api/v1/app/profile/contacts/emails/{linkId}/verify": RouteCase(
        f"/api/v1/app/profile/contacts/emails/{U}/verify", lambda c: _profile().start_email_verification(U)
    ),
    "identity-api POST /api/v1/app/profile/contacts/emails/{linkId}/verify/confirm": RouteCase(
        f"/api/v1/app/profile/contacts/emails/{U}/verify/confirm",
        lambda c: _profile().confirm_email_verification(U, {"code": "123456"}),
    ),
    "identity-api POST /api/v1/app/profile/contacts/phones": RouteCase(
        "/api/v1/app/profile/contacts/phones",
        lambda c: _profile().add_phone({"phone": "+27821234567", "region": "ZA"}),
    ),
    "identity-api DELETE /api/v1/app/profile/contacts/phones/{linkId}": RouteCase(
        f"/api/v1/app/profile/contacts/phones/{U}", lambda c: _profile().remove_phone(U)
    ),
    "identity-api POST /api/v1/app/profile/contacts/phones/{linkId}/primary": RouteCase(
        f"/api/v1/app/profile/contacts/phones/{U}/primary", lambda c: _profile().promote_phone(U)
    ),
    "identity-api POST /api/v1/app/profile/contacts/phones/{linkId}/verify": RouteCase(
        f"/api/v1/app/profile/contacts/phones/{U}/verify", lambda c: _profile().start_phone_verification(U)
    ),
    "identity-api POST /api/v1/app/profile/contacts/phones/{linkId}/verify/confirm": RouteCase(
        f"/api/v1/app/profile/contacts/phones/{U}/verify/confirm",
        lambda c: _profile().confirm_phone_verification(U, {"code": "123456"}),
    ),
    "admin-api GET /api/v1/admin/apps": RouteCase(
        "/api/v1/admin/apps", lambda c: c.admin.auth_projects.list_apps(after=U)
    ),
    "admin-api POST /api/v1/admin/apps": RouteCase(
        "/api/v1/admin/apps", lambda c: c.admin.auth_projects.create_app({"name": "Done when"}, OPT)
    ),
    "admin-api GET /api/v1/admin/apps/{slug}": RouteCase(
        "/api/v1/admin/apps/done-when", lambda c: c.admin.auth_projects.get_app("done-when")
    ),
    "admin-api GET /api/v1/admin/apps/{slug}/deploy-credentials": RouteCase(
        "/api/v1/admin/apps/done-when/deploy-credentials",
        lambda c: c.admin.auth_projects.list_app_deploy_credentials("done-when"),
    ),
    "admin-api GET /api/v1/admin/apps/{slug}/purchase-handoff-credentials": RouteCase(
        "/api/v1/admin/apps/done-when/purchase-handoff-credentials",
        lambda c: c.admin.auth_projects.list_purchase_handoff_credentials("done-when"),
    ),
    "admin-api POST /api/v1/admin/apps/{slug}/deploy-credentials": RouteCase(
        "/api/v1/admin/apps/done-when/deploy-credentials",
        lambda c: c.admin.auth_projects.create_app_deploy_credential("done-when"),
    ),
    "admin-api POST /api/v1/admin/apps/{slug}/purchase-handoff-credentials": RouteCase(
        "/api/v1/admin/apps/done-when/purchase-handoff-credentials",
        lambda c: c.admin.auth_projects.create_purchase_handoff_credential("done-when"),
    ),
    "admin-api DELETE /api/v1/admin/apps/{slug}/deploy-credentials/{clientId}": RouteCase(
        "/api/v1/admin/apps/done-when/deploy-credentials/client-1",
        lambda c: c.admin.auth_projects.delete_app_deploy_credential("done-when", "client-1"),
    ),
    "admin-api DELETE /api/v1/admin/apps/{slug}/purchase-handoff-credentials/{clientId}": RouteCase(
        "/api/v1/admin/apps/done-when/purchase-handoff-credentials/client-1",
        lambda c: c.admin.auth_projects.delete_purchase_handoff_credential("done-when", "client-1"),
    ),
    "admin-api GET /api/v1/admin/apps/{slug}/server-credentials": RouteCase(
        "/api/v1/admin/apps/done-when/server-credentials",
        lambda c: c.admin.auth_projects.list_app_server_credentials("done-when"),
    ),
    "admin-api POST /api/v1/admin/apps/{slug}/server-credentials": RouteCase(
        "/api/v1/admin/apps/done-when/server-credentials",
        lambda c: c.admin.auth_projects.create_app_server_credential("done-when", {"services": ["audit"]}),
    ),
    "admin-api DELETE /api/v1/admin/apps/{slug}/server-credentials/{clientId}": RouteCase(
        "/api/v1/admin/apps/done-when/server-credentials/client-1",
        lambda c: c.admin.auth_projects.delete_app_server_credential("done-when", "client-1"),
    ),
    "admin-api POST /api/v1/admin/apps/{slug}/server-credentials/{clientId}/replace": RouteCase(
        "/api/v1/admin/apps/done-when/server-credentials/client-1/replace",
        lambda c: c.admin.auth_projects.replace_app_server_credential("done-when", "client-1"),
    ),
    "admin-api POST /api/v1/admin/environments/{environmentId}/server-credentials/{clientId}/replace": RouteCase(
        f"/api/v1/admin/environments/{U}/server-credentials/client-1/replace",
        lambda c: c.admin.auth_projects.replace_environment_server_credential(U, "client-1"),
    ),
    "admin-api POST /api/v1/admin/apps/{slug}/audit-events": RouteCase(
        "/api/v1/admin/apps/done-when/audit-events",
        lambda c: c.admin.auth_projects.record_app_audit_events(
            "done-when",
            {
                "events": [
                    {
                        "eventId": U,
                        "action": "item.created",
                        "resourceType": "item",
                        "outcome": "success",
                        "occurredAt": "2026-12-02T10:00:00Z",
                    }
                ]
            },
        ),
    ),
    "admin-api POST /api/v1/admin/apps/{slug}/usage": RouteCase(
        "/api/v1/admin/apps/done-when/usage",
        lambda c: c.admin.auth_projects.record_app_usage(
            "done-when",
            {
                "facts": [
                    {
                        "sequence": 1,
                        "meter": "items.created",
                        "unit": "count",
                        "quantity": 1,
                        "occurredAt": "2026-12-02T10:00:00Z",
                    }
                ]
            },
        ),
    ),
    "admin-api POST /api/v1/admin/apps/{slug}/principal-authority": RouteCase(
        "/api/v1/admin/apps/done-when/principal-authority",
        lambda c: c.admin.auth_projects.check_app_principal_authority(
            "done-when", {"organisationId": "org-1", "principalId": "principal-1"}
        ),
    ),
    "admin-api POST /api/v1/admin/apps/{slug}/pause": RouteCase(
        "/api/v1/admin/apps/done-when/pause", lambda c: c.admin.auth_projects.pause_app("done-when", OPT)
    ),
    "admin-api POST /api/v1/admin/apps/{slug}/resume": RouteCase(
        "/api/v1/admin/apps/done-when/resume", lambda c: c.admin.auth_projects.resume_app("done-when", OPT)
    ),
    "admin-api POST /api/v1/admin/apps/{slug}/repair": RouteCase(
        "/api/v1/admin/apps/done-when/repair", lambda c: c.admin.auth_projects.repair_app("done-when", OPT)
    ),
    "admin-api POST /api/v1/admin/apps/{slug}/sign-in": RouteCase(
        "/api/v1/admin/apps/done-when/sign-in",
        lambda c: c.admin.auth_projects.set_app_sign_in("done-when", APP_SIGN_IN, OPT),
    ),
    "admin-api POST /api/v1/admin/tenants/{slug}/finalize": RouteCase(
        "/api/v1/admin/tenants/acme/finalize", lambda c: c.admin.tenants.finalize("acme", 7)
    ),
    "admin-api GET /api/v1/admin/tenants/{slug}/data-space-entitlement": RouteCase(
        "/api/v1/admin/tenants/acme/data-space-entitlement",
        lambda c: c.admin.tenants.get_data_space_entitlement("acme"),
    ),
    "admin-api PUT /api/v1/admin/tenants/{slug}/data-space-entitlement": RouteCase(
        "/api/v1/admin/tenants/acme/data-space-entitlement",
        lambda c: c.admin.tenants.update_data_space_entitlement("acme", ENTITLEMENT),
    ),
    "admin-api GET /api/v1/admin/tenants/{slug}/login-address-limit": RouteCase(
        "/api/v1/admin/tenants/acme/login-address-limit",
        lambda c: c.admin.tenants.get_login_address_limit("acme"),
    ),
    "admin-api PUT /api/v1/admin/tenants/{slug}/login-address-limit": RouteCase(
        "/api/v1/admin/tenants/acme/login-address-limit",
        lambda c: c.admin.tenants.update_login_address_limit("acme", {"limit": 3}),
    ),
    "admin-api PUT /api/v1/admin/tenants/{slug}/storage-limit": RouteCase(
        "/api/v1/admin/tenants/acme/storage-limit",
        lambda c: c.admin.tenants.update_storage_limit("acme", STORAGE_LIMIT),
    ),
    "admin-api GET /api/v1/admin/workflow-timings/definitions": RouteCase(
        "/api/v1/admin/workflow-timings/definitions",
        lambda c: c.admin.workflow_timings.list_definitions(company_slug="acme"),
    ),
    "admin-api GET /api/v1/admin/workflow-timings/definitions/{workflowKey}": RouteCase(
        "/api/v1/admin/workflow-timings/definitions/deploy",
        lambda c: c.admin.workflow_timings.get_definition("deploy", company_slug="acme"),
    ),
    "admin-api PUT /api/v1/admin/workflow-timings/definitions/{workflowKey}": RouteCase(
        "/api/v1/admin/workflow-timings/definitions/deploy",
        lambda c: c.admin.workflow_timings.reconcile_definition(TIMING_DECLARATION, company_slug="acme"),
    ),
    "admin-api GET /api/v1/admin/workflow-timings/definitions/{workflowKey}/duration-history": RouteCase(
        "/api/v1/admin/workflow-timings/definitions/deploy/duration-history",
        lambda c: c.admin.workflow_timings.get_duration_history("deploy", company_slug="acme", limit=10),
    ),
    "admin-api GET /api/v1/admin/workflow-timings/definitions/{workflowKey}/evaluation": RouteCase(
        "/api/v1/admin/workflow-timings/definitions/deploy/evaluation",
        lambda c: c.admin.workflow_timings.get_evaluation("deploy", company_slug="acme", series_key="run"),
    ),
    "admin-api POST /api/v1/admin/workflow-timings/observations": RouteCase(
        "/api/v1/admin/workflow-timings/observations",
        lambda c: c.admin.workflow_timings.append_observation(TIMING_OBSERVATION, company_slug="acme"),
    ),
    "admin-api POST /api/v1/admin/workflow-timings/observations:batch": RouteCase(
        "/api/v1/admin/workflow-timings/observations:batch",
        lambda c: c.admin.workflow_timings.append_observations([TIMING_OBSERVATION], company_slug="acme"),
    ),
    "admin-api POST /api/v1/admin/workflow-timings/corrections": RouteCase(
        "/api/v1/admin/workflow-timings/corrections",
        lambda c: c.admin.workflow_timings.correct_observation(
            {**TIMING_OBSERVATION, "supersedesFactUuid": U}, company_slug="acme"
        ),
    ),
    "admin-api GET /api/v1/admin/workflow-timings/runs": RouteCase(
        "/api/v1/admin/workflow-timings/runs",
        lambda c: c.admin.workflow_timings.list_runs(company_slug="acme", workflow_key="deploy", limit=10),
    ),
    "admin-api GET /api/v1/admin/workflow-timings/runs/{runUuid}": RouteCase(
        f"/api/v1/admin/workflow-timings/runs/{U}", lambda c: c.admin.workflow_timings.get_run(U, company_slug="acme")
    ),
    "admin-api GET /api/v1/admin/workflow-timings/runs/{runUuid}/prediction": RouteCase(
        f"/api/v1/admin/workflow-timings/runs/{U}/prediction",
        lambda c: c.admin.workflow_timings.get_prediction(U, company_slug="acme"),
    ),
    "admin-api POST /api/v1/admin/workflow-timings/runs/{runUuid}/rebuild": RouteCase(
        f"/api/v1/admin/workflow-timings/runs/{U}/rebuild",
        lambda c: c.admin.workflow_timings.rebuild_run(U, company_slug="acme"),
    ),
    "admin-api GET /api/v1/admin/users": RouteCase("/api/v1/admin/users", lambda c: c.admin.users.list()),
    "admin-api POST /api/v1/admin/users": RouteCase(
        "/api/v1/admin/users",
        lambda c: c.admin.users.create({"companySlug": "acme", "email": "a@example.com", "roles": ["tenant_admin"]}),
    ),
    "admin-api GET /api/v1/admin/users/{userUuid}": RouteCase(
        f"/api/v1/admin/users/{U}", lambda c: c.admin.users.get(U)
    ),
    "admin-api PUT /api/v1/admin/users/{userUuid}": RouteCase(
        f"/api/v1/admin/users/{U}", lambda c: c.admin.users.update(U, {"roles": ["tenant_admin"]})
    ),
    "admin-api POST /api/v1/admin/users/{userUuid}/disable": RouteCase(
        f"/api/v1/admin/users/{U}/disable", lambda c: c.admin.users.disable(U, {"reason": "left"})
    ),
    "admin-api POST /api/v1/admin/users/{userUuid}/enable": RouteCase(
        f"/api/v1/admin/users/{U}/enable", lambda c: c.admin.users.enable(U, {"roles": ["tenant_admin"]})
    ),
    "admin-api POST /api/v1/admin/users/{userUuid}/memberships": RouteCase(
        f"/api/v1/admin/users/{U}/memberships",
        lambda c: c.admin.users.add_membership(U, {"companySlug": "acme", "roles": ["tenant_admin"]}),
    ),
    "admin-api POST /api/v1/admin/users/{userUuid}/erase": RouteCase(
        f"/api/v1/admin/users/{U}/erase", lambda c: c.admin.users.erase(U)
    ),
    "admin-api POST /api/v1/admin/users/{userUuid}/reset-password": RouteCase(
        f"/api/v1/admin/users/{U}/reset-password", lambda c: c.admin.users.reset_password(U)
    ),
    "admin-api POST /api/v1/admin/users/{userUuid}/restore": RouteCase(
        f"/api/v1/admin/users/{U}/restore", lambda c: c.admin.users.restore(U, "acme", {"reason": "returned"})
    ),
    "admin-api POST /api/v1/admin/users/{userUuid}/retry-welcome": RouteCase(
        f"/api/v1/admin/users/{U}/retry-welcome", lambda c: c.admin.users.retry_welcome(U)
    ),
    "admin-api POST /api/v1/admin/users/{userUuid}/soft-delete": RouteCase(
        f"/api/v1/admin/users/{U}/soft-delete", lambda c: c.admin.users.soft_delete(U, "acme", {"reason": "left"})
    ),
    "admin-api GET /api/v1/admin/user-roles": RouteCase(
        "/api/v1/admin/user-roles", lambda c: c.admin.users.list_roles()
    ),
    "admin-api GET /api/v1/admin/impersonation-sessions": RouteCase(
        "/api/v1/admin/impersonation-sessions", lambda c: c.admin.impersonation.list()
    ),
    "admin-api POST /api/v1/admin/impersonation-sessions": RouteCase(
        "/api/v1/admin/impersonation-sessions",
        lambda c: c.admin.impersonation.start(
            {"companySlug": "acme", "targetUserUuid": U, "reason": "support", "expiresAt": "2026-11-01T01:00:00Z"}
        ),
    ),
    "admin-api POST /api/v1/admin/impersonation-sessions/{impersonationSessionUuid}/stop": RouteCase(
        f"/api/v1/admin/impersonation-sessions/{U}/stop", lambda c: c.admin.impersonation.stop(U)
    ),
    "admin-api POST /api/v1/admin/impersonation-sessions/{impersonationSessionUuid}/terminate": RouteCase(
        f"/api/v1/admin/impersonation-sessions/{U}/terminate", lambda c: c.admin.impersonation.terminate(U)
    ),
    "admin-api GET /api/v1/admin/oauth-client-admissions": RouteCase(
        "/api/v1/admin/oauth-client-admissions", lambda c: c.admin.oauth_client_admissions.list("acme")
    ),
    "admin-api POST /api/v1/admin/oauth-client-admissions/{admissionUuid}/review": RouteCase(
        f"/api/v1/admin/oauth-client-admissions/{U}/review",
        lambda c: c.admin.oauth_client_admissions.review(U, {"companySlug": "acme"}),
    ),
    "admin-api POST /api/v1/admin/oauth-client-admissions/{admissionUuid}/approve": RouteCase(
        f"/api/v1/admin/oauth-client-admissions/{U}/approve",
        lambda c: c.admin.oauth_client_admissions.approve(
            U, {"companySlug": "acme", "clientId": "c1", "expectedRevision": 1, "securityRevision": "r1", "grants": []}
        ),
    ),
    "admin-api POST /api/v1/admin/oauth-client-admissions/{admissionUuid}/revoke": RouteCase(
        f"/api/v1/admin/oauth-client-admissions/{U}/revoke",
        lambda c: c.admin.oauth_client_admissions.revoke(U, {"companySlug": "acme", "expectedRevision": 1}),
    ),
    "admin-api PATCH /api/v1/admin/oauth-clients/{clientId}/scopes": RouteCase(
        "/api/v1/admin/oauth-clients/client-1/scopes",
        lambda c: c.admin.oauth_clients.update_scopes("client-1", {"scopes": ["events.write"]}),
    ),
    "admin-api PUT /api/v1/admin/oauth-clients/{clientId}/roles": RouteCase(
        "/api/v1/admin/oauth-clients/client-1/roles",
        lambda c: c.admin.oauth_clients.set_roles("client-1", {"roles": ["tenant_analyst"]}),
    ),
    "admin-api POST /api/v1/admin/oauth-clients/{clientId}/replace-unknown-secret": RouteCase(
        "/api/v1/admin/oauth-clients/client-1/replace-unknown-secret",
        lambda c: c.admin.oauth_clients.replace_unknown_secret("client-1", OPT),
    ),
    "admin-api DELETE /api/v1/admin/measurement/projects/{projectUuid}/decisions/{decisionUuid}": RouteCase(
        "/api/v1/admin/measurement/projects/a1/decisions/a1",
        lambda c: c.admin.measurement.projects.delete_decision("a1", "a1"),
    ),
    "admin-api DELETE /api/v1/admin/uncertainty-models/{modelUuid}": RouteCase(
        "/api/v1/admin/uncertainty-models/a1", lambda c: c.admin.uncertainty_models.delete("a1")
    ),
    "admin-api GET /api/v1/admin/measurement/projects/{projectUuid}/decisions": RouteCase(
        "/api/v1/admin/measurement/projects/a1/decisions", lambda c: c.admin.measurement.projects.list_decisions("a1")
    ),
    "admin-api GET /api/v1/admin/measurement/projects/{projectUuid}/decisions/{decisionUuid}": RouteCase(
        "/api/v1/admin/measurement/projects/a1/decisions/a1",
        lambda c: c.admin.measurement.projects.get_decision("a1", "a1"),
    ),
    "admin-api GET /api/v1/admin/measurement/projects/{projectUuid}/estimates": RouteCase(
        "/api/v1/admin/measurement/projects/a1/estimates", lambda c: c.admin.measurement.projects.list_estimates("a1")
    ),
    "admin-api GET /api/v1/admin/measurement/projects/{projectUuid}/imports/{importUuid}": RouteCase(
        "/api/v1/admin/measurement/projects/a1/imports/a1",
        lambda c: c.admin.measurement.projects.get_import_run("a1", "a1"),
    ),
    "admin-api GET /api/v1/admin/uncertainty-models": RouteCase(
        "/api/v1/admin/uncertainty-models", lambda c: c.admin.uncertainty_models.list()
    ),
    "admin-api GET /api/v1/admin/uncertainty-models/{modelUuid}": RouteCase(
        "/api/v1/admin/uncertainty-models/a1", lambda c: c.admin.uncertainty_models.get("a1")
    ),
    "admin-api GET /api/v1/admin/uncertainty-models/{modelUuid}/versions": RouteCase(
        "/api/v1/admin/uncertainty-models/a1/versions", lambda c: c.admin.uncertainty_models.list_versions("a1")
    ),
    "admin-api GET /api/v1/admin/uncertainty-models/{modelUuid}/versions/{versionNumber}": RouteCase(
        "/api/v1/admin/uncertainty-models/a1/versions/1", lambda c: c.admin.uncertainty_models.get_version("a1", 1)
    ),
    "admin-api PATCH /api/v1/admin/measurement/projects/{projectUuid}": RouteCase(
        "/api/v1/admin/measurement/projects/a1", lambda c: c.admin.measurement.projects.update("a1", {})
    ),
    "admin-api PATCH /api/v1/admin/measurement/projects/{projectUuid}/decisions/{decisionUuid}": RouteCase(
        "/api/v1/admin/measurement/projects/a1/decisions/a1",
        lambda c: c.admin.measurement.projects.update_decision("a1", "a1", {}),
    ),
    (
        "admin-api POST /api/v1/admin/measurement/predictions/definitions/{definitionUuid}/duration-evaluations"
    ): RouteCase(
        "/api/v1/admin/measurement/predictions/definitions/a1/duration-evaluations",
        lambda c: c.admin.predictions.evaluate_duration_history("acme", "a1", {"planUuid": U, "semanticKey": "build"}),
    ),
    "admin-api POST /api/v1/admin/measurement/projects/{projectUuid}/calibration-exercises": RouteCase(
        "/api/v1/admin/measurement/projects/a1/calibration-exercises",
        lambda c: c.admin.measurement.projects.create_calibration_exercise(
            "a1", {"question": "How many?", "lowerBound": 1, "upperBound": 9, "confidence": 0.9}
        ),
    ),
    "admin-api POST /api/v1/admin/measurement/projects/{projectUuid}/cancel": RouteCase(
        "/api/v1/admin/measurement/projects/a1/cancel", lambda c: c.admin.measurement.projects.cancel("a1")
    ),
    "admin-api POST /api/v1/admin/measurement/projects/{projectUuid}/complete": RouteCase(
        "/api/v1/admin/measurement/projects/a1/complete",
        lambda c: c.admin.measurement.projects.complete("a1", {"completedAt": "2026-11-01T00:00:00Z"}),
    ),
    "admin-api POST /api/v1/admin/measurement/projects/{projectUuid}/decisions": RouteCase(
        "/api/v1/admin/measurement/projects/a1/decisions",
        lambda c: c.admin.measurement.projects.create_decision_model(
            "a1", {"decisionCode": "d1", "name": "Launch", "status": "draft", "choices": [], "variables": []}
        ),
    ),
    "admin-api POST /api/v1/admin/measurement/projects/{projectUuid}/estimates": RouteCase(
        "/api/v1/admin/measurement/projects/a1/estimates",
        lambda c: c.admin.measurement.projects.add_estimate("a1", {"lowDate": "2026-11-01", "highDate": "2026-12-01"}),
    ),
    "admin-api POST /api/v1/admin/measurement/projects/{projectUuid}/runs": RouteCase(
        "/api/v1/admin/measurement/projects/a1/runs",
        lambda c: c.admin.measurement.projects.add_run("a1", {"projectCode": "p2"}),
    ),
    "admin-api POST /api/v1/admin/measurement/projects/{projectUuid}/series": RouteCase(
        "/api/v1/admin/measurement/projects/a1/series",
        lambda c: c.admin.measurement.projects.add_series("a1", MEASUREMENT_SERIES),
    ),
    "admin-api POST /api/v1/admin/measurement/projects/{projectUuid}/targets": RouteCase(
        "/api/v1/admin/measurement/projects/a1/targets",
        lambda c: c.admin.measurement.projects.add_target("a1", MEASUREMENT_TARGET),
    ),
    "admin-api POST /api/v1/admin/measurement/projects/{projectUuid}/targets/{targetUuid}/reopen": RouteCase(
        "/api/v1/admin/measurement/projects/a1/targets/a1/reopen",
        lambda c: c.admin.measurement.projects.reopen_target("a1", "a1"),
    ),
    "admin-api POST /api/v1/admin/uncertainty-models": RouteCase(
        "/api/v1/admin/uncertainty-models", lambda c: c.admin.uncertainty_models.create({"name": "Cost"})
    ),
    "admin-api POST /api/v1/admin/uncertainty-models/{modelUuid}/copy": RouteCase(
        "/api/v1/admin/uncertainty-models/a1/copy", lambda c: c.admin.uncertainty_models.copy("a1", {})
    ),
    "admin-api POST /api/v1/admin/uncertainty-models/{modelUuid}/versions": RouteCase(
        "/api/v1/admin/uncertainty-models/a1/versions",
        lambda c: c.admin.uncertainty_models.create_version(
            "a1", {"quantities": [{"name": "cost", "kind": "input", "input": {"shape": "point", "value": 1}}]}
        ),
    ),
    "analytics-api GET /api/v1/measurement/overview": RouteCase(
        "/api/v1/measurement/overview", lambda c: c.measurement.overview()
    ),
    "analytics-api GET /api/v1/measurement/projects/{projectUuid}/forecast-runs/{runUuid}": RouteCase(
        "/api/v1/measurement/projects/a1/forecast-runs/a1",
        lambda c: c.measurement.projects.get_forecast_run("a1", "a1"),
    ),
    "analytics-api GET /api/v1/measurement/projects/{projectUuid}/forecast-story": RouteCase(
        "/api/v1/measurement/projects/a1/forecast-story", lambda c: c.measurement.projects.get_forecast_story("a1")
    ),
    "analytics-api GET /api/v1/measurement/uncertainty-models/{modelUuid}/runs": RouteCase(
        "/api/v1/measurement/uncertainty-models/a1/runs", lambda c: c.measurement.uncertainty_models.list_runs("a1")
    ),
    "analytics-api GET /api/v1/measurement/uncertainty-models/{modelUuid}/runs/{runUuid}": RouteCase(
        "/api/v1/measurement/uncertainty-models/a1/runs/a1",
        lambda c: c.measurement.uncertainty_models.get_run("a1", "a1"),
    ),
    "analytics-api POST /api/v1/measurement/projects/{projectUuid}/forecast-runs": RouteCase(
        "/api/v1/measurement/projects/a1/forecast-runs", lambda c: c.measurement.projects.run_forecast("a1", {})
    ),
    "analytics-api POST /api/v1/measurement/uncertainty-models/{modelUuid}/runs": RouteCase(
        "/api/v1/measurement/uncertainty-models/a1/runs",
        lambda c: c.measurement.uncertainty_models.create_run("a1", {"seed": 1}),
    ),
    "analytics-api GET /api/v1/measurement/predictions/definitions": RouteCase(
        "/api/v1/measurement/predictions/definitions", lambda c: c.measurement.predictions.list_definitions()
    ),
    "analytics-api GET /api/v1/measurement/predictions/definitions/{definitionUuid}": RouteCase(
        "/api/v1/measurement/predictions/definitions/a1", lambda c: c.measurement.predictions.get_definition("a1")
    ),
    "analytics-api GET /api/v1/measurement/predictions/definitions/{definitionUuid}/evaluations": RouteCase(
        "/api/v1/measurement/predictions/definitions/a1/evaluations",
        lambda c: c.measurement.predictions.get_latest_evaluation("a1"),
    ),
    "analytics-api GET /api/v1/measurement/predictions/definitions/{definitionUuid}/outcomes": RouteCase(
        "/api/v1/measurement/predictions/definitions/a1/outcomes",
        lambda c: c.measurement.predictions.list_outcomes("a1"),
    ),
    "analytics-api GET /api/v1/measurement/predictions/definitions/{definitionUuid}/runs": RouteCase(
        "/api/v1/measurement/predictions/definitions/a1/runs", lambda c: c.measurement.predictions.list_runs("a1")
    ),
    (
        "analytics-api GET /api/v1/measurement/projects/{projectUuid}/decisions/{decisionUuid}"
        "/simulation-runs/{runUuid}"
    ): RouteCase(
        "/api/v1/measurement/projects/a1/decisions/a1/simulation-runs/a1",
        lambda c: c.measurement.projects.get_decision_simulation_run("a1", "a1", "a1"),
    ),
    (
        "analytics-api POST /api/v1/measurement/projects/{projectUuid}/decisions/{decisionUuid}/simulation-runs"
    ): RouteCase(
        "/api/v1/measurement/projects/a1/decisions/a1/simulation-runs",
        lambda c: c.measurement.projects.run_decision_simulation("a1", "a1", {}),
    ),
    "admin-api GET /api/v1/admin/reporting-packs/generation-validity": RouteCase(
        "/api/v1/admin/reporting-packs/generation-validity",
        lambda c: c.admin.reporting_packs.list_generation_validity(),
    ),
    "admin-api GET /api/v1/admin/reporting-packs/generations/{generationId}": RouteCase(
        "/api/v1/admin/reporting-packs/generations/a1", lambda c: c.admin.reporting_packs.get_generation("a1")
    ),
    "admin-api GET /api/v1/admin/reporting-packs/generations/{generationId}/rollup-provenance": RouteCase(
        "/api/v1/admin/reporting-packs/generations/a1/rollup-provenance",
        lambda c: c.admin.reporting_packs.get_rollup_provenance("a1"),
    ),
    "admin-api GET /api/v1/admin/reporting-packs/generations/{generationId}/status": RouteCase(
        "/api/v1/admin/reporting-packs/generations/a1/status",
        lambda c: c.admin.reporting_packs.get_generation_status("a1"),
    ),
    "admin-api GET /api/v1/admin/time-plans/operations/definition-math": RouteCase(
        "/api/v1/admin/time-plans/operations/definition-math",
        lambda c: c.admin.time_plans.get_definition_math_proof("acme"),
    ),
    "admin-api GET /api/v1/admin/time-plans/operations/status": RouteCase(
        "/api/v1/admin/time-plans/operations/status", lambda c: c.admin.time_plans.get_operational_status("acme")
    ),
    "admin-api GET /api/v1/admin/time-plans/plans/{planUuid}/versions/{versionUuid}": RouteCase(
        "/api/v1/admin/time-plans/plans/a1/versions/a1",
        lambda c: c.admin.time_plans.get_published_version("acme", "a1", "a1"),
    ),
    "admin-api GET /api/v1/admin/time-plans/runs/{runUuid}/duration-observations": RouteCase(
        "/api/v1/admin/time-plans/runs/a1/duration-observations",
        lambda c: c.admin.time_plans.list_duration_observations("acme", "a1"),
    ),
    "admin-api GET /api/v1/admin/time-plans/runs/{runUuid}/predictions": RouteCase(
        "/api/v1/admin/time-plans/runs/a1/predictions", lambda c: c.admin.time_plans.list_run_predictions("acme", "a1")
    ),
    "admin-api GET /api/v1/admin/time-plans/runs/{runUuid}/report": RouteCase(
        "/api/v1/admin/time-plans/runs/a1/report",
        lambda c: c.admin.time_plans.get_completed_duration_report("acme", "a1"),
    ),
    "admin-api POST /api/v1/admin/reporting-packs/drafts/{draftId}/restart": RouteCase(
        "/api/v1/admin/reporting-packs/drafts/a1/restart", lambda c: c.admin.reporting_packs.restart_draft("a1")
    ),
    "admin-api POST /api/v1/admin/reporting-packs/generations/{generationId}/rollback": RouteCase(
        "/api/v1/admin/reporting-packs/generations/a1/rollback",
        lambda c: c.admin.reporting_packs.rollback_generation("a1"),
    ),
    "admin-api POST /api/v1/admin/time-plans/operations/outbox/replay": RouteCase(
        "/api/v1/admin/time-plans/operations/outbox/replay", lambda c: c.admin.time_plans.replay_outbox("acme", {})
    ),
    "admin-api POST /api/v1/admin/time-plans/runs/{runUuid}/projection-loss": RouteCase(
        "/api/v1/admin/time-plans/runs/a1/projection-loss",
        lambda c: c.admin.time_plans.delete_run_projection("acme", "a1"),
    ),
    "admin-api POST /api/v1/admin/time-plans/runs/{runUuid}/repair": RouteCase(
        "/api/v1/admin/time-plans/runs/a1/repair", lambda c: c.admin.time_plans.repair_run("a1")
    ),
    "analytics-api POST /api/v1/reporting/exports/completed-run": RouteCase(
        "/api/v1/reporting/exports/completed-run",
        lambda c: c.admin.time_plans.create_completed_run_export({"formats": ["csv"], "source": COMPLETED_RUN}),
    ),
    "admin-api GET /api/v1/admin/bootstrap": RouteCase(
        "/api/v1/admin/bootstrap", lambda c: c.reporting.get_client_bootstrap()
    ),
    "admin-api POST /api/v1/admin/bootstrap": RouteCase(
        "/api/v1/admin/bootstrap", lambda c: c.reporting.submit_client_bootstrap({})
    ),
    "analytics-api GET /api/v1/reporting/dashboards": RouteCase(
        "/api/v1/reporting/dashboards", lambda c: c.reporting.list_dashboards()
    ),
    "analytics-api POST /api/v1/reporting/dashboard-data-generations": RouteCase(
        "/api/v1/reporting/dashboard-data-generations",
        lambda c: c.reporting.generate_dashboard_data({"dashboardKey": "overview", "parameters": {"rangeDays": 7}}),
    ),
    "analytics-api GET /api/v1/analytics/active-now": RouteCase(
        "/api/v1/analytics/active-now", lambda c: c.analytics.active_now(U)
    ),
    "analytics-api GET /api/v1/analytics/dashboard-summary": RouteCase(
        "/api/v1/analytics/dashboard-summary", lambda c: c.analytics.dashboard_summary()
    ),
    "analytics-api GET /api/v1/telemetry/event-count": RouteCase(
        "/api/v1/telemetry/event-count", lambda c: c.analytics.telemetry_event_count("2026-11-26")
    ),
    "analytics-api POST /api/v1/reporting/draft-preview": RouteCase(
        "/api/v1/reporting/draft-preview", lambda c: c.reporting.preview_draft(PACK_PREVIEW)
    ),
    "admin-api DELETE /api/v1/admin/privacy/consent/{subjectId}": RouteCase(
        "/api/v1/admin/privacy/consent/a1",
        lambda c: c.admin.privacy.delete_consent("a1", "marketing", source="preference-center"),
    ),
    "admin-api GET /api/v1/admin/privacy/consent": RouteCase(
        "/api/v1/admin/privacy/consent", lambda c: c.admin.privacy.list_consent("a1")
    ),
    "admin-api GET /api/v1/admin/privacy/identifiers/{companySlug}": RouteCase(
        "/api/v1/admin/privacy/identifiers/a1", lambda c: c.admin.privacy.list_identifier_mappings("a1")
    ),
    "admin-api GET /api/v1/admin/privacy/rules": RouteCase(
        "/api/v1/admin/privacy/rules", lambda c: c.admin.privacy.get_rules()
    ),
    "admin-api GET /api/v1/admin/schema/audit": RouteCase(
        "/api/v1/admin/schema/audit", lambda c: c.admin.schema_actions.audit("a1")
    ),
    "admin-api POST /api/v1/admin/privacy/consent": RouteCase(
        "/api/v1/admin/privacy/consent",
        lambda c: c.admin.privacy.record_consent(
            {
                "companySlug": "acme",
                "subjectId": "subject-1",
                "purpose": "analytics",
                "granted": True,
                "source": "banner",
            }
        ),
    ),
    "admin-api POST /api/v1/admin/privacy/identifiers/{companySlug}/map": RouteCase(
        "/api/v1/admin/privacy/identifiers/a1/map",
        lambda c: c.admin.privacy.map_identifier("a1", {"externalId": "customer-1"}),
    ),
    "admin-api POST /api/v1/admin/schema/validate": RouteCase(
        "/api/v1/admin/schema/validate", lambda c: c.admin.schema_actions.validate(SCHEMA_DRAFT)
    ),
    "admin-api POST /api/v1/admin/schema/{tenantSlug}/{eventType}/dry-run": RouteCase(
        "/api/v1/admin/schema/a1/a1/dry-run",
        lambda c: c.admin.schema_actions.dry_run("a1", "a1", {**SCHEMA_DRAFT, "samples": [{}]}),
    ),
    "admin-api POST /api/v1/admin/schema/{tenantSlug}/{eventType}/enable": RouteCase(
        "/api/v1/admin/schema/a1/a1/enable",
        lambda c: c.admin.schema_actions.enable_version(
            "a1",
            "a1",
            {
                "tenantSlug": "acme",
                "eventTypeSlug": "page_view",
                "version": "1.0.0",
                "enabledAt": "2026-11-01T00:00:00Z",
            },
        ),
    ),
    "admin-api POST /api/v1/admin/schema/{tenantSlug}/{eventType}/register": RouteCase(
        "/api/v1/admin/schema/a1/a1/register",
        lambda c: c.admin.schema_actions.register(
            "a1", "a1", {**SCHEMA_DRAFT, "version": "1.0.0", "checksum": "sha256:0", "enabled": True}
        ),
    ),
    "admin-api PUT /api/v1/admin/privacy/rules": RouteCase(
        "/api/v1/admin/privacy/rules",
        lambda c: c.admin.privacy.set_rules(
            {"companySlug": "acme", "enabled": True, "applyMode": "enforce", "rules": []}
        ),
    ),
    "schema-registry DELETE /api/v1/schemas/{eventType}": RouteCase(
        "/api/v1/schemas/a1", lambda c: c.admin.schemas.disable_event_type("a1")
    ),
    "schema-registry DELETE /api/v1/schemas/{eventType}/{version}/enabled": RouteCase(
        "/api/v1/schemas/a1/1/enabled", lambda c: c.admin.schemas.disable("a1", "1")
    ),
    "schema-registry PUT /api/v1/schemas/{eventType}/{version}/enabled": RouteCase(
        "/api/v1/schemas/a1/1/enabled", lambda c: c.admin.schemas.enable("a1", "1")
    ),
    "schema-registry POST /api/v1/schemas/{eventType}/{version}/active": RouteCase(
        "/api/v1/schemas/a1/1/active", lambda c: c.admin.schemas.activate("a1", "1")
    ),
    "schema-registry POST /api/v1/schemas/dry-run": RouteCase(
        "/api/v1/schemas/dry-run", lambda c: c.admin.schemas.dry_run(SCHEMA)
    ),
    "schema-registry POST /api/v1/schemas/validate": RouteCase(
        "/api/v1/schemas/validate", lambda c: c.admin.schemas.validate(SCHEMA)
    ),
    "schema-registry POST /api/v1/schemas/infer": RouteCase(
        "/api/v1/schemas/infer", lambda c: c.admin.schemas.infer({"samples": [{}]})
    ),
    "ingest-api GET /api/v1/diagnostics/ingest": RouteCase(
        "/api/v1/diagnostics/ingest", lambda c: c.admin.ingest.get_ingest_diagnostics()
    ),
    "ingest-api GET /api/v1/diagnostics/buffers": RouteCase(
        "/api/v1/diagnostics/buffers", lambda c: c.admin.ingest.get_buffer_diagnostics()
    ),
    "ingest-api GET /api/v1/diagnostics/database": RouteCase(
        "/api/v1/diagnostics/database", lambda c: c.admin.ingest.get_database_diagnostics()
    ),
    "ingest-api GET /api/v1/diagnostics/segments": RouteCase(
        "/api/v1/diagnostics/segments", lambda c: c.admin.ingest.get_segment_diagnostics()
    ),
    "ingest-api GET /api/v1/diagnostics/reporting": RouteCase(
        "/api/v1/diagnostics/reporting", lambda c: c.admin.ingest.get_reporting_diagnostics()
    ),
    "ingest-api GET /api/v1/account/me": RouteCase("/api/v1/account/me", lambda c: c.admin.get_account()),
    "ingest-api POST /api/v1/admin/cleanup": RouteCase("/api/v1/admin/cleanup", lambda c: c.admin.ingest.cleanup()),
    "ingest-api POST /api/v1/admin/integrity": RouteCase(
        "/api/v1/admin/integrity", lambda c: c.admin.ingest.check_integrity()
    ),
    "ingest-api GET /api/v1/monitoring/alerts": RouteCase(
        "/api/v1/monitoring/alerts", lambda c: c.admin.ingest.monitoring_alerts()
    ),
    "ingest-api GET /api/v1/monitoring/summary": RouteCase(
        "/api/v1/monitoring/summary", lambda c: c.admin.ingest.monitoring_summary()
    ),
    "ingest-api POST /api/v1/reprocess": RouteCase("/api/v1/reprocess", lambda c: c.admin.ingest.reprocess()),
    "ingest-api GET /api/v1/system/monitoring/summary": RouteCase(
        "/api/v1/system/monitoring/summary", lambda c: c.admin.ingest.system_monitoring_summary()
    ),
    "ingest-api ANY /api/v1/errors/api/{project}/envelope/": RouteCase(
        "/api/v1/errors/api/1/envelope/", lambda c: _error_capture().capture_event(ERROR_EVENT), method="POST"
    ),
    "ingest-api GET /api/v1/admin/cleanup/plans": RouteCase(
        "/api/v1/admin/cleanup/plans", lambda c: c.admin.ingest.list_cleanup_plans()
    ),
    "ingest-api POST /api/v1/admin/cleanup/plans": RouteCase(
        "/api/v1/admin/cleanup/plans", lambda c: c.admin.ingest.create_cleanup_plan({})
    ),
    "ingest-api GET /api/v1/cleanup/jobs": RouteCase(
        "/api/v1/cleanup/jobs", lambda c: c.admin.ingest.list_cleanup_jobs()
    ),
    "ingest-api POST /api/v1/cleanup/jobs": RouteCase(
        "/api/v1/cleanup/jobs", lambda c: c.admin.ingest.create_cleanup_job({})
    ),
    "ingest-api GET /api/v1/cleanup/jobs/{uuid}": RouteCase(
        "/api/v1/cleanup/jobs/a1", lambda c: c.admin.ingest.get_cleanup_job("a1")
    ),
    "ingest-api POST /api/v1/cleanup/jobs/{uuid}": RouteCase(
        "/api/v1/cleanup/jobs/a1", lambda c: c.admin.ingest.cancel_cleanup_job("a1")
    ),
    "ingest-api GET /api/v1/cleanup/jobs/{uuid}/proof": RouteCase(
        "/api/v1/cleanup/jobs/a1/proof", lambda c: c.admin.ingest.get_cleanup_job_proof("a1")
    ),
    "ingest-api POST /api/v1/collect/events": RouteCase(
        "/api/v1/collect/events",
        lambda c: collect_event(BASE_URL, dict(EVENT), write_key="site_pk_sample", origin="https://app.example.com"),
    ),
    "ingest-api POST /api/v1/collect/events/batch": RouteCase(
        "/api/v1/collect/events/batch",
        lambda c: collect_events(BASE_URL, [dict(EVENT)], write_key="site_pk_sample", origin="https://app.example.com"),
    ),
    "admin-api GET /api/v1/shared-site-reports/{token}": RouteCase(
        "/api/v1/shared-site-reports/a1", lambda c: read_shared_site_report(BASE_URL, "a1")
    ),
    "identity-api GET /api/v1/auth-domain-monitoring/inventory": RouteCase(
        "/api/v1/auth-domain-monitoring/inventory", lambda c: read_auth_domain_monitoring_inventory(BASE_URL, "k1")
    ),
    "admin-api DELETE /api/v1/admin/email-relay/{tenantSlug}": RouteCase(
        "/api/v1/admin/email-relay/a1", lambda c: c.admin.email_relay.delete("a1")
    ),
    "admin-api DELETE /api/v1/admin/notification-webhooks/{uuid}": RouteCase(
        "/api/v1/admin/notification-webhooks/a1", lambda c: c.admin.webhooks.delete("a1")
    ),
    "admin-api DELETE /api/v1/admin/sdk-usage/deprecations/{sdk}/{versionScope}": RouteCase(
        "/api/v1/admin/sdk-usage/deprecations/a1/a1", lambda c: c.admin.sdk_usage.delete_deprecation("a1", "a1")
    ),
    "admin-api DELETE /api/v1/admin/storage/alerts/{tenantSlug}/{ruleId}": RouteCase(
        "/api/v1/admin/storage/alerts/a1/a1", lambda c: c.admin.storage_alerts.delete_rule("a1", "a1")
    ),
    "admin-api GET /api/v1/admin/accounting/evidence": RouteCase(
        "/api/v1/admin/accounting/evidence", lambda c: c.admin.accounting_evidence.list()
    ),
    "admin-api GET /api/v1/admin/campaign-email-revisions/{revision}": RouteCase(
        "/api/v1/admin/campaign-email-revisions/a1", lambda c: c.admin.campaign_email.get_revision("a1")
    ),
    "admin-api GET /api/v1/admin/campaign-email-runs/{runId}": RouteCase(
        "/api/v1/admin/campaign-email-runs/a1", lambda c: c.admin.campaign_email.get_run("a1")
    ),
    "admin-api GET /api/v1/admin/email-relay/{tenantSlug}": RouteCase(
        "/api/v1/admin/email-relay/a1", lambda c: c.admin.email_relay.get("a1")
    ),
    "admin-api GET /api/v1/admin/environment-policy": RouteCase(
        "/api/v1/admin/environment-policy", lambda c: c.admin.environment_policy.get()
    ),
    "admin-api GET /api/v1/admin/event-categories": RouteCase(
        "/api/v1/admin/event-categories", lambda c: c.admin.event_types.list_categories()
    ),
    "admin-api GET /api/v1/admin/event-types": RouteCase(
        "/api/v1/admin/event-types", lambda c: c.admin.event_types.list()
    ),
    "admin-api GET /api/v1/admin/ingest/claims/{tenantSlug}": RouteCase(
        "/api/v1/admin/ingest/claims/a1", lambda c: c.admin.ingest_claims.list("a1")
    ),
    "admin-api GET /api/v1/admin/jobs": RouteCase("/api/v1/admin/jobs", lambda c: c.admin.system.list_jobs()),
    "admin-api GET /api/v1/admin/machine-access": RouteCase(
        "/api/v1/admin/machine-access", lambda c: c.admin.machine_access.get()
    ),
    "admin-api PUT /api/v1/admin/machine-access": RouteCase(
        "/api/v1/admin/machine-access",
        lambda c: c.admin.machine_access.update({"areas": [{"area": "reporting", "state": "blocked"}]}),
    ),
    "admin-api GET /api/v1/admin/machine-access/clients/{clientId}": RouteCase(
        "/api/v1/admin/machine-access/clients/ci-1", lambda c: c.admin.machine_access.get_override("ci-1")
    ),
    "admin-api PUT /api/v1/admin/machine-access/clients/{clientId}": RouteCase(
        "/api/v1/admin/machine-access/clients/ci-1",
        lambda c: c.admin.machine_access.update_override("ci-1", {"areas": [{"area": "sites", "state": "inherit"}]}),
    ),
    "admin-api GET /api/v1/admin/machine-access/clients/{clientId}/effective": RouteCase(
        "/api/v1/admin/machine-access/clients/ci-1/effective", lambda c: c.admin.machine_access.get_effective("ci-1")
    ),
    "admin-api GET /api/v1/admin/notification-deliveries/{uuid}": RouteCase(
        "/api/v1/admin/notification-deliveries/a1", lambda c: c.admin.webhooks.get_delivery("a1")
    ),
    "admin-api GET /api/v1/admin/notification-webhooks": RouteCase(
        "/api/v1/admin/notification-webhooks", lambda c: c.admin.webhooks.list()
    ),
    "admin-api GET /api/v1/admin/rls/reconciliation-plans/{planUuid}/proof": RouteCase(
        "/api/v1/admin/rls/reconciliation-plans/a1/proof", lambda c: c.admin.rls.get_plan_proof("a1")
    ),
    "admin-api GET /api/v1/admin/rls/status": RouteCase("/api/v1/admin/rls/status", lambda c: c.admin.rls.status()),
    "admin-api GET /api/v1/admin/scheduled-tasks": RouteCase(
        "/api/v1/admin/scheduled-tasks", lambda c: c.admin.system.list_scheduled_tasks()
    ),
    "admin-api GET /api/v1/admin/scheduled-tasks/{taskName}": RouteCase(
        "/api/v1/admin/scheduled-tasks/a1", lambda c: c.admin.system.get_scheduled_task("a1")
    ),
    "admin-api GET /api/v1/admin/sdk-usage": RouteCase("/api/v1/admin/sdk-usage", lambda c: c.admin.sdk_usage.list()),
    "admin-api GET /api/v1/admin/storage-usage": RouteCase(
        "/api/v1/admin/storage-usage", lambda c: c.admin.usage.list_storage_usage()
    ),
    "admin-api GET /api/v1/admin/storage-usage/me": RouteCase(
        "/api/v1/admin/storage-usage/me", lambda c: c.admin.usage.get_retained_usage()
    ),
    "admin-api GET /api/v1/admin/storage/alerts/{tenantSlug}": RouteCase(
        "/api/v1/admin/storage/alerts/a1", lambda c: c.admin.storage_alerts.list_rules("a1")
    ),
    "admin-api GET /api/v1/admin/storage/alerts/{tenantSlug}/events": RouteCase(
        "/api/v1/admin/storage/alerts/a1/events", lambda c: c.admin.storage_alerts.list_events("a1")
    ),
    "admin-api GET /api/v1/admin/system/status": RouteCase(
        "/api/v1/admin/system/status", lambda c: c.admin.system.status()
    ),
    "admin-api GET /api/v1/admin/tenant-manifest/{tenantSlug}/readiness": RouteCase(
        "/api/v1/admin/tenant-manifest/a1/readiness", lambda c: c.admin.tenant_manifest.readiness("a1")
    ),
    "admin-api GET /api/v1/admin/usage": RouteCase("/api/v1/admin/usage", lambda c: c.admin.usage.list_usage()),
    "admin-api GET /api/v1/admin/usage/export": RouteCase(
        "/api/v1/admin/usage/export", lambda c: c.admin.usage.export_usage()
    ),
    "admin-api GET /api/v1/error-issues": RouteCase("/api/v1/error-issues", lambda c: c.admin.error_issues.list()),
    "admin-api GET /api/v1/error-issues/{issueUuid}": RouteCase(
        "/api/v1/error-issues/a1", lambda c: c.admin.error_issues.get("a1")
    ),
    "admin-api GET /api/v1/error-issues/exports": RouteCase(
        "/api/v1/error-issues/exports", lambda c: c.admin.list_error_issue_exports()
    ),
    "admin-api POST /api/v1/error-issues/exports": RouteCase(
        "/api/v1/error-issues/exports",
        lambda c: c.admin.create_error_issue_export({"format": "json"}),
    ),
    "admin-api GET /api/v1/error-issues/exports/{exportUuid}": RouteCase(
        f"/api/v1/error-issues/exports/{U}",
        lambda c: c.admin.get_error_issue_export(U),
    ),
    "admin-api GET /api/v1/error-issues/exports/{exportUuid}/download": RouteCase(
        f"/api/v1/error-issues/exports/{U}/download",
        lambda c: c.admin.download_error_issue_export(U),
    ),
    "admin-api GET /api/v1/error-sourcemaps": RouteCase(
        "/api/v1/error-sourcemaps", lambda c: c.admin.list_error_source_maps()
    ),
    "admin-api POST /api/v1/error-sourcemaps": RouteCase(
        "/api/v1/error-sourcemaps",
        lambda c: c.admin.upload_error_source_map(
            {
                "siteUuid": U,
                "releaseName": "1.0.0",
                "artifactPath": "app.js.map",
                "content": "{}",
            }
        ),
    ),
    "admin-api DELETE /api/v1/error-sourcemaps/{sourceMapUuid}": RouteCase(
        f"/api/v1/error-sourcemaps/{U}",
        lambda c: c.admin.delete_error_source_map(U),
    ),
    "admin-api DELETE /api/v1/error-sourcemaps/releases": RouteCase(
        "/api/v1/error-sourcemaps/releases",
        lambda c: c.admin.delete_error_source_maps_by_release(U, "1.0.0"),
    ),
    "admin-api POST /api/v1/releases/commits": RouteCase(
        "/api/v1/releases/commits",
        lambda c: c.admin.upsert_release_commit(
            {"releaseName": "1.0.0", "repository": "haakco/app", "commitSha": "abc123"}
        ),
    ),
    "admin-api PUT /api/v1/sites/{siteUuid}/app-environment": RouteCase(
        f"/api/v1/sites/{U}/app-environment",
        lambda c: c.admin.set_site_app_environment(U, {"environmentId": U}),
    ),
    "admin-api GET /api/v1/sites/app-link-suggestions": RouteCase(
        "/api/v1/sites/app-link-suggestions",
        lambda c: c.admin.list_site_app_link_suggestions(),
    ),
    "admin-api PUT /api/v1/sites/{siteUuid}/error-message-capture": RouteCase(
        f"/api/v1/sites/{U}/error-message-capture",
        lambda c: c.admin.set_site_error_message_capture(U, {"enabled": True}),
    ),
    "admin-api GET /api/v1/sites/{siteUuid}/mobile-error-keys": RouteCase(
        f"/api/v1/sites/{U}/mobile-error-keys",
        lambda c: c.admin.list_site_mobile_error_keys(U),
    ),
    "admin-api POST /api/v1/sites/{siteUuid}/mobile-error-keys": RouteCase(
        f"/api/v1/sites/{U}/mobile-error-keys",
        lambda c: c.admin.create_site_mobile_error_key(U, {"name": "iOS"}),
    ),
    "admin-api POST /api/v1/sites/{siteUuid}/mobile-error-keys/{keyUuid}/rotate": RouteCase(
        f"/api/v1/sites/{U}/mobile-error-keys/{U}/rotate",
        lambda c: c.admin.rotate_site_mobile_error_key(U, U, {"overlapHours": 24}),
    ),
    "admin-api PUT /api/v1/sites/{siteUuid}/mobile-error-keys/{keyUuid}/enabled": RouteCase(
        f"/api/v1/sites/{U}/mobile-error-keys/{U}/enabled",
        lambda c: c.admin.set_site_mobile_error_key_enabled(U, U, {"enabled": False}),
    ),
    "admin-api DELETE /api/v1/sites/{siteUuid}/mobile-error-keys/{keyUuid}": RouteCase(
        f"/api/v1/sites/{U}/mobile-error-keys/{U}",
        lambda c: c.admin.revoke_site_mobile_error_key(U, U),
    ),
    "admin-api GET /api/v1/sites/{siteUuid}/trace-keys": RouteCase(
        f"/api/v1/sites/{U}/trace-keys",
        lambda c: c.admin.sites.list_trace_keys(U),
    ),
    "admin-api POST /api/v1/sites/{siteUuid}/trace-keys": RouteCase(
        f"/api/v1/sites/{U}/trace-keys",
        lambda c: c.admin.sites.create_trace_key(U, {"signals": ["metrics"]}),
    ),
    "admin-api POST /api/v1/sites/{siteUuid}/trace-keys/{keyUuid}/rotate": RouteCase(
        f"/api/v1/sites/{U}/trace-keys/{U}/rotate",
        lambda c: c.admin.sites.rotate_trace_key(U, U, {"overlapHours": 24}),
    ),
    "admin-api PUT /api/v1/sites/{siteUuid}/trace-keys/{keyUuid}/enabled": RouteCase(
        f"/api/v1/sites/{U}/trace-keys/{U}/enabled",
        lambda c: c.admin.sites.set_trace_key_enabled(U, U, {"enabled": False}),
    ),
    "admin-api DELETE /api/v1/sites/{siteUuid}/trace-keys/{keyUuid}": RouteCase(
        f"/api/v1/sites/{U}/trace-keys/{U}",
        lambda c: c.admin.sites.revoke_trace_key(U, U),
    ),
    "admin-api PUT /api/v1/sites/{siteUuid}/mobile-error-intake": RouteCase(
        f"/api/v1/sites/{U}/mobile-error-intake",
        lambda c: c.admin.set_site_mobile_error_intake_enabled(U, {"enabled": True}),
    ),
    "admin-api POST /api/v1/admin/environments/{environmentId}/server-error-site": RouteCase(
        f"/api/v1/admin/environments/{U}/server-error-site",
        lambda c: c.admin.ensure_environment_server_error_site(U),
    ),
    "admin-api POST /api/v1/admin/environments/{environmentId}/server-error-site/rotate-key": RouteCase(
        f"/api/v1/admin/environments/{U}/server-error-site/rotate-key",
        lambda c: c.admin.rotate_environment_server_error_site_key(U),
    ),
    "admin-api PUT /api/v1/admin/environments/{environmentId}/server-error-site/enabled": RouteCase(
        f"/api/v1/admin/environments/{U}/server-error-site/enabled",
        lambda c: c.admin.set_environment_server_error_site_enabled(U, {"enabled": False}),
    ),
    "admin-api GET /api/v1/admin/environments/{environmentId}/alert-recipients": RouteCase(
        f"/api/v1/admin/environments/{U}/alert-recipients",
        lambda c: c.admin.get_environment_alert_recipients(U),
    ),
    "admin-api PUT /api/v1/admin/environments/{environmentId}/alert-recipients": RouteCase(
        f"/api/v1/admin/environments/{U}/alert-recipients",
        lambda c: c.admin.set_environment_alert_recipients(U, {"memberUuids": [U]}),
    ),
    "admin-api PUT /api/v1/admin/environments/{environmentId}/error-message-capture": RouteCase(
        f"/api/v1/admin/environments/{U}/error-message-capture",
        lambda c: c.admin.set_environment_error_message_capture(U, {"enabled": True}),
    ),
    "admin-api GET /api/v1/notification-destinations/members": RouteCase(
        "/api/v1/notification-destinations/members", lambda c: c.admin.notification_destinations.members()
    ),
    "admin-api GET /api/v1/notification-destinations/{eventSlug}": RouteCase(
        "/api/v1/notification-destinations/a1", lambda c: c.admin.notification_destinations.get("a1")
    ),
    "admin-api GET /api/v1/sites/{siteUuid}/config": RouteCase(
        "/api/v1/sites/a1/config", lambda c: c.admin.sites.get_public_config("a1")
    ),
    "admin-api PATCH /api/v1/admin/environment-policy": RouteCase(
        "/api/v1/admin/environment-policy",
        lambda c: c.admin.environment_policy.update({"autoCreateEnvironments": True}),
    ),
    "admin-api PATCH /api/v1/admin/event-categories/{slug}": RouteCase(
        "/api/v1/admin/event-categories/a1",
        lambda c: c.admin.event_types.update_category("a1", {"retentionDays": 30, "isAudit": False}),
    ),
    "admin-api PATCH /api/v1/admin/event-types/{slug}": RouteCase(
        "/api/v1/admin/event-types/a1", lambda c: c.admin.event_types.update("a1", {"retentionDays": 30})
    ),
    "admin-api PATCH /api/v1/admin/notification-webhooks/{uuid}": RouteCase(
        "/api/v1/admin/notification-webhooks/a1", lambda c: c.admin.webhooks.set_enabled("a1", {"enabled": False})
    ),
    "admin-api PATCH /api/v1/admin/sites/{siteUuid}": RouteCase(
        "/api/v1/admin/sites/a1",
        lambda c: c.admin.sites.update(
            "a1",
            {
                "environment": "production",
                "identityMode": "cookieless",
                "allowedEnvironments": [],
                "allowedOrigins": ["https://example.com"],
            },
        ),
    ),
    "admin-api POST /api/v1/admin/accounting/evidence": RouteCase(
        "/api/v1/admin/accounting/evidence",
        lambda c: c.admin.accounting_evidence.create(
            {
                "id": U,
                "kind": "purchase",
                "quantity": 1,
                "unit": "kWh",
                "effectiveAt": "2026-11-01T00:00:00Z",
                "observedAt": "2026-11-01T00:00:00Z",
                "reason": "top-up",
                "auditCorrelationId": "c1",
            }
        ),
    ),
    "admin-api POST /api/v1/admin/campaign-email-permissions/check": RouteCase(
        "/api/v1/admin/campaign-email-permissions/check",
        lambda c: c.admin.campaign_email.check_permission({"email": "a@example.com"}),
    ),
    "admin-api POST /api/v1/admin/campaign-email-permissions/confirm": RouteCase(
        "/api/v1/admin/campaign-email-permissions/confirm",
        lambda c: c.admin.campaign_email.confirm_permission(
            {"email": "a@example.com", "source": "form", "evidenceRef": "form-1", "confirmedAt": "2026-11-01T00:00:00Z"}
        ),
    ),
    "admin-api POST /api/v1/admin/campaign-email-permissions/withdraw": RouteCase(
        "/api/v1/admin/campaign-email-permissions/withdraw",
        lambda c: c.admin.campaign_email.withdraw_permission({"email": "a@example.com"}),
    ),
    "admin-api POST /api/v1/admin/campaign-email-revisions": RouteCase(
        "/api/v1/admin/campaign-email-revisions",
        lambda c: c.admin.campaign_email.create_revision({"revision": "r1", "artifactJson": "{}"}),
    ),
    "notification-api GET /api/v1/campaign-email/contacts/{companySlug}/export": RouteCase(
        "/api/v1/campaign-email/contacts/acme/export",
        lambda c: c.admin.campaign_email.export_contacts_csv("acme", "next"),
    ),
    "notification-api GET /api/v1/campaign-email/contacts/{companySlug}/segments": RouteCase(
        "/api/v1/campaign-email/contacts/acme/segments",
        lambda c: c.admin.campaign_email.list_audience_segments("acme"),
    ),
    "notification-api POST /api/v1/campaign-email/contacts/{companySlug}/import": RouteCase(
        "/api/v1/campaign-email/contacts/acme/import",
        lambda c: c.admin.campaign_email.import_contacts_csv("acme", b"email\n"),
    ),
    "notification-api POST /api/v1/campaign-email/contacts/{companySlug}/segments": RouteCase(
        "/api/v1/campaign-email/contacts/acme/segments",
        lambda c: c.admin.campaign_email.create_audience_segment(
            "acme", {"name": "Subscribers", "audienceListId": U, "predicates": []}
        ),
    ),
    "notification-api GET /api/v1/campaign-email/journeys/{companySlug}": RouteCase(
        "/api/v1/campaign-email/journeys/acme",
        lambda c: c.admin.campaign_email.list_journeys("acme"),
    ),
    "notification-api POST /api/v1/campaign-email/journeys/{companySlug}": RouteCase(
        "/api/v1/campaign-email/journeys/acme",
        lambda c: c.admin.campaign_email.create_journey("acme", JOURNEY),
    ),
    "notification-api PUT /api/v1/campaign-email/journeys/{companySlug}/{journeyId}": RouteCase(
        "/api/v1/campaign-email/journeys/acme/j1",
        lambda c: c.admin.campaign_email.save_journey("acme", "j1", JOURNEY),
    ),
    "notification-api PUT /api/v1/campaign-email/journeys/{companySlug}/{journeyId}/running": RouteCase(
        "/api/v1/campaign-email/journeys/acme/j1/running",
        lambda c: c.admin.campaign_email.run_journey("acme", "j1", {"running": True}),
    ),
    "notification-api GET /api/v1/campaign-email/newsletters/{companySlug}": RouteCase(
        "/api/v1/campaign-email/newsletters/acme",
        lambda c: c.admin.campaign_email.list_newsletters("acme"),
    ),
    "notification-api POST /api/v1/campaign-email/newsletters/{companySlug}": RouteCase(
        "/api/v1/campaign-email/newsletters/acme",
        lambda c: c.admin.campaign_email.schedule_newsletter("acme", {**CAMPAIGN_RUN, "audienceListId": U}),
    ),
    "notification-api POST /api/v1/campaign-email/newsletters/{companySlug}/{newsletterId}/cancel": RouteCase(
        "/api/v1/campaign-email/newsletters/acme/n1/cancel",
        lambda c: c.admin.campaign_email.cancel_newsletter("acme", "n1"),
    ),
    "notification-api POST /api/v1/campaign-email/contacts/{companySlug}/events": RouteCase(
        "/api/v1/campaign-email/contacts/acme/events",
        lambda c: c.admin.campaign_email.record_contact_event(
            "acme", {"id": U, "email": "a@example.com", "name": "signed_up", "occurredAt": "2026-11-01T00:00:00Z"}
        ),
    ),
    "notification-api GET /api/v1/campaign-email/contacts/{companySlug}/fields": RouteCase(
        "/api/v1/campaign-email/contacts/acme/fields",
        lambda c: c.admin.campaign_email.list_contact_fields("acme"),
    ),
    "notification-api POST /api/v1/campaign-email/contacts/{companySlug}/fields": RouteCase(
        "/api/v1/campaign-email/contacts/acme/fields",
        lambda c: c.admin.campaign_email.create_contact_field(
            "acme", {"key": "score", "label": "Score", "type": "integer"}
        ),
    ),
    "notification-api PUT /api/v1/campaign-email/contacts/{companySlug}": RouteCase(
        "/api/v1/campaign-email/contacts/acme",
        lambda c: c.admin.campaign_email.upsert_contact_profile("acme", {"email": "sample@example.test", "values": []}),
    ),
    "notification-api GET /api/v1/campaign-email/contacts/{companySlug}/profiles/{profileID}": RouteCase(
        "/api/v1/campaign-email/contacts/acme/profiles/0193dcde-33e0-710a-a507-55fc9a4c142b",
        lambda c: c.admin.campaign_email.get_contact_profile("acme", "0193dcde-33e0-710a-a507-55fc9a4c142b"),
    ),
    "notification-api PUT /api/v1/campaign-email/sending-connections/{companySlug}/{stream}": RouteCase(
        "/api/v1/campaign-email/sending-connections/acme/campaign",
        lambda c: c.provisioning.data_spaces.set_sending_connection(
            "acme", "campaign", {"from": "news@example.invalid", "token": "send-only"}
        ),
    ),
    "notification-api DELETE /api/v1/campaign-email/sending-connections/{companySlug}/{stream}": RouteCase(
        "/api/v1/campaign-email/sending-connections/acme/transactional",
        lambda c: c.provisioning.data_spaces.remove_sending_connection("acme", "transactional"),
    ),
    "notification-api GET /api/v1/campaign-email/signup-forms/{companySlug}": RouteCase(
        "/api/v1/campaign-email/signup-forms/acme", lambda c: c.admin.campaign_email.get_signup_form("acme")
    ),
    "notification-api GET /api/v1/campaign-email/audience-lists/{companySlug}": RouteCase(
        "/api/v1/campaign-email/audience-lists/acme",
        lambda c: c.admin.campaign_email.list_audience_lists("acme"),
    ),
    "notification-api POST /api/v1/campaign-email/audience-lists/{companySlug}": RouteCase(
        "/api/v1/campaign-email/audience-lists/acme",
        lambda c: c.admin.campaign_email.create_audience_list("acme", {"name": "Product News"}),
    ),
    "notification-api PUT /api/v1/campaign-email/signup-forms/{companySlug}": RouteCase(
        "/api/v1/campaign-email/signup-forms/acme",
        lambda c: c.admin.campaign_email.set_signup_form("acme", {"enabled": False}),
    ),
    "notification-api POST /api/v1/campaign-email/address-checks/{companySlug}": RouteCase(
        "/api/v1/campaign-email/address-checks/acme",
        lambda c: c.admin.campaign_email.check_email_addresses("acme", {"addresses": ["a@example.test"]}),
    ),
    "notification-api GET /api/v1/campaign-email/inbound-domains/{companySlug}": RouteCase(
        "/api/v1/campaign-email/inbound-domains/acme",
        lambda c: c.admin.campaign_email.list_inbound_email_domains("acme"),
    ),
    "notification-api POST /api/v1/campaign-email/inbound-domains/{companySlug}": RouteCase(
        "/api/v1/campaign-email/inbound-domains/acme",
        lambda c: c.admin.campaign_email.create_inbound_email_domain("acme", {"domain": "reply.example.test"}),
    ),
    "notification-api POST /api/v1/campaign-email/inbound-domains/{companySlug}/{domainId}/verify": RouteCase(
        f"/api/v1/campaign-email/inbound-domains/acme/{U}/verify",
        lambda c: c.admin.campaign_email.verify_inbound_email_domain("acme", U),
    ),
    "notification-api DELETE /api/v1/campaign-email/inbound-domains/{companySlug}/{domainId}": RouteCase(
        f"/api/v1/campaign-email/inbound-domains/acme/{U}",
        lambda c: c.admin.campaign_email.revoke_inbound_email_domain("acme", U),
    ),
    "notification-api POST /api/v1/campaign-email/inbound-messages/{companySlug}/erase": RouteCase(
        "/api/v1/campaign-email/inbound-messages/acme/erase",
        lambda c: c.admin.campaign_email.erase_inbound_email_messages("acme", {"email": "a@example.test"}),
    ),
    "notification-api GET /api/v1/campaign-email/tracking-settings/{companySlug}": RouteCase(
        "/api/v1/campaign-email/tracking-settings/acme",
        lambda c: c.admin.campaign_email.get_tracking_settings("acme"),
    ),
    "notification-api PUT /api/v1/campaign-email/tracking-settings/{companySlug}": RouteCase(
        "/api/v1/campaign-email/tracking-settings/acme",
        lambda c: c.admin.campaign_email.update_tracking_settings(
            "acme",
            {
                "trackingEnabled": True,
                "openTrackingEnabled": True,
                "clickTrackingEnabled": True,
                "brandedBaseUrl": "https://track.example.test",
                "archiveEnabled": False,
                "archiveRetentionDays": 30,
            },
        ),
    ),
    "notification-api GET /api/v1/campaign-email/tracking-metrics/{companySlug}": RouteCase(
        "/api/v1/campaign-email/tracking-metrics/acme",
        lambda c: c.admin.campaign_email.get_tracking_metrics("acme"),
    ),
    "notification-api GET /api/v1/campaign-email/archives/{companySlug}": RouteCase(
        "/api/v1/campaign-email/archives/acme",
        lambda c: c.admin.campaign_email.list_message_archives("acme"),
    ),
    "notification-api GET /api/v1/campaign-email/archives/{companySlug}/{deliveryUuid}": RouteCase(
        f"/api/v1/campaign-email/archives/acme/{U}",
        lambda c: c.admin.campaign_email.get_message_archive("acme", U),
    ),
    "notification-api GET /api/v1/campaign-email/archives/{companySlug}/export": RouteCase(
        "/api/v1/campaign-email/archives/acme/export",
        lambda c: c.admin.campaign_email.export_message_archives("acme", recipient="a@example.test", delivery_uuid=U),
    ),
    "notification-api POST /campaign-email/confirmations/{companySlug}": RouteCase(
        "/campaign-email/confirmations/acme",
        lambda c: c.admin.campaign_email.request_confirmation("acme", {"email": "a@example.test"}),
    ),
    "admin-api GET /api/v1/approvals": RouteCase("/api/v1/approvals", lambda c: c.admin.mcp_approvals.list()),
    "admin-api GET /api/v1/approvals/{approvalUuid}": RouteCase(
        f"/api/v1/approvals/{U}", lambda c: c.admin.mcp_approvals.get(U)
    ),
    "admin-api POST /api/v1/approvals/{approvalUuid}/approve": RouteCase(
        f"/api/v1/approvals/{U}/approve", lambda c: c.admin.mcp_approvals.approve(U, {"proof": "p1"})
    ),
    "admin-api POST /api/v1/approvals/{approvalUuid}/proof": RouteCase(
        f"/api/v1/approvals/{U}/proof", lambda c: c.admin.mcp_approvals.start_proof(U)
    ),
    "admin-api POST /api/v1/approvals/{approvalUuid}/refuse": RouteCase(
        f"/api/v1/approvals/{U}/refuse", lambda c: c.admin.mcp_approvals.refuse(U)
    ),
    "admin-api POST /api/v1/admin/users/{userUuid}/reset-sign-in": RouteCase(
        f"/api/v1/admin/users/{U}/reset-sign-in", lambda c: c.admin.users.reset_sign_in(U)
    ),
    "notification-api POST /api/v1/campaign-email/archives/{companySlug}/erase": RouteCase(
        "/api/v1/campaign-email/archives/acme/erase",
        lambda c: c.admin.campaign_email.erase_message_archives("acme", {"deliveryUuid": U}),
    ),
    "notification-api GET /api/v1/campaign-email/lead-scoring/rules/{companySlug}": RouteCase(
        "/api/v1/campaign-email/lead-scoring/rules/acme",
        lambda c: c.admin.campaign_email.list_lead_score_rules("acme"),
    ),
    "notification-api POST /api/v1/campaign-email/lead-scoring/rules/{companySlug}": RouteCase(
        "/api/v1/campaign-email/lead-scoring/rules/acme",
        lambda c: c.admin.campaign_email.create_lead_score_rule(
            "acme", {"name": "Trial", "triggerKind": "event", "eventName": "trial.started", "points": 10}
        ),
    ),
    "notification-api PUT /api/v1/campaign-email/lead-scoring/rules/{companySlug}/{ruleId}": RouteCase(
        f"/api/v1/campaign-email/lead-scoring/rules/acme/{U}",
        lambda c: c.admin.campaign_email.update_lead_score_rule(
            "acme", U, {"name": "Trial", "triggerKind": "event", "eventName": "trial.started", "points": 20}
        ),
    ),
    "notification-api DELETE /api/v1/campaign-email/lead-scoring/rules/{companySlug}/{ruleId}": RouteCase(
        f"/api/v1/campaign-email/lead-scoring/rules/acme/{U}",
        lambda c: c.admin.campaign_email.delete_lead_score_rule("acme", U),
    ),
    "notification-api GET /api/v1/campaign-email/lead-scoring/scores/{companySlug}": RouteCase(
        "/api/v1/campaign-email/lead-scoring/scores/acme",
        lambda c: c.admin.campaign_email.list_lead_scores("acme"),
    ),
    "notification-api GET /api/v1/campaign-email/crm-connectors/{companySlug}": RouteCase(
        "/api/v1/campaign-email/crm-connectors/acme",
        lambda c: c.admin.campaign_email.list_crm_connectors("acme"),
    ),
    "notification-api POST /api/v1/campaign-email/crm-connectors/{companySlug}": RouteCase(
        "/api/v1/campaign-email/crm-connectors/acme",
        lambda c: c.admin.campaign_email.create_crm_connector(
            "acme", {"name": "CRM", "endpointUrl": "https://crm.example.test/sync"}
        ),
    ),
    "notification-api PUT /api/v1/campaign-email/crm-connectors/{companySlug}/{connectorId}": RouteCase(
        f"/api/v1/campaign-email/crm-connectors/acme/{U}",
        lambda c: c.admin.campaign_email.update_crm_connector(
            "acme", U, {"name": "CRM", "endpointUrl": "https://crm.example.test/sync"}
        ),
    ),
    "notification-api POST /api/v1/campaign-email/crm-connectors/{companySlug}/{connectorId}/revoke": RouteCase(
        f"/api/v1/campaign-email/crm-connectors/acme/{U}/revoke",
        lambda c: c.admin.campaign_email.revoke_crm_connector("acme", U),
    ),
    "notification-api POST /api/v1/campaign-email/crm-connectors/{companySlug}/{connectorId}/sync": RouteCase(
        f"/api/v1/campaign-email/crm-connectors/acme/{U}/sync",
        lambda c: c.admin.campaign_email.queue_crm_sync("acme", U, {"email": "a@example.test"}),
    ),
    "notification-api GET /api/v1/campaign-email/crm-connectors/{companySlug}/{connectorId}/deliveries": RouteCase(
        f"/api/v1/campaign-email/crm-connectors/acme/{U}/deliveries",
        lambda c: c.admin.campaign_email.list_crm_sync_deliveries("acme", U),
    ),
    "admin-api POST /api/v1/admin/campaign-email-revisions/{revision}/render": RouteCase(
        "/api/v1/admin/campaign-email-revisions/a1/render",
        lambda c: c.admin.campaign_email.render_revision("a1", {"slots": {"title": "Hi"}}),
    ),
    "admin-api POST /api/v1/admin/campaign-email-revisions/{revision}/preview": RouteCase(
        "/api/v1/admin/campaign-email-revisions/a1/preview",
        lambda c: c.admin.campaign_email.preview_revision("a1", {"slots": {"title": "Hi"}}),
    ),
    "admin-api POST /api/v1/admin/campaign-email-runs": RouteCase(
        "/api/v1/admin/campaign-email-runs",
        lambda c: c.admin.campaign_email.start_run({**CAMPAIGN_RUN, "audienceListId": U}),
    ),
    "admin-api POST /api/v1/admin/campaign-email-runs/{runId}/cancel": RouteCase(
        "/api/v1/admin/campaign-email-runs/a1/cancel", lambda c: c.admin.campaign_email.cancel_run("a1")
    ),
    "admin-api POST /api/v1/admin/email-relay/{tenantSlug}/test-send": RouteCase(
        "/api/v1/admin/email-relay/a1/test-send",
        lambda c: c.admin.email_relay.test_send("a1", {"recipient": "a@example.com"}),
    ),
    "admin-api POST /api/v1/admin/ingest/claims/{tenantSlug}/{objectUuid}/retry": RouteCase(
        "/api/v1/admin/ingest/claims/a1/a1/retry", lambda c: c.admin.ingest_claims.retry("a1", "a1")
    ),
    "admin-api POST /api/v1/admin/ingest/claims/{tenantSlug}/{objectUuid}/terminal": RouteCase(
        "/api/v1/admin/ingest/claims/a1/a1/terminal",
        lambda c: c.admin.ingest_claims.mark_terminal("a1", "a1", {"failureClass": "corrupt"}),
    ),
    "admin-api POST /api/v1/admin/auth-directory-stores/{ref}/erase-approval": RouteCase(
        "/api/v1/admin/auth-directory-stores/kratos-dir-3/erase-approval",
        lambda c: c.admin.system.approve_directory_store_erase("kratos-dir-3", "retired"),
    ),
    "admin-api POST /api/v1/admin/jobs/{jobId}/retry": RouteCase(
        "/api/v1/admin/jobs/1/retry", lambda c: c.admin.system.retry_job(1)
    ),
    "admin-api POST /api/v1/admin/notification-deliveries/{uuid}/replay": RouteCase(
        "/api/v1/admin/notification-deliveries/a1/replay",
        lambda c: c.admin.webhooks.replay_delivery("a1", {"reason": "Fixed"}),
    ),
    "admin-api POST /api/v1/admin/notification-webhooks": RouteCase(
        "/api/v1/admin/notification-webhooks",
        lambda c: c.admin.webhooks.create(
            {"companySlug": "acme", "name": "Ops", "endpoint": "https://example.com/hook", "enabled": True}
        ),
    ),
    "admin-api POST /api/v1/admin/notification-webhooks/{uuid}/rotate-secret": RouteCase(
        "/api/v1/admin/notification-webhooks/a1/rotate-secret", lambda c: c.admin.webhooks.rotate_secret("a1")
    ),
    "admin-api POST /api/v1/admin/rls/reconciliation-plans": RouteCase(
        "/api/v1/admin/rls/reconciliation-plans",
        lambda c: c.admin.rls.create_plan({"label": "nightly", "git_commit": "abc123"}, OPT),
    ),
    "admin-api POST /api/v1/admin/rls/reconciliation-plans/{planUuid}/execute": RouteCase(
        "/api/v1/admin/rls/reconciliation-plans/a1/execute", lambda c: c.admin.rls.execute_plan("a1", {}, OPT)
    ),
    "admin-api POST /api/v1/admin/scheduled-task-runs/{runUuid}/retry": RouteCase(
        "/api/v1/admin/scheduled-task-runs/a1/retry", lambda c: c.admin.system.retry_scheduled_task_run("a1")
    ),
    "admin-api POST /api/v1/admin/scheduled-tasks/{taskName}/pause": RouteCase(
        "/api/v1/admin/scheduled-tasks/a1/pause", lambda c: c.admin.system.pause_scheduled_task("a1")
    ),
    "admin-api POST /api/v1/admin/scheduled-tasks/{taskName}/resume": RouteCase(
        "/api/v1/admin/scheduled-tasks/a1/resume", lambda c: c.admin.system.resume_scheduled_task("a1")
    ),
    "admin-api POST /api/v1/admin/scheduled-tasks/{taskName}/run": RouteCase(
        "/api/v1/admin/scheduled-tasks/a1/run", lambda c: c.admin.system.run_scheduled_task("a1", {"force": True})
    ),
    "admin-api POST /api/v1/admin/storage/alerts/{tenantSlug}": RouteCase(
        "/api/v1/admin/storage/alerts/a1",
        lambda c: c.admin.storage_alerts.create_rule(
            "a1", {"metric": "bytes", "thresholdPercent": 80, "enabled": True}
        ),
    ),
    "admin-api POST /api/v1/error-issues/{issueUuid}/state": RouteCase(
        "/api/v1/error-issues/a1/state", lambda c: c.admin.error_issues.set_state("a1", {"state": "resolved"})
    ),
    "admin-api POST /api/v1/managed-audit/provision": RouteCase(
        "/api/v1/managed-audit/provision",
        lambda c: c.admin.managed_audit.provision_producer({"companySlug": "acme", "producerSlug": "audit"}),
    ),
    "admin-api PUT /api/v1/admin/email-relay/{tenantSlug}": RouteCase(
        "/api/v1/admin/email-relay/a1",
        lambda c: c.admin.email_relay.put(
            "a1",
            {
                "enabled": True,
                "host": "smtp.example.com",
                "port": 587,
                "tlsMode": "starttls",
                "username": "u",
                "password": "p",
                "fromAddress": "a@example.com",
                "fromDisplayName": "Acme",
            },
        ),
    ),
    "admin-api PUT /api/v1/admin/sdk-usage/deprecations/{sdk}/{versionScope}": RouteCase(
        "/api/v1/admin/sdk-usage/deprecations/a1/a1",
        lambda c: c.admin.sdk_usage.put_deprecation("a1", "a1", {"recommendedVersion": "3.181.0", "note": "Upgrade"}),
    ),
    "admin-api PUT /api/v1/admin/tenant-manifest/{tenantSlug}": RouteCase(
        "/api/v1/admin/tenant-manifest/a1", lambda c: c.admin.tenant_manifest.apply("a1", {}, OPT)
    ),
    "admin-api PUT /api/v1/notification-destinations/{eventSlug}": RouteCase(
        "/api/v1/notification-destinations/a1",
        lambda c: c.admin.notification_destinations.put("a1", {"channel": "email", "enabled": True}),
    ),
    "admin-api GET /api/v1/admin/company-roles": RouteCase(
        "/api/v1/admin/company-roles", lambda c: c.admin.company_roles.list()
    ),
    "admin-api POST /api/v1/admin/company-roles": RouteCase(
        "/api/v1/admin/company-roles",
        lambda c: c.admin.company_roles.create({"slug": "support", "name": "Support"}),
    ),
    "admin-api GET /api/v1/admin/company-roles/{roleSlug}": RouteCase(
        "/api/v1/admin/company-roles/support", lambda c: c.admin.company_roles.get("support")
    ),
    "admin-api PUT /api/v1/admin/company-roles/{roleSlug}": RouteCase(
        "/api/v1/admin/company-roles/support", lambda c: c.admin.company_roles.update("support", {"name": "Support"})
    ),
    "admin-api DELETE /api/v1/admin/company-roles/{roleSlug}": RouteCase(
        "/api/v1/admin/company-roles/support", lambda c: c.admin.company_roles.delete("support")
    ),
    "admin-api GET /api/v1/admin/protected-domains": RouteCase(
        "/api/v1/admin/protected-domains",
        lambda c: c.admin.protected_domains.list(search="a", source="ranking", limit=1, offset=1),
    ),
    "admin-api POST /api/v1/admin/protected-domains": RouteCase(
        "/api/v1/admin/protected-domains", lambda c: c.admin.protected_domains.add(PROTECTED_DOMAIN)
    ),
    "admin-api GET /api/v1/admin/protected-domains/held": RouteCase(
        "/api/v1/admin/protected-domains/held", lambda c: c.admin.protected_domains.list_held_names()
    ),
    "admin-api DELETE /api/v1/admin/protected-domains/{uuid}": RouteCase(
        "/api/v1/admin/protected-domains/u-1", lambda c: c.admin.protected_domains.remove("u-1", "r")
    ),
    "admin-api GET /api/v1/admin/protected-domain-exceptions": RouteCase(
        "/api/v1/admin/protected-domain-exceptions",
        lambda c: c.admin.protected_domains.list_exceptions(search="a", limit=1, offset=1),
    ),
    "admin-api POST /api/v1/admin/protected-domain-exceptions": RouteCase(
        "/api/v1/admin/protected-domain-exceptions",
        lambda c: c.admin.protected_domains.allow_exception({**PROTECTED_DOMAIN, "companySlug": "acme"}),
    ),
    "admin-api DELETE /api/v1/admin/protected-domain-exceptions/{uuid}": RouteCase(
        "/api/v1/admin/protected-domain-exceptions/u-1",
        lambda c: c.admin.protected_domains.withdraw_exception("u-1", "r"),
    ),
    "admin-api GET /api/v1/protected-domains/export": RouteCase(
        "/api/v1/protected-domains/export", lambda c: c.admin.protected_domain_sync.export()
    ),
    "admin-api POST /api/v1/protected-domains": RouteCase(
        "/api/v1/protected-domains",
        lambda c: c.admin.protected_domain_sync.add({**PROTECTED_DOMAIN, "staffReference": "staff-1"}),
    ),
    "admin-api DELETE /api/v1/protected-domains/{name}": RouteCase(
        "/api/v1/protected-domains/absa.co.za",
        lambda c: c.admin.protected_domain_sync.remove("absa.co.za", {"reason": "sold", "staffReference": "staff-1"}),
    ),
    "admin-api GET /api/v1/domains": RouteCase("/api/v1/domains", lambda c: c.admin.domains.list()),
    "admin-api POST /api/v1/domains": RouteCase(
        "/api/v1/domains", lambda c: c.admin.domains.add({"name": "example.com"})
    ),
    "admin-api GET /api/v1/domains/{domainUuid}": RouteCase(
        "/api/v1/domains/u-1", lambda c: c.admin.domains.get("u-1")
    ),
    "admin-api DELETE /api/v1/domains/{domainUuid}": RouteCase(
        "/api/v1/domains/u-1", lambda c: c.admin.domains.remove("u-1")
    ),
    "admin-api POST /api/v1/domains/{domainUuid}/check": RouteCase(
        "/api/v1/domains/u-1/check", lambda c: c.admin.domains.check("u-1")
    ),
    "admin-api POST /api/v1/domains/{domainUuid}/approval": RouteCase(
        "/api/v1/domains/u-1/approval", lambda c: c.admin.domains.approve("u-1")
    ),
    "admin-api DELETE /api/v1/domains/{domainUuid}/approval": RouteCase(
        "/api/v1/domains/u-1/approval", lambda c: c.admin.domains.withdraw_approval("u-1")
    ),
    "admin-api GET /api/v1/domains/{domainUuid}/take-over": RouteCase(
        "/api/v1/domains/u-1/take-over", lambda c: c.admin.domains.preview_takeover("u-1")
    ),
    "admin-api POST /api/v1/domains/{domainUuid}/take-over": RouteCase(
        "/api/v1/domains/u-1/take-over", lambda c: c.admin.domains.take_over("u-1")
    ),
    "admin-api GET /api/v1/admin/domain-holders": RouteCase(
        "/api/v1/admin/domain-holders",
        lambda c: c.admin.domain_releases.list_domain_holders("www.example.com"),
    ),
    "admin-api POST /api/v1/admin/domain-releases": RouteCase(
        "/api/v1/admin/domain-releases",
        lambda c: c.admin.domain_releases.release_domain(
            {"name": "www.example.com", "companySlug": "acme", "reason": "r"}
        ),
    ),
    "admin-api GET /api/v1/admin/superusers": RouteCase(
        "/api/v1/admin/superusers", lambda c: c.admin.superusers.list()
    ),
    "admin-api PUT /api/v1/admin/superusers/{userUuid}": RouteCase(
        "/api/v1/admin/superusers/a1", lambda c: c.admin.superusers.grant("a1")
    ),
    "admin-api DELETE /api/v1/admin/superusers/{userUuid}": RouteCase(
        "/api/v1/admin/superusers/a1", lambda c: c.admin.superusers.remove("a1")
    ),
    # Files & Buckets (21 ops)
    "files-api POST /api/v1/files/organisations/{orgId}/files": RouteCase(
        f"/api/v1/files/organisations/{U}/files",
        lambda c: c.files.upload_file(
            U, b"hello", profile="document", filename="a.pdf", declared_content_type="application/pdf"
        ),
    ),
    "files-api PUT /api/v1/files/organisations/{orgId}/files/{fileId}/content": RouteCase(
        f"/api/v1/files/organisations/{U}/files/{U}/content",
        lambda c: c.files.replace_file_content(
            U, U, b"updated", filename="a.pdf", declared_content_type="application/pdf"
        ),
    ),
    "files-api GET /api/v1/files/organisations/{orgId}/files": RouteCase(
        f"/api/v1/files/organisations/{U}/files",
        lambda c: c.files.list_files(U, profile="document", limit=10, offset=0),
    ),
    "files-api GET /api/v1/files/organisations/{orgId}/files/{fileId}": RouteCase(
        f"/api/v1/files/organisations/{U}/files/{U}",
        lambda c: c.files.get_file(U, U),
    ),
    "files-api POST /api/v1/files/organisations/{orgId}/files/{fileId}/grants": RouteCase(
        f"/api/v1/files/organisations/{U}/files/{U}/grants",
        lambda c: c.files.create_download_grant(U, U, {"disposition": "attachment", "ttlSeconds": 300}),
    ),
    "files-api GET /api/v1/files/downloads/{grantToken}": RouteCase(
        "/api/v1/files/downloads/grant-1",
        lambda c: c.files.download_file("grant-1", organisation_id=U, environment_id=U),
    ),
    "files-api DELETE /api/v1/files/organisations/{orgId}/files/{fileId}": RouteCase(
        f"/api/v1/files/organisations/{U}/files/{U}",
        lambda c: c.files.delete_file(U, U),
    ),
    "files-api GET /api/v1/files/organisations/{orgId}/usage": RouteCase(
        f"/api/v1/files/organisations/{U}/usage",
        lambda c: c.files.get_file_usage(U),
    ),
    "files-api PUT /api/v1/files/organisations/{orgId}/quota": RouteCase(
        f"/api/v1/files/organisations/{U}/quota",
        lambda c: c.files.set_file_quota(U, {"maxBytes": 1024, "maxFiles": 10}),
    ),
    "files-api GET /api/v1/files/organisations/{orgId}/export": RouteCase(
        f"/api/v1/files/organisations/{U}/export",
        lambda c: c.files.export_organisation_files(U),
    ),
    "files-api POST /api/v1/files/organisations/{orgId}/files/lookup-idempotency": RouteCase(
        f"/api/v1/files/organisations/{U}/files/lookup-idempotency",
        lambda c: c.files.lookup_idempotency_keys(U, ["k1"]),
    ),
    "files-api POST /api/v1/files/environments/{envId}/buckets": RouteCase(
        f"/api/v1/files/environments/{U}/buckets",
        lambda c: c.files.create_bucket(U, {"name": "exports"}),
    ),
    "files-api GET /api/v1/files/environments/{envId}/buckets": RouteCase(
        f"/api/v1/files/environments/{U}/buckets",
        lambda c: c.files.list_buckets(U),
    ),
    "files-api GET /api/v1/files/environments/{envId}/buckets/{bucketId}": RouteCase(
        f"/api/v1/files/environments/{U}/buckets/{U}",
        lambda c: c.files.get_bucket(U, U),
    ),
    "files-api DELETE /api/v1/files/environments/{envId}/buckets/{bucketId}": RouteCase(
        f"/api/v1/files/environments/{U}/buckets/{U}",
        lambda c: c.files.delete_bucket(U, U),
    ),
    "files-api PUT /api/v1/files/environments/{envId}/buckets/{bucketId}/versioning": RouteCase(
        f"/api/v1/files/environments/{U}/buckets/{U}/versioning",
        lambda c: c.files.update_bucket_versioning(U, U, {"versioning": "enabled", "noncurrentRetentionDays": 14}),
    ),
    "files-api GET /api/v1/files/environments/{envId}/buckets/{bucketId}/versions": RouteCase(
        f"/api/v1/files/environments/{U}/buckets/{U}/versions",
        lambda c: c.files.list_bucket_versions(U, U, prefix="a/", key_marker="k", version_id_marker="v", limit=10),
    ),
    "files-api POST /api/v1/files/environments/{envId}/buckets/{bucketId}/restore": RouteCase(
        f"/api/v1/files/environments/{U}/buckets/{U}/restore",
        lambda c: c.files.restore_bucket_object(U, U, {"key": "a.bin", "versionId": "v1", "confirm": True}),
    ),
    "files-api GET /api/v1/files/environments/{envId}/buckets/{bucketId}/credentials": RouteCase(
        f"/api/v1/files/environments/{U}/buckets/{U}/credentials",
        lambda c: c.files.list_bucket_credentials(U, U),
    ),
    "files-api POST /api/v1/files/environments/{envId}/buckets/{bucketId}/credentials": RouteCase(
        f"/api/v1/files/environments/{U}/buckets/{U}/credentials",
        lambda c: c.files.issue_bucket_credential(U, U),
    ),
    "files-api DELETE /api/v1/files/environments/{envId}/buckets/{bucketId}/credentials/{credentialId}": RouteCase(
        f"/api/v1/files/environments/{U}/buckets/{U}/credentials/{U}",
        lambda c: c.files.revoke_bucket_credential(U, U, U),
    ),
    # Managed SQLite Backups (10 ops)
    "files-api POST /api/v1/files/environments/{envId}/sqlite-backups": RouteCase(
        f"/api/v1/files/environments/{U}/sqlite-backups",
        lambda c: c.files.create_sqlite_backup(U, {"name": "orders-db", "dbPathHint": "/data/orders.db"}),
    ),
    "files-api GET /api/v1/files/environments/{envId}/sqlite-backups": RouteCase(
        f"/api/v1/files/environments/{U}/sqlite-backups",
        lambda c: c.files.list_sqlite_backups(U),
    ),
    "files-api GET /api/v1/files/environments/{envId}/sqlite-backups/health": RouteCase(
        f"/api/v1/files/environments/{U}/sqlite-backups/health",
        lambda c: c.files.get_sqlite_backups_health(U),
    ),
    "files-api GET /api/v1/files/environments/{envId}/sqlite-backups/{backupId}": RouteCase(
        f"/api/v1/files/environments/{U}/sqlite-backups/{U}",
        lambda c: c.files.get_sqlite_backup(U, U),
    ),
    "files-api DELETE /api/v1/files/environments/{envId}/sqlite-backups/{backupId}": RouteCase(
        f"/api/v1/files/environments/{U}/sqlite-backups/{U}",
        lambda c: c.files.delete_sqlite_backup(U, U),
    ),
    "files-api POST /api/v1/files/environments/{envId}/sqlite-backups/{backupId}/credentials": RouteCase(
        f"/api/v1/files/environments/{U}/sqlite-backups/{U}/credentials",
        lambda c: c.files.rotate_sqlite_backup_credential(U, U),
    ),
    (
        "files-api DELETE /api/v1/files/environments/{envId}/sqlite-backups/{backupId}"
        "/credentials/{credentialId}"
    ): RouteCase(
        f"/api/v1/files/environments/{U}/sqlite-backups/{U}/credentials/{U}",
        lambda c: c.files.revoke_sqlite_backup_credential(U, U, U),
    ),
    "files-api POST /api/v1/files/environments/{envId}/sqlite-backups/{backupId}/downloads": RouteCase(
        f"/api/v1/files/environments/{U}/sqlite-backups/{U}/downloads",
        lambda c: c.files.request_sqlite_backup_download(U, U, {"targetTimestamp": "2026-12-30T14:30:00Z"}),
    ),
    "files-api GET /api/v1/files/environments/{envId}/sqlite-backups/{backupId}/operations": RouteCase(
        f"/api/v1/files/environments/{U}/sqlite-backups/{U}/operations",
        lambda c: c.files.list_sqlite_backup_operations(U, U),
    ),
    "files-api POST /api/v1/files/environments/{envId}/sqlite-backups/{backupId}/verify": RouteCase(
        f"/api/v1/files/environments/{U}/sqlite-backups/{U}/verify",
        lambda c: c.files.trigger_sqlite_backup_verify(U, U),
    ),
    # App Notifications (16 ops)
    "notification-api POST /v1/notifications/environments/{environmentId}/templates": RouteCase(
        f"/v1/notifications/environments/{U}/templates",
        lambda c: c.app_notifications.create_app_notification_template(
            U,
            {"templateKey": "welcome", "channel": "email", "bodyTemplate": "Hi", "declaredVariables": []},
        ),
    ),
    "notification-api GET /v1/notifications/environments/{environmentId}/templates": RouteCase(
        f"/v1/notifications/environments/{U}/templates",
        lambda c: c.app_notifications.list_app_notification_templates(U),
    ),
    "notification-api GET /v1/notifications/environments/{environmentId}/templates/{templateKey}": RouteCase(
        f"/v1/notifications/environments/{U}/templates/welcome",
        lambda c: c.app_notifications.get_app_notification_template(U, "welcome", version=1),
    ),
    "notification-api GET /v1/notifications/environments/{environmentId}/templates/{templateKey}/versions/{version}": (
        RouteCase(
            f"/v1/notifications/environments/{U}/templates/welcome/versions/1",
            lambda c: c.app_notifications.get_app_notification_template_version(U, "welcome", 1),
        )
    ),
    "notification-api POST /v1/notifications/environments/{environmentId}/preview": RouteCase(
        f"/v1/notifications/environments/{U}/preview",
        lambda c: c.app_notifications.preview_app_notification_template(U, {"templateKey": "welcome"}),
    ),
    "notification-api POST /v1/notifications/environments/{environmentId}/templates/{templateKey}/preview": RouteCase(
        f"/v1/notifications/environments/{U}/templates/welcome/preview",
        lambda c: c.app_notifications.preview_app_notification_template_by_key(U, "welcome", {}),
    ),
    "notification-api GET /v1/notifications/environments/{environmentId}/sms-provider": RouteCase(
        f"/v1/notifications/environments/{U}/sms-provider",
        lambda c: c.app_notifications.get_app_sms_provider(U),
    ),
    "notification-api PUT /v1/notifications/environments/{environmentId}/sms-provider": RouteCase(
        f"/v1/notifications/environments/{U}/sms-provider",
        lambda c: c.app_notifications.upsert_app_sms_provider(U, {"providerSlug": "bulksms", "secretId": U}),
    ),
    "notification-api POST /v1/notifications/environments/{environmentId}/send": RouteCase(
        f"/v1/notifications/environments/{U}/send",
        lambda c: c.app_notifications.send_app_notification(U, {"templateKey": "welcome", "sourceKey": "s1"}),
    ),
    "notification-api POST /v1/notifications/environments/{environmentId}/cancel": RouteCase(
        f"/v1/notifications/environments/{U}/cancel",
        lambda c: c.app_notifications.cancel_app_notification(U, {"sourceKey": "s1"}),
    ),
    "notification-api GET /v1/notifications/environments/{environmentId}/deliveries/{sourceKey}": RouteCase(
        f"/v1/notifications/environments/{U}/deliveries/s1",
        lambda c: c.app_notifications.get_app_notification_status(U, "s1"),
    ),
    "notification-api GET /v1/notifications/environments/{environmentId}/captured-messages": RouteCase(
        f"/v1/notifications/environments/{U}/captured-messages",
        lambda c: c.app_notifications.list_captured_messages(
            U, channel="email", recipient="a@example.com", since="2026-12-01T00:00:00Z", limit=20
        ),
    ),
    "notification-api GET /v1/notifications/environments/{environmentId}/captured-messages/{messageId}": RouteCase(
        f"/v1/notifications/environments/{U}/captured-messages/{U}",
        lambda c: c.app_notifications.get_captured_message(U, U),
    ),
    "notification-api DELETE /v1/notifications/environments/{environmentId}/captured-messages": RouteCase(
        f"/v1/notifications/environments/{U}/captured-messages",
        lambda c: c.app_notifications.clear_captured_messages(U),
    ),
    # Accounting (22 ops)
    "accounting-api GET /api/v1/accounting/bank-lines": RouteCase(
        "/api/v1/accounting/bank-lines",
        lambda c: c.accounting.list_bank_lines(state="open", account_uuid="account-1", after="line-0", limit=10),
    ),
    "accounting-api GET /api/v1/accounting/bank-lines/{lineUuid}": RouteCase(
        f"/api/v1/accounting/bank-lines/{U}",
        lambda c: c.accounting.get_bank_line(U),
    ),
    "accounting-api POST /api/v1/accounting/bank-lines/{lineUuid}/approve": RouteCase(
        f"/api/v1/accounting/bank-lines/{U}/approve",
        lambda c: c.accounting.approve_bank_line(
            U,
            {
                "expectedRemaining": "100.00",
                "matches": [{"invoiceUuid": "invoice-1", "amount": "100.00", "expectedOpen": "100.00"}],
            },
        ),
    ),
    "accounting-api POST /api/v1/accounting/bank-lines/{lineUuid}/ignore": RouteCase(
        f"/api/v1/accounting/bank-lines/{U}/ignore",
        lambda c: c.accounting.ignore_bank_line(U, {"reason": "Interest"}),
    ),
    "accounting-api GET /api/v1/accounting/choices": RouteCase(
        "/api/v1/accounting/choices",
        lambda c: c.accounting.get_accounting_choices(),
    ),
    "accounting-api POST /api/v1/accounting/environments/{environmentUuid}/invoices": RouteCase(
        f"/api/v1/accounting/environments/{U}/invoices",
        lambda c: c.accounting.send_receivable_invoices(
            U, {"sourceSystem": "billing", "invoices": [ACCOUNTING_INVOICE]}
        ),
    ),
    "accounting-api GET /api/v1/accounting/environments/{environmentUuid}/matches": RouteCase(
        f"/api/v1/accounting/environments/{U}/matches",
        lambda c: c.accounting.collect_receivable_matches(U),
    ),
    "accounting-api POST /api/v1/accounting/environments/{environmentUuid}/matches/{matchUuid}/result": RouteCase(
        f"/api/v1/accounting/environments/{U}/matches/{U}/result",
        lambda c: c.accounting.report_receivable_match_result(
            U, U, {"result": "recorded", "paymentReference": "match-1", "invoice": ACCOUNTING_INVOICE}
        ),
    ),
    "accounting-api GET /api/v1/accounting/environments/{environmentUuid}/match-undos": RouteCase(
        f"/api/v1/accounting/environments/{U}/match-undos",
        lambda c: c.accounting.collect_match_undos(U),
    ),
    "accounting-api POST /api/v1/accounting/environments/{environmentUuid}/matches/{matchUuid}/undo-result": RouteCase(
        f"/api/v1/accounting/environments/{U}/matches/{U}/undo-result",
        lambda c: c.accounting.report_match_undo(U, U, {"result": "undone", "invoice": ACCOUNTING_INVOICE}),
    ),
    "accounting-api POST /api/v1/accounting/matches/{matchUuid}/undo": RouteCase(
        f"/api/v1/accounting/matches/{U}/undo",
        lambda c: c.accounting.undo_receivable_match(
            U, {"reason": "Wrong client", "moveTo": {"invoiceUuid": U, "expectedOpen": "100.00"}}
        ),
    ),
    "accounting-api GET /api/v1/accounting/invoices": RouteCase(
        "/api/v1/accounting/invoices",
        lambda c: c.accounting.list_receivable_invoices(search="INV-1"),
    ),
    "accounting-api GET /api/v1/accounting/legal-entities": RouteCase(
        "/api/v1/accounting/legal-entities",
        lambda c: c.accounting.list_legal_entities(),
    ),
    "accounting-api POST /api/v1/accounting/legal-entities": RouteCase(
        "/api/v1/accounting/legal-entities",
        lambda c: c.accounting.add_legal_entity(
            {
                "name": "Example Company",
                "countryCode": "ZA",
                "homeCurrency": "ZAR",
                "timeZone": "Africa/Johannesburg",
                "financialYearStartMonth": 3,
            }
        ),
    ),
    "accounting-api GET /api/v1/accounting/matches": RouteCase(
        "/api/v1/accounting/matches",
        lambda c: c.accounting.list_receivable_matches(result="waiting", limit=10),
    ),
    "accounting-api GET /api/v1/accounting/payment-accounts": RouteCase(
        "/api/v1/accounting/payment-accounts",
        lambda c: c.accounting.list_payment_accounts(),
    ),
    "accounting-api POST /api/v1/accounting/payment-accounts": RouteCase(
        "/api/v1/accounting/payment-accounts",
        lambda c: c.accounting.add_payment_account(
            {"legalEntityUuid": "entity-1", "name": "Main account", "currency": "ZAR"}
        ),
    ),
    "accounting-api POST /api/v1/accounting/payment-accounts/{accountUuid}/statements": RouteCase(
        f"/api/v1/accounting/payment-accounts/{U}/statements",
        lambda c: c.accounting.upload_bank_statement(U, {"content": "RGF0ZQ=="}),
    ),
    "accounting-api POST /api/v1/accounting/payment-accounts/{accountUuid}/statements/preview": RouteCase(
        f"/api/v1/accounting/payment-accounts/{U}/statements/preview",
        lambda c: c.accounting.preview_bank_statement(U, {"content": "RGF0ZQ==", "mapping": ACCOUNTING_MAPPING}),
    ),
    "accounting-api GET /api/v1/accounting/statement-layouts": RouteCase(
        "/api/v1/accounting/statement-layouts",
        lambda c: c.accounting.list_statement_layouts(),
    ),
    "accounting-api POST /api/v1/accounting/statement-layouts": RouteCase(
        "/api/v1/accounting/statement-layouts",
        lambda c: c.accounting.create_statement_layout({"name": "Example bank", "mapping": ACCOUNTING_MAPPING}),
    ),
    "accounting-api PUT /api/v1/accounting/statement-layouts/{layoutUuid}": RouteCase(
        f"/api/v1/accounting/statement-layouts/{U}",
        lambda c: c.accounting.update_statement_layout(U, {"name": "Example bank", "mapping": ACCOUNTING_MAPPING}),
    ),
    "accounting-api DELETE /api/v1/accounting/statement-layouts/{layoutUuid}": RouteCase(
        f"/api/v1/accounting/statement-layouts/{U}",
        lambda c: c.accounting.delete_statement_layout(U),
    ),
    "accounting-api GET /api/v1/accounting/statements": RouteCase(
        "/api/v1/accounting/statements",
        lambda c: c.accounting.list_bank_statements(limit=10),
    ),
    "accounting-api GET /api/v1/accounting/status": RouteCase(
        "/api/v1/accounting/status",
        lambda c: c.accounting.get_accounting_status(),
    ),
    # Alerts (18 ops)
    "alerts-api GET /api/v1/alerts/active": RouteCase(
        "/api/v1/alerts/active",
        lambda c: c.alerts.list_active_alerts(rule_uuid=U, state="firing"),
    ),
    "alerts-api GET /api/v1/alerts/history": RouteCase(
        "/api/v1/alerts/history",
        lambda c: c.alerts.list_alert_history(
            rule_uuid=U,
            state="firing",
            suppressed_only=True,
            from_="2026-11-20T06:00:00Z",
            to="2026-11-21T06:00:00Z",
            limit=50,
            offset=0,
        ),
    ),
    "alerts-api GET /api/v1/alerts/quiet-times": RouteCase(
        "/api/v1/alerts/quiet-times",
        lambda c: c.alerts.list_alert_quiet_times(),
    ),
    "alerts-api POST /api/v1/alerts/quiet-times": RouteCase(
        "/api/v1/alerts/quiet-times",
        lambda c: c.alerts.create_alert_quiet_time(
            {
                "name": "Overnight maintenance",
                "timezone": "Africa/Johannesburg",
                "daysOfWeek": [0, 6],
                "startMinute": 0,
                "endMinute": 360,
            }
        ),
    ),
    "alerts-api GET /api/v1/alerts/quiet-times/{uuid}": RouteCase(
        f"/api/v1/alerts/quiet-times/{U}",
        lambda c: c.alerts.get_alert_quiet_time(U),
    ),
    "alerts-api PATCH /api/v1/alerts/quiet-times/{uuid}": RouteCase(
        f"/api/v1/alerts/quiet-times/{U}",
        lambda c: c.alerts.update_alert_quiet_time(U, {"name": "Updated quiet time", "enabled": True}),
    ),
    "alerts-api DELETE /api/v1/alerts/quiet-times/{uuid}": RouteCase(
        f"/api/v1/alerts/quiet-times/{U}",
        lambda c: c.alerts.delete_alert_quiet_time(U),
    ),
    "alerts-api GET /api/v1/alerts/rules": RouteCase(
        "/api/v1/alerts/rules",
        lambda c: c.alerts.list_alert_rules(),
    ),
    "alerts-api POST /api/v1/alerts/rules": RouteCase(
        "/api/v1/alerts/rules",
        lambda c: c.alerts.create_alert_rule(
            {
                "name": "High error rate",
                "sourceType": "metric",
                "conditionType": "threshold",
                "severity": "critical",
                "queryConfig": {"metric": "http.server.errors", "aggregate": "rate", "serviceName": "api"},
                "conditionConfig": {"operator": "gt", "threshold": 0.05},
                "evalIntervalSeconds": 60,
                "windowSeconds": 300,
            }
        ),
    ),
    "alerts-api POST /api/v1/alerts/rules/evaluate": RouteCase(
        "/api/v1/alerts/rules/evaluate",
        lambda c: c.alerts.evaluate_alert_rule(
            {
                "name": "High error rate",
                "sourceType": "metric",
                "conditionType": "threshold",
                "severity": "critical",
                "queryConfig": {"metric": "http.server.errors", "aggregate": "rate", "serviceName": "api"},
                "conditionConfig": {"operator": "gt", "threshold": 0.05},
                "evalIntervalSeconds": 60,
                "windowSeconds": 300,
            }
        ),
    ),
    "alerts-api GET /api/v1/alerts/rules/{uuid}": RouteCase(
        f"/api/v1/alerts/rules/{U}",
        lambda c: c.alerts.get_alert_rule(U),
    ),
    "alerts-api PATCH /api/v1/alerts/rules/{uuid}": RouteCase(
        f"/api/v1/alerts/rules/{U}",
        lambda c: c.alerts.update_alert_rule(U, {"name": "Updated rule", "enabled": True}),
    ),
    "alerts-api DELETE /api/v1/alerts/rules/{uuid}": RouteCase(
        f"/api/v1/alerts/rules/{U}",
        lambda c: c.alerts.delete_alert_rule(U),
    ),
    "alerts-api POST /api/v1/alerts/rules/{uuid}/test": RouteCase(
        f"/api/v1/alerts/rules/{U}/test",
        lambda c: c.alerts.test_alert_rule(U),
    ),
    "alerts-api GET /api/v1/alerts/silences": RouteCase(
        "/api/v1/alerts/silences",
        lambda c: c.alerts.list_alert_silences(active_only=True),
    ),
    "alerts-api POST /api/v1/alerts/silences": RouteCase(
        "/api/v1/alerts/silences",
        lambda c: c.alerts.create_alert_silence(
            {
                "startsAt": "2026-11-20T06:00:00Z",
                "endsAt": "2026-11-21T06:00:00Z",
                "reason": "Planned maintenance",
                "ruleUuid": U,
            }
        ),
    ),
    "alerts-api GET /api/v1/alerts/silences/{uuid}": RouteCase(
        f"/api/v1/alerts/silences/{U}",
        lambda c: c.alerts.get_alert_silence(U),
    ),
    "alerts-api DELETE /api/v1/alerts/silences/{uuid}": RouteCase(
        f"/api/v1/alerts/silences/{U}",
        lambda c: c.alerts.revoke_alert_silence(U),
    ),
    # Dashboards (13 ops)
    "dashboards-api GET /api/v1/dashboards": RouteCase(
        "/api/v1/dashboards",
        lambda c: c.dashboards.list_dashboards(folder="ops", tag="prod", search="overview", include_builtins=True),
    ),
    "dashboards-api POST /api/v1/dashboards": RouteCase(
        "/api/v1/dashboards",
        lambda c: c.dashboards.create_dashboard(
            {
                "title": "API Overview",
                "slug": "api-overview",
                "description": "Core request latency and error rate",
                "folder": "ops",
                "defaultRange": "6h",
                "refreshSeconds": 30,
                "tags": ["prod"],
                "visibility": "company",
                "variables": [{"name": "service", "label": "Service", "default": "api", "options": ["api", "worker"]}],
                "panels": [
                    {
                        "title": "Request rate",
                        "panelKind": "timeseries",
                        "querySource": "metric",
                        "queryConfig": {
                            "metric": "http.server.requests",
                            "aggregate": "rate",
                            "serviceName": "api",
                            "filters": [{"label": "http.route", "prefixes": ["/api/"]}],
                        },
                        "displayConfig": {"unit": "req/s"},
                    }
                ],
            }
        ),
    ),
    "dashboards-api POST /api/v1/dashboards/query-preview": RouteCase(
        "/api/v1/dashboards/query-preview",
        lambda c: c.dashboards.preview_dashboard_query(
            {
                "panelKind": "timeseries",
                "querySource": "metric",
                "queryConfig": {"metric": "http.server.requests", "aggregate": "rate", "serviceName": "api"},
                "from": "2026-11-20T06:00:00Z",
                "to": "2026-11-21T06:00:00Z",
                "range": "6h",
                "variables": {"service": "api"},
            }
        ),
    ),
    "dashboards-api GET /api/v1/dashboards/{uuid}": RouteCase(
        f"/api/v1/dashboards/{U}",
        lambda c: c.dashboards.get_dashboard(U),
    ),
    "dashboards-api PATCH /api/v1/dashboards/{uuid}": RouteCase(
        f"/api/v1/dashboards/{U}",
        lambda c: c.dashboards.update_dashboard(
            U,
            {
                "version": 1,
                "title": "API Overview v2",
                "slug": "api-overview",
                "description": "Updated",
                "folder": "ops",
                "defaultRange": "12h",
                "refreshSeconds": 30,
                "tags": ["prod"],
                "visibility": "company",
                "variables": [{"name": "service", "label": "Service", "default": "api", "options": ["api"]}],
                "panels": [
                    {
                        "title": "Request rate",
                        "panelKind": "timeseries",
                        "querySource": "metric",
                        "queryConfig": {"metric": "http.server.requests", "aggregate": "rate", "serviceName": "api"},
                        "displayConfig": {"unit": "req/s"},
                    }
                ],
            },
        ),
    ),
    "dashboards-api DELETE /api/v1/dashboards/{uuid}": RouteCase(
        f"/api/v1/dashboards/{U}",
        lambda c: c.dashboards.delete_dashboard(U),
    ),
    "dashboards-api POST /api/v1/dashboards/{uuid}/clone": RouteCase(
        f"/api/v1/dashboards/{U}/clone",
        lambda c: c.dashboards.clone_dashboard(
            U,
            {"title": "API Overview Copy", "slug": "api-overview-copy", "folder": "ops", "visibility": "private"},
        ),
    ),
    "dashboards-api POST /api/v1/dashboards/{uuid}/panels/{panelUuid}/query": RouteCase(
        f"/api/v1/dashboards/{U}/panels/{U}/query",
        lambda c: c.dashboards.query_dashboard_panel(
            U,
            U,
            {
                "from": "2026-11-20T06:00:00Z",
                "to": "2026-11-21T06:00:00Z",
                "range": "6h",
                "variables": {"service": "api"},
            },
        ),
    ),
    "dashboards-api GET /api/v1/dashboards/{uuid}/shares": RouteCase(
        f"/api/v1/dashboards/{U}/shares",
        lambda c: c.dashboards.list_dashboard_shares(U),
    ),
    "dashboards-api POST /api/v1/dashboards/{uuid}/shares": RouteCase(
        f"/api/v1/dashboards/{U}/shares",
        lambda c: c.dashboards.create_dashboard_share(
            U,
            {
                "label": "Client status view",
                "allowRangeChange": True,
                "expiresAt": "2026-11-21T06:00:00Z",
                "lockedRange": "24h",
                "lockedVariables": {"service": "api"},
            },
        ),
    ),
    "dashboards-api DELETE /api/v1/dashboards/{uuid}/shares/{shareUuid}": RouteCase(
        f"/api/v1/dashboards/{U}/shares/{U}",
        lambda c: c.dashboards.revoke_dashboard_share(U, U),
    ),
    "dashboards-api GET /api/v1/shared-dashboards/current": RouteCase(
        "/api/v1/shared-dashboards/current",
        lambda c: read_shared_dashboard(BASE_URL, "share-token-1"),
    ),
    "dashboards-api POST /api/v1/shared-dashboards/current/panels/{panelUuid}/query": RouteCase(
        f"/api/v1/shared-dashboards/current/panels/{U}/query",
        lambda c: query_shared_dashboard_panel(
            BASE_URL,
            "share-token-1",
            U,
            {
                "from": "2026-11-20T06:00:00Z",
                "to": "2026-11-21T06:00:00Z",
                "range": "6h",
                "variables": {"service": "api"},
            },
        ),
    ),
    # Project Secrets (5 ops)
    "project-secrets PUT /api/v1/project-secrets/projects/{projectId}/environments/{envId}/secrets/{name}": RouteCase(
        f"/api/v1/project-secrets/projects/{U}/environments/{U}/secrets/openai-vision",
        lambda c: c.project_secrets.put_project_secret(
            U, U, "openai-vision", PutProjectSecretRequest(purpose="vision", value="secret-val"), company_id=U
        ),
    ),
    "project-secrets GET /api/v1/project-secrets/projects/{projectId}/environments/{envId}/secrets": RouteCase(
        f"/api/v1/project-secrets/projects/{U}/environments/{U}/secrets",
        lambda c: c.project_secrets.list_project_secrets(U, U, company_id=U),
    ),
    "project-secrets DELETE /api/v1/project-secrets/projects/{projectId}/environments/{envId}/secrets/{secretId}": (
        RouteCase(
            f"/api/v1/project-secrets/projects/{U}/environments/{U}/secrets/{U}",
            lambda c: c.project_secrets.delete_project_secret(U, U, U, company_id=U),
        )
    ),
    (
        "project-secrets POST /api/v1/project-secrets/projects/{projectId}/environments/{envId}"
        "/secrets/{secretId}/bindings"
    ): RouteCase(
        f"/api/v1/project-secrets/projects/{U}/environments/{U}/secrets/{U}/bindings",
        lambda c: c.project_secrets.create_project_secret_binding(
            U, U, U, {"consumerService": "processing-api", "scopeRef": "openai"}, company_id=U
        ),
    ),
    (
        "project-secrets DELETE /api/v1/project-secrets/projects/{projectId}/environments/{envId}"
        "/secrets/{secretId}/bindings/{bindingId}"
    ): RouteCase(
        f"/api/v1/project-secrets/projects/{U}/environments/{U}/secrets/{U}/bindings/{U}",
        lambda c: c.project_secrets.revoke_project_secret_binding(U, U, U, U, company_id=U),
    ),
    # App Processing (8 ops)
    "processing-api POST /api/v1/processing/environments/{environmentId}/jobs": RouteCase(
        f"/api/v1/processing/environments/{U}/jobs",
        lambda c: c.admin.auth_projects.create_app_processing_job(U, {"fileId": "f1", "organisationId": U}),
    ),
    "processing-api GET /api/v1/processing/environments/{environmentId}/jobs": RouteCase(
        f"/api/v1/processing/environments/{U}/jobs",
        lambda c: c.admin.auth_projects.list_app_processing_jobs(U, U, limit=10, offset=0),
    ),
    "processing-api GET /api/v1/processing/environments/{environmentId}/jobs/{jobId}": RouteCase(
        f"/api/v1/processing/environments/{U}/jobs/job-1",
        lambda c: c.admin.auth_projects.get_app_processing_job(U, "job-1", U),
    ),
    "processing-api GET /api/v1/processing/environments/{environmentId}/status": RouteCase(
        f"/api/v1/processing/environments/{U}/status",
        lambda c: c.admin.auth_projects.get_app_processing_status(U),
    ),
    "processing-api POST /api/v1/processing/environments/{environmentId}/candidates/merge": RouteCase(
        f"/api/v1/processing/environments/{U}/candidates/merge",
        lambda c: c.admin.auth_projects.merge_app_processing_candidates(
            U, {"organisationId": U, "sourceResultUuids": ["r1"]}
        ),
    ),
    "processing-api GET /api/v1/processing/environments/{environmentId}/config": RouteCase(
        f"/api/v1/processing/environments/{U}/config",
        lambda c: c.admin.auth_projects.get_app_processing_config(U),
    ),
    "processing-api PUT /api/v1/processing/environments/{environmentId}/config": RouteCase(
        f"/api/v1/processing/environments/{U}/config",
        lambda c: c.admin.auth_projects.update_app_processing_config(
            U, {"visionOptedIn": True, "monthlyCapMicrosUsd": 1000, "categories": []}
        ),
    ),
    "processing-api GET /api/v1/processing/environments/{environmentId}/usage": RouteCase(
        f"/api/v1/processing/environments/{U}/usage",
        lambda c: c.admin.auth_projects.get_app_processing_usage(U, month="2026-12", organisation_id=U),
    ),
    # Environment runtime, dev helpers, approvals & sign-in reset (12 ops)
    "admin-api POST /api/v1/admin/environments/{environmentId}/audit-events": RouteCase(
        f"/api/v1/admin/environments/{U}/audit-events",
        lambda c: c.admin.auth_projects.record_environment_audit_events(
            U,
            {
                "events": [
                    {
                        "eventId": "evt-1",
                        "action": "task.created",
                        "resourceType": "task",
                        "outcome": "success",
                        "occurredAt": "2026-12-01T00:00:00Z",
                    }
                ]
            },
        ),
    ),
    "admin-api POST /api/v1/admin/environments/{environmentId}/usage": RouteCase(
        f"/api/v1/admin/environments/{U}/usage",
        lambda c: c.admin.auth_projects.record_environment_usage(
            U,
            {
                "facts": [
                    {
                        "sequence": 1,
                        "meter": "tasks",
                        "unit": "count",
                        "quantity": 1,
                        "occurredAt": "2026-12-01T00:00:00Z",
                    }
                ]
            },
        ),
    ),
    "admin-api POST /api/v1/admin/environments/{environmentId}/principal-authority": RouteCase(
        f"/api/v1/admin/environments/{U}/principal-authority",
        lambda c: c.admin.auth_projects.check_environment_principal_authority(
            U, {"organisationId": U, "principalId": U}
        ),
    ),
    "admin-api POST /api/v1/admin/environments/{environmentId}/dev-sessions": RouteCase(
        f"/api/v1/admin/environments/{U}/dev-sessions",
        lambda c: c.admin.auth_projects.create_environment_dev_session(
            U, {"label": "local", "services": ["files", "notifications"]}
        ),
    ),
    "admin-api DELETE /api/v1/admin/environments/{environmentId}/dev-sessions/{clientId}": RouteCase(
        f"/api/v1/admin/environments/{U}/dev-sessions/client-1",
        lambda c: c.admin.auth_projects.delete_environment_dev_session(U, "client-1"),
    ),
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/dev-sample-people": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/dev-sample-people",
        lambda c: c.admin.auth_projects.seed_auth_project_dev_sample_people(U, U, {"reset": True}),
    ),
    # Auth Takeover (4 ops)
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/principals/import": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/principals/import",
        lambda c: c.admin.auth_projects.import_application_principals(U, U, {"rows": [{"email": "alice@example.com"}]}),
    ),
    (
        "admin-api PATCH /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}"
        "/organisations/{organisationId}"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/organisations/{U}",
        lambda c: c.admin.auth_projects.update_auth_project_organisation(U, U, U, {"mfaRequired": True}),
    ),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/account-webhooks": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/account-webhooks",
        lambda c: c.admin.auth_projects.get_auth_project_account_webhook(U, U),
    ),
    "admin-api PUT /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/account-webhooks": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/account-webhooks",
        lambda c: c.admin.auth_projects.upsert_auth_project_account_webhook(
            U,
            U,
            {"endpointUrl": "https://app.example.com/hook", "enabled": True, "eventTypes": ["principal.suspended"]},
        ),
    ),
    "admin-api DELETE /api/v1/admin/apps/{slug}/hosting": RouteCase(
        "/api/v1/admin/apps/done-when/hosting",
        lambda c: c.admin.auth_projects.remove_hosted_app_only("done-when"),
    ),
    "admin-api PATCH /api/v1/admin/apps/{slug}/server-credentials/{clientId}": RouteCase(
        "/api/v1/admin/apps/done-when/server-credentials/client-1",
        lambda c: c.admin.auth_projects.update_app_server_credential("done-when", "client-1", {"services": ["audit"]}),
    ),
    "admin-api POST /api/v1/admin/apps/{slug}/native-sign-in": RouteCase(
        "/api/v1/admin/apps/done-when/native-sign-in",
        lambda c: c.admin.auth_projects.set_app_native_sign_in(
            "done-when", {"enabled": True, "expectedRevision": 1}, OPT
        ),
    ),
    "admin-api GET /api/v1/admin/platform/app-server-credentials/scope-audit": RouteCase(
        "/api/v1/admin/platform/app-server-credentials/scope-audit",
        lambda c: c.admin.auth_projects.audit_app_server_credential_scopes(),
    ),
    "admin-api GET /api/v1/admin/environments/{environmentId}/server-credentials": RouteCase(
        f"/api/v1/admin/environments/{U}/server-credentials",
        lambda c: c.admin.auth_projects.list_environment_server_credentials(U),
    ),
    "admin-api POST /api/v1/admin/environments/{environmentId}/server-credentials": RouteCase(
        f"/api/v1/admin/environments/{U}/server-credentials",
        lambda c: c.admin.auth_projects.create_environment_server_credential(U, {"services": ["audit"]}),
    ),
    "admin-api PATCH /api/v1/admin/environments/{environmentId}/server-credentials/{clientId}": RouteCase(
        f"/api/v1/admin/environments/{U}/server-credentials/client-1",
        lambda c: c.admin.auth_projects.update_environment_server_credential(U, "client-1", {"services": ["audit"]}),
    ),
    "admin-api DELETE /api/v1/admin/environments/{environmentId}/server-credentials/{clientId}": RouteCase(
        f"/api/v1/admin/environments/{U}/server-credentials/client-1",
        lambda c: c.admin.auth_projects.delete_environment_server_credential(U, "client-1"),
    ),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/permissions": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/permissions",
        lambda c: c.admin.auth_projects.list_permissions(U, U),
    ),
    (
        "admin-api PUT /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}"
        "/permissions/{permissionSlug}"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/permissions/notes.read",
        lambda c: c.admin.auth_projects.upsert_permission(
            U, U, "notes.read", {"name": "Read notes", "permissionGroup": "notes", "description": ""}
        ),
    ),
    (
        "admin-api DELETE /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}"
        "/permissions/{permissionSlug}"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/permissions/notes.read",
        lambda c: c.admin.auth_projects.delete_permission(U, U, "notes.read"),
    ),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/roles": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/roles",
        lambda c: c.admin.auth_projects.list_roles(U, U, U),
    ),
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/roles": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/roles",
        lambda c: c.admin.auth_projects.create_role(
            U, U, {"slug": "editor", "name": "Editor", "permissions": ["notes.read"]}
        ),
    ),
    "admin-api PUT /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/roles/{roleId}": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/roles/{U}",
        lambda c: c.admin.auth_projects.update_role(U, U, U, {"name": "Editor", "permissions": []}),
    ),
    "admin-api DELETE /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/roles/{roleId}": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/roles/{U}",
        lambda c: c.admin.auth_projects.delete_role(U, U, U),
    ),
    (
        "admin-api PUT /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}"
        "/memberships/{membershipId}/roles"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/memberships/{U}/roles",
        lambda c: c.admin.auth_projects.set_membership_roles(U, U, U, {"roles": ["editor"]}),
    ),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/client-releases": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/client-releases",
        lambda c: c.admin.auth_projects.list_client_releases(U, U, 10),
    ),
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/client-releases": RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/client-releases",
        lambda c: c.admin.auth_projects.create_client_release(U, U, {"version": "1.0.0", "files": []}),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}"
        "/client-releases/{releaseId}/files/{os}/{arch}/{name}"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/client-releases/r1/files/darwin/arm64/app.bin",
        lambda c: c.admin.auth_projects.upload_client_release_file(U, U, "r1", "darwin", "arm64", "app.bin", b"x"),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}"
        "/client-releases/{releaseId}/verify"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/client-releases/r1/verify",
        lambda c: c.admin.auth_projects.verify_client_release(U, U, "r1"),
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}"
        "/client-releases/{releaseId}/withdraw"
    ): RouteCase(
        f"/api/v1/admin/auth-projects/{U}/environments/{U}/client-releases/r1/withdraw",
        lambda c: c.admin.auth_projects.withdraw_client_release(U, U, "r1"),
    ),
    "admin-api GET /api/v1/releases/retention-horizon": RouteCase(
        "/api/v1/releases/retention-horizon",
        lambda c: c.admin.get_release_retention_horizon(),
    ),
    "admin-api GET /api/v1/account/help/tickets": RouteCase(
        "/api/v1/account/help/tickets",
        lambda c: c.account_help.list_tickets("resolved", limit=10, cursor="next"),
    ),
    "admin-api POST /api/v1/account/help/tickets": RouteCase(
        "/api/v1/account/help/tickets",
        lambda c: c.account_help.open_ticket({"subject": "Help", "text": "Hello"}, OPT),
    ),
    "admin-api GET /api/v1/account/help/tickets/{ticketUuid}": RouteCase(
        f"/api/v1/account/help/tickets/{U}",
        lambda c: c.account_help.get_ticket(U),
    ),
    "admin-api POST /api/v1/account/help/tickets/{ticketUuid}/messages": RouteCase(
        f"/api/v1/account/help/tickets/{U}/messages",
        lambda c: c.account_help.reply_ticket(U, {"text": "Hello"}, OPT),
    ),
    "admin-api POST /api/v1/account/help/tickets/{ticketUuid}/resolve": RouteCase(
        f"/api/v1/account/help/tickets/{U}/resolve",
        lambda c: c.account_help.resolve_ticket(U),
    ),
    "admin-api PUT /api/v1/account/help/tickets/{ticketUuid}/read": RouteCase(
        f"/api/v1/account/help/tickets/{U}/read",
        lambda c: c.account_help.mark_ticket_read(U, {"lastReadSequence": 1}),
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/registration-history": RouteCase(
        f"/api/v1/site-domains/{U}/registration-history",
        lambda c: c.admin.site_domains.get_registration_history(U),
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/moves": RouteCase(
        f"/api/v1/site-domains/{U}/moves",
        lambda c: c.admin.site_domains.list_domain_moves(U),
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/moves": RouteCase(
        f"/api/v1/site-domains/{U}/moves",
        lambda c: c.admin.site_domains.start_domain_move(U, {"direction": "move_in", "expectedRecords": []}),
    ),
    "admin-api GET /api/v1/site-domains/{domainUuid}/moves/{moveUuid}": RouteCase(
        f"/api/v1/site-domains/{U}/moves/{U}",
        lambda c: c.admin.site_domains.get_domain_move(U, U),
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/moves/{moveUuid}/extend": RouteCase(
        f"/api/v1/site-domains/{U}/moves/{U}/extend",
        lambda c: c.admin.site_domains.extend_domain_move(U, U, {"addHours": 24}),
    ),
    "admin-api POST /api/v1/site-domains/{domainUuid}/moves/{moveUuid}/cancel": RouteCase(
        f"/api/v1/site-domains/{U}/moves/{U}/cancel",
        lambda c: c.admin.site_domains.cancel_domain_move(U, U),
    ),
    "analytics-api GET /api/v1/telemetry/metrics": RouteCase(
        "/api/v1/telemetry/metrics",
        lambda c: c.analytics.list_telemetry_metrics(search="cpu", cursor="c1", limit=10),
    ),
    "analytics-api GET /api/v1/telemetry/metrics/labels": RouteCase(
        "/api/v1/telemetry/metrics/labels",
        lambda c: c.analytics.list_telemetry_metric_labels("m1", label="state", limit=10),
    ),
    "analytics-api POST /api/v1/telemetry/metrics/query": RouteCase(
        "/api/v1/telemetry/metrics/query",
        lambda c: c.analytics.query_telemetry_metric({"metric": "m1"}),
    ),
    "analytics-api GET /api/v1/telemetry/systems": RouteCase(
        "/api/v1/telemetry/systems",
        lambda c: c.analytics.list_telemetry_systems(
            search="web", kind="host", environment="prod", cursor="c1", limit=10
        ),
    ),
    "analytics-api GET /api/v1/telemetry/systems/{systemId}/usage": RouteCase(
        "/api/v1/telemetry/systems/s1/usage",
        lambda c: c.analytics.get_telemetry_system_usage("s1", range="24h"),
    ),
    "analytics-api GET /api/v1/telemetry/systems/{systemId}/live": RouteCase(
        "/api/v1/telemetry/systems/s1/live",
        lambda c: c.analytics.get_telemetry_system_live("s1", speed="fastest"),
    ),
    "analytics-api GET /api/v1/telemetry/system-usage": RouteCase(
        "/api/v1/telemetry/system-usage",
        lambda c: c.analytics.list_telemetry_system_usage(
            search="web", kind="host", environment="prod", range="7d", cursor="c1", limit=10
        ),
    ),
    "admin-api PUT /api/v1/admin/tenants/{slug}/metric-series-limit": RouteCase(
        "/api/v1/admin/tenants/acme/metric-series-limit",
        lambda c: c.admin.tenants.update_metric_series_limit("acme", {"limit": 50_000}),
    ),
    "analytics-api GET /api/v1/telemetry/agent-usage": RouteCase(
        "/api/v1/telemetry/agent-usage",
        lambda c: c.analytics.get_agent_usage(
            days=30, harness="claude-code", model="m1", repository="acme/shop"
        ),
    ),
    "analytics-api GET /api/v1/telemetry/findings": RouteCase(
        "/api/v1/telemetry/findings",
        lambda c: c.analytics.list_telemetry_findings(window_hours=48, service="api"),
    ),
    "analytics-api GET /api/v1/telemetry/releases/compare": RouteCase(
        "/api/v1/telemetry/releases/compare",
        lambda c: c.analytics.compare_telemetry_release(
            window_hours=48, release="v1", repository="acme/shop"
        ),
    ),
    "analytics-api GET /api/v1/telemetry/log-rules": RouteCase(
        "/api/v1/telemetry/log-rules",
        lambda c: c.analytics.list_log_rules(),
    ),
    "analytics-api POST /api/v1/telemetry/log-rules/preview": RouteCase(
        "/api/v1/telemetry/log-rules/preview",
        lambda c: c.analytics.preview_log_rule({"match": {"by": "event", "value": "job.done"}}, window_hours=48),
    ),
    "analytics-api PUT /api/v1/telemetry/log-rules/{name}": RouteCase(
        "/api/v1/telemetry/log-rules/jobs.done",
        lambda c: c.analytics.save_log_rule("jobs.done", {"match": {"by": "event", "value": "job.done"}}),
    ),
    "analytics-api DELETE /api/v1/telemetry/log-rules/{name}": RouteCase(
        "/api/v1/telemetry/log-rules/jobs.done",
        lambda c: c.analytics.delete_log_rule("jobs.done"),
    ),
    "analytics-api GET /api/v1/telemetry/traces/{traceId}": RouteCase(
        "/api/v1/telemetry/traces/00000000000000000000000000000000",
        lambda c: c.analytics.get_telemetry_trace("0" * 32),
    ),
    "analytics-api POST /api/v1/telemetry/traces/search": RouteCase(
        "/api/v1/telemetry/traces/search",
        lambda c: c.analytics.search_telemetry_traces(TRACE_FILTER),
    ),
    "analytics-api POST /api/v1/telemetry/logs/search": RouteCase(
        "/api/v1/telemetry/logs/search",
        lambda c: c.analytics.search_telemetry_logs(LOG_FILTER),
    ),
    "analytics-api POST /api/v1/telemetry/logs/context": RouteCase(
        "/api/v1/telemetry/logs/context",
        lambda c: c.analytics.get_telemetry_log_context(LOG_CONTEXT),
    ),
    "analytics-api GET /api/v1/telemetry/dependencies": RouteCase(
        "/api/v1/telemetry/dependencies",
        lambda c: c.analytics.get_telemetry_dependencies(),
    ),
    "analytics-api POST /api/v1/telemetry/health/lookup": RouteCase(
        "/api/v1/telemetry/health/lookup",
        lambda c: c.analytics.get_telemetry_runtime_health({"routes": [{"route": "/cases"}]}),
    ),
    "analytics-api POST /api/v1/telemetry/incidents": RouteCase(
        "/api/v1/telemetry/incidents",
        lambda c: c.analytics.get_telemetry_incident_context(INCIDENT),
    ),
    "analytics-api GET /api/v1/telemetry/saved-queries": RouteCase(
        "/api/v1/telemetry/saved-queries",
        lambda c: c.analytics.list_telemetry_saved_queries(),
    ),
    "analytics-api POST /api/v1/telemetry/saved-queries": RouteCase(
        "/api/v1/telemetry/saved-queries",
        lambda c: c.analytics.upsert_telemetry_saved_query(SAVED_QUERY),
    ),
    "analytics-api DELETE /api/v1/telemetry/saved-queries/{queryUuid}": RouteCase(
        f"/api/v1/telemetry/saved-queries/{U}",
        lambda c: c.analytics.delete_telemetry_saved_query(U),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/database-backup-sources": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/database-backup-sources",
        lambda c: c.app_hosting.database_backup_sources(APP_HOSTING_ENV),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/database-backup-sources/refresh": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/database-backup-sources/refresh",
        lambda c: c.app_hosting.refresh_database_backup_sources(APP_HOSTING_ENV),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/org-databases": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/org-databases",
        lambda c: c.app_hosting.list_org_databases(APP_HOSTING_ENV),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/org-databases": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/org-databases",
        lambda c: c.app_hosting.ensure_org_database(APP_HOSTING_ENV, U),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/org-databases/{{organisationUuid}}": RouteCase(
        f"/api/v1/app-hosting/companies/acme/environments/env-1/org-databases/{U}",
        lambda c: c.app_hosting.org_database(APP_HOSTING_ENV, U),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/org-databases/migrate": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/org-databases/migrate",
        lambda c: c.app_hosting.start_org_database_fleet_migration(APP_HOSTING_ENV),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/org-databases/migrations/{{migrationUuid}}": RouteCase(
        f"/api/v1/app-hosting/companies/acme/environments/env-1/org-databases/migrations/{U}",
        lambda c: c.app_hosting.org_database_fleet_migration(APP_HOSTING_ENV, U),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/org-databases/migrations/{{migrationUuid}}/retry": RouteCase(
        f"/api/v1/app-hosting/companies/acme/environments/env-1/org-databases/migrations/{U}/retry",
        lambda c: c.app_hosting.retry_org_database_fleet_migration(APP_HOSTING_ENV, U),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/org-databases/{{organisationUuid}}/restore": RouteCase(
        f"/api/v1/app-hosting/companies/acme/environments/env-1/org-databases/{U}/restore",
        lambda c: c.app_hosting.restore_org_database(APP_HOSTING_ENV, U, {"confirm": True}),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/org-databases/{{organisationUuid}}/retire": RouteCase(
        f"/api/v1/app-hosting/companies/acme/environments/env-1/org-databases/{U}/retire",
        lambda c: c.app_hosting.retire_org_database(APP_HOSTING_ENV, U, {"confirm": True}),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/private-access": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/private-access",
        lambda c: c.app_hosting.get_app_hosting_private_access(APP_HOSTING_ENV, "false"),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/private-access/reconcile": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/reconcile",
        lambda c: c.app_hosting.reconcile_app_hosting_private_access(APP_HOSTING_ENV),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/private-access/devices": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/devices",
        lambda c: c.app_hosting.list_app_hosting_private_access_devices(APP_HOSTING_ENV, external_owner_id="owner-1"),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/private-access/devices": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/devices",
        lambda c: c.app_hosting.enroll_app_hosting_private_access_device(
            APP_HOSTING_ENV,
            {"label": "MacBook Pro", "publicKey": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="},
        ),
    ),
    f"app-delivery DELETE {APP_HOSTING_ROUTE}/private-access/devices/{{deviceUuid}}": RouteCase(
        f"/api/v1/app-hosting/companies/acme/environments/env-1/private-access/devices/{U}",
        lambda c: c.app_hosting.revoke_app_hosting_private_access_device(APP_HOSTING_ENV, U),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/private-access/devices/revoke-owner": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/devices/revoke-owner",
        lambda c: c.app_hosting.revoke_app_hosting_private_access_owner_devices(
            APP_HOSTING_ENV,
            {"externalOwnerId": "owner-1"},
        ),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/private-access/targets": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/targets",
        lambda c: c.app_hosting.list_app_hosting_private_access_targets(APP_HOSTING_ENV),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/private-access/targets": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/targets",
        lambda c: c.app_hosting.create_app_hosting_private_access_target(
            APP_HOSTING_ENV,
            {
                "kind": "database",
                "accessMode": "read-only",
                "databaseUuid": U,
                "hostname": "internal.example.com",
                "port": 5432,
                "portName": "pg",
                "protocol": "tcp",
                "workloadUuid": U,
            },
        ),
    ),
    f"app-delivery DELETE {APP_HOSTING_ROUTE}/private-access/targets/{{targetUuid}}": RouteCase(
        f"/api/v1/app-hosting/companies/acme/environments/env-1/private-access/targets/{U}",
        lambda c: c.app_hosting.delete_app_hosting_private_access_target(APP_HOSTING_ENV, U),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/private-access/grants": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/grants",
        lambda c: c.app_hosting.list_app_hosting_private_access_grants(APP_HOSTING_ENV),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/private-access/grants": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/grants",
        lambda c: c.app_hosting.create_app_hosting_private_access_grant(
            APP_HOSTING_ENV,
            {"deviceUuid": U, "scope": "target", "targetUuid": U, "expiresAt": "2026-12-31T23:59:59Z"},
        ),
    ),
    f"app-delivery DELETE {APP_HOSTING_ROUTE}/private-access/grants/{{grantUuid}}": RouteCase(
        f"/api/v1/app-hosting/companies/acme/environments/env-1/private-access/grants/{U}",
        lambda c: c.app_hosting.delete_app_hosting_private_access_grant(APP_HOSTING_ENV, U),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/private-access/connectors": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/connectors",
        lambda c: c.app_hosting.list_app_hosting_private_access_connectors(APP_HOSTING_ENV),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/private-access/connectors": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/connectors",
        lambda c: c.app_hosting.create_app_hosting_private_access_connector(
            APP_HOSTING_ENV,
            {"label": "HQ Connector", "publicKey": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="},
        ),
    ),
    f"app-delivery DELETE {APP_HOSTING_ROUTE}/private-access/connectors/{{connectorUuid}}": RouteCase(
        f"/api/v1/app-hosting/companies/acme/environments/env-1/private-access/connectors/{U}",
        lambda c: c.app_hosting.delete_app_hosting_private_access_connector(APP_HOSTING_ENV, U),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/private-access/connector-targets": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/connector-targets",
        lambda c: c.app_hosting.list_app_hosting_private_access_connector_targets(APP_HOSTING_ENV),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/private-access/connector-targets": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/connector-targets",
        lambda c: c.app_hosting.create_app_hosting_private_access_connector_target(
            APP_HOSTING_ENV,
            {
                "connectorUuid": U,
                "label": "ERP DB",
                "protocol": "tcp",
                "remoteHost": "10.0.1.10",
                "remotePort": 5432,
                "workloadUuid": U,
            },
        ),
    ),
    f"app-delivery DELETE {APP_HOSTING_ROUTE}/private-access/connector-targets/{{connectorTargetUuid}}": RouteCase(
        f"/api/v1/app-hosting/companies/acme/environments/env-1/private-access/connector-targets/{U}",
        lambda c: c.app_hosting.delete_app_hosting_private_access_connector_target(APP_HOSTING_ENV, U),
    ),
    f"app-delivery PATCH {APP_HOSTING_ROUTE}/private-access/targets/{{targetUuid}}": RouteCase(
        f"/api/v1/app-hosting/companies/acme/environments/env-1/private-access/targets/{U}",
        lambda c: c.app_hosting.update_app_hosting_private_access_target_mode(
            APP_HOSTING_ENV,
            U,
            {"accessMode": "request_only", "dryRun": True},
        ),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/private-access/requests": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/requests",
        lambda c: c.app_hosting.list_app_hosting_private_access_requests(APP_HOSTING_ENV, status="pending"),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/private-access/requests": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/requests",
        lambda c: c.app_hosting.create_app_hosting_private_access_request(
            APP_HOSTING_ENV,
            {
                "deviceUuid": U,
                "requestedDurationMinutes": 60,
                "reason": "Investigate prod incident",
                "scope": "target",
                "targetUuid": U,
            },
        ),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/private-access/requests/{{requestUuid}}/approve": RouteCase(
        f"/api/v1/app-hosting/companies/acme/environments/env-1/private-access/requests/{U}/approve",
        lambda c: c.app_hosting.approve_app_hosting_private_access_request(
            APP_HOSTING_ENV,
            U,
            {"approvedDurationMinutes": 30, "decisionNote": "Approved for incident triage"},
        ),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/private-access/requests/{{requestUuid}}/deny": RouteCase(
        f"/api/v1/app-hosting/companies/acme/environments/env-1/private-access/requests/{U}/deny",
        lambda c: c.app_hosting.deny_app_hosting_private_access_request(
            APP_HOSTING_ENV,
            U,
            {"decisionNote": "Use staging instead"},
        ),
    ),
    f"app-delivery POST {APP_HOSTING_ROUTE}/private-access/requests/{{requestUuid}}/cancel": RouteCase(
        f"/api/v1/app-hosting/companies/acme/environments/env-1/private-access/requests/{U}/cancel",
        lambda c: c.app_hosting.cancel_app_hosting_private_access_request(
            APP_HOSTING_ENV,
            U,
            {"decisionNote": "No longer needed"},
        ),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/private-access/current-access": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/current-access",
        lambda c: c.app_hosting.get_app_hosting_private_access_current_access(APP_HOSTING_ENV),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/private-access/current-access/export": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/current-access/export",
        lambda c: c.app_hosting.export_app_hosting_private_access_current_access(APP_HOSTING_ENV, format="json"),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/private-access/history": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/history",
        lambda c: c.app_hosting.get_app_hosting_private_access_history(
            APP_HOSTING_ENV,
            since="2026-12-01T00:00:00Z",
            until="2026-12-31T23:59:59Z",
            limit=50,
        ),
    ),
    f"app-delivery GET {APP_HOSTING_ROUTE}/private-access/history/export": RouteCase(
        "/api/v1/app-hosting/companies/acme/environments/env-1/private-access/history/export",
        lambda c: c.app_hosting.export_app_hosting_private_access_history(
            APP_HOSTING_ENV,
            format="json",
            since="2026-12-01T00:00:00Z",
            until="2026-12-31T23:59:59Z",
        ),
    ),
    "ingest-api POST /api/v1/errors/mobile/intake": RouteCase(
        "/api/v1/errors/mobile/intake",
        lambda c: _mobile_error_capture().capture(MOBILE_REPORT),
    ),
    "admin-api DELETE /api/v1/admin/environments/{environmentId}/feature-flags/{flagKey}": RouteCase(
        f"/api/v1/admin/environments/{U}/feature-flags/dark_mode",
        lambda c: c.admin.auth_projects.delete_environment_feature_flag(U, "dark_mode"),
    ),
    (
        "admin-api DELETE /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/api-keys/{keyId}"
    ): RouteCase(
        f"/api/v1/admin/environments/{U}/organisations/{U}/api-keys/{U}",
        lambda c: c.admin.auth_projects.revoke_environment_org_api_key(U, U, U, actor_subject="u1"),
    ),
    (
        "admin-api DELETE /api/v1/admin/environments/{environmentId}"
        "/organisations/{organisationId}/invitations/{invitationId}"
    ): RouteCase(
        f"/api/v1/admin/environments/{U}/organisations/{U}/invitations/{U}",
        lambda c: c.admin.auth_projects.revoke_environment_org_invitation(U, U, U, actor_subject="u1"),
    ),
    (
        "admin-api DELETE /api/v1/admin/environments/{environmentId}"
        "/organisations/{organisationId}/members/{membershipId}"
    ): RouteCase(
        f"/api/v1/admin/environments/{U}/organisations/{U}/members/{U}",
        lambda c: c.admin.auth_projects.remove_environment_org_member(U, U, U, actor_subject="u1"),
    ),
    "admin-api DELETE /api/v1/admin/environments/{environmentId}/plans/{planKey}": RouteCase(
        f"/api/v1/admin/environments/{U}/plans/pro",
        lambda c: c.admin.auth_projects.delete_environment_plan(U, "pro"),
    ),
    "admin-api GET /api/v1/admin/environments/{environmentId}/feature-flags": RouteCase(
        f"/api/v1/admin/environments/{U}/feature-flags",
        lambda c: c.admin.auth_projects.list_environment_feature_flags(U),
    ),
    "admin-api GET /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/api-keys": RouteCase(
        f"/api/v1/admin/environments/{U}/organisations/{U}/api-keys",
        lambda c: c.admin.auth_projects.list_environment_org_api_keys(U, U),
    ),
    "admin-api GET /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/audit-events": RouteCase(
        f"/api/v1/admin/environments/{U}/organisations/{U}/audit-events",
        lambda c: c.admin.auth_projects.list_environment_org_audit_events(
            U, U, actor_subject="u1", action="item.create", resource_type="item", limit=20
        ),
    ),
    "admin-api GET /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/feature-flags": RouteCase(
        f"/api/v1/admin/environments/{U}/organisations/{U}/feature-flags",
        lambda c: c.admin.auth_projects.list_environment_org_feature_flags(U, U),
    ),
    "admin-api GET /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/members": RouteCase(
        f"/api/v1/admin/environments/{U}/organisations/{U}/members",
        lambda c: c.admin.auth_projects.list_environment_org_members(U, U),
    ),
    "admin-api GET /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/plan": RouteCase(
        f"/api/v1/admin/environments/{U}/organisations/{U}/plan",
        lambda c: c.admin.auth_projects.get_environment_org_plan(U, U),
    ),
    "admin-api GET /api/v1/admin/environments/{environmentId}/plans": RouteCase(
        f"/api/v1/admin/environments/{U}/plans",
        lambda c: c.admin.auth_projects.list_environment_plans(U),
    ),
    "admin-api GET /api/v1/admin/environments/{environmentId}/principals/{subject}/organisations": RouteCase(
        f"/api/v1/admin/environments/{U}/principals/u1/organisations",
        lambda c: c.admin.auth_projects.list_environment_principal_organisations(U, "u1"),
    ),
    "admin-api POST /api/v1/admin/environments/{environmentId}/api-keys/verify": RouteCase(
        f"/api/v1/admin/environments/{U}/api-keys/verify",
        lambda c: c.admin.auth_projects.verify_environment_api_key(U, {"key": "ck_live_0123456789abcdef"}),
    ),
    "admin-api POST /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/api-keys": RouteCase(
        f"/api/v1/admin/environments/{U}/organisations/{U}/api-keys",
        lambda c: c.admin.auth_projects.create_environment_org_api_key(U, U, {"name": "CI", "scopes": ["read"]}),
    ),
    (
        "admin-api POST /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/entitlements/check"
    ): RouteCase(
        f"/api/v1/admin/environments/{U}/organisations/{U}/entitlements/check",
        lambda c: c.admin.auth_projects.check_environment_org_entitlement(U, U, {"feature": "sso"}),
    ),
    "admin-api POST /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/invitations": RouteCase(
        f"/api/v1/admin/environments/{U}/organisations/{U}/invitations",
        lambda c: c.admin.auth_projects.create_environment_org_invitation(
            U, U, {"email": "a@example.com", "role": "member"}
        ),
    ),
    "admin-api PUT /api/v1/admin/environments/{environmentId}/feature-flags/{flagKey}": RouteCase(
        f"/api/v1/admin/environments/{U}/feature-flags/dark_mode",
        lambda c: c.admin.auth_projects.upsert_environment_feature_flag(U, "dark_mode", {"description": "Dark mode"}),
    ),
    (
        "admin-api PUT /api/v1/admin/environments/{environmentId}"
        "/organisations/{organisationId}/members/{membershipId}/roles"
    ): RouteCase(
        f"/api/v1/admin/environments/{U}/organisations/{U}/members/{U}/roles",
        lambda c: c.admin.auth_projects.update_environment_org_member_roles(U, U, U, {"role": "admin"}),
    ),
    "admin-api PUT /api/v1/admin/environments/{environmentId}/organisations/{organisationId}/plan": RouteCase(
        f"/api/v1/admin/environments/{U}/organisations/{U}/plan",
        lambda c: c.admin.auth_projects.upsert_environment_org_plan(U, U, {"planKey": "pro"}),
    ),
    "admin-api PUT /api/v1/admin/environments/{environmentId}/plans/{planKey}": RouteCase(
        f"/api/v1/admin/environments/{U}/plans/pro",
        lambda c: c.admin.auth_projects.upsert_environment_plan(U, "pro", {"name": "Pro"}),
    ),
    (
        "notification-api DELETE /v1/notifications/environments/{environmentId}"
        "/organisations/{organisationId}/webhooks/{webhookId}"
    ): RouteCase(
        f"/v1/notifications/environments/{U}/organisations/{U}/webhooks/{U}",
        lambda c: c.app_notifications.delete_customer_webhook(U, U, U),
    ),
    "notification-api GET /v1/notifications/environments/{environmentId}/inbox/{recipientSubject}": RouteCase(
        f"/v1/notifications/environments/{U}/inbox/u1",
        lambda c: c.app_notifications.list_recipient_inbox(U, "u1", organisation_id=U, unread_only=True, limit=25),
    ),
    "notification-api GET /v1/notifications/environments/{environmentId}/jobs": RouteCase(
        f"/v1/notifications/environments/{U}/jobs",
        lambda c: c.app_notifications.list_durable_jobs(
            U, status="queued", organisation_id=U, job_key="sync", limit=20
        ),
    ),
    "notification-api GET /v1/notifications/environments/{environmentId}/jobs/{jobId}": RouteCase(
        f"/v1/notifications/environments/{U}/jobs/{U}",
        lambda c: c.app_notifications.get_durable_job(U, U),
    ),
    (
        "notification-api GET /v1/notifications/environments/{environmentId}/organisations/{organisationId}/webhooks"
    ): RouteCase(
        f"/v1/notifications/environments/{U}/organisations/{U}/webhooks",
        lambda c: c.app_notifications.list_customer_webhooks(U, U),
    ),
    (
        "notification-api GET /v1/notifications/environments/{environmentId}"
        "/organisations/{organisationId}/webhooks/{webhookId}/deliveries"
    ): RouteCase(
        f"/v1/notifications/environments/{U}/organisations/{U}/webhooks/{U}/deliveries",
        lambda c: c.app_notifications.list_customer_webhook_deliveries(U, U, U, limit=20),
    ),
    "notification-api GET /v1/notifications/environments/{environmentId}/preferences/{recipientSubject}": RouteCase(
        f"/v1/notifications/environments/{U}/preferences/u1",
        lambda c: c.app_notifications.get_notification_preferences(U, "u1"),
    ),
    (
        "notification-api PATCH /v1/notifications/environments/{environmentId}"
        "/organisations/{organisationId}/webhooks/{webhookId}"
    ): RouteCase(
        f"/v1/notifications/environments/{U}/organisations/{U}/webhooks/{U}",
        lambda c: c.app_notifications.update_customer_webhook(U, U, U, {"url": "https://example.com/hook"}),
    ),
    "notification-api POST /v1/notifications/environments/{environmentId}/inbox/{recipientSubject}/read-all": RouteCase(
        f"/v1/notifications/environments/{U}/inbox/u1/read-all",
        lambda c: c.app_notifications.mark_all_inbox_notifications_read(
            U, "u1", {"organisationId": U}, organisation_id=U
        ),
    ),
    (
        "notification-api POST /v1/notifications"
        "/environments/{environmentId}/inbox/{recipientSubject}/{notificationId}/read"
    ): RouteCase(
        f"/v1/notifications/environments/{U}/inbox/u1/{U}/read",
        lambda c: c.app_notifications.mark_inbox_notification_read(U, "u1", U),
    ),
    "notification-api POST /v1/notifications/environments/{environmentId}/jobs": RouteCase(
        f"/v1/notifications/environments/{U}/jobs",
        lambda c: c.app_notifications.enqueue_durable_job(
            U, {"jobKey": "sync", "targetUrl": "https://example.com/jobs/sync"}
        ),
    ),
    "notification-api POST /v1/notifications/environments/{environmentId}/jobs/{jobId}/cancel": RouteCase(
        f"/v1/notifications/environments/{U}/jobs/{U}/cancel",
        lambda c: c.app_notifications.cancel_durable_job(U, U),
    ),
    "notification-api GET /v1/notifications/environments/{environmentId}/jobs/signing-secret": RouteCase(
        f"/v1/notifications/environments/{U}/jobs/signing-secret",
        lambda c: c.app_notifications.get_durable_job_signing_secret(U),
    ),
    "notification-api POST /v1/notifications/environments/{environmentId}/jobs/signing-secret/rotate": RouteCase(
        f"/v1/notifications/environments/{U}/jobs/signing-secret/rotate",
        lambda c: c.app_notifications.rotate_durable_job_signing_secret(U),
    ),
    "notification-api POST /v1/notifications/environments/{environmentId}/jobs/{jobId}/retry": RouteCase(
        f"/v1/notifications/environments/{U}/jobs/{U}/retry",
        lambda c: c.app_notifications.retry_durable_job(U, U),
    ),
    "notification-api POST /v1/notifications/environments/{environmentId}/notify": RouteCase(
        f"/v1/notifications/environments/{U}/notify",
        lambda c: c.app_notifications.notify_recipient(
            U,
            {
                "sourceKey": "src-1",
                "recipientSubject": "u1",
                "eventKey": "welcome",
                "title": "Hi",
                "body": "Welcome",
            },
        ),
    ),
    (
        "notification-api POST /v1/notifications/environments/{environmentId}/organisations/{organisationId}/webhooks"
    ): RouteCase(
        f"/v1/notifications/environments/{U}/organisations/{U}/webhooks",
        lambda c: c.app_notifications.create_customer_webhook(
            U, U, {"url": "https://example.com/hook", "events": ["order.created"]}
        ),
    ),
    (
        "notification-api POST /v1/notifications/environments/{environmentId}"
        "/organisations/{organisationId}/webhooks/deliveries/{deliveryId}/replay"
    ): RouteCase(
        f"/v1/notifications/environments/{U}/organisations/{U}/webhooks/deliveries/{U}/replay",
        lambda c: c.app_notifications.replay_customer_webhook_delivery(U, U, U),
    ),
    (
        "notification-api POST /v1/notifications/environments/{environmentId}"
        "/organisations/{organisationId}/webhooks/emit"
    ): RouteCase(
        f"/v1/notifications/environments/{U}/organisations/{U}/webhooks/emit",
        lambda c: c.app_notifications.emit_customer_webhook_event(
            U, U, {"eventType": "order.created", "payload": {"id": "1"}}
        ),
    ),
    "notification-api PUT /v1/notifications/environments/{environmentId}/preferences/{recipientSubject}": RouteCase(
        f"/v1/notifications/environments/{U}/preferences/u1",
        lambda c: c.app_notifications.update_notification_preferences(
            U, "u1", {"quietHoursEnabled": False, "timezone": "UTC"}
        ),
    ),
    (
        "processing-api DELETE /api/v1/processing/environments/{environmentId}"
        "/organisations/{organisationId}/search/documents/{docId}"
    ): RouteCase(
        f"/api/v1/processing/environments/{U}/organisations/{U}/search/documents/doc-1",
        lambda c: c.admin.auth_projects.delete_processing_search_document(U, U, "doc-1"),
    ),
    (
        "processing-api GET /api/v1/processing/environments/{environmentId}"
        "/organisations/{organisationId}/imports/{importId}"
    ): RouteCase(
        f"/api/v1/processing/environments/{U}/organisations/{U}/imports/{U}",
        lambda c: c.admin.auth_projects.get_processing_csv_import(U, U, U, limit=25, offset=1, only_errors=True),
    ),
    "processing-api GET /api/v1/processing/environments/{environmentId}/pdf/templates": RouteCase(
        f"/api/v1/processing/environments/{U}/pdf/templates",
        lambda c: c.admin.auth_projects.list_processing_pdf_templates(U, template_key="invoice"),
    ),
    (
        "processing-api PATCH /api/v1/processing/environments/{environmentId}"
        "/organisations/{organisationId}/imports/{importId}/rows"
    ): RouteCase(
        f"/api/v1/processing/environments/{U}/organisations/{U}/imports/{U}/rows",
        lambda c: c.admin.auth_projects.patch_processing_csv_import_rows(
            U, U, U, {"rows": [{"rowNumber": 1, "values": {"email": "a@example.com"}}]}
        ),
    ),
    (
        "processing-api POST /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/exports/csv"
    ): RouteCase(
        f"/api/v1/processing/environments/{U}/organisations/{U}/exports/csv",
        lambda c: c.admin.auth_projects.export_processing_csv(
            U, U, {"columns": ["name"], "rows": [{"name": "Ada"}], "neutralizeFormulas": True}
        ),
    ),
    (
        "processing-api POST /api/v1/processing/environments/{environmentId}/organisations/{organisationId}/imports"
    ): RouteCase(
        f"/api/v1/processing/environments/{U}/organisations/{U}/imports",
        lambda c: c.admin.auth_projects.create_processing_csv_import(
            U, U, {"filename": "contacts.csv", "csvContent": "email\na@example.com\n"}
        ),
    ),
    (
        "processing-api POST /api/v1/processing/environments/{environmentId}"
        "/organisations/{organisationId}/imports/{importId}/commit"
    ): RouteCase(
        f"/api/v1/processing/environments/{U}/organisations/{U}/imports/{U}/commit",
        lambda c: c.admin.auth_projects.commit_processing_csv_import(U, U, U, {}),
    ),
    (
        "processing-api POST /api/v1/processing/environments/{environmentId}"
        "/organisations/{organisationId}/imports/{importId}/undo"
    ): RouteCase(
        f"/api/v1/processing/environments/{U}/organisations/{U}/imports/{U}/undo",
        lambda c: c.admin.auth_projects.undo_processing_csv_import(U, U, U),
    ),
    (
        "processing-api POST /api/v1/processing/environments/{environmentId}"
        "/organisations/{organisationId}/search/query"
    ): RouteCase(
        f"/api/v1/processing/environments/{U}/organisations/{U}/search/query",
        lambda c: c.admin.auth_projects.query_processing_search(U, U, {"query": "invoice"}),
    ),
    "processing-api POST /api/v1/processing/environments/{environmentId}/pdf/render": RouteCase(
        f"/api/v1/processing/environments/{U}/pdf/render",
        lambda c: c.admin.auth_projects.render_processing_pdf(U, {"templateKey": "invoice"}),
    ),
    "processing-api POST /api/v1/processing/environments/{environmentId}/pdf/templates": RouteCase(
        f"/api/v1/processing/environments/{U}/pdf/templates",
        lambda c: c.admin.auth_projects.publish_processing_pdf_template(
            U, {"templateKey": "invoice", "name": "Invoice", "htmlTemplate": "<h1>Hi</h1>"}
        ),
    ),
    (
        "processing-api PUT /api/v1/processing/environments/{environmentId}"
        "/organisations/{organisationId}/imports/{importId}/mapping"
    ): RouteCase(
        f"/api/v1/processing/environments/{U}/organisations/{U}/imports/{U}/mapping",
        lambda c: c.admin.auth_projects.update_processing_csv_import_mapping(U, U, U, {"mapping": {"col": "email"}}),
    ),
    (
        "processing-api PUT /api/v1/processing/environments/{environmentId}"
        "/organisations/{organisationId}/search/documents"
    ): RouteCase(
        f"/api/v1/processing/environments/{U}/organisations/{U}/search/documents",
        lambda c: c.admin.auth_projects.index_processing_search_documents(
            U,
            U,
            {
                "documents": [
                    {
                        "docId": "doc-1",
                        "entityType": "invoice",
                        "title": "Inv",
                        "body": "Total",
                        "requiredPermissions": [],
                    }
                ]
            },
        ),
    ),
}

# A JSON null list in the minimal example must come back as []. Operation ID -> path to the list.
ROUTES |= {
    "workflow-api GET /api/v1/workflows/environments": RouteCase(
        "/api/v1/workflows/environments", lambda c: c.workflows.list_workflow_environments()
    ),
    "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/definitions": RouteCase(
        f"/api/v1/workflows/environments/{U}/definitions", lambda c: c.workflows.list_workflow_definitions(U)
    ),
    "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/definitions/{workflowKey}": RouteCase(
        f"/api/v1/workflows/environments/{U}/definitions/backup",
        lambda c: c.workflows.get_workflow_definition(U, "backup"),
    ),
    "workflow-api PUT /api/v1/workflows/environments/{environmentUuid}/definitions/{workflowKey}": RouteCase(
        f"/api/v1/workflows/environments/{U}/definitions/backup",
        lambda c: c.workflows.publish_workflow_definition(
            U, "backup", {"name": "Backup", "steps": [{"key": "copy", "kind": "call", "next": ["end"]}]}
        ),
    ),
    "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/export": RouteCase(
        f"/api/v1/workflows/environments/{U}/export", lambda c: c.workflows.export_workflow_data(U, reference="site-42")
    ),
    "workflow-api DELETE /api/v1/workflows/environments/{environmentUuid}/references/{reference}": RouteCase(
        f"/api/v1/workflows/environments/{U}/references/site-42",
        lambda c: c.workflows.erase_workflow_reference(U, "site-42"),
    ),
    "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/runs": RouteCase(
        f"/api/v1/workflows/environments/{U}/runs",
        lambda c: c.workflows.list_workflow_runs(
            U, cursor="run-9", limit=10, status="needs_attention", reference="site-42", workflow_key="backup"
        ),
    ),
    "workflow-api POST /api/v1/workflows/environments/{environmentUuid}/runs": RouteCase(
        f"/api/v1/workflows/environments/{U}/runs",
        lambda c: c.workflows.start_workflow_run(
            U,
            {"workflowKey": "backup", "input": {"site": 42}, "reference": "site-42", "uniqueKey": "backup-site-42"},
            OPT,
        ),
    ),
    "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/runs/{runUuid}": RouteCase(
        f"/api/v1/workflows/environments/{U}/runs/{U}", lambda c: c.workflows.get_workflow_run(U, U)
    ),
    "workflow-api POST /api/v1/workflows/environments/{environmentUuid}/runs/{runUuid}/cancel": RouteCase(
        f"/api/v1/workflows/environments/{U}/runs/{U}/cancel", lambda c: c.workflows.cancel_workflow_run(U, U)
    ),
    "workflow-api POST /api/v1/workflows/environments/{environmentUuid}/runs/{runUuid}/retry": RouteCase(
        f"/api/v1/workflows/environments/{U}/runs/{U}/retry", lambda c: c.workflows.retry_workflow_run(U, U)
    ),
    "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/runs/{runUuid}/steps": RouteCase(
        f"/api/v1/workflows/environments/{U}/runs/{U}/steps",
        lambda c: c.workflows.list_workflow_run_steps(U, U, cursor="4", limit=10),
    ),
    "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/settings": RouteCase(
        f"/api/v1/workflows/environments/{U}/settings", lambda c: c.workflows.get_workflow_settings(U)
    ),
    "workflow-api PUT /api/v1/workflows/environments/{environmentUuid}/settings": RouteCase(
        f"/api/v1/workflows/environments/{U}/settings",
        lambda c: c.workflows.put_workflow_settings(
            U,
            {"enabled": True, "callUrl": "https://hub.example.com/custd", "maxConcurrentCalls": 5, "retentionDays": 7},
        ),
    ),
    "workflow-api POST /api/v1/workflows/environments/{environmentUuid}/settings/test": RouteCase(
        f"/api/v1/workflows/environments/{U}/settings/test", lambda c: c.workflows.test_workflow_settings(U)
    ),
    "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/signing-secret": RouteCase(
        f"/api/v1/workflows/environments/{U}/signing-secret", lambda c: c.workflows.get_workflow_signing_secret(U)
    ),
    "workflow-api POST /api/v1/workflows/environments/{environmentUuid}/signing-secret/rotate": RouteCase(
        f"/api/v1/workflows/environments/{U}/signing-secret/rotate",
        lambda c: c.workflows.rotate_workflow_signing_secret(U, {"revokePrevious": True}),
    ),
    "workflow-api GET /api/v1/workflows/environments/{environmentUuid}/usage": RouteCase(
        f"/api/v1/workflows/environments/{U}/usage", lambda c: c.workflows.get_workflow_usage(U, days=7)
    ),
    "workflow-api GET /api/v1/workflows/runs": RouteCase(
        "/api/v1/workflows/runs",
        lambda c: c.workflows.list_company_workflow_runs(
            cursor="run-9", limit=10, status="running", reference="site-42", workflow_key="backup", environment_uuid=U
        ),
    ),
    "workflow-api GET /api/v1/reviews": RouteCase(
        "/api/v1/reviews",
        lambda c: c.reviews.list_company_reviews(
            cursor="review-9",
            limit=10,
            status="waiting",
            type_key="flagged-file",
            reference="site-42",
            fingerprint="9f2c",
            answer="safe",
            environment_uuid=U,
        ),
    ),
    "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/export": RouteCase(
        f"/api/v1/reviews/environments/{U}/export", lambda c: c.reviews.export_reviews(U, reference="site-42")
    ),
    "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/items": RouteCase(
        f"/api/v1/reviews/environments/{U}/items",
        lambda c: c.reviews.list_reviews(
            U,
            cursor="review-9",
            limit=10,
            status="decided",
            type_key="flagged-file",
            reference="site-42",
            fingerprint="9f2c",
            answer="safe",
        ),
    ),
    "workflow-api POST /api/v1/reviews/environments/{environmentUuid}/items": RouteCase(
        f"/api/v1/reviews/environments/{U}/items",
        lambda c: c.reviews.create_review(
            U,
            {
                "typeKey": "flagged-file",
                "reference": "site-42",
                "fingerprint": "9f2c",
                "title": "a.php",
                "evidence": [{"name": "Changed lines", "text": "+ eval($x);"}],
            },
        ),
    ),
    "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/items/{reviewUuid}": RouteCase(
        f"/api/v1/reviews/environments/{U}/items/{U}", lambda c: c.reviews.get_review(U, U)
    ),
    "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/items/{reviewUuid}/decisions": RouteCase(
        f"/api/v1/reviews/environments/{U}/items/{U}/decisions",
        lambda c: c.reviews.list_review_decisions(U, U, cursor="decision-9", limit=10),
    ),
    "workflow-api POST /api/v1/reviews/environments/{environmentUuid}/items/{reviewUuid}/decisions": RouteCase(
        f"/api/v1/reviews/environments/{U}/items/{U}/decisions",
        lambda c: c.reviews.decide_review(U, U, {"answer": "safe", "reason": "A theme file."}),
    ),
    "workflow-api DELETE /api/v1/reviews/environments/{environmentUuid}/references/{reference}": RouteCase(
        f"/api/v1/reviews/environments/{U}/references/site-42", lambda c: c.reviews.erase_review_reference(U, "site-42")
    ),
    "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/types": RouteCase(
        f"/api/v1/reviews/environments/{U}/types", lambda c: c.reviews.list_review_types(U)
    ),
    "workflow-api GET /api/v1/reviews/environments/{environmentUuid}/types/{typeKey}": RouteCase(
        f"/api/v1/reviews/environments/{U}/types/flagged-file", lambda c: c.reviews.get_review_type(U, "flagged-file")
    ),
    "workflow-api PUT /api/v1/reviews/environments/{environmentUuid}/types/{typeKey}": RouteCase(
        f"/api/v1/reviews/environments/{U}/types/flagged-file",
        lambda c: c.reviews.declare_review_type(
            U,
            "flagged-file",
            {"name": "Flagged file", "answers": [{"key": "safe", "name": "Safe"}], "coversMatching": True},
        ),
    ),
}

NULL_LISTS: dict[str, tuple[str, ...]] = {
    "admin-api GET /api/v1/admin/company-roles": ("roles",),
    "admin-api GET /api/v1/admin/impersonation-sessions": ("sessions",),
    "admin-api GET /api/v1/admin/scheduled-tasks/{taskName}": ("runs",),
    "admin-api GET /api/v1/admin/protected-domains": ("protectedDomains",),
    "admin-api GET /api/v1/admin/protected-domains/held": ("heldNames",),
    "admin-api GET /api/v1/admin/protected-domain-exceptions": ("exceptions",),
    "admin-api GET /api/v1/protected-domains/export": ("data", "names"),
    "admin-api GET /api/v1/domains": ("domains",),
    "admin-api GET /api/v1/domains/{domainUuid}/take-over": ("holdings",),
    "admin-api POST /api/v1/domains/{domainUuid}/take-over": ("holdings",),
    "admin-api GET /api/v1/admin/domain-holders": ("holders",),
    "admin-api POST /api/v1/admin/domain-releases": ("holdings",),
    "admin-api GET /api/v1/admin/superusers": ("superusers",),
    "admin-api GET /api/v1/admin/audit/events": ("events",),
    "admin-api GET /api/v1/admin/reporting-packs/audit-events": ("events",),
    "admin-api GET /api/v1/admin/usage/me": ("rows",),
    "analytics-api POST /api/v1/analytics/query-range": ("rows",),
    "analytics-api POST /api/v1/reporting/query": ("buckets",),
    "analytics-api POST /api/v1/reporting/insights/subject": ("data", "buckets"),
    "analytics-api GET /api/v1/reporting/exports": ("exports",),
    "admin-api GET /api/v1/tenant-storage-locations": ("locations",),
    "admin-api GET /api/v1/data-spaces/site-checks": ("domains",),
    "admin-api GET /api/v1/data-spaces/usage": ("dataSpaces",),
    "admin-api GET /api/v1/data-spaces/{slug}/producer-reservations": ("reservations",),
    "admin-api GET /api/v1/producer-provisioning/{clientId}": ("scopes",),
    "admin-api GET /api/v1/site-domains/{domainUuid}/finding-dismissals": ("dismissals",),
    "admin-api GET /api/v1/site-domains/{domainUuid}/heartbeats": ("monitors",),
    "admin-api GET /api/v1/site-domains/{domainUuid}/maintenance": ("windows",),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/releases": ("releases",),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/app-links": ("links",),
    "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/releases": (
        "manifest",
        "files",
    ),
    (
        "admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}"
        "/releases/{releaseId}/verify"
    ): ("manifest", "files"),
    "identity-api DELETE /api/v1/app/profile/photo": ("fields",),
    "identity-api GET /api/v1/app/profile": ("fields",),
    "identity-api PATCH /api/v1/app/profile": ("fields",),
    "identity-api POST /api/v1/app/profile": ("fields",),
    "identity-api POST /api/v1/app/profile/photo": ("fields",),
    "identity-api PUT /api/v1/app/profile/photo": ("fields",),
    "admin-api GET /api/v1/admin/apps": ("apps",),
    "admin-api GET /api/v1/admin/apps/{slug}/deploy-credentials": ("credentials",),
    "admin-api GET /api/v1/admin/apps/{slug}/server-credentials": ("credentials",),
    "admin-api GET /api/v1/admin/workflow-timings/definitions": ("items",),
    "admin-api GET /api/v1/admin/workflow-timings/definitions/{workflowKey}": ("currentRevision", "dimensions"),
    "admin-api GET /api/v1/admin/workflow-timings/definitions/{workflowKey}/duration-history": ("entries",),
    "admin-api GET /api/v1/admin/workflow-timings/runs": ("items",),
    "admin-api GET /api/v1/admin/workflow-timings/runs/{runUuid}": ("attempts",),
    "admin-api GET /api/v1/admin/workflow-timings/runs/{runUuid}/prediction": ("steps",),
    "admin-api POST /api/v1/admin/workflow-timings/corrections": ("results",),
    "admin-api POST /api/v1/admin/workflow-timings/observations": ("results",),
    "admin-api POST /api/v1/admin/workflow-timings/observations:batch": ("results",),
    "admin-api POST /api/v1/admin/workflow-timings/runs/{runUuid}/rebuild": ("projection", "attempts"),
    "admin-api PUT /api/v1/admin/workflow-timings/definitions/{workflowKey}": (
        "definition",
        "currentRevision",
        "steps",
    ),
    "admin-api GET /api/v1/admin/users": ("users",),
    "admin-api GET /api/v1/admin/user-roles": ("roles",),
    "admin-api POST /api/v1/admin/users/{userUuid}/reset-password": ("deliveryUuids",),
    "admin-api GET /api/v1/admin/oauth-client-admissions": ("admissions",),
    "admin-api POST /api/v1/admin/oauth-client-admissions/{admissionUuid}/review": ("metadata", "redirectUris"),
    "admin-api POST /api/v1/admin/oauth-client-admissions/{admissionUuid}/approve": ("admission", "approvedGrants"),
    "admin-api POST /api/v1/admin/oauth-client-admissions/{admissionUuid}/revoke": ("admission", "requestedGrants"),
    "admin-api PATCH /api/v1/admin/oauth-clients/{clientId}/scopes": ("scopes",),
    "admin-api GET /api/v1/admin/measurement/projects/{projectUuid}/decisions": ("decisions",),
    "admin-api GET /api/v1/admin/measurement/projects/{projectUuid}/estimates": ("estimates",),
    "admin-api GET /api/v1/admin/measurement/projects/{projectUuid}/imports/{importUuid}": ("results",),
    "admin-api GET /api/v1/admin/uncertainty-models": ("models",),
    "admin-api GET /api/v1/admin/uncertainty-models/{modelUuid}/versions": ("versions",),
    "admin-api GET /api/v1/admin/uncertainty-models/{modelUuid}/versions/{versionNumber}": ("quantities",),
    "admin-api POST /api/v1/admin/measurement/predictions/definitions/{definitionUuid}/duration-evaluations": (
        "artifact",
        "evaluation",
        "folds",
    ),
    "admin-api POST /api/v1/admin/uncertainty-models/{modelUuid}/versions": ("quantities",),
    "analytics-api GET /api/v1/measurement/overview": ("areas",),
    "analytics-api GET /api/v1/measurement/projects/{projectUuid}/forecast-story": ("observations",),
    "analytics-api GET /api/v1/measurement/uncertainty-models/{modelUuid}/runs": ("runs",),
    "analytics-api GET /api/v1/measurement/uncertainty-models/{modelUuid}/runs/{runUuid}": ("boundInputs",),
    "analytics-api POST /api/v1/measurement/uncertainty-models/{modelUuid}/runs": ("boundInputs",),
    "admin-api GET /api/v1/admin/reporting-packs/generation-validity": ("generations",),
    "admin-api GET /api/v1/admin/reporting-packs/generations/{generationId}": ("definition", "dimensions"),
    "admin-api GET /api/v1/admin/reporting-packs/generations/{generationId}/rollup-provenance": ("materializations",),
    "admin-api GET /api/v1/admin/reporting-packs/generations/{generationId}/status": ("acknowledgements",),
    "admin-api GET /api/v1/admin/time-plans/operations/definition-math": ("adjustments",),
    "admin-api GET /api/v1/admin/time-plans/plans/{planUuid}/versions/{versionUuid}": ("allocations",),
    "admin-api GET /api/v1/admin/time-plans/runs/{runUuid}/duration-observations": ("observations",),
    "admin-api GET /api/v1/admin/time-plans/runs/{runUuid}/predictions": ("snapshots",),
    "admin-api GET /api/v1/admin/time-plans/runs/{runUuid}/report": ("adjustments",),
    "admin-api POST /api/v1/admin/reporting-packs/drafts/{draftId}/restart": ("definition", "dimensions"),
    "admin-api POST /api/v1/admin/reporting-packs/generations/{generationId}/rollback": ("definition", "dimensions"),
    "analytics-api POST /api/v1/reporting/exports/completed-run": ("formats",),
    "analytics-api GET /api/v1/reporting/dashboards": ("dashboards",),
    "admin-api GET /api/v1/admin/privacy/consent": ("records",),
    "admin-api GET /api/v1/admin/privacy/identifiers/{companySlug}": ("mappings",),
    "admin-api GET /api/v1/admin/privacy/rules": ("rules",),
    "admin-api GET /api/v1/admin/schema/audit": ("schemas",),
    "admin-api POST /api/v1/admin/schema/validate": ("issues",),
    "admin-api POST /api/v1/admin/schema/{tenantSlug}/{eventType}/dry-run": ("issues",),
    "admin-api PUT /api/v1/admin/privacy/rules": ("rules",),
    "admin-api GET /api/v1/admin/accounting/evidence": ("evidence",),
    "admin-api GET /api/v1/admin/campaign-email-runs/{runId}": ("deliveries",),
    "admin-api GET /api/v1/admin/environment-policy": ("activeValues",),
    "admin-api GET /api/v1/admin/event-categories": ("eventCategories",),
    "admin-api GET /api/v1/admin/event-types": ("eventTypes",),
    "admin-api GET /api/v1/admin/ingest/claims/{tenantSlug}": ("claims",),
    "admin-api GET /api/v1/admin/jobs": ("outboxes",),
    "admin-api GET /api/v1/admin/machine-access": ("areas",),
    "admin-api GET /api/v1/admin/machine-access/clients/{clientId}": ("areas",),
    "admin-api GET /api/v1/admin/machine-access/clients/{clientId}/effective": ("scopes",),
    "admin-api GET /api/v1/admin/notification-webhooks": ("subscriptions",),
    "admin-api GET /api/v1/admin/rls/reconciliation-plans/{planUuid}/proof": ("diff",),
    "admin-api GET /api/v1/admin/rls/status": ("tables",),
    "admin-api GET /api/v1/admin/scheduled-tasks": ("tasks",),
    "admin-api GET /api/v1/admin/sdk-usage": ("items",),
    "admin-api GET /api/v1/admin/storage-usage": ("tenants",),
    "admin-api GET /api/v1/admin/storage/alerts/{tenantSlug}": ("rules",),
    "admin-api GET /api/v1/admin/storage/alerts/{tenantSlug}/events": ("events",),
    "admin-api GET /api/v1/admin/system/status": ("stages",),
    "admin-api GET /api/v1/admin/tenant-manifest/{tenantSlug}/readiness": ("resources",),
    "admin-api GET /api/v1/admin/usage": ("rows",),
    "admin-api GET /api/v1/admin/usage/export": ("rows",),
    "admin-api GET /api/v1/error-issues": ("issues",),
    "admin-api GET /api/v1/error-issues/{issueUuid}": ("issue", "environments"),
    "admin-api GET /api/v1/error-issues/exports": ("exports",),
    "admin-api GET /api/v1/error-sourcemaps": ("sourceMaps",),
    "admin-api GET /api/v1/sites/app-link-suggestions": ("suggestions",),
    "admin-api GET /api/v1/admin/environments/{environmentId}/alert-recipients": ("recipients",),
    "admin-api PUT /api/v1/admin/environments/{environmentId}/alert-recipients": ("recipients",),
    "admin-api PUT /api/v1/sites/{siteUuid}/app-environment": ("allowedEnvironments",),
    "admin-api PUT /api/v1/sites/{siteUuid}/error-message-capture": ("allowedEnvironments",),
    "admin-api GET /api/v1/sites/{siteUuid}/mobile-error-keys": ("keys",),
    "admin-api GET /api/v1/sites/{siteUuid}/trace-keys": ("keys",),
    "admin-api POST /api/v1/admin/environments/{environmentId}/server-error-site": ("site", "allowedEnvironments"),
    "admin-api PUT /api/v1/admin/environments/{environmentId}/server-error-site/enabled": ("allowedEnvironments",),
    "admin-api GET /api/v1/sites/{siteUuid}/config": ("allowedOrigins",),
    "admin-api PATCH /api/v1/admin/environment-policy": ("activeValues",),
    "admin-api PATCH /api/v1/admin/sites/{siteUuid}": ("allowedEnvironments",),
    "admin-api POST /api/v1/admin/campaign-email-runs": ("deliveries",),
    "admin-api POST /api/v1/admin/campaign-email-runs/{runId}/cancel": ("deliveries",),
    "admin-api POST /api/v1/admin/email-relay/{tenantSlug}/test-send": ("deliveryUuids",),
    "admin-api POST /api/v1/admin/rls/reconciliation-plans": ("target_tables",),
    "admin-api POST /api/v1/admin/rls/reconciliation-plans/{planUuid}/execute": ("diff",),
    "admin-api POST /api/v1/error-issues/{issueUuid}/state": ("environments",),
    "admin-api PUT /api/v1/admin/tenant-manifest/{tenantSlug}": ("resources",),
    "admin-api GET /api/v1/admin/privacy/erasures": ("requests",),
    "admin-api GET /api/v1/admin/subject-exports": ("requests",),
    "admin-api GET /api/v1/admin/retention/policies": ("policies",),
    "admin-api GET /api/v1/admin/offboarding/schedules": ("schedules",),
    "admin-api GET /api/v1/producer-provisioning": ("producers",),
    "admin-api GET /api/v1/admin/tenants": ("tenants",),
    "admin-api GET /api/v1/admin/oauth-clients": ("clients",),
    "admin-api GET /api/v1/admin/sites": ("sites",),
    "admin-api GET /api/v1/data-spaces": ("dataSpaces",),
    "admin-api GET /api/v1/admin/measurement/predictions/definitions/{definitionUuid}/runs": ("runs",),
    "admin-api GET /api/v1/admin/measurement/projects": ("projects",),
    "analytics-api GET /api/v1/reporting/outputs": ("outputs",),
    "notification-api POST /api/v1/campaign-email/address-checks/{companySlug}": ("results",),
    "notification-api GET /api/v1/campaign-email/inbound-domains/{companySlug}": ("domains",),
    "notification-api GET /api/v1/campaign-email/archives/{companySlug}": ("items",),
    "notification-api GET /api/v1/campaign-email/lead-scoring/rules/{companySlug}": ("rules",),
    "notification-api GET /api/v1/campaign-email/lead-scoring/scores/{companySlug}": ("scores",),
    "notification-api GET /api/v1/campaign-email/crm-connectors/{companySlug}": ("connectors",),
    "notification-api GET /api/v1/campaign-email/crm-connectors/{companySlug}/{connectorId}/deliveries": (
        "deliveries",
    ),
    "admin-api GET /api/v1/admin/environments/{environmentId}/server-credentials": ("credentials",),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/permissions": ("permissions",),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/roles": ("roles",),
    (
        "admin-api PUT /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}"
        "/memberships/{membershipId}/roles"
    ): ("roles",),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/client-releases": ("releases",),
    "admin-api GET /api/v1/admin/platform/app-server-credentials/scope-audit": ("problems",),
    "admin-api GET /api/v1/releases/retention-horizon": ("releases",),
    "admin-api GET /api/v1/account/help/tickets": ("items",),
    "admin-api GET /api/v1/account/help/tickets/{ticketUuid}": ("messages",),
    "admin-api GET /api/v1/site-domains/{domainUuid}/registration-history": ("periods",),
    "admin-api GET /api/v1/site-domains/{domainUuid}/moves": ("moves",),
    "admin-api GET /api/v1/site-domains/{domainUuid}/moves/{moveUuid}": ("steps",),
    "identity-api GET /api/v1/auth-domain-monitoring/inventory": ("pausedHosts",),
    "admin-api POST /api/v1/managed-audit/provision": ("allowedEnvironments",),
    "admin-api PUT /api/v1/site-ai-owner/settings": ("keys",),
    "admin-api PUT /api/v1/site-ai-owner/consent": ("keys",),
    "admin-api POST /api/v1/site-ai-owner/keys": ("keys",),
    "admin-api POST /api/v1/site-ai-owner/keys/{keyUuid}/check": ("keys",),
    "admin-api DELETE /api/v1/site-ai-owner/keys/{keyUuid}": ("keys",),
    "analytics-api GET /api/v1/telemetry/traces/{traceId}": ("data", "spans"),
    "analytics-api POST /api/v1/telemetry/logs/search": ("data",),
    "analytics-api GET /api/v1/telemetry/saved-queries": ("data",),
    f"app-delivery GET {APP_HOSTING_ROUTE}/database-backup-sources": ("sources",),
}


# Each optional query parameter a route case leaves out, sent by the same public method. Together
# with the route case and the acting company, every declared parameter must be sent. Rows that
# declare ``item`` also run as the owned item, which sends it.
AUDIT_FILTERS: Any = {
    "scope": "tenant",
    "affectedTenantSlug": "acme",
    "since": "2026-11-01T00:00:00Z",
    "until": "2026-11-02T00:00:00Z",
    "actorKind": "human",
    "actorReference": "a",
    "action": "a",
    "resourceType": "r",
    "resourceId": "r",
    "outcome": "success",
    "correlationId": "c",
    "environmentId": "e",
    "changesOnly": True,
}
USAGE_WINDOW: Any = {"meterSlug": "events", "start": "2026-11-01T00:00:00Z", "end": "2026-11-02T00:00:00Z", "limit": 1}
_RESERVATIONS = "/api/v1/data-spaces/{slug}/producer-reservations"
_SITE_DOMAINS = "/api/v1/site-domains"
QUERY_CASES: dict[str, Callable[[CustdClient], object]] = {
    "analytics-api GET /api/v1/reporting/exports": lambda c: c.reporting.list_exports(limit=10),
    "admin-api GET /api/v1/admin/measurement/predictions/definitions/{definitionUuid}/threshold-events": (
        lambda c: c.admin.predictions.list_threshold_events("acme", U, page_size=10)
    ),
    "admin-api GET /api/v1/admin/measurement/predictions/definitions/{definitionUuid}/runs": (
        lambda c: c.admin.predictions.list_runs("acme", U, page_size=10)
    ),
    "admin-api GET /api/v1/admin/measurement/predictions/definitions/{definitionUuid}/outcomes": (
        lambda c: c.admin.predictions.list_outcomes("acme", U, page_size=10)
    ),
    "admin-api DELETE /api/v1/data-spaces/{slug}": lambda c: c.provisioning.data_spaces.revoke("acme", "parent"),
    "admin-api POST /api/v1/data-spaces/{slug}/erasure": lambda c: c.provisioning.data_spaces.erase("acme", "parent"),
    "admin-api GET /api/v1/data-spaces/{slug}/retention": (
        lambda c: c.provisioning.data_spaces.get_retention("acme", "parent")
    ),
    "admin-api PUT /api/v1/data-spaces/{slug}/retention": (
        lambda c: c.provisioning.data_spaces.set_retention("acme", {"keepUntilDeleted": True}, "parent")
    ),
    "admin-api POST /api/v1/data-spaces/{slug}/privacy-erasures": (
        lambda c: c.provisioning.data_spaces.create_privacy_erasure(
            "acme", {"selector": {"type": "userUuid", "value": "u1"}, "reason": "request"}, "parent"
        )
    ),
    "admin-api GET /api/v1/data-spaces/{slug}/privacy-erasures/{requestUuid}": (
        lambda c: c.provisioning.data_spaces.get_privacy_erasure("acme", U, "parent")
    ),
    "admin-api GET /api/v1/data-spaces/{slug}/signing-status": (
        lambda c: c.provisioning.data_spaces.get_signing_status("acme", "parent")
    ),
    "admin-api POST /api/v1/data-spaces/{slug}/sites/{siteUuid}/adopt": (
        lambda c: c.provisioning.data_spaces.adopt_site("acme", U, "parent")
    ),
    "admin-api GET /api/v1/data-spaces/{slug}/erasure": (
        lambda c: c.provisioning.data_spaces.get_erasure("acme", "parent")
    ),
    "admin-api GET /api/v1/admin/audit/events/export": (
        lambda c: c.admin.audit.export_events(io.BytesIO(), AUDIT_FILTERS)
    ),
    "admin-api GET /api/v1/admin/audit/events/{eventId}": lambda c: c.admin.audit.get_event(U, {"scope": "tenant"}),
    "admin-api GET /api/v1/admin/audit/events": (
        lambda c: c.admin.audit.list_events({**AUDIT_FILTERS, "limit": 1, "cursor": "next"})
    ),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/principals": (
        lambda c: c.admin.auth_projects.list_principals(U, U, {"limit": 1, "cursor": "next"})
    ),
    "admin-api GET /api/v1/admin/auth-projects": lambda c: c.admin.auth_projects.list_projects("next"),
    "admin-api GET /api/v1/admin/data-scope-grants": (
        lambda c: c.admin.data_scopes.list_grants({"kind": "machine", "clientId": "web"})
    ),
    "admin-api GET /api/v1/admin/data-scopes/{scopeUuid}/resources": (
        lambda c: c.admin.data_scopes.list_resources(U, include_disabled=True)
    ),
    "admin-api GET /api/v1/admin/data-scopes": lambda c: c.admin.data_scopes.list_scopes(include_disabled=True),
    "admin-api GET /api/v1/admin/data-labels/catalogue": lambda c: c.admin.data_labels.catalogue(include_disabled=True),
    "admin-api GET /api/v1/admin/data-labels/{definitionUuid}": (
        lambda c: c.admin.data_labels.get(U, include_disabled=True)
    ),
    "admin-api GET /api/v1/admin/data-labels": lambda c: c.admin.data_labels.list(include_disabled=True),
    "admin-api GET /api/v1/admin/site-insights/ai-usage": lambda c: c.admin.site_domains.get_platform_ai_usage("day"),
    "admin-api GET /api/v1/admin/measurement/predictions/definitions": (
        lambda c: c.admin.predictions.list_definitions("acme", page_size=10, page_token="next")
    ),
    "admin-api GET /api/v1/admin/measurement/predictions/sources": (
        lambda c: c.admin.predictions.list_signal_sources("acme", page_size=10, page_token="next")
    ),
    "admin-api GET /api/v1/admin/retention/policies/{tenantSlug}/runs": (
        lambda c: c.admin.retention.list_runs("acme", limit=10, offset=10)
    ),
    "admin-api GET /api/v1/admin/time-plans/runs/{runUuid}/annotations": (
        lambda c: c.admin.time_plans.list_annotations("acme", U, limit=10)
    ),
    "admin-api GET /api/v1/admin/time-plans/runs/{runUuid}/history": (
        lambda c: c.admin.time_plans.history("acme", U, limit=10)
    ),
    "admin-api GET /api/v1/admin/time-plans": lambda c: c.admin.time_plans.list("acme", limit=10),
    "admin-api GET /api/v1/admin/usage/me": lambda c: c.admin.usage.get(USAGE_WINDOW),
    "admin-api GET /api/v1/admin/subject-exports": lambda c: c.admin.subject_exports.list(limit=10),
    "admin-api GET /api/v1/data-spaces": lambda c: c.provisioning.data_spaces.list("parent"),
    "admin-api GET /api/v1/data-spaces/site-checks": (
        lambda c: c.provisioning.data_spaces.list_site_checks("cur", 10, "parent")
    ),
    "admin-api GET /api/v1/data-spaces/usage": lambda c: c.provisioning.data_spaces.get_usage("parent"),
    "admin-api POST /api/v1/data-spaces": lambda c: c.provisioning.data_spaces.create({}, "parent"),
    f"admin-api GET {_RESERVATIONS}": lambda c: c.provisioning.reservations.list("acme", "parent"),
    f"admin-api POST {_RESERVATIONS}": (
        lambda c: c.provisioning.reservations.reserve("acme", {"producerSlug": "web", "ttlSeconds": 60}, "parent")
    ),
    f"admin-api POST {_RESERVATIONS}/{{producerSlug}}/claim": (
        lambda c: c.provisioning.reservations.claim("acme", "web", {"claimedByClientId": U}, "parent")
    ),
    f"admin-api DELETE {_RESERVATIONS}/{{producerSlug}}": (
        lambda c: c.provisioning.reservations.release("acme", "web", "parent")
    ),
    "admin-api GET /api/v1/producer-provisioning": lambda c: c.provisioning.producers.list("acme"),
    f"admin-api DELETE {_SITE_DOMAINS}/keyword-lists": lambda c: c.admin.site_domains.delete_keyword_list("core", U),
    f"admin-api GET {_SITE_DOMAINS}/alert-destination": lambda c: c.admin.site_domains.get_alert_destination(U),
    f"admin-api PUT {_SITE_DOMAINS}/alert-destination": (lambda c: c.admin.site_domains.set_alert_destination([U], U)),
    f"admin-api GET {_SITE_DOMAINS}/content-gap": lambda c: c.admin.site_domains.get_content_gap(U, "seed"),
    f"admin-api GET {_SITE_DOMAINS}/search-pool/queries": (
        lambda c: c.admin.site_domains.list_search_pool_queries("custd", 10)
    ),
    f"admin-api GET {_SITE_DOMAINS}/keyword-clusters": lambda c: c.admin.site_domains.get_keyword_clusters("core", U),
    f"admin-api GET {_SITE_DOMAINS}/keyword-lists": lambda c: c.admin.site_domains.list_keyword_lists(U),
    f"admin-api PUT {_SITE_DOMAINS}/keyword-lists": (
        lambda c: c.admin.site_domains.save_keyword_list({"name": "Core", "keywords": ["custd"]}, U)
    ),
    f"admin-api GET {_SITE_DOMAINS}/project-context": lambda c: c.admin.site_domains.get_project_context(U),
    f"admin-api PUT {_SITE_DOMAINS}/project-context": lambda c: c.admin.site_domains.set_project_context({}, U),
    f"admin-api GET {_SITE_DOMAINS}/referring-domains": (
        lambda c: c.admin.site_domains.get_referring_domains("example.com", U)
    ),
    f"admin-api GET {_SITE_DOMAINS}/regional-trends": lambda c: c.admin.site_domains.get_regional_trends(U),
    f"admin-api GET {_SITE_DOMAINS}/topic-trends": lambda c: c.admin.site_domains.get_topic_trends(U),
    f"admin-api GET {_SITE_DOMAINS}/web-domains": lambda c: c.admin.site_domains.get_web_domains(U),
    f"admin-api GET {_SITE_DOMAINS}/web-pages": (
        lambda c: c.admin.site_domains.list_web_pages("example.com", U, after="next", limit=10)
    ),
    f"admin-api GET {_SITE_DOMAINS}": lambda c: c.admin.site_domains.list(U),
    f"admin-api GET {_SITE_DOMAINS}/{{domainUuid}}/ai-visibility": (
        lambda c: c.admin.site_domains.get_ai_visibility(U, "2026-11-01", "2026-11-02")
    ),
    f"admin-api GET {_SITE_DOMAINS}/{{domainUuid}}/audit-pages": (
        lambda c: c.admin.site_domains.list_audit_pages(U, 1, 1)
    ),
    f"admin-api GET {_SITE_DOMAINS}/{{domainUuid}}/campaign-links": (
        lambda c: c.admin.site_domains.list_campaign_links(U, True)
    ),
    f"admin-api GET {_SITE_DOMAINS}/{{domainUuid}}/search-value": (
        lambda c: c.admin.site_domains.get_search_value(U, ["signup"], 7)
    ),
    f"admin-api GET {_SITE_DOMAINS}/{{domainUuid}}/search/rows": (
        lambda c: c.admin.site_domains.list_search_rows(
            U, "query", provider="google", days=7, offset=1, limit=1, include_all_queries=True
        )
    ),
    f"admin-api GET {_SITE_DOMAINS}/{{domainUuid}}/search": (
        lambda c: c.admin.site_domains.get_search_performance(U, 7, include_all_queries=True)
    ),
    f"admin-api GET {_SITE_DOMAINS}/{{domainUuid}}/export/search-metrics": (
        lambda c: c.admin.site_domains.export_search_metrics(U, 1, 1)
    ),
    f"admin-api GET {_SITE_DOMAINS}/{{domainUuid}}/findings/{{findingUuid}}/search-impact": (
        lambda c: c.admin.site_domains.get_finding_search_impact(U, U, 7)
    ),
    f"admin-api GET {_SITE_DOMAINS}/{{domainUuid}}/findings": lambda c: c.admin.site_domains.list_findings(U, "open"),
    f"admin-api GET {_SITE_DOMAINS}/{{domainUuid}}/lighthouse": (
        lambda c: c.admin.site_domains.get_lighthouse_history(U, 7, "https://example.com/")
    ),
    f"admin-api GET {_SITE_DOMAINS}/{{domainUuid}}/rankings": lambda c: c.admin.site_domains.get_rankings(U, 7),
    f"admin-api GET {_SITE_DOMAINS}/{{domainUuid}}/report": (
        lambda c: c.admin.site_domains.get_report(U, template="executive", days=7)
    ),
    f"admin-api GET {_SITE_DOMAINS}/{{domainUuid}}/traffic": (
        lambda c: c.admin.site_domains.get_traffic(U, "2026-11-01", "2026-11-02")
    ),
    f"admin-api GET {_SITE_DOMAINS}/{{domainUuid}}/uptime-history": (
        lambda c: c.admin.site_domains.get_uptime_history(U, 7)
    ),
    "admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/releases": (
        lambda c: c.admin.auth_projects.list_app_releases(U, U, 10)
    ),
    "admin-api GET /api/v1/admin/workflow-timings/definitions": (
        lambda c: c.admin.workflow_timings.list_definitions(limit=10)
    ),
    "admin-api GET /api/v1/admin/users": lambda c: c.admin.users.list(
        {
            "role": "tenant_admin",
            "globalState": "active",
            "membershipState": "active",
            "welcomeStatus": "sent",
            "includeEnded": True,
            "includeDeleted": True,
        }
    ),
    "admin-api GET /api/v1/admin/users/{userUuid}": lambda c: c.admin.users.get(U, include_ended=True),
    "admin-api POST /api/v1/admin/users/{userUuid}/disable": (
        lambda c: c.admin.users.disable(U, {"reason": "left"}, global_user=True)
    ),
    "admin-api POST /api/v1/admin/users/{userUuid}/enable": (
        lambda c: c.admin.users.enable(U, {"roles": ["tenant_admin"]}, global_user=True)
    ),
    "admin-api GET /api/v1/admin/uncertainty-models": lambda c: c.admin.uncertainty_models.list(source="manual"),
    "analytics-api GET /api/v1/measurement/predictions/definitions/{definitionUuid}/runs": (
        lambda c: c.measurement.predictions.list_runs("a1", since="2026-11-01T00:00:00Z")
    ),
    "admin-api GET /api/v1/admin/time-plans/runs/{runUuid}/predictions": (
        lambda c: c.admin.time_plans.list_run_predictions("acme", "a1", limit=10)
    ),
    "analytics-api GET /api/v1/telemetry/event-count": (
        lambda c: c.analytics.telemetry_event_count("2026-11-26", event_type="page_view")
    ),
    "analytics-api GET /api/v1/telemetry/dependencies": (
        lambda c: c.analytics.get_telemetry_dependencies(
            from_time="2026-11-01T00:00:00Z", to_time="2026-11-02T00:00:00Z"
        )
    ),
    "admin-api GET /api/v1/admin/accounting/evidence": (
        lambda c: c.admin.accounting_evidence.list(as_of="2026-11-01T00:00:00Z", limit=10)
    ),
    "admin-api GET /api/v1/admin/ingest/claims/{tenantSlug}": lambda c: c.admin.ingest_claims.list("a1", limit=10),
    "admin-api GET /api/v1/admin/usage": lambda c: c.admin.usage.list_usage(USAGE_WINDOW),
    "admin-api GET /api/v1/admin/usage/export": lambda c: c.admin.usage.export_usage(USAGE_WINDOW, "json"),
    "admin-api GET /api/v1/error-issues": lambda c: c.admin.error_issues.list(
        site_uuid=U,
        app_environment_id="env-1",
        state="open",
        code_path="src/cases.py",
        code_function="Case.close",
        trace_id="t-1",
        sort="last_seen",
        limit=10,
        cursor="next",
    ),
    "admin-api GET /api/v1/error-sourcemaps": lambda c: c.admin.list_error_source_maps(
        site_uuid=U, release_name="1.0.0"
    ),
    "notification-api GET /api/v1/campaign-email/tracking-metrics/{companySlug}": (
        lambda c: c.admin.campaign_email.get_tracking_metrics("acme", delivery_uuid=U, run_id=U, journey_id=U)
    ),
    "notification-api GET /api/v1/campaign-email/archives/{companySlug}": (
        lambda c: c.admin.campaign_email.list_message_archives("acme", recipient="a@example.test", delivery_uuid=U)
    ),
    "notification-api GET /api/v1/campaign-email/lead-scoring/scores/{companySlug}": (
        lambda c: c.admin.campaign_email.list_lead_scores("acme", email="a@example.test", limit=10)
    ),
    "notification-api GET /api/v1/campaign-email/crm-connectors/{companySlug}/{connectorId}/deliveries": (
        lambda c: c.admin.campaign_email.list_crm_sync_deliveries("acme", U, limit=10)
    ),
}


def load_operations() -> dict[str, dict[str, Any]]:
    snapshot = json.loads((API / "operations.json").read_text(encoding="utf-8"))
    return {operation["id"]: operation for operation in snapshot["operations"]}


def template_pattern(path: str) -> re.Pattern[str]:
    return re.compile("^" + re.sub(r"\\\{[^}]+\\\}", "[^/]+", re.escape(path)) + "$")


def recording(urlopen: "RecordingUrlopen") -> Any:
    """Route the default transport and the no-redirect transport through one recorder."""
    stack = contextlib.ExitStack()
    stack.enter_context(mock.patch("custd.client.urllib.request.urlopen", urlopen))
    stack.enter_context(mock.patch("custd.transport._NO_REDIRECT_OPENER.open", urlopen))
    return stack


def send(case: RouteCase, body: bytes = b"{}") -> list[tuple[str, str]]:
    urlopen = RecordingUrlopen(body)
    with recording(urlopen):
        client = CustdClient(base_url=BASE_URL, token="token")
        try:
            case.call(client)
        except DECODE_ERRORS:
            if body != b"{}":
                raise
    return urlopen.requests


def query_sent(call: Callable[[CustdClient], object], acting_company: str = "") -> set[str]:
    """The query parameter names ``call`` sends, optionally with an acting company."""
    urlopen = RecordingUrlopen()
    with recording(urlopen):
        try:
            call(CustdClient(base_url=BASE_URL, token="token", acting_company_slug=acting_company))
        except DECODE_ERRORS:
            pass
    return {name for _, url in urlopen.requests for name, _ in parse_qsl(urlsplit(url).query)}


def body_sent(call: Callable[[CustdClient], object]) -> set[str]:
    """The top-level JSON body field names ``call`` sends."""
    urlopen = RecordingUrlopen()
    with recording(urlopen):
        try:
            call(CustdClient(base_url=BASE_URL, token="token"))
        except DECODE_ERRORS:
            pass
    body = json.loads(urlopen.bodies[0] or b"{}")
    if not isinstance(body, dict):
        raise AssertionError(f"body is not a JSON object: {body!r}")
    return set(body)


def body_problems(operation: dict[str, Any], sent: set[str]) -> list[str]:
    """Every body field ``sent`` gets wrong for ``operation``."""
    fields = operation["body"]
    missing = {field["name"] for field in fields if field["required"]} - sent
    unknown = sent - {field["name"] for field in fields}
    problems = [(name, "is required but not sent") for name in sorted(missing)]
    problems += [(name, "is sent but not in the API description") for name in sorted(unknown)]
    return [f"{operation['id']}: body field {name!r} {problem}" for name, problem in problems]


def decode(case: RouteCase, body: object) -> Any:
    with recording(RecordingUrlopen(json.dumps(body).encode("utf-8"))):
        return case.call(CustdClient(base_url=BASE_URL, token="token"))


class SurfaceConformanceTest(unittest.TestCase):
    operations = load_operations()

    def test_coverage_file_lists_exactly_the_route_cases(self) -> None:
        coverage = json.loads((API / "coverage" / "python.json").read_text(encoding="utf-8"))
        self.assertEqual(sorted(coverage["operations"]), coverage["operations"])
        self.assertEqual(set(ROUTES), set(coverage["operations"]))

    def test_each_route_case_sends_its_operation_method_and_path(self) -> None:
        for operation_id, case in ROUTES.items():
            with self.subTest(operation_id):
                operation = self.operations[operation_id]
                self.assertEqual("required", operation["sdk"])
                expected_method = case.method if operation["method"] == "ANY" else operation["method"]
                self.assertIsNotNone(expected_method)
                self.assertRegex(case.path, template_pattern(operation["path"]))
                requests = send(case)
                self.assertEqual(1, len(requests), requests)
                method, url = requests[0]
                self.assertEqual(expected_method, method)
                self.assertEqual(case.path, urlsplit(url).path)

    def test_each_route_case_sends_its_required_query_parameters(self) -> None:
        for operation_id, case in ROUTES.items():
            required = {q["name"] for q in self.operations[operation_id].get("query") or [] if q["required"]}
            with self.subTest(operation_id):
                self.assertLessEqual(required, query_sent(case.call))

    def test_each_route_case_sends_the_described_body_fields(self) -> None:
        for operation_id, case in ROUTES.items():
            operation = self.operations[operation_id]
            if not operation.get("body"):
                continue
            with self.subTest(operation_id):
                problems = body_problems(operation, body_sent(case.call))
                self.assertEqual([], problems, "\n" + "\n".join(problems))

    def test_every_declared_query_parameter_can_be_sent(self) -> None:
        self.assertLessEqual(set(QUERY_CASES), set(ROUTES))
        for operation_id, case in ROUTES.items():
            declared = {q["name"] for q in self.operations[operation_id].get("query") or []}
            sent = query_sent(case.call, "acme")
            with self.subTest(operation_id):
                if operation_id in QUERY_CASES:
                    extra = query_sent(QUERY_CASES[operation_id], "acme")
                    self.assertTrue(extra - sent, "the query case sends nothing the route case does not")
                    sent |= extra
                self.assertEqual(set(), declared - sent, "declared but never sent")

    def test_null_lists_decode_as_empty(self) -> None:
        for operation_id, field_path in NULL_LISTS.items():
            with self.subTest(operation_id):
                example = json.loads((API / self.operations[operation_id]["example"]).read_text(encoding="utf-8"))
                value: Any = decode(ROUTES[operation_id], example["minimal"])
                for key in field_path:
                    value = value[key]
                self.assertEqual([], value)


if __name__ == "__main__":
    unittest.main()
