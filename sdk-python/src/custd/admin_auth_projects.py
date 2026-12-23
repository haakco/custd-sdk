"""Project-auth control plane for Custd projects, environments and principals.

Every call goes to /api/v1/admin/auth-projects. A machine credential may make
these calls only when it names the platform user it acts for: pass
``owning_user_uuid`` in the call's :class:`AdminRequestOptions` and it is sent as
X-Custd-Owning-User-UUID. Custd validates the named user as a live member of the
machine caller's own company. A human administrator's own token subject is the
actor and leaves the option unset.
"""

from __future__ import annotations

import csv
import io
import urllib.parse
import uuid
from typing import Any, Literal, NotRequired, TypedDict, cast

from ._wire import decode as _wire_decode
from ._wire import query_string as _wire_query_string
from ._wire import request as _wire_request
from .admin_auth_project_hosting import (
    AppAuditEventBatch,
    AppCreateRequest,
    AppCreation,
    AppDeployCredential,
    AppDeployCredentialList,
    AppListResponse,
    AppNativeSignInRequest,
    AppOverview,
    AppPrincipalAuthorityDecision,
    AppPrincipalAuthorityRequest,
    AppRealtimeGrant,
    AppRealtimeGrantRequest,
    AppRealtimePublishBatch,
    AppRealtimePublishResult,
    AppRealtimeStatus,
    AppRelease,
    AppReleaseCreateRequest,
    AppReleaseList,
    AppReleasePromotion,
    AppReleaseUploadedFile,
    AppServerCredential,
    AppServerCredentialList,
    AppServerCredentialScopeAudit,
    AppSignInRequest,
    AppSummary,
    AppUsageBatch,
    AppWriteResult,
    AuthDomainBinding,
    AuthDomainBindRequest,
    AuthDomainImageOverrideRequest,
    AuthDomainMintRequest,
    AuthProjectAppLinkList,
    AuthProjectBrandLogo,
    ClientRelease,
    ClientReleaseList,
    ClientReleaseUploadedFile,
    CreateClientReleaseRequest,
    CreateEnvironmentServerCredentialRequest,
    EnvironmentServerCredential,
    EnvironmentServerCredentialList,
    EnvironmentServerCredentialSummary,
    HostedAppRemoval,
    PurchaseHandoffCredential,
    PurchaseHandoffCredentialList,
    UpdateEnvironmentServerCredentialRequest,
)
from .admin_auth_project_roles import (
    AuthProjectMembershipRoles,
    AuthProjectMembershipRolesRequest,
    AuthProjectPermission,
    AuthProjectPermissionList,
    AuthProjectPermissionUpsertRequest,
    AuthProjectRole,
    AuthProjectRoleCreateRequest,
    AuthProjectRoleList,
    AuthProjectRoleUpdateRequest,
)
from .app_processing import (
    AppProcessingConfig,
    AppProcessingCreateJobRequest,
    AppProcessingJob,
    AppProcessingJobList,
    AppProcessingMergeCandidatesRequest,
    AppProcessingStatus,
    AppProcessingUsage,
    UpdateAppProcessingConfigRequest,
)
from .app_profile import ApplicationProfileAddress
from .client import AdminClient, AdminRequestOptions

ApplicationMembershipRole = Literal["administrator", "member", "viewer"]
AuthProjectApplicationSessionPolicy = Literal["offer_remember_me", "short_only"]
AuthProjectClientSyncAction = Literal["created", "updated", "unchanged", "removed", "refused"]
AuthProjectDirectoryState = Literal["draft", "provisioning", "ready", "paused", "failed", "released"]
AuthProjectBrandMode = Literal["shared", "white_label"]
AuthProjectBrandPalette = Literal["default", "light", "dark"]
AuthProjectDisplayNameSource = Literal["", "application", "hosting"]
AuthProjectProfileEditor = Literal["user", "provider", "administrator"]
AuthProjectRegistrationPolicy = Literal["invite_only", "open"]
AuthProjectSocialProviderMode = Literal["shared", "own"]
AuthProjectSocialProviderName = Literal["google", "github"]
AuthProjectSocialProviderState = Literal["active", "applying", "unavailable", "waiting_for_directory"]


# AuthProjectIdentityMode names how an environment's identity boundary is shared.
# Custd owns the meaning of both legal values and the SDK surfaces them unchanged.
AuthProjectIdentityMode = Literal["isolated", "shared"]
AUTH_PROJECT_IDENTITY_MODES = ("isolated", "shared")

# AuthProjectAudienceEntitlementMode declares how an environment decides which principals an
# audience admits. "organisation_membership" is the pre-existing behaviour; "explicit_grants"
# admits an audience only when the principal holds a grant for that exact audience. Required on
# creation and immutable afterwards.
AuthProjectAudienceEntitlementMode = Literal["organisation_membership", "explicit_grants"]
AUTH_PROJECT_AUDIENCE_ENTITLEMENT_MODES = ("organisation_membership", "explicit_grants")


class AuthProjectCreateRequest(TypedDict):
    """Body of POST /api/v1/admin/auth-projects."""

    slug: str
    name: str
    environmentSlug: str
    identityMode: AuthProjectIdentityMode
    audienceEntitlementMode: AuthProjectAudienceEntitlementMode


class AuthProjectEnvironmentCreateRequest(TypedDict):
    """Body of POST /api/v1/admin/auth-projects/{projectId}/environments."""

    slug: str
    name: str
    identityMode: AuthProjectIdentityMode
    audienceEntitlementMode: AuthProjectAudienceEntitlementMode


class AuthProjectSummary(TypedDict):
    """One project and the environment the call is scoped to.

    ``companyUuid`` is the persisted company of this project; ``None`` means explicitly
    unbound and must never be inferred from a slug, an email or the caller's company.
    """

    projectId: str
    slug: str
    name: str
    environmentId: str
    environmentSlug: str
    identityMode: AuthProjectIdentityMode
    audienceEntitlementMode: AuthProjectAudienceEntitlementMode
    companyUuid: str | None


class AuthProjectCompanyBinding(TypedDict):
    """Result of binding an explicitly unbound project to the owner's company."""

    projectId: str
    companyUuid: str


class AuthProjectCreation(TypedDict):
    """Response to creating a project.

    ``replayed`` reports that the same body and idempotency key returned the
    original operation; ``runtimeReady`` reports that the environment is
    serving, not that application login is enabled.
    """

    project: AuthProjectSummary
    operationId: str
    replayed: bool
    runtimeReady: bool


class AuthEmptyProject(TypedDict):
    """A project with no environment; give it one or delete the project."""

    projectId: str
    slug: str
    name: str
    companyUuid: str | None


class AuthProjectListResponse(TypedDict):
    """One page of GET /api/v1/admin/auth-projects: an entry per environment, and each project with none."""

    projects: list[AuthProjectSummary]
    emptyProjects: list[AuthEmptyProject]
    # Cursor for the next page; absent on the last page.
    nextAfter: NotRequired[str]


class ApplicationSession(TypedDict):
    """One session a directory holds for an application principal.

    The list carries no session token or credential.
    """

    sessionId: str
    active: bool
    authenticatedAt: NotRequired[str]
    authenticatorAssuranceLevel: NotRequired[str]
    expiresAt: NotRequired[str]
    issuedAt: NotRequired[str]


class ApplicationSessionInventory(TypedDict):
    """Response to listing one application principal's live sessions."""

    projectId: str
    environmentId: str
    directoryId: str
    principalId: str
    sessions: list[ApplicationSession]


class ApplicationPrincipalListQuery(TypedDict, total=False):
    """Query for GET .../environments/{environmentId}/principals.

    ``cursor`` is the opaque ``nextCursor`` the previous page returned and is left
    off when empty. ``limit`` bounds the page; Custd applies its own default of 100
    and maximum of 100, so a positive limit is passed through unchanged.
    """

    cursor: str
    limit: int


class ApplicationPrincipalListItem(TypedDict):
    """One application principal admitted to one directory.

    ``providerSubject`` is the opaque management address the principal routes take;
    ``principalId`` is the application identity UUID it resolves to.
    """

    principalId: str
    directoryId: str
    providerSubject: str
    enabled: bool


class ApplicationPrincipalListResponse(TypedDict):
    """One page of an environment's application principals.

    ``principals`` is empty, never null, when the environment holds no principals.
    ``nextCursor`` is absent on the last page.
    """

    principals: list[ApplicationPrincipalListItem]
    nextCursor: NotRequired[str]


class ApplicationSessionRevokeRequest(TypedDict):
    """Body of POST .../principals/{providerSubject}/sessions/revoke."""

    sessionId: str


class ApplicationSessionRevocation(TypedDict):
    """Response to revoking sessions. ``revoked`` is the number of sessions ended."""

    projectId: str
    directoryId: str
    principalId: str
    revoked: int
    sessionId: NotRequired[str]


class ApplicationSessionsRevokeAllRequest(TypedDict):
    """Body of POST .../principals/{providerSubject}/sessions/revoke-all."""

    # Must be True: a missing field is never read as the strongest action.
    confirm: bool


class ApplicationMembershipRevokeRequest(TypedDict):
    """Body of POST .../principals/{providerSubject}/memberships/revoke."""

    organisationId: str


class ApplicationMembershipRevocation(TypedDict):
    """Response to ending a membership. The row is kept with ``removedAt`` stamped."""

    projectId: str
    environmentId: str
    directoryId: str
    principalId: str
    organisationId: str
    removedAt: str
    removed: bool


class ApplicationPrincipalTarget(TypedDict):
    """Address one application identity; the server validates its boundary."""

    projectId: str
    environmentId: str
    directoryId: str
    providerSubject: str


class ApplicationPrincipalSuspension(TypedDict):
    """Server receipt for suspension or restoration, not an echoed request."""

    projectId: str
    environmentId: str
    directoryId: str
    principalId: str
    enabled: bool
    sessionsRevoked: int
    revision: int
    replayed: bool


class ApplicationPrincipalErasureRequest(TypedDict):
    """Explicit confirmation of terminal erasure; no strongest-action default."""

    confirm: bool


class ApplicationPrincipalErasure(TypedDict):
    """Operation outcome; countsRecorded is false when replay lacks counts."""

    projectId: str
    environmentId: str
    directoryId: str
    principalId: str
    status: str
    invitations: int
    magicLinks: int
    memberships: int
    mappings: int
    profileValues: int
    principals: int
    revision: int
    replayed: bool
    countsRecorded: bool


ApplicationIdentityTraitValue = (
    str | int | float | bool | None | list["ApplicationIdentityTraitValue"] | dict[str, "ApplicationIdentityTraitValue"]
)
ApplicationIdentityTraitsStatus = Literal[
    "included", "incomplete", "identity_absent", "directory_unavailable", "provider_unreadable"
]


class ApplicationIdentityTrait(TypedDict):
    """One public trait, preserving its JSON value without text coercion."""

    name: str
    value: ApplicationIdentityTraitValue


class ApplicationPrincipalIdentityExport(TypedDict):
    providerIssuer: str
    providerSubject: str
    traitsStatus: ApplicationIdentityTraitsStatus
    traits: list[ApplicationIdentityTrait] | None


class ApplicationPrincipalMembershipView(TypedDict):
    organisationId: str
    organisationSlug: str
    organisationName: str
    role: ApplicationMembershipRole
    createdAt: str
    removedAt: NotRequired[str]


class ApplicationPrincipalProfileValueView(TypedDict):
    fieldKey: str
    value: str


class ApplicationPrincipalExport(TypedDict):
    """All public identities and application data, with per-identity completeness."""

    projectId: str
    environmentId: str
    directoryId: str
    principalId: str
    enabled: bool
    createdAt: str
    identities: list[ApplicationPrincipalIdentityExport] | None
    memberships: list[ApplicationPrincipalMembershipView] | None
    profileValues: list[ApplicationPrincipalProfileValueView] | None
    profileAddress: NotRequired[ApplicationProfileAddress]


class AuthProjectAudienceBinding(TypedDict):
    """One application audience the environment admits and its provider settings.

    This is the binding a consumer's edge admits against; the contract derives
    the audience group ``custd-group-<environmentID>-<audienceSlug>`` from it.
    """

    audience: str
    publicClient: bool
    redirectUris: list[str] | None
    postLogoutRedirectUris: list[str] | None
    allowedOrigins: list[str] | None


class AuthProjectProfileField(TypedDict):
    """One profile field's policy inside the environment's desired state."""

    key: str
    required: bool
    visibleToApplication: bool
    editableBy: AuthProjectProfileEditor


class AuthProjectHostingIngestTarget(TypedDict):
    resourceUuid: str
    scopeUuid: str


class AuthProjectNativeSignIn(TypedDict):
    """A hosted app's native sign-in declaration for desktop and CLI clients."""

    enabled: bool
    customScheme: NotRequired[str]


class AuthProjectHosting(TypedDict):
    """Whether Custd hosts the environment's application, and what that hosting may do."""

    mode: str
    capabilities: list[str] | None
    ingestTarget: NotRequired[AuthProjectHostingIngestTarget]
    nativeSignIn: NotRequired[AuthProjectNativeSignIn]


class AuthProjectSocialProvider(TypedDict):
    """One social sign-in provider; ``clientSecret`` is write-only and reads back as ``clientSecretSet``."""

    provider: AuthProjectSocialProviderName
    mode: AuthProjectSocialProviderMode
    clientId: NotRequired[str]
    clientSecret: NotRequired[str]
    clientSecretSet: NotRequired[bool]


class AuthProjectSocialCallbackUrl(TypedDict):
    provider: AuthProjectSocialProviderName
    url: str


class AuthProjectSocialProviderStatus(TypedDict):
    provider: AuthProjectSocialProviderName
    mode: AuthProjectSocialProviderMode
    state: AuthProjectSocialProviderState
    note: str


class AuthProjectSocialSignInStatus(TypedDict):
    callbackUrls: list[AuthProjectSocialCallbackUrl] | None
    providers: list[AuthProjectSocialProviderStatus] | None


class AuthProjectSocialSignIn(TypedDict):
    providers: list[AuthProjectSocialProvider] | None
    status: NotRequired[AuthProjectSocialSignInStatus]


class _AuthProjectEnvironmentConfig(TypedDict):
    identityMode: AuthProjectIdentityMode
    registrationPolicy: AuthProjectRegistrationPolicy
    audiences: list[AuthProjectAudienceBinding] | None
    # An apply leaves the display name and its owner alone when it sends neither.
    displayName: NotRequired[str]
    displayNameSource: NotRequired[AuthProjectDisplayNameSource]
    # Omitted or None preserves the stored choice on writes.
    brandMode: NotRequired[AuthProjectBrandMode | None]
    brandPalette: NotRequired[AuthProjectBrandPalette | None]
    # Link targets belong to the verified app origin. Empty strings clear them.
    brandSupportUrl: NotRequired[str | None]
    brandPrivacyUrl: NotRequired[str | None]
    # Registered HTTPS return destination and its label. Omission or null keeps; "" clears.
    accountReturnUrl: NotRequired[str | None]
    accountReturnLabel: NotRequired[str | None]
    applicationSessionPolicy: NotRequired[AuthProjectApplicationSessionPolicy]
    withdrawDisplayName: NotRequired[bool]
    hosting: NotRequired[AuthProjectHosting]
    socialSignIn: NotRequired[AuthProjectSocialSignIn]


class AuthProjectDesiredState(_AuthProjectEnvironmentConfig):
    """The environment configuration an apply writes.

    A consumer builds it from these fields alone: ``audiences`` carries the
    audience binding, and the remaining fields carry the rest. The legal scalar
    vocabularies are read from the environment's capability operation, not fixed
    here.

    The realm fields ``loginPaused``, ``brandAccent``,
    ``signInMethods`` and ``profileFields`` keep their stored value when left out
    or sent as None. An empty value clears: ``""`` for a string, ``[]`` for a
    list (an empty ``signInMethods`` offers every method). ``loginPaused`` True or
    False sets the pause.
    """

    loginPaused: NotRequired[bool]
    brandAccent: NotRequired[str]
    signInMethods: NotRequired[list[str] | None]
    profileFields: NotRequired[list[AuthProjectProfileField] | None]


class AuthProjectStoredDesiredState(_AuthProjectEnvironmentConfig):
    """The environment configuration a status reports: every realm field with its stored value.

    ``brandAccent`` is ``""`` when unset; ``signInMethods``
    empty or None means every method is offered.
    """

    loginPaused: bool
    brandAccent: str
    signInMethods: list[str] | None
    profileFields: list[AuthProjectProfileField] | None


class AuthProjectDesiredStateRequest(TypedDict):
    """Body of both the apply and preview operations.

    ``expectedRevision`` is the revision the caller read; Custd refuses an apply
    when the stored revision has moved.
    """

    desiredState: AuthProjectDesiredState
    expectedRevision: int


class AuthProjectOperation(TypedDict):
    """The receipt an apply returns.

    ``replayed`` reports that the same body and idempotency key returned the
    original operation.
    """

    id: str
    kind: str
    status: str
    revision: int
    idempotencyKey: str
    appliedAt: str
    replayed: bool


class AuthProjectChange(TypedDict):
    """One field-level change a preview reports."""

    field: str
    before: str
    after: str


class AuthProjectPreview(TypedDict):
    """The field-level change set an apply would write. A preview writes nothing."""

    projectId: str
    environmentId: str
    revision: int
    changes: list[AuthProjectChange] | None
    sideEffects: list[str] | None
    noOp: bool


class AuthProjectClientRegistration(TypedDict):
    """One audience's provider registration read back from status.

    ``clientId`` is the derived ``custd-app-<environmentID>-<audienceSlug>`` the
    binding resolves to.
    """

    audience: str
    clientId: str
    observed: bool


class AuthProjectClientSync(TypedDict):
    """The registration half of status: the provider clients Custd is known to hold."""

    clientIds: list[str] | None
    revision: int
    checkedAt: str
    current: bool
    registrations: list[AuthProjectClientRegistration] | None
    issuer: NotRequired[str]
    errorCategory: NotRequired[str]


class AuthProjectHostedSignIn(TypedDict):
    audience: str
    clientId: str
    redirectUri: str
    postLogoutRedirectUri: str


class AuthProjectHostedNativeSignIn(TypedDict):
    """The derived native public client of a hosted app."""

    audience: str
    clientId: str
    redirectUris: list[str]
    customScheme: NotRequired[str]


class AuthProjectHostingStatus(TypedDict):
    """Where a hosted environment serves, and the sign-in its hosted application uses."""

    host: str
    origin: str
    signIn: NotRequired[AuthProjectHostedSignIn]
    nativeSignIn: NotRequired[AuthProjectHostedNativeSignIn]


class AuthProjectStatus(TypedDict):
    """The environment's configured state and applied revision.

    ``desired.audiences`` is the audience binding the caller applied, so the
    project/environment/audience mapping is readable here after an apply.
    ``reconciled`` describes the configuration and ``loginReady`` describes
    execution; neither is inferred from the other. ``clientSync`` is absent until
    registration has run.
    """

    projectId: str
    environmentId: str
    revision: int
    desired: AuthProjectStoredDesiredState
    reconciled: bool
    reconcileNote: str
    loginReady: bool
    loginNote: str
    recommendations: NotRequired[list[str] | None]
    clientSync: NotRequired[AuthProjectClientSync]
    # Persisted company of this environment's project; None means explicitly unbound.
    companyUuid: str | None
    companySlug: NotRequired[str]
    brandLogoUrl: NotRequired[str]
    # The realm's own favicon, absent when it has none and its pages show the logo.
    brandFaviconUrl: NotRequired[str]
    hosting: NotRequired[AuthProjectHostingStatus]


# Custd owns the four legal directory actions and the SDK rejects anything else
# before sending.
AuthProjectDirectoryAction = Literal["enable", "pause", "resume", "release"]
AUTH_PROJECT_DIRECTORY_ACTIONS = ("enable", "pause", "resume", "release")


class AuthProjectCapability(TypedDict):
    """The configured modes one environment may use; vocabularies are server-owned."""

    identityModes: list[AuthProjectIdentityMode]
    registrationPolicies: list[AuthProjectRegistrationPolicy]
    profileFieldKeys: list[str]
    audienceConstraints: str
    subjectUniqueness: str


class AuthProjectDirectoryView(TypedDict):
    """One directory's credential-store state as reported."""

    poolId: str
    poolSlug: str
    state: AuthProjectDirectoryState
    slotRef: NotRequired[str]
    runtimePublicUrl: NotRequired[str]
    revision: int
    attemptCount: int
    lastErrorCategory: NotRequired[str]
    readyAt: NotRequired[str]


class AuthProjectDirectoryCapacity(TypedDict):
    """The deployment-wide declared credential-store pool."""

    declared: int
    inUse: int
    free: int


class AuthProjectDirectoryStatus(TypedDict):
    """The environment's identity directories and their credential-store readiness."""

    projectId: str
    environmentId: str
    revision: int
    directories: list[AuthProjectDirectoryView]
    ready: bool
    capacity: AuthProjectDirectoryCapacity


class AuthProjectDirectoryRequest(TypedDict):
    """Body of a directory action; it cannot name a store, runtime URL or state."""

    poolId: str
    expectedRevision: int


class AuthProjectEnvironmentOrganisation(TypedDict):
    """One organisation an environment's directory holds; it carries no member data."""

    organisationId: str
    slug: str
    name: str
    identityPoolId: str
    mfaRequired: bool


class AuthProjectEnvironmentOrganisationList(TypedDict):
    """The named list an environment's organisation read answers with."""

    projectId: str
    environmentId: str
    organisations: list[AuthProjectEnvironmentOrganisation]


class AuthProjectOrganisationUpdateRequest(TypedDict):
    """Update mutable policy settings on one environment organisation."""

    mfaRequired: bool | None


class PrincipalImportRow(TypedDict):
    """One account row submitted to ``import_application_principals``."""

    email: str
    firstName: NotRequired[str]
    lastName: NotRequired[str]
    passwordHash: NotRequired[str]
    role: NotRequired[str]
    roles: NotRequired[list[str]]
    organisationId: NotRequired[str]
    organisationSlug: NotRequired[str]


class PrincipalImportRequest(TypedDict):
    """Batch principal import request for an environment."""

    rows: list[PrincipalImportRow]


PrincipalImportRowStatus = Literal["created", "linked", "refused"]


class PrincipalImportRowResult(TypedDict):
    """Outcome for one imported principal row."""

    row: int
    email: str
    status: PrincipalImportRowStatus
    principalId: NotRequired[str]
    reason: NotRequired[str]


class PrincipalImportResponse(TypedDict):
    """Aggregate outcome of a principal import call."""

    projectId: str
    environmentId: str
    total: int
    created: int
    linked: int
    refused: int
    results: list[PrincipalImportRowResult]


class AuthProjectAccountWebhookUpsertRequest(TypedDict):
    """Configure an environment's account-change webhook endpoint."""

    endpointUrl: str
    enabled: bool
    eventTypes: list[str]


class AuthProjectAccountWebhook(TypedDict):
    """An environment's configured account-change webhook."""

    id: str
    companyId: str
    environmentId: str
    endpointUrl: str
    enabled: bool
    eventTypes: list[str]
    createdAt: str
    subscriptionId: NotRequired[str]


class AuthProjectClientSyncRequest(TypedDict):
    """Body of clients/reconcile: the revision the caller read."""

    expectedRevision: int


class AuthProjectClientSyncRegistration(TypedDict):
    """One audience's reconcile outcome, reporting what the provider was observed to hold."""

    audience: str
    clientId: str
    action: AuthProjectClientSyncAction
    reason: NotRequired[str]


class AuthProjectClientSyncReport(TypedDict):
    """One reconcile's outcome; ``superseded`` reports a configuration race.

    ``clients`` is the reconcile's registrations: the server emits ``null`` for an
    environment with no previous clients, so it is read as a nullable list rather
    than an empty one.
    """

    environmentId: str
    revision: int
    checkedAt: str
    errorCategory: NotRequired[str]
    superseded: bool
    clients: list[AuthProjectClientSyncRegistration] | None


class AuthProjectInvitation(TypedDict):
    """One invitation as a caller sees it; it never carries the token or its hash."""

    invitationId: str
    email: str
    membershipRole: str
    poolId: str
    organisationId: str
    expiresAt: str
    createdAt: str
    # open, accepted, revoked or expired.
    state: str
    # Only meaningful on the response to issuing an invitation; absent elsewhere.
    delivered: NotRequired[bool]
    # Server-recorded acceptance linkage; absent/None means unavailable, not an email match.
    acceptedPrincipalId: NotRequired[str | None]


class AuthProjectInvitationIssueRequest(TypedDict):
    """Body of POST .../invitations; it cannot name a project, token or state."""

    poolId: str
    organisationId: str
    email: str
    membershipRole: str
    expiresInSeconds: int


class AuthProjectInvitationIssued(TypedDict):
    """Response to issuing one invitation; ``inviteUrl`` is returned exactly once."""

    invitation: AuthProjectInvitation
    inviteUrl: str
    replayed: bool


class AuthProjectInvitationListResponse(TypedDict):
    """An environment's invitations, newest first."""

    invitations: list[AuthProjectInvitation]


class AuthProjectInvitationRevocationRequest(TypedDict):
    """Body of POST .../invitations/revoke."""

    invitationId: str


class AuthProjectInvitationRedeliveryRequest(TypedDict):
    """Body of POST .../invitations/redeliver; it cannot carry a link."""

    invitationId: str


class PrincipalAudience(TypedDict):
    """One audience's admission state; managed means explicit grants are required."""

    audience: str
    granted: bool
    managed: bool


class PrincipalAudiences(TypedDict):
    audienceEntitlementMode: AuthProjectAudienceEntitlementMode
    audiences: list[PrincipalAudience]


class AudienceGrantRequest(TypedDict):
    """Directory, organisation and exact registered audience for a grant or revoke."""

    directoryId: str
    audience: str
    organisationId: str


class AudienceGrant(TypedDict):
    principalId: str
    organisationId: str
    audience: str
    granted: bool
    managed: bool


class ApplicationProfileField(TypedDict):
    """One field of a principal's profile as the policy discloses it."""

    fieldKey: str
    value: NotRequired[str]
    present: bool
    required: bool
    editableBy: AuthProjectProfileEditor
    editable: bool


class ApplicationPrincipalProfile(TypedDict):
    """One principal's profile, restricted to policy-visible fields."""

    projectId: str
    environmentId: str
    directoryId: str
    principalId: str
    fields: list[ApplicationProfileField]
    missingRequired: list[str]
    address: NotRequired[ApplicationProfileAddress]
    phoneNumberVerified: bool


class ApplicationProfileValue(TypedDict):
    """One field value a caller asks to store."""

    fieldKey: str
    value: str


class ApplicationProfileValuesRequest(TypedDict, total=False):
    """Body of POST .../profile; the boundary comes from the URL. An empty value or all-empty address clears."""

    values: list[ApplicationProfileValue]
    address: ApplicationProfileAddress


class ApplicationMembershipChoice(TypedDict):
    """One organisation an application principal may act for, with its role there."""

    organisationId: str
    organisationSlug: str
    organisationName: str
    role: ApplicationMembershipRole


class ApplicationMembershipContext(TypedDict):
    """The set of organisations one application principal may act for."""

    projectId: str
    environmentId: str
    directoryId: str
    principalId: str
    memberships: list[ApplicationMembershipChoice]


class AuthProjectDeletionRequest(TypedDict):
    """Body of POST /auth-projects/{projectId}/delete; confirmSlug names the stored slug."""

    confirmSlug: str


class AuthProjectReleasedResources(TypedDict):
    """What deleting a project released, grouped so the receipt documents the cascade."""

    environments: int
    directories: int
    organisations: int
    memberships: int
    invitations: int
    audienceBindings: int
    operations: int


class AuthEnvironmentHostingRemoval(TypedDict):
    """The hosted application data deleting an environment removed, by kind."""

    sites: int
    errorIssues: int
    releases: int
    releaseObjects: int
    shareCardObjects: int
    items: int
    links: int
    collectionEntries: int
    meetings: int
    measurementProjects: int
    uncertaintyModels: int
    requestSummaries: int
    alertRules: int
    alertSubscriptions: int
    alertWebhooks: int
    alertDeliveries: int


class AuthProjectHostingRemoval(TypedDict):
    environmentId: str
    slug: str
    removed: AuthEnvironmentHostingRemoval


class AuthProjectDeletion(TypedDict):
    """The receipt for a deleted project."""

    projectId: str
    slug: str
    name: str
    released: AuthProjectReleasedResources
    hosting: list[AuthProjectHostingRemoval]


class AuthProjectEnvironmentDeletionRequest(TypedDict):
    """Body of POST .../environments/{environmentId}/delete; confirmSlug names the stored slug."""

    confirmSlug: str


class AuthProjectEnvironmentReleasedResources(TypedDict):
    """What deleting one environment released, grouped for the receipt."""

    directories: int
    organisations: int
    memberships: int
    invitations: int
    audienceBindings: int
    operations: int
    profileValues: int


class AuthProjectEnvironmentDeletion(TypedDict):
    """The receipt for a deleted environment; it names both project and environment."""

    projectId: str
    projectSlug: str
    environmentId: str
    slug: str
    name: str
    released: AuthProjectEnvironmentReleasedResources
    hosting: AuthEnvironmentHostingRemoval


class AuthProjectEnvironmentOffboardRequest(TypedDict):
    """Body of POST .../environments/{environmentId}/offboard; confirmSlug names the stored slug."""

    confirmSlug: str


class AuthEnvironmentClientCleanup(TypedDict):
    """The provider half of one offboard; ``status`` is complete, pending or unavailable."""

    status: str
    clientsRemoved: int
    errorCategory: NotRequired[str]


class AuthEnvironmentRetainedResources(TypedDict):
    """What an offboard kept, so the receipt states plainly that nothing was destroyed."""

    directories: int
    organisations: int
    memberships: int
    invitations: int
    profileValues: int
    reservedSlots: int


class AuthEnvironmentHostingWithdrawal(TypedDict):
    """What offboarding withdrew from the environment's hosted application."""

    status: str
    sites: int
    activeReleases: int
    alertRules: int
    alertDeliveries: int
    errorCategory: NotRequired[str]


class AuthProjectEnvironmentOffboarding(TypedDict):
    """The receipt for one offboarded environment; authority withdrawn, data retained."""

    projectId: str
    projectSlug: str
    environmentId: str
    slug: str
    name: str
    authorityWithdrawn: bool
    loginPaused: bool
    revision: int
    clientCleanup: AuthEnvironmentClientCleanup
    hosting: AuthEnvironmentHostingWithdrawal
    retained: AuthEnvironmentRetainedResources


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


class AuthProjectAdminClient:
    """Manages Custd projects, their environments, and application principals."""

    def __init__(self, admin: AdminClient) -> None:
        self._admin = admin

    def list_projects(
        self, after: str | None = None, options: AdminRequestOptions | None = None
    ) -> AuthProjectListResponse:
        """List up to 100 environments the named owning user owns or operates."""
        path = "/auth-projects"
        cursor = (after or "").strip()
        if cursor:
            path += "?after=" + urllib.parse.quote(cursor, safe="")
        return cast(AuthProjectListResponse, self._admin.request("GET", path, None, options))

    def create_project(
        self, body: AuthProjectCreateRequest, options: AdminRequestOptions | None = None
    ) -> AuthProjectCreation:
        """Create the named owning user's project ownership, pool and first paused environment."""
        return cast(
            AuthProjectCreation,
            self._admin.request("POST", "/auth-projects", dict(body), _require_idempotency_key(options)),
        )

    def bind_project_company(
        self, project_id: str, options: AdminRequestOptions | None = None
    ) -> AuthProjectCompanyBinding:
        """Bind an explicitly unbound project to the authenticated human owner's company.

        The actionable step a ``company_binding_required`` refusal names: the body is empty, Custd
        refuses a machine credential and a foreign rebind, and repeating it for the same company is
        safe, so it carries no idempotency key.
        """
        path = f"/auth-projects/{_segment(project_id)}/company-binding"
        return cast(AuthProjectCompanyBinding, self._admin.request("POST", path, None, options))

    def create_environment(
        self, project_id: str, body: AuthProjectEnvironmentCreateRequest, options: AdminRequestOptions | None = None
    ) -> AuthProjectSummary:
        """Add a further environment to an existing project. The new environment starts paused."""
        path = f"/auth-projects/{_segment(project_id)}/environments"
        return cast(AuthProjectSummary, self._admin.request("POST", path, dict(body), options))

    def list_principal_sessions(
        self,
        project_id: str,
        environment_id: str,
        directory_id: str,
        provider_subject: str,
        options: AdminRequestOptions | None = None,
    ) -> ApplicationSessionInventory:
        """Report the sessions the directory currently holds for one application principal."""
        path = _application_principal_path(project_id, environment_id, directory_id, provider_subject) + "/sessions"
        return cast(ApplicationSessionInventory, self._admin.request("GET", path, None, options))

    def revoke_principal_session(
        self,
        project_id: str,
        environment_id: str,
        directory_id: str,
        provider_subject: str,
        body: ApplicationSessionRevokeRequest,
        options: AdminRequestOptions | None = None,
    ) -> ApplicationSessionRevocation:
        """End exactly one of a principal's sessions, leaving its other sessions untouched."""
        path = (
            _application_principal_path(project_id, environment_id, directory_id, provider_subject) + "/sessions/revoke"
        )
        return cast(
            ApplicationSessionRevocation,
            self._admin.request("POST", path, dict(body), _require_idempotency_key(options)),
        )

    def revoke_principal_sessions(
        self,
        project_id: str,
        environment_id: str,
        directory_id: str,
        provider_subject: str,
        body: ApplicationSessionsRevokeAllRequest,
        options: AdminRequestOptions | None = None,
    ) -> ApplicationSessionRevocation:
        """End every session the directory holds for one application principal."""
        path = (
            _application_principal_path(project_id, environment_id, directory_id, provider_subject)
            + "/sessions/revoke-all"
        )
        return cast(
            ApplicationSessionRevocation,
            self._admin.request("POST", path, dict(body), _require_idempotency_key(options)),
        )

    def export_principal(
        self, target: ApplicationPrincipalTarget, options: AdminRequestOptions | None = None
    ) -> ApplicationPrincipalExport:
        """Read all public identity traits, never credential/code/session material."""
        path = _principal_target_path(target) + "/export"
        return cast(ApplicationPrincipalExport, self._admin.request("GET", path, None, options))

    def suspend_principal(
        self, target: ApplicationPrincipalTarget, options: AdminRequestOptions | None = None
    ) -> ApplicationPrincipalSuspension:
        """Withdraw authority and revoke every principal-owned identity's sessions."""
        path = _principal_target_path(target) + "/suspend"
        return cast(
            ApplicationPrincipalSuspension, self._admin.request("POST", path, None, _require_idempotency_key(options))
        )

    def restore_principal(
        self, target: ApplicationPrincipalTarget, options: AdminRequestOptions | None = None
    ) -> ApplicationPrincipalSuspension:
        """Restore authority without changing factors; pending withdrawals refuse."""
        path = _principal_target_path(target) + "/restore"
        return cast(
            ApplicationPrincipalSuspension, self._admin.request("POST", path, None, _require_idempotency_key(options))
        )

    def erase_principal(
        self,
        target: ApplicationPrincipalTarget,
        body: ApplicationPrincipalErasureRequest,
        options: AdminRequestOptions | None = None,
    ) -> ApplicationPrincipalErasure:
        """Invoke the server-owned durable erasure of the complete mapping set."""
        path = _principal_target_path(target) + "/erase"
        return cast(
            ApplicationPrincipalErasure,
            self._admin.request("POST", path, dict(body), _require_idempotency_key(options)),
        )

    def revoke_principal_membership(
        self,
        project_id: str,
        environment_id: str,
        directory_id: str,
        provider_subject: str,
        body: ApplicationMembershipRevokeRequest,
        options: AdminRequestOptions | None = None,
    ) -> ApplicationMembershipRevocation:
        """End one application identity's membership of one organisation."""
        path = (
            _application_principal_path(project_id, environment_id, directory_id, provider_subject)
            + "/memberships/revoke"
        )
        return cast(
            ApplicationMembershipRevocation,
            self._admin.request("POST", path, dict(body), options),
        )

    def apply_environment_desired_state(
        self,
        project_id: str,
        environment_id: str,
        body: AuthProjectDesiredStateRequest,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectOperation:
        """Write the environment's desired state and return the operation receipt.

        Custd makes it retry-safe per idempotency key, so the key is required.
        The audience binding the consumer's edge admits against is written here
        and read back through :meth:`get_environment_status`.
        """
        path = f"{_environment_path(project_id, environment_id)}/apply"
        return cast(
            AuthProjectOperation,
            self._admin.request("POST", path, dict(body), _require_idempotency_key(options)),
        )

    def preview_environment_desired_state(
        self,
        project_id: str,
        environment_id: str,
        body: AuthProjectDesiredStateRequest,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectPreview:
        """Report the field-level changes an apply would make. A preview writes nothing."""
        path = f"{_environment_path(project_id, environment_id)}/preview"
        return cast(AuthProjectPreview, self._admin.request("POST", path, dict(body), options))

    def get_environment_status(
        self,
        project_id: str,
        environment_id: str,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectStatus:
        """Read the environment's configured state and applied revision.

        ``status["desired"]["audiences"]`` carries the applied audience binding
        and ``status["environmentId"]`` the environment binding, so a caller
        reads the mapping back here after an apply.
        """
        path = f"{_environment_path(project_id, environment_id)}/status"
        return cast(AuthProjectStatus, self._admin.request("GET", path, None, options))

    def get_environment_capability(
        self, project_id: str, environment_id: str, options: AdminRequestOptions | None = None
    ) -> AuthProjectCapability:
        """Read the environment's supported auth configuration."""
        path = f"{_environment_path(project_id, environment_id)}/capability"
        return cast(AuthProjectCapability, self._admin.request("GET", path, None, options))

    def list_directories(
        self, project_id: str, environment_id: str, options: AdminRequestOptions | None = None
    ) -> AuthProjectDirectoryStatus:
        """Report every directory in the environment and whether it is fully stored."""
        path = f"{_environment_path(project_id, environment_id)}/directories"
        return cast(AuthProjectDirectoryStatus, self._admin.request("GET", path, None, options))

    def act_on_directory(
        self,
        project_id: str,
        environment_id: str,
        action: AuthProjectDirectoryAction,
        body: AuthProjectDirectoryRequest,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectOperation:
        """Enable, pause, resume or release one directory credential store."""
        if action not in AUTH_PROJECT_DIRECTORY_ACTIONS:
            raise ValueError(
                f"custd: auth-project directory action {action!r} is not one of enable, pause, resume or release"
            )
        path = f"{_environment_path(project_id, environment_id)}/directories/{_segment(action)}"
        return cast(
            AuthProjectOperation,
            self._admin.request("POST", path, dict(body), _require_idempotency_key(options)),
        )

    def list_environment_organisations(
        self, project_id: str, environment_id: str, options: AdminRequestOptions | None = None
    ) -> AuthProjectEnvironmentOrganisationList:
        """Report the organisations one environment's directory holds."""
        path = f"{_environment_path(project_id, environment_id)}/organisations"
        return cast(AuthProjectEnvironmentOrganisationList, self._admin.request("GET", path, None, options))

    def list_principals(
        self,
        project_id: str,
        environment_id: str,
        query: ApplicationPrincipalListQuery | None = None,
        options: AdminRequestOptions | None = None,
    ) -> ApplicationPrincipalListResponse:
        """List the application principals every directory in the environment holds.

        The owning-user header is taken from ``options`` like the other project-auth
        reads, and paging continues with the opaque ``nextCursor`` the previous page
        returned.
        """
        resolved = query or {}
        params: list[str] = []
        # The cursor is opaque: only an absent or genuinely empty value is dropped, and
        # every other string is url-encoded byte-for-byte without normalization.
        cursor = resolved.get("cursor")
        if cursor:
            params.append("cursor=" + urllib.parse.quote(cursor, safe=""))
        limit = resolved.get("limit", 0)
        if limit:
            params.append("limit=" + str(limit))
        suffix = "" if not params else "?" + "&".join(params)
        path = f"{_environment_path(project_id, environment_id)}/principals{suffix}"
        return cast(ApplicationPrincipalListResponse, self._admin.request("GET", path, None, options))

    def reconcile_environment_clients(
        self,
        project_id: str,
        environment_id: str,
        body: AuthProjectClientSyncRequest,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectClientSyncReport:
        """Register the environment's application clients with the provider."""
        path = f"{_environment_path(project_id, environment_id)}/clients/reconcile"
        return cast(
            AuthProjectClientSyncReport,
            self._admin.request("POST", path, dict(body), _require_idempotency_key(options)),
        )

    def list_invitations(
        self, project_id: str, environment_id: str, options: AdminRequestOptions | None = None
    ) -> AuthProjectInvitationListResponse:
        """Report the environment's invitations, newest first."""
        path = f"{_environment_path(project_id, environment_id)}/invitations"
        return cast(AuthProjectInvitationListResponse, self._admin.request("GET", path, None, options))

    def issue_invitation(
        self,
        project_id: str,
        environment_id: str,
        body: AuthProjectInvitationIssueRequest,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectInvitationIssued:
        """Invite one address into a directory and return the one-time link."""
        path = f"{_environment_path(project_id, environment_id)}/invitations"
        return cast(
            AuthProjectInvitationIssued,
            self._admin.request("POST", path, dict(body), _require_idempotency_key(options)),
        )

    def revoke_invitation(
        self,
        project_id: str,
        environment_id: str,
        body: AuthProjectInvitationRevocationRequest,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectInvitation:
        """Withdraw a live invitation before it is used."""
        path = f"{_environment_path(project_id, environment_id)}/invitations/revoke"
        return cast(
            AuthProjectInvitation,
            self._admin.request("POST", path, dict(body), _require_idempotency_key(options)),
        )

    def redeliver_invitation(
        self,
        project_id: str,
        environment_id: str,
        body: AuthProjectInvitationRedeliveryRequest,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectInvitationIssued:
        """Replace one live invitation's link and return the fresh one-time link."""
        path = f"{_environment_path(project_id, environment_id)}/invitations/redeliver"
        return cast(
            AuthProjectInvitationIssued,
            self._admin.request("POST", path, dict(body), _require_idempotency_key(options)),
        )

    def list_principal_audiences(
        self, target: ApplicationPrincipalTarget, options: AdminRequestOptions | None = None
    ) -> PrincipalAudiences:
        """List admission state for the existing directory/provider-subject address."""
        path = _principal_audiences_path(target) + "?" + urllib.parse.urlencode({"directoryId": target["directoryId"]})
        return cast(PrincipalAudiences, self._admin.request("GET", path, None, options))

    def grant_principal_audience(
        self, target: ApplicationPrincipalTarget, body: AudienceGrantRequest, options: AdminRequestOptions | None = None
    ) -> AudienceGrant:
        """Grant exactly one audience; idempotent and audited server-side."""
        return cast(
            AudienceGrant,
            self._admin.request(
                "POST", _principal_audiences_path(target) + "/grant", dict(body), _require_idempotency_key(options)
            ),
        )

    def revoke_principal_audience(
        self, target: ApplicationPrincipalTarget, body: AudienceGrantRequest, options: AdminRequestOptions | None = None
    ) -> AudienceGrant:
        """Revoke only this audience, leaving sibling audiences and organisation membership untouched.

        Idempotent and audited server-side; no replacement audience is required.
        """
        return cast(
            AudienceGrant,
            self._admin.request(
                "POST", _principal_audiences_path(target) + "/revoke", dict(body), _require_idempotency_key(options)
            ),
        )

    def get_principal_profile(
        self, target: ApplicationPrincipalTarget, options: AdminRequestOptions | None = None
    ) -> ApplicationPrincipalProfile:
        """Read one application principal's profile, restricted to policy-visible fields."""
        path = _principal_target_path(target) + "/profile"
        return cast(ApplicationPrincipalProfile, self._admin.request("GET", path, None, options))

    def set_principal_profile(
        self,
        target: ApplicationPrincipalTarget,
        body: ApplicationProfileValuesRequest,
        options: AdminRequestOptions | None = None,
    ) -> ApplicationPrincipalProfile:
        """Set one application principal's profile values as an upsert."""
        path = _principal_target_path(target) + "/profile"
        return cast(
            ApplicationPrincipalProfile,
            self._admin.request("POST", path, dict(body), _require_idempotency_key(options)),
        )

    def list_principal_memberships(
        self, target: ApplicationPrincipalTarget, options: AdminRequestOptions | None = None
    ) -> ApplicationMembershipContext:
        """List the organisations one application principal may act for."""
        path = _principal_target_path(target) + "/memberships"
        return cast(ApplicationMembershipContext, self._admin.request("GET", path, None, options))

    def list_permissions(
        self, project_id: str, environment_id: str, options: AdminRequestOptions | None = None
    ) -> AuthProjectPermissionList:
        """List the application permissions the environment defines."""
        path = f"{_environment_path(project_id, environment_id)}/permissions"
        return _wire_decode(AuthProjectPermissionList, self._admin.request("GET", path, None, options))

    def upsert_permission(
        self,
        project_id: str,
        environment_id: str,
        permission_slug: str,
        body: AuthProjectPermissionUpsertRequest,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectPermission:
        """Define an application permission, or change its name, group and description."""
        path = f"{_environment_path(project_id, environment_id)}/permissions/{_segment(permission_slug)}"
        return _wire_decode(AuthProjectPermission, self._admin.request("PUT", path, dict(body), options))

    def delete_permission(
        self, project_id: str, environment_id: str, permission_slug: str, options: AdminRequestOptions | None = None
    ) -> None:
        """Delete a permission no role uses."""
        path = f"{_environment_path(project_id, environment_id)}/permissions/{_segment(permission_slug)}"
        self._admin.request("DELETE", path, None, options)

    def list_roles(
        self,
        project_id: str,
        environment_id: str,
        organisation_id: str | None = None,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectRoleList:
        """List the environment's application roles and the custom roles of one organisation, when named."""
        path = f"{_environment_path(project_id, environment_id)}/roles"
        path += _wire_query_string({"organisationId": organisation_id})
        return _wire_decode(AuthProjectRoleList, self._admin.request("GET", path, None, options))

    def create_role(
        self,
        project_id: str,
        environment_id: str,
        body: AuthProjectRoleCreateRequest,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectRole:
        """Create an application role for the environment, or for one organisation when the body names it."""
        path = f"{_environment_path(project_id, environment_id)}/roles"
        return _wire_decode(AuthProjectRole, self._admin.request("POST", path, dict(body), options))

    def update_role(
        self,
        project_id: str,
        environment_id: str,
        role_id: str,
        body: AuthProjectRoleUpdateRequest,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectRole:
        """Replace a role's name and permission set."""
        path = f"{_environment_path(project_id, environment_id)}/roles/{_segment(role_id)}"
        return _wire_decode(AuthProjectRole, self._admin.request("PUT", path, dict(body), options))

    def delete_role(
        self, project_id: str, environment_id: str, role_id: str, options: AdminRequestOptions | None = None
    ) -> None:
        """Delete a custom role no membership holds."""
        path = f"{_environment_path(project_id, environment_id)}/roles/{_segment(role_id)}"
        self._admin.request("DELETE", path, None, options)

    def set_membership_roles(
        self,
        project_id: str,
        environment_id: str,
        membership_id: str,
        body: AuthProjectMembershipRolesRequest,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectMembershipRoles:
        """Replace the roles one membership holds."""
        path = f"{_environment_path(project_id, environment_id)}/memberships/{_segment(membership_id)}/roles"
        return _wire_decode(AuthProjectMembershipRoles, self._admin.request("PUT", path, dict(body), options))

    def delete_project(
        self,
        project_id: str,
        body: AuthProjectDeletionRequest,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectDeletion:
        """Delete a project and everything scoped to it; ``confirmSlug`` names the stored slug."""
        path = f"/auth-projects/{_segment(project_id)}/delete"
        return cast(AuthProjectDeletion, self._admin.request("POST", path, dict(body), options))

    def delete_environment(
        self,
        project_id: str,
        environment_id: str,
        body: AuthProjectEnvironmentDeletionRequest,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectEnvironmentDeletion:
        """Delete one environment without touching its siblings; ``confirmSlug`` names the stored slug."""
        path = f"{_environment_path(project_id, environment_id)}/delete"
        return cast(AuthProjectEnvironmentDeletion, self._admin.request("POST", path, dict(body), options))

    def offboard_environment(
        self,
        project_id: str,
        environment_id: str,
        body: AuthProjectEnvironmentOffboardRequest,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectEnvironmentOffboarding:
        """Withdraw one environment's authority while keeping its data and reserved stores.

        It is the safe step for an environment whose directory still holds a
        credential store, which a physical delete refuses. The route carries no
        Idempotency-Key: the withdrawal is an addressed marker and a retry resumes
        the provider cleanup rather than duplicating it. ``confirmSlug`` names the
        stored environment slug exactly.
        """
        path = f"{_environment_path(project_id, environment_id)}/offboard"
        return cast(
            AuthProjectEnvironmentOffboarding,
            self._admin.request("POST", path, dict(body), options),
        )

    def list_environment_app_links(
        self, project_id: str, environment_id: str, options: AdminRequestOptions | None = None
    ) -> AuthProjectAppLinkList:
        """List the app items linked to the environment."""
        path = f"{_environment_path(project_id, environment_id)}/app-links"
        links = self._admin.request("GET", path, None, options).get("links") or []
        return AuthProjectAppLinkList(links=links)

    def get_environment_domain(
        self, project_id: str, environment_id: str, options: AdminRequestOptions | None = None
    ) -> AuthDomainBinding:
        """Read the environment's issuer domain claim and its convergence."""
        return self._domain_request("GET", project_id, environment_id, "", None, options)

    def bind_environment_domain(
        self,
        project_id: str,
        environment_id: str,
        body: AuthDomainBindRequest,
        options: AdminRequestOptions | None = None,
    ) -> AuthDomainBinding:
        """Reserve ``host`` as the environment's issuer; a proven company domain must cover it."""
        return self._domain_request("PUT", project_id, environment_id, "", dict(body), options)

    def mint_environment_domain(
        self,
        project_id: str,
        environment_id: str,
        body: AuthDomainMintRequest,
        options: AdminRequestOptions | None = None,
    ) -> AuthDomainBinding:
        """Reserve a platform-generated issuer host (<label>.auth.custd.com); platform operators only."""
        return self._domain_request("POST", project_id, environment_id, "/mint", dict(body), options)

    def admit_environment_domain(
        self, project_id: str, environment_id: str, options: AdminRequestOptions | None = None
    ) -> AuthDomainBinding:
        """Claim a free realm slot for the reservation; repeating it returns the same claim."""
        return self._domain_request("POST", project_id, environment_id, "/admit", None, options)

    def retry_environment_domain(
        self, project_id: str, environment_id: str, options: AdminRequestOptions | None = None
    ) -> AuthDomainBinding:
        return self._domain_request("POST", project_id, environment_id, "/retry", None, options)

    def disable_environment_domain(
        self, project_id: str, environment_id: str, options: AdminRequestOptions | None = None
    ) -> AuthDomainBinding:
        return self._domain_request("POST", project_id, environment_id, "/disable", None, options)

    def release_environment_domain(
        self, project_id: str, environment_id: str, options: AdminRequestOptions | None = None
    ) -> AuthDomainBinding:
        return self._domain_request("POST", project_id, environment_id, "/release", None, options)

    def set_environment_domain_image_override(
        self,
        project_id: str,
        environment_id: str,
        body: AuthDomainImageOverrideRequest,
        options: AdminRequestOptions | None = None,
    ) -> AuthDomainBinding:
        """Record one bounded image exception against the realm; platform operators only."""
        return self._domain_request("PUT", project_id, environment_id, "/image-override", dict(body), options)

    def clear_environment_domain_image_override(
        self, project_id: str, environment_id: str, options: AdminRequestOptions | None = None
    ) -> AuthDomainBinding:
        return self._domain_request("DELETE", project_id, environment_id, "/image-override", None, options)

    def list_app_releases(
        self,
        project_id: str,
        environment_id: str,
        limit: int | None = None,
        options: AdminRequestOptions | None = None,
    ) -> AppReleaseList:
        path = f"{_environment_path(project_id, environment_id)}/releases"
        if limit is not None:
            path += "?" + urllib.parse.urlencode({"limit": limit})
        releases = self._admin.request("GET", path, None, options).get("releases") or []
        return AppReleaseList(releases=releases)

    def create_app_release(
        self,
        project_id: str,
        environment_id: str,
        body: AppReleaseCreateRequest,
        options: AdminRequestOptions | None = None,
    ) -> AppRelease:
        """Create a pending release from its manifest; upload each file, verify, then promote."""
        path = f"{_environment_path(project_id, environment_id)}/releases"
        return _app_release(self._admin.request("POST", path, dict(body), options))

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
        return cast(
            AppReleaseUploadedFile,
            self._admin.upload("POST", path, data, "application/octet-stream", options),
        )

    def verify_app_release(
        self, project_id: str, environment_id: str, release_id: str, options: AdminRequestOptions | None = None
    ) -> AppRelease:
        """Read every file back and mark the release verified when all match the manifest."""
        path = _release_path(project_id, environment_id, release_id) + "/verify"
        return _app_release(self._admin.request("POST", path, None, options))

    def promote_app_release(
        self, project_id: str, environment_id: str, release_id: str, options: AdminRequestOptions | None = None
    ) -> AppReleasePromotion:
        """Serve a verified release on the environment's host."""
        path = _release_path(project_id, environment_id, release_id) + "/promote"
        return cast(AppReleasePromotion, self._admin.request("POST", path, None, options))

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
        return cast(AuthProjectBrandLogo, self._admin.upload("POST", path, body, content_type, options))

    def clear_brand_logo(
        self, project_id: str, environment_id: str, options: AdminRequestOptions | None = None
    ) -> None:
        self._admin.request("DELETE", f"{_environment_path(project_id, environment_id)}/brand/logo", None, options)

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
        return cast(AuthProjectBrandLogo, self._admin.upload("POST", path, body, content_type, options))

    def clear_brand_favicon(
        self, project_id: str, environment_id: str, options: AdminRequestOptions | None = None
    ) -> None:
        self._admin.request("DELETE", f"{_environment_path(project_id, environment_id)}/brand/favicon", None, options)

    def create_app(self, body: AppCreateRequest, options: AdminRequestOptions | None = None) -> AppCreation:
        """Create a hosted app; a repeat with the same Idempotency-Key replays the first receipt."""
        return cast(AppCreation, self._admin.request("POST", "/apps", dict(body), _require_idempotency_key(options)))

    def list_apps(self, after: str | None = None, options: AdminRequestOptions | None = None) -> AppListResponse:
        """One page of the caller's apps; pass the previous page's ``nextAfter`` as ``after``."""
        path = "/apps" + ("?" + urllib.parse.urlencode({"after": after}) if after else "")
        response = self._admin.request("GET", path, None, options)
        page = AppListResponse(apps=response.get("apps") or [])
        if isinstance(response.get("nextAfter"), str):
            page["nextAfter"] = response["nextAfter"]
        return page

    def get_app(self, slug: str, options: AdminRequestOptions | None = None) -> AppOverview:
        return cast(AppOverview, self._admin.request("GET", _app_path(slug), None, options))

    def create_app_deploy_credential(
        self, slug: str, options: AdminRequestOptions | None = None
    ) -> AppDeployCredential:
        """Mint a CI credential for the app's release routes; store its secret now."""
        return cast(
            AppDeployCredential, self._admin.request("POST", f"{_app_path(slug)}/deploy-credentials", None, options)
        )

    def list_app_deploy_credentials(
        self, slug: str, options: AdminRequestOptions | None = None
    ) -> AppDeployCredentialList:
        response = self._admin.request("GET", f"{_app_path(slug)}/deploy-credentials", None, options)
        return AppDeployCredentialList(credentials=response.get("credentials") or [])

    def delete_app_deploy_credential(
        self, slug: str, client_id: str, options: AdminRequestOptions | None = None
    ) -> None:
        path = f"{_app_path(slug)}/deploy-credentials/{urllib.parse.quote(client_id, safe='')}"
        self._admin.request("DELETE", path, None, options)

    def create_purchase_handoff_credential(
        self, slug: str, options: AdminRequestOptions | None = None
    ) -> PurchaseHandoffCredential:
        """Mint a credential for the app's purchase handoffs; store its secret now."""
        return cast(
            PurchaseHandoffCredential,
            self._admin.request("POST", f"{_app_path(slug)}/purchase-handoff-credentials", None, options),
        )

    def list_purchase_handoff_credentials(
        self, slug: str, options: AdminRequestOptions | None = None
    ) -> PurchaseHandoffCredentialList:
        response = self._admin.request("GET", f"{_app_path(slug)}/purchase-handoff-credentials", None, options)
        return PurchaseHandoffCredentialList(credentials=response.get("credentials") or [])

    def delete_purchase_handoff_credential(
        self, slug: str, client_id: str, options: AdminRequestOptions | None = None
    ) -> None:
        path = f"{_app_path(slug)}/purchase-handoff-credentials/{urllib.parse.quote(client_id, safe='')}"
        self._admin.request("DELETE", path, None, options)

    def list_app_server_credentials(
        self, slug: str, options: AdminRequestOptions | None = None
    ) -> AppServerCredentialList:
        response = self._admin.request("GET", f"{_app_path(slug)}/server-credentials", None, options)
        return AppServerCredentialList(credentials=response.get("credentials") or [])

    def create_app_server_credential(
        self,
        slug: str,
        request: CreateEnvironmentServerCredentialRequest,
        options: AdminRequestOptions | None = None,
    ) -> AppServerCredential:
        """Mint a credential for the app's own server, holding only the chosen services. Secret is shown once."""
        path = f"{_app_path(slug)}/server-credentials"
        return _wire_decode(AppServerCredential, self._admin.request("POST", path, dict(request), options))

    def update_app_server_credential(
        self,
        slug: str,
        client_id: str,
        request: UpdateEnvironmentServerCredentialRequest,
        options: AdminRequestOptions | None = None,
    ) -> EnvironmentServerCredentialSummary:
        """Replace the services an app server credential may use; its secret stays the same."""
        path = f"{_app_path(slug)}/server-credentials/{_segment(client_id)}"
        return _wire_decode(
            EnvironmentServerCredentialSummary, self._admin.request("PATCH", path, dict(request), options)
        )

    def audit_app_server_credential_scopes(
        self, options: AdminRequestOptions | None = None
    ) -> AppServerCredentialScopeAudit:
        """Report every company's live server credentials whose scopes are empty or unreadable.

        Read-only, and only for Custd platform operators.
        """
        return _wire_decode(
            AppServerCredentialScopeAudit,
            self._admin.request("GET", "/platform/app-server-credentials/scope-audit", None, options),
        )

    def delete_app_server_credential(
        self, slug: str, client_id: str, options: AdminRequestOptions | None = None
    ) -> None:
        """Remove a server credential; repeating a delete that failed part-way finishes it."""
        path = f"{_app_path(slug)}/server-credentials/{urllib.parse.quote(client_id, safe='')}"
        self._admin.request("DELETE", path, None, options)

    def replace_app_server_credential(
        self, slug: str, client_id: str, options: AdminRequestOptions | None = None
    ) -> EnvironmentServerCredential:
        """Atomically replace an app server credential and delete the old OAuth client.

        The new secret is in this response only.
        """
        path = f"{_app_path(slug)}/server-credentials/{urllib.parse.quote(client_id, safe='')}/replace"
        return cast(EnvironmentServerCredential, self._admin.request("POST", path, None, options))

    def list_environment_server_credentials(
        self, environment_id: str, options: AdminRequestOptions | None = None
    ) -> EnvironmentServerCredentialList:
        """List active server credentials bound to a project environment (with or without an app)."""
        response = self._admin.request("GET", _environment_server_credentials_path(environment_id), None, options)
        return EnvironmentServerCredentialList(credentials=response.get("credentials") or [])

    def create_environment_server_credential(
        self,
        environment_id: str,
        request: CreateEnvironmentServerCredentialRequest,
        options: AdminRequestOptions | None = None,
    ) -> EnvironmentServerCredential:
        """Create an environment server credential holding only the chosen services. Secret is shown once."""
        return cast(
            EnvironmentServerCredential,
            self._admin.request("POST", _environment_server_credentials_path(environment_id), dict(request), options),
        )

    def update_environment_server_credential(
        self,
        environment_id: str,
        client_id: str,
        request: UpdateEnvironmentServerCredentialRequest,
        options: AdminRequestOptions | None = None,
    ) -> EnvironmentServerCredentialSummary:
        """Replace the selected services and scopes on an environment server credential."""
        path = f"{_environment_server_credentials_path(environment_id)}/{urllib.parse.quote(client_id, safe='')}"
        return cast(
            EnvironmentServerCredentialSummary,
            self._admin.request("PATCH", path, dict(request), options),
        )

    def delete_environment_server_credential(
        self, environment_id: str, client_id: str, options: AdminRequestOptions | None = None
    ) -> None:
        """Delete an environment server credential and its OAuth client."""
        path = f"{_environment_server_credentials_path(environment_id)}/{urllib.parse.quote(client_id, safe='')}"
        self._admin.request("DELETE", path, None, options)

    def replace_environment_server_credential(
        self, environment_id: str, client_id: str, options: AdminRequestOptions | None = None
    ) -> EnvironmentServerCredential:
        """Atomically replace an environment server credential and delete the old OAuth client.

        The new secret is in this response only.
        """
        base = _environment_server_credentials_path(environment_id)
        path = f"{base}/{urllib.parse.quote(client_id, safe='')}/replace"
        return cast(EnvironmentServerCredential, self._admin.request("POST", path, None, options))

    def record_app_audit_events(self, slug: str, batch: AppAuditEventBatch) -> AppWriteResult:
        """Record the app's audit events. Call it with the app's server credential."""
        return cast(AppWriteResult, self._admin.request("POST", f"{_app_path(slug)}/audit-events", dict(batch)))

    def record_app_usage(self, slug: str, batch: AppUsageBatch) -> AppWriteResult:
        """Record the app's usage facts. Call it with the app's server credential."""
        return cast(AppWriteResult, self._admin.request("POST", f"{_app_path(slug)}/usage", dict(batch)))

    def check_app_principal_authority(
        self, slug: str, request: AppPrincipalAuthorityRequest
    ) -> AppPrincipalAuthorityDecision:
        """Ask whether a principal is still an enabled member of the organisation with app access.

        Call it with the app's server credential. An error means Custd could not answer, never a
        refusal.
        """
        path = f"{_app_path(slug)}/principal-authority"
        return cast(AppPrincipalAuthorityDecision, self._admin.request("POST", path, dict(request)))

    def publish_app_realtime_changes(
        self,
        slug: str,
        batch: AppRealtimePublishBatch,
        options: AdminRequestOptions | None = None,
    ) -> AppRealtimePublishResult:
        """Publish channel revision changes for the app.

        Call it with the app's server credential holding ``apps.realtime.publish``.
        """
        path = f"/api/v1/app-realtime/{_segment(slug)}/changes"
        return _wire_decode(
            AppRealtimePublishResult,
            _wire_request(self._admin, "POST", path, body=dict(batch), options=options),
        )

    def create_app_realtime_grant(
        self,
        slug: str,
        request: AppRealtimeGrantRequest,
        options: AdminRequestOptions | None = None,
    ) -> AppRealtimeGrant:
        """Mint a short-lived listen-only grant for up to 16 channels.

        Call it with the app's server credential holding ``apps.realtime.publish``.
        """
        path = f"/api/v1/app-realtime/{_segment(slug)}/grants"
        return _wire_decode(
            AppRealtimeGrant,
            _wire_request(self._admin, "POST", path, body=dict(request), options=options),
        )

    def get_app_realtime_status(
        self,
        slug: str,
        options: AdminRequestOptions | None = None,
    ) -> AppRealtimeStatus:
        """Read visible realtime live-update state for the app."""
        path = f"/api/v1/app-realtime/{_segment(slug)}/status"
        return _wire_decode(
            AppRealtimeStatus,
            _wire_request(self._admin, "GET", path, options=options),
        )

    def create_app_processing_job(
        self,
        slug: str,
        request: AppProcessingCreateJobRequest,
        options: AdminRequestOptions | None = None,
    ) -> AppProcessingJob:
        """Submit a file in an organisation for asynchronous asset processing."""
        path = f"/api/v1/app-processing/{_segment(slug)}/jobs"
        return _wire_decode(
            AppProcessingJob,
            _wire_request(self._admin, "POST", path, body=dict(request), options=options),
        )

    def list_app_processing_jobs(
        self,
        slug: str,
        organisation_id: str,
        options: AdminRequestOptions | None = None,
        *,
        limit: int | None = None,
        offset: int | None = None,
    ) -> AppProcessingJobList:
        """List processing jobs for an organisation."""
        params: dict[str, str] = {"organisationId": organisation_id}
        if limit is not None:
            params["limit"] = str(limit)
        if offset is not None:
            params["offset"] = str(offset)
        query = urllib.parse.urlencode(params)
        path = f"/api/v1/app-processing/{_segment(slug)}/jobs?{query}"
        return _wire_decode(
            AppProcessingJobList,
            _wire_request(self._admin, "GET", path, options=options),
        )

    def get_app_processing_job(
        self,
        slug: str,
        job_id: str,
        organisation_id: str,
        options: AdminRequestOptions | None = None,
    ) -> AppProcessingJob:
        """Fetch one processing job by UUID for an organisation."""
        query = urllib.parse.urlencode({"organisationId": organisation_id})
        path = f"/api/v1/app-processing/{_segment(slug)}/jobs/{_segment(job_id)}?{query}"
        return _wire_decode(
            AppProcessingJob,
            _wire_request(self._admin, "GET", path, options=options),
        )

    def get_app_processing_status(
        self,
        slug: str,
        options: AdminRequestOptions | None = None,
    ) -> AppProcessingStatus:
        """Read visible asset-processing readiness and worker count for an app."""
        path = f"/api/v1/app-processing/{_segment(slug)}/status"
        return _wire_decode(
            AppProcessingStatus,
            _wire_request(self._admin, "GET", path, options=options),
        )

    def merge_app_processing_candidates(
        self,
        slug: str,
        request: AppProcessingMergeCandidatesRequest,
        options: AdminRequestOptions | None = None,
    ) -> AppProcessingJob:
        """Record a merged candidate provenance result for split selection."""
        path = f"/api/v1/app-processing/{_segment(slug)}/candidates/merge"
        return _wire_decode(
            AppProcessingJob,
            _wire_request(self._admin, "POST", path, body=dict(request), options=options),
        )

    def get_app_processing_config(
        self,
        slug: str,
        options: AdminRequestOptions | None = None,
    ) -> AppProcessingConfig:
        """Read per-app processing configuration (vision opt-in, cap, categories)."""
        path = f"/api/v1/app-processing/{_segment(slug)}/config"
        return _wire_decode(
            AppProcessingConfig,
            _wire_request(self._admin, "GET", path, options=options),
        )

    def update_app_processing_config(
        self,
        slug: str,
        request: UpdateAppProcessingConfigRequest,
        options: AdminRequestOptions | None = None,
    ) -> AppProcessingConfig:
        """Update per-app processing configuration."""
        path = f"/api/v1/app-processing/{_segment(slug)}/config"
        return _wire_decode(
            AppProcessingConfig,
            _wire_request(self._admin, "PUT", path, body=dict(request), options=options),
        )

    def get_app_processing_usage(
        self,
        slug: str,
        *,
        month: str | None = None,
        organisation_id: str | None = None,
        options: AdminRequestOptions | None = None,
    ) -> AppProcessingUsage:
        """Read monthly processing spend, cap, and job counts."""
        path = f"/api/v1/app-processing/{_segment(slug)}/usage"
        return _wire_decode(
            AppProcessingUsage,
            _wire_request(
                self._admin,
                "GET",
                path,
                query={"month": month, "organisationId": organisation_id},
                options=options,
            ),
        )

    def import_application_principals(
        self,
        project_id: str,
        environment_id: str,
        request: PrincipalImportRequest,
        options: AdminRequestOptions | None = None,
    ) -> PrincipalImportResponse:
        """Bulk-import application principals into an environment."""
        path = f"{_environment_path(project_id, environment_id)}/principals/import"
        return _wire_decode(
            PrincipalImportResponse,
            self._admin.request("POST", path, dict(request), options),
        )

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

    def update_auth_project_organisation(
        self,
        project_id: str,
        environment_id: str,
        organisation_id: str,
        request: AuthProjectOrganisationUpdateRequest,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectEnvironmentOrganisation:
        """Update mutable policy settings (such as ``mfaRequired``) on one organisation."""
        path = f"{_environment_path(project_id, environment_id)}/organisations/{_segment(organisation_id)}"
        return _wire_decode(
            AuthProjectEnvironmentOrganisation,
            self._admin.request("PATCH", path, dict(request), options),
        )

    def get_auth_project_account_webhook(
        self,
        project_id: str,
        environment_id: str,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectAccountWebhook:
        """Read the environment's account-change webhook configuration."""
        path = f"{_environment_path(project_id, environment_id)}/account-webhooks"
        return _wire_decode(
            AuthProjectAccountWebhook,
            self._admin.request("GET", path, None, options),
        )

    def upsert_auth_project_account_webhook(
        self,
        project_id: str,
        environment_id: str,
        request: AuthProjectAccountWebhookUpsertRequest,
        options: AdminRequestOptions | None = None,
    ) -> AuthProjectAccountWebhook:
        """Create or update the environment's account-change webhook configuration."""
        path = f"{_environment_path(project_id, environment_id)}/account-webhooks"
        return _wire_decode(
            AuthProjectAccountWebhook,
            self._admin.request("PUT", path, dict(request), options),
        )

    def remove_hosted_app_only(self, slug: str, options: AdminRequestOptions | None = None) -> HostedAppRemoval:
        """Remove an app's hosting; the answer says what was removed and what was kept."""
        return _wire_decode(
            HostedAppRemoval, self._admin.request("DELETE", f"{_app_path(slug)}/hosting", None, options)
        )

    def pause_app(self, slug: str, options: AdminRequestOptions | None = None) -> AppSummary:
        return self._app_action(slug, "pause", None, options)

    def resume_app(self, slug: str, options: AdminRequestOptions | None = None) -> AppSummary:
        return self._app_action(slug, "resume", None, options)

    def repair_app(self, slug: str, options: AdminRequestOptions | None = None) -> AppSummary:
        return self._app_action(slug, "repair", None, options)

    def set_app_sign_in(
        self, slug: str, body: AppSignInRequest, options: AdminRequestOptions | None = None
    ) -> AppSummary:
        """Change who may sign in; off pauses login and keeps accounts and the directory."""
        return self._app_action(slug, "sign-in", dict(body), options)

    def set_app_native_sign_in(
        self, slug: str, body: AppNativeSignInRequest, options: AdminRequestOptions | None = None
    ) -> AppSummary:
        """Declare or remove the app's native sign-in client for desktop and CLI clients."""
        return self._app_action(slug, "native-sign-in", dict(body), options)

    def list_client_releases(
        self,
        project_id: str,
        environment_id: str,
        limit: int | None = None,
        options: AdminRequestOptions | None = None,
    ) -> ClientReleaseList:
        """List the environment's downloadable client releases, newest first."""
        path = _client_releases_path(project_id, environment_id)
        if limit is not None:
            path += "?" + urllib.parse.urlencode({"limit": limit})
        releases = self._admin.request("GET", path, None, options).get("releases") or []
        return ClientReleaseList(releases=releases)

    def create_client_release(
        self,
        project_id: str,
        environment_id: str,
        body: CreateClientReleaseRequest,
        options: AdminRequestOptions | None = None,
    ) -> ClientRelease:
        """Create a pending downloadable client release from its manifest."""
        path = _client_releases_path(project_id, environment_id)
        return cast(ClientRelease, self._admin.request("POST", path, dict(body), options))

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
            + _path_segment(os_name)
            + "/"
            + _path_segment(arch)
            + "/"
            + _path_segment(name)
        )
        return cast(
            ClientReleaseUploadedFile,
            self._admin.upload("POST", path, data, "application/octet-stream", options),
        )

    def verify_client_release(
        self, project_id: str, environment_id: str, release_id: str, options: AdminRequestOptions | None = None
    ) -> ClientRelease:
        """Read every file back and mark the release verified when all match the manifest."""
        path = _client_release_path(project_id, environment_id, release_id) + "/verify"
        return cast(ClientRelease, self._admin.request("POST", path, None, options))

    def withdraw_client_release(
        self, project_id: str, environment_id: str, release_id: str, options: AdminRequestOptions | None = None
    ) -> ClientRelease:
        """Stop offering a withdrawn release; latest falls back to the newest good version."""
        path = _client_release_path(project_id, environment_id, release_id) + "/withdraw"
        return cast(ClientRelease, self._admin.request("POST", path, None, options))

    def _app_action(
        self, slug: str, action: str, body: dict[str, Any] | None, options: AdminRequestOptions | None
    ) -> AppSummary:
        path = f"{_app_path(slug)}/{action}"
        return cast(AppSummary, self._admin.request("POST", path, body, _require_idempotency_key(options)))

    def _domain_request(
        self,
        method: str,
        project_id: str,
        environment_id: str,
        suffix: str,
        body: dict[str, Any] | None,
        options: AdminRequestOptions | None,
    ) -> AuthDomainBinding:
        path = f"{_environment_path(project_id, environment_id)}/domain{suffix}"
        return cast(AuthDomainBinding, self._admin.request(method, path, body, options))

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


def _segment(value: str) -> str:
    """Escape one path segment so a caller-supplied identifier cannot reshape the path."""
    return urllib.parse.quote(value, safe="")


def _environment_path(project_id: str, environment_id: str) -> str:
    """Address one environment under one project."""
    return f"/auth-projects/{_segment(project_id)}/environments/{_segment(environment_id)}"


def _application_principal_path(project_id: str, environment_id: str, directory_id: str, provider_subject: str) -> str:
    return (
        f"/auth-projects/{_segment(project_id)}"
        f"/environments/{_segment(environment_id)}"
        f"/directories/{_segment(directory_id)}"
        f"/principals/{_segment(provider_subject)}"
    )


def _principal_target_path(target: ApplicationPrincipalTarget) -> str:
    return _application_principal_path(
        target["projectId"], target["environmentId"], target["directoryId"], target["providerSubject"]
    )


def _require_idempotency_key(options: AdminRequestOptions | None) -> AdminRequestOptions:
    """Reject an empty key on the routes Custd makes retry-safe.

    A caller gets one clear error instead of a service 400.
    """
    key = (options or {}).get("idempotency_key")
    if not isinstance(key, str) or key.strip() == "":
        raise ValueError("custd: auth-project idempotency key is required")
    return options or {}


def _principal_audiences_path(target: ApplicationPrincipalTarget) -> str:
    # Same provider-subject identity; audience routes carry directoryId outside the path.
    return (
        _environment_path(target["projectId"], target["environmentId"])
        + f"/principals/{_segment(target['providerSubject'])}/audiences"
    )


def _release_path(project_id: str, environment_id: str, release_id: str) -> str:
    return f"{_environment_path(project_id, environment_id)}/releases/{_segment(release_id)}"


def _client_releases_path(project_id: str, environment_id: str) -> str:
    return f"{_environment_path(project_id, environment_id)}/client-releases"


def _client_release_path(project_id: str, environment_id: str, release_id: str) -> str:
    return f"{_client_releases_path(project_id, environment_id)}/{_segment(release_id)}"


def _path_segment(value: str) -> str:
    return urllib.parse.quote(value, safe="")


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


def _app_path(slug: str) -> str:
    return f"/apps/{urllib.parse.quote(slug, safe='')}"


def _environment_server_credentials_path(environment_id: str) -> str:
    trimmed = environment_id.strip()
    if not trimmed:
        raise ValueError("custd: environment_id is required")
    return f"/environments/{urllib.parse.quote(trimmed, safe='')}/server-credentials"


def _app_release(release: dict[str, Any]) -> AppRelease:
    """Decode a release; the server encodes an empty manifest file list as JSON null."""
    manifest = release.get("manifest")
    if isinstance(manifest, dict):
        manifest["files"] = manifest.get("files") or []
    return cast(AppRelease, release)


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
