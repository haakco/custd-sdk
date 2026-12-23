"""Hosting DTOs for one auth-project environment: its issuer domain, app releases,
realm brand logo and app-item links.

The calls are methods on :class:`custd.admin_auth_projects.AuthProjectAdminClient`.
Closed string sets are Literal aliases; a value a newer server adds still decodes.
"""

from __future__ import annotations

from typing import Literal, NotRequired, TypedDict

from .app_types import AppItemKind, AppLinkRole

AppReleaseCacheMode = Literal["immutable", "revalidate", "short", "no-store"]
AppReleaseFramingMode = Literal["deny", "same-origin", "any"]
AppReleaseState = Literal["pending", "verified"]
AppSignInMode = Literal["off", "invite_only", "open"]
AppStatus = Literal["needs_attention", "removal_unfinished", "live", "not_deployed", "paused", "offboarded"]
AuthDomainBindingLifecycle = Literal["unclaimed", "admitted", "paused", "retiring", "retired"]
# "dns-removed": the sign-in domain's CNAME was removed, so sign-in on it is paused until the CNAME returns.
AuthDomainBindingStatus = Literal["pending", "active", "proof-withdrawn", "disabled", "releasing", "dns-removed"]
AuthDomainImageConvergence = Literal["converged", "drifted", "not-running", "unverified", "rolling-out"]
AuthDomainImageSource = Literal["release-default", "override", "undeclared"]


class AuthDomainImageSet(TypedDict, total=False):
    gateway: str
    hydra: str


class AuthDomainImageOverrideStatus(TypedDict):
    component: str
    imageDigest: str
    incidentReference: str
    receiptId: str
    actorKind: str
    state: str
    setAt: str
    expiresAt: str
    actorSubject: NotRequired[str]
    endedAt: NotRequired[str]
    endedBy: NotRequired[str]


class AuthDomainImages(TypedDict):
    convergence: AuthDomainImageConvergence
    source: AuthDomainImageSource
    expected: AuthDomainImageSet
    running: AuthDomainImageSet
    override: NotRequired[AuthDomainImageOverrideStatus]


class AuthDomainBinding(TypedDict):
    """The environment's issuer host claim and how far its realm has converged."""

    environmentId: str
    host: str
    issuer: str
    lifecycle: AuthDomainBindingLifecycle
    status: AuthDomainBindingStatus
    intentRevision: int
    createdAt: str
    images: AuthDomainImages
    certificateExpiresAt: NotRequired[str]
    dnsTarget: NotRequired[str]
    observedAt: NotRequired[str]
    slotRef: NotRequired[str]


class AuthDomainBindRequest(TypedDict):
    """Reserve ``host``; a proven company domain of the same company must cover it."""

    host: str


class AuthDomainMintRequest(TypedDict):
    """Reserve a platform-generated issuer host (<label>.auth.custd.com)."""

    label: str


class AuthDomainImageOverrideRequest(TypedDict):
    """One bounded image exception: expiresAt at most 24 hours ahead of the server clock."""

    component: str
    imageDigest: str
    incidentReference: str
    expiresAt: str


class AppReleaseFile(TypedDict):
    path: str
    contentType: str
    sha256: str
    size: int


class AppReleaseCacheRule(TypedDict):
    match: str
    mode: AppReleaseCacheMode


class AppReleaseResponseHeader(TypedDict):
    name: str
    value: str


class AppReleaseHeaderRule(TypedDict):
    route: str
    framing: NotRequired[AppReleaseFramingMode]
    headers: NotRequired[list[AppReleaseResponseHeader]]


class AppReleaseShareableRoute(TypedDict):
    route: str
    kind: str
    title: str
    cardTemplate: str
    description: NotRequired[str]


class AppReleaseSiteCard(TypedDict):
    title: str
    cardTemplate: str
    description: NotRequired[str]


class AppReleaseSPAFallback(TypedDict):
    prefix: str
    file: str


class AppReleaseRouting(TypedDict, total=False):
    cache: list[AppReleaseCacheRule]
    headers: list[AppReleaseHeaderRule]
    indexFile: str
    notFoundPage: str
    shareableRoutes: list[AppReleaseShareableRoute]
    siteCard: AppReleaseSiteCard
    spaFallbacks: list[AppReleaseSPAFallback]


class AppReleaseCreateRequest(TypedDict):
    """A release manifest: every file's size and sha256, and how the host routes them."""

    files: list[AppReleaseFile]
    routing: AppReleaseRouting
    label: NotRequired[str]


class AppReleaseManifest(TypedDict):
    releaseId: str
    version: int
    createdAt: str
    files: list[AppReleaseFile]
    routing: AppReleaseRouting


class AppReleaseSummary(TypedDict):
    releaseId: str
    state: AppReleaseState
    active: bool
    createdAt: str
    fileCount: int
    totalBytes: int
    label: NotRequired[str]
    verifiedAt: NotRequired[str]


class AppRelease(AppReleaseSummary):
    manifest: AppReleaseManifest


class AppReleaseList(TypedDict):
    releases: list[AppReleaseSummary]


class AppReleaseUploadedFile(TypedDict):
    path: str
    sha256: str
    size: int


class AppReleasePromotion(TypedDict):
    releaseId: str
    host: str
    promotedAt: str
    previousReleaseId: NotRequired[str]


class AuthProjectBrandLogo(TypedDict):
    """The stored realm logo or favicon; the image bytes are served by the realm, never returned here."""

    contentType: str
    byteSize: int
    width: int
    height: int
    updatedAt: str


class AuthProjectAppLink(TypedDict):
    """One app item linked to the environment."""

    linkUuid: str
    itemUuid: str
    kind: AppItemKind
    role: AppLinkRole
    createdAt: str
    itemExpiresAt: str


class AuthProjectAppLinkList(TypedDict):
    links: list[AuthProjectAppLink]


# Who may sign in to a hosted app.
APP_SIGN_IN_MODE_OFF: AppSignInMode = "off"
APP_SIGN_IN_MODE_INVITE_ONLY: AppSignInMode = "invite_only"
APP_SIGN_IN_MODE_OPEN: AppSignInMode = "open"


class AppCreateRequest(TypedDict):
    """Body of POST /api/v1/admin/apps: a name, and whether the app signs people in."""

    name: str
    signIn: NotRequired[bool]


class AppReason(TypedDict):
    code: str
    message: str


class AppSummary(TypedDict):
    """One hosted app and its rollout status."""

    appId: str
    slug: str
    name: str
    environmentId: str
    host: str
    url: str
    status: AppStatus
    signIn: bool
    siteUuid: NotRequired[str]
    reason: NotRequired[AppReason]
    activeReleaseId: NotRequired[str]
    servingSince: NotRequired[str]


class AppCreation(TypedDict):
    """The receipt for one create; ``replayed`` is true when the Idempotency-Key had already created it."""

    app: AppSummary
    replayed: bool
    trafficReporting: str


class AppListResponse(TypedDict):
    """One page of the caller's apps, worst status first. Pass ``nextAfter`` as the next ``after``."""

    apps: list[AppSummary]
    nextAfter: NotRequired[str]


class AppOverview(TypedDict):
    app: AppSummary
    latestRelease: NotRequired[AppReleaseSummary]
    releaseCount: int
    ownerLinks: int
    shareLinks: int


class AppDeployCredential(TypedDict):
    """A CI credential for this app's release routes. The secret is in this response only."""

    clientId: str
    clientSecret: str
    app: str
    scope: str


class AppDeployCredentialSummary(TypedDict):
    clientId: str
    createdAt: str


class AppDeployCredentialList(TypedDict):
    credentials: list[AppDeployCredentialSummary]


class AppSignInRequest(TypedDict):
    """A sign-in change against the environment revision Auth Project Status reports."""

    mode: AppSignInMode
    expectedRevision: int


class AppNativeSignInRequest(TypedDict):
    """Declare or remove an app's native sign-in client, at the read revision."""

    enabled: bool
    expectedRevision: int
    customScheme: NotRequired[str]


ClientReleaseState = Literal["pending", "verified", "withdrawn"]


class ClientReleaseFile(TypedDict):
    """One downloadable artifact of a client release."""

    os: str
    arch: str
    name: str
    sha256: str
    size: int


class ClientReleaseManifest(TypedDict):
    """The whole stored contract of one client release."""

    schema: int
    releaseId: str
    releaseVersion: str
    createdAt: str
    files: list[ClientReleaseFile]
    minimumVersion: NotRequired[str]


class ClientReleaseSummary(TypedDict):
    """One client release in a list, without its file manifest."""

    releaseId: str
    version: str
    state: ClientReleaseState
    fileCount: int
    totalBytes: int
    createdAt: str
    minimumVersion: NotRequired[str]
    verifiedAt: NotRequired[str]
    withdrawnAt: NotRequired[str]


class ClientRelease(ClientReleaseSummary):
    """One stored client release with its manifest."""

    manifest: ClientReleaseManifest


class ClientReleaseList(TypedDict):
    """An environment's most recent client releases, newest first."""

    releases: list[ClientReleaseSummary]


class CreateClientReleaseRequest(TypedDict):
    """A new client release: its version and files. The server assigns id and time."""

    version: str
    files: list[ClientReleaseFile]
    minimumVersion: NotRequired[str]


class ClientReleaseUploadedFile(TypedDict):
    """The receipt for one stored client-release file."""

    os: str
    arch: str
    name: str
    sha256: str
    size: int


PurchaseHandoffCredential = AppDeployCredential
PurchaseHandoffCredentialList = AppDeployCredentialList


# An app's own running server sends Custd its audit events and usage with an app
# server credential. The app keeps its records; Custd keeps only names, ids,
# outcomes and quantities, which the tenant reads through the audit events read
# and the usage report.

AppAuditOutcome = Literal["success", "failure", "denied"]
APP_AUDIT_OUTCOME_SUCCESS: AppAuditOutcome = "success"
APP_AUDIT_OUTCOME_FAILURE: AppAuditOutcome = "failure"
APP_AUDIT_OUTCOME_DENIED: AppAuditOutcome = "denied"

# Problem codes the app write routes answer with (409).
APP_USAGE_METER_LIMIT_CODE = "app_usage_meter_limit"
"""A usage batch that would register a meter past the app's 32; nothing in the batch is stored."""
APP_SERVER_CREDENTIAL_LIMIT_CODE = "app_server_credential_limit"
"""A server credential past the app's limit."""
APP_AUDIT_REPLAY_CHANGED_CODE = "app_audit_replay_changed"
"""A replayed audit event id with other content; the batch is rolled back."""


class CreateEnvironmentServerCredentialRequest(TypedDict, total=False):
    """The Custd services the credential may use; the server refuses a request that names none."""

    services: list[str]
    allowSupportErase: bool


class UpdateEnvironmentServerCredentialRequest(TypedDict):
    services: list[str]
    allowSupportErase: NotRequired[bool]


class EnvironmentServerCredential(TypedDict):
    clientId: str
    clientSecret: str
    scope: str
    app: NotRequired[str]
    environmentId: NotRequired[str]
    scopes: NotRequired[list[str]]
    services: NotRequired[list[str]]


class EnvironmentServerCredentialSummary(TypedDict):
    clientId: str
    createdAt: str
    app: NotRequired[str]
    environmentId: NotRequired[str]
    scopes: NotRequired[list[str]]
    services: NotRequired[list[str]]


class EnvironmentServerCredentialList(TypedDict):
    credentials: list[EnvironmentServerCredentialSummary]


# The credential the app's own server uses to record its audit events and usage.
AppServerCredential = EnvironmentServerCredential
AppServerCredentialList = EnvironmentServerCredentialList


class AppServerCredentialScopeAuditItem(TypedDict):
    """One live server credential whose scope list is empty or unreadable; ``issue`` says which."""

    companySlug: str
    clientId: str
    projectId: str
    environmentId: str
    appSlug: str
    scopes: list[str]
    issue: str


class AppServerCredentialScopeAudit(TypedDict):
    totalChecked: int
    problemCount: int
    problems: list[AppServerCredentialScopeAuditItem]


class HostedAppRemoval(TypedDict):
    """What removing an app's hosting removed and what it kept."""

    environmentId: str
    siteRemoved: bool
    releasesPurged: int
    filesKept: bool
    environmentKept: bool
    credentialsKept: bool


class AppAuditEvent(TypedDict):
    """One finished action the app records.

    ``eventId`` is the app's own UUID for it; sending it again is a duplicate. ``action`` and
    ``resourceType`` are lowercase dot-separated names, stored as app.<name>. ``resourceId`` is an
    id, never content or personal data. ``occurredAt`` is RFC 3339.
    """

    eventId: str
    action: str
    resourceType: str
    resourceId: NotRequired[str]
    outcome: AppAuditOutcome
    occurredAt: str


class AppAuditEventBatch(TypedDict):
    """1 to 100 audit events."""

    events: list[AppAuditEvent]


class AppUsageFact(TypedDict):
    """One usage quantity the app measured.

    ``sequence`` is the app's own increasing id for it, such as its outbox row id; sending it again
    with the same values is a duplicate. The meter is shown as app.<slug>.<meter> and keeps the unit
    of its first fact. ``occurredAt`` is RFC 3339.
    """

    sequence: int
    meter: str
    unit: str
    quantity: int
    occurredAt: str


class AppUsageBatch(TypedDict):
    """1 to 200 usage facts."""

    facts: list[AppUsageFact]


class AppWriteResult(TypedDict):
    """What one write recorded and what Custd already had."""

    recorded: int
    duplicates: int


AppPrincipalAuthorityReason = Literal[
    "authorized", "not_member", "suspended", "app_access_revoked", "unknown_principal"
]


class AppPrincipalAuthorityRequest(TypedDict):
    """A principal the app stored, such as a connector grant's owner. It carries no token of theirs."""

    organisationId: str
    principalId: str


class AppPrincipalAuthorityDecision(TypedDict):
    """Custd's current answer. A refusal has ``authorized`` false and one reason."""

    authorized: bool
    reason: AppPrincipalAuthorityReason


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
