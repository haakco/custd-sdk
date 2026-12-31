import { type ApiRequester, type RequestOptions } from "./request.js";
import type { AppDiscoveryDocument, ApplicationProfileAddress, CurrentAppProfileUpdate } from "./shared-types.js";
/** Act on auth directory action. */
export type AuthProjectDirectoryAction = "enable" | "pause" | "resume" | "release";
/** Add contact email request. */
export type AddContactEmailRequest = {
    email: string;
};
/** Add contact phone request. */
export type AddContactPhoneRequest = {
    phone: string;
    region?: string;
};
/** App audit event. */
export type AppAuditEvent = {
    /** The app's id for this event. Same content: duplicate; other content: 409. */
    eventId: string;
    /** Lowercase dot-separated name. Stored as app.<action>. At most 64 characters. */
    action: string;
    /** Lowercase dot-separated name. Stored as app.<resourceType>. At most 64 characters. */
    resourceType: string;
    outcome: AppAuditOutcome;
    /** When it happened. At most 31 days old and 5 minutes ahead. */
    occurredAt: string;
    /** Optional pseudonymous end-user subject id (no PII). At most 128 characters. */
    actorSubject?: string;
    /** Optional changed field names only. No values or PII. At most 32 items. */
    changedFields?: string[];
    /** Optional organisation UUID for org-scoped audit reads. */
    organisationId?: string;
    /** The app's id for the resource. No content or personal data. At most 256 characters. */
    resourceId?: string;
};
/** App audit event batch. */
export type AppAuditEventBatch = {
    /** 1 to 100 items. */
    events: AppAuditEvent[];
};
/** App audit event outcome. */
export declare const APP_AUDIT_OUTCOMES: {
    readonly success: "success";
    readonly failure: "failure";
    readonly denied: "denied";
};
/** App audit event outcome. */
export type AppAuditOutcome = (typeof APP_AUDIT_OUTCOMES)[keyof typeof APP_AUDIT_OUTCOMES];
/** App create request. */
export type AppCreateRequest = {
    /** 1 to 200 characters. */
    name: string;
    purpose?: AppCreateRequestPurpose;
    signIn?: boolean;
};
/** App create request purpose. */
export type AppCreateRequestPurpose = "development" | "production";
/** App creation. */
export type AppCreation = {
    app: AppSummary;
    replayed: boolean;
    trafficReporting: AppTrafficReporting;
};
/** App creation traffic reporting. */
export type AppTrafficReporting = "ready" | "unavailable";
/** App deploy credential list. */
export type AppDeployCredentialList = {
    credentials: AppDeployCredentialSummary[];
};
/** App deploy credential summary. */
export type AppDeployCredentialSummary = {
    clientId: string;
    createdAt: string;
    expiresAt?: string;
};
/** App item environment link. */
export type AuthProjectAppLink = {
    linkUuid: string;
    itemUuid: string;
    kind: AppItemKind;
    role: AppLinkRole;
    createdAt: string;
    /** When the item expires unless it changes; its links stop working then. */
    itemExpiresAt: string;
};
/** App item environment link kind. */
export declare const APP_ITEM_KINDS: {
    readonly measurementProject: "measurement_project";
    readonly linkCollection: "link_collection";
    readonly uncertaintyModel: "uncertainty_model";
};
/** App item environment link kind. */
export type AppItemKind = (typeof APP_ITEM_KINDS)[keyof typeof APP_ITEM_KINDS];
/** App item environment link list. */
export type AuthProjectAppLinkList = {
    links: AuthProjectAppLink[];
};
/** App item environment link role. */
export declare const APP_LINK_ROLES: {
    readonly owner: "owner";
    readonly share: "share";
};
/** App item environment link role. */
export type AppLinkRole = (typeof APP_LINK_ROLES)[keyof typeof APP_LINK_ROLES];
/** App list response. */
export type AppListResponse = {
    apps: AppSummary[];
    nextAfter?: string;
};
/** App native sign in request. */
export type AppNativeSignInRequest = {
    /** At least 0. */
    expectedRevision: number;
    /** At most 32 characters. */
    customScheme?: string;
    /** Omitted means false. */
    enabled?: boolean;
};
/** App overview. */
export type AppOverview = {
    app: AppSummary;
    releaseCount: number;
    ownerLinks: number;
    shareLinks: number;
    latestRelease?: AppReleaseSummary;
};
/** App plan. */
export type AppPlan = {
    id: string;
    environmentId: string;
    planKey: string;
    name: string;
    features: string[];
    limits: Record<string, number>;
    createdAt: string;
    updatedAt: string;
    trialDays: number;
    monthlyPriceCents: number;
    currency: string;
    gracePeriodDays: number;
    failedPaymentAction: string;
};
/** App plan list response. */
export type AppPlanListResponse = {
    environmentId: string;
    plans: AppPlan[];
};
/** App principal authority request. */
export type AppPrincipalAuthorityRequest = {
    /** The organisation the principal acts in. */
    organisationId: string;
    /** The application principal, as its tokens name it. */
    principalId: string;
};
/** App principal authority response. */
export type AppPrincipalAuthorityDecision = {
    authorized: boolean;
    reason: AppPrincipalAuthorityReason;
};
/** App principal authority response reason. */
export declare const APP_PRINCIPAL_AUTHORITY_REASONS: {
    readonly authorized: "authorized";
    readonly notMember: "not_member";
    readonly suspended: "suspended";
    readonly appAccessRevoked: "app_access_revoked";
    readonly unknownPrincipal: "unknown_principal";
};
/** App principal authority response reason. */
export type AppPrincipalAuthorityReason = (typeof APP_PRINCIPAL_AUTHORITY_REASONS)[keyof typeof APP_PRINCIPAL_AUTHORITY_REASONS];
/** App reason. */
export type AppReason = {
    code: AppReasonCode;
    message: string;
};
/** App reason code. */
export declare const APP_REASON_CODES: {
    readonly siteRegistrationIncomplete: "site_registration_incomplete";
    readonly signInNotReady: "sign_in_not_ready";
    readonly directoryRetirementPending: "directory_retirement_pending";
};
/** App reason code. */
export type AppReasonCode = (typeof APP_REASON_CODES)[keyof typeof APP_REASON_CODES];
/** App server credential scope audit item. */
export type AppServerCredentialScopeProblem = {
    companySlug: string;
    clientId: string;
    projectId: string;
    environmentId: string;
    appSlug: string;
    scopes: string[];
    issue: string;
};
/** App server credential scope audit response. */
export type AppServerCredentialScopeAudit = {
    totalChecked: number;
    problemCount: number;
    problems: AppServerCredentialScopeProblem[];
};
/** App sign in request. */
export type AppSignInRequest = {
    mode: AppSignInMode;
    /** At least 0. */
    expectedRevision: number;
};
/** App sign in request mode. */
export declare const APP_SIGN_IN_MODES: {
    readonly off: "off";
    readonly inviteOnly: "invite_only";
    readonly open: "open";
};
/** App sign in request mode. */
export type AppSignInMode = (typeof APP_SIGN_IN_MODES)[keyof typeof APP_SIGN_IN_MODES];
/** App summary. */
export type AppSummary = {
    appId: string;
    slug: string;
    name: string;
    environmentId: string;
    host: string;
    url: string;
    status: AppStatus;
    signIn: boolean;
    activeReleaseId?: string;
    reason?: AppReason;
    servingSince?: string;
    siteUuid?: string;
};
/** App summary status. */
export declare const APP_STATUSES: {
    readonly needsAttention: "needs_attention";
    readonly removalUnfinished: "removal_unfinished";
    readonly live: "live";
    readonly notDeployed: "not_deployed";
    readonly paused: "paused";
    readonly offboarded: "offboarded";
};
/** App summary status. */
export type AppStatus = (typeof APP_STATUSES)[keyof typeof APP_STATUSES];
/** App usage batch. */
export type AppUsageBatch = {
    /** 1 to 200 items. */
    facts: AppUsageFact[];
};
/** App usage fact. */
export type AppUsageFact = {
    /** The app's own id for this fact. A replay with the same values is a duplicate. At least 1. */
    sequence: number;
    /** Lowercase name, such as messages_processed. Shown as app.<slug>.<meter>. At most 64 characters. */
    meter: string;
    /** Unit of the quantity, such as count or bytes. Fixed per meter by its first fact. At most 32 characters. */
    unit: string;
    /** 1 to 1000000000. */
    quantity: number;
    /** When it was measured. At most 31 days old and 5 minutes ahead. */
    occurredAt: string;
};
/** App write result. */
export type AppWriteResult = {
    recorded: number;
    duplicates: number;
};
/** Application identity trait. */
export type ApplicationIdentityTrait = {
    name: string;
    /** The provider's own JSON: a string, number, boolean, object or array. */
    value: unknown;
};
/** Application membership choice. */
export type ApplicationMembershipChoice = {
    organisationId: string;
    organisationSlug: string;
    organisationName: string;
    role: string;
};
/** Application membership context. */
export type ApplicationMembershipContext = {
    projectId: string;
    environmentId: string;
    directoryId: string;
    principalId: string;
    memberships: ApplicationMembershipChoice[];
};
/** Application membership revocation. */
export type ApplicationMembershipRevocation = {
    projectId: string;
    environmentId: string;
    directoryId: string;
    principalId: string;
    organisationId: string;
    removedAt: string;
    removed: boolean;
};
/** Application membership revoke request. */
export type ApplicationMembershipRevokeRequest = {
    organisationId: string;
};
/** Application principal contacts. */
export type ApplicationPrincipalContacts = {
    projectId: string;
    environmentId: string;
    directoryId: string;
    principalId: string;
    emails: ContactEmailPoint[];
    phones: ContactPhonePoint[];
    defaultPhoneRegion?: string;
};
/** Application principal erasure. */
export type ApplicationPrincipalErasure = {
    projectId: string;
    environmentId: string;
    directoryId: string;
    principalId: string;
    status: string;
    revision: number;
    replayed: boolean;
    countsRecorded: boolean;
    invitations: number;
    magicLinks: number;
    memberships: number;
    mappings: number;
    profileValues: number;
    principals: number;
};
/** Application principal erasure request. */
export type ApplicationPrincipalErasureRequest = {
    confirm: boolean;
};
/** Application principal export. */
export type ApplicationPrincipalExport = {
    projectId: string;
    environmentId: string;
    directoryId: string;
    principalId: string;
    enabled: boolean;
    createdAt: string;
    identities: ApplicationPrincipalIdentityExport[];
    memberships: ApplicationPrincipalMembershipView[];
    profileValues: ApplicationPrincipalProfileValueView[];
    emails?: ContactEmailPoint[];
    phones?: ContactPhonePoint[];
    profileAddress?: ApplicationProfileAddress;
};
/** Application principal identity export. */
export type ApplicationPrincipalIdentityExport = {
    providerIssuer: string;
    providerSubject: string;
    traitsStatus: ApplicationIdentityTraitsStatus;
    traits: ApplicationIdentityTrait[];
};
/** Application principal identity export traits status. */
export type ApplicationIdentityTraitsStatus = "included" | "incomplete" | "identity_absent" | "directory_unavailable" | "provider_unreadable";
/** Application principal list item. */
export type ApplicationPrincipalListItem = {
    principalId: string;
    directoryId: string;
    providerSubject: string;
    enabled: boolean;
};
/** Application principal list response. */
export type ApplicationPrincipalListResponse = {
    principals: ApplicationPrincipalListItem[];
    nextCursor?: string;
};
/** Application principal membership view. */
export type ApplicationPrincipalMembershipView = {
    organisationId: string;
    organisationSlug: string;
    organisationName: string;
    role: ApplicationPrincipalMembershipViewRole;
    createdAt: string;
    removedAt?: string;
};
/** Application principal membership view role. */
export type ApplicationPrincipalMembershipViewRole = "administrator" | "member" | "viewer";
/** Application principal profile. */
export type ApplicationPrincipalProfile = {
    projectId: string;
    environmentId: string;
    directoryId: string;
    principalId: string;
    fields: ApplicationProfileField[];
    missingRequired: string[];
    phoneNumberVerified: boolean;
    address?: ApplicationProfileAddress;
};
/** Application principal profile value view. */
export type ApplicationPrincipalProfileValueView = {
    fieldKey: string;
    value: string;
};
/** Application principal suspension. */
export type ApplicationPrincipalSuspension = {
    projectId: string;
    environmentId: string;
    directoryId: string;
    principalId: string;
    enabled: boolean;
    sessionsRevoked: number;
    revision: number;
    replayed: boolean;
};
/** Application profile field. */
export type ApplicationProfileField = {
    fieldKey: string;
    present: boolean;
    required: boolean;
    editableBy: ApplicationProfileFieldEditableBy;
    editable: boolean;
    value?: string;
};
/** Application profile field editable by. */
export type ApplicationProfileFieldEditableBy = "user" | "provider" | "administrator";
/** Application session. */
export type ApplicationSession = {
    sessionId: string;
    active: boolean;
    authenticatedAt?: string;
    authenticatorAssuranceLevel?: string;
    expiresAt?: string;
    issuedAt?: string;
};
/** Application session inventory. */
export type ApplicationSessionInventory = {
    projectId: string;
    environmentId: string;
    directoryId: string;
    principalId: string;
    sessions: ApplicationSession[];
};
/** Application session revocation. */
export type ApplicationSessionRevocation = {
    projectId: string;
    directoryId: string;
    principalId: string;
    revoked: number;
    sessionId?: string;
};
/** Application session revoke request. */
export type ApplicationSessionRevokeRequest = {
    sessionId: string;
};
/** Application sessions revoke all request. */
export type ApplicationSessionsRevokeAllRequest = {
    confirm: boolean;
};
/** Audience binding. */
export type AuthProjectAudienceBinding = {
    audience: string;
    redirectUris: string[];
    allowedOrigins: string[];
    postLogoutRedirectUris?: string[];
    /** Omitted means false. */
    publicClient?: boolean;
};
/** Audience grant. */
export type AudienceGrant = {
    principalId: string;
    organisationId: string;
    audience: string;
    granted: boolean;
    managed: boolean;
};
/** Audience grant request. */
export type AudienceGrantRequest = {
    directoryId: string;
    /** 3 to 200 characters. */
    audience: string;
    organisationId: string;
};
/** Auth deletion site. */
export type AuthDeletionSite = {
    siteUuid: string;
    name: string;
    environmentId: string;
    errorIssues: number;
};
/** Auth domain binding. */
export type AuthProjectDomainBinding = {
    environmentId: string;
    host: string;
    issuer: string;
    status: AuthProjectDomainStatus;
    lifecycle: AuthProjectDomainLifecycle;
    intentRevision: number;
    images: AuthProjectDomainImages;
    createdAt: string;
    certificateExpiresAt?: string;
    dnsTarget?: string;
    observedAt?: string;
    setup?: AuthDomainSetup;
    slotRef?: string;
};
/** Auth domain binding lifecycle. */
export declare const AUTH_PROJECT_DOMAIN_LIFECYCLES: {
    readonly unclaimed: "unclaimed";
    readonly admitted: "admitted";
    readonly paused: "paused";
    readonly retiring: "retiring";
    readonly retired: "retired";
};
/** Auth domain binding lifecycle. */
export type AuthProjectDomainLifecycle = (typeof AUTH_PROJECT_DOMAIN_LIFECYCLES)[keyof typeof AUTH_PROJECT_DOMAIN_LIFECYCLES];
/** Auth domain binding status. */
export declare const AUTH_PROJECT_DOMAIN_STATUSES: {
    readonly pending: "pending";
    readonly active: "active";
    readonly proofWithdrawn: "proof-withdrawn";
    readonly dnsRemoved: "dns-removed";
    readonly disabled: "disabled";
    readonly releasing: "releasing";
    readonly retired: "retired";
};
/** Auth domain binding status. */
export type AuthProjectDomainStatus = (typeof AUTH_PROJECT_DOMAIN_STATUSES)[keyof typeof AUTH_PROJECT_DOMAIN_STATUSES];
/** Auth domain image override set request. */
export type AuthProjectDomainImageOverrideRequest = {
    component: AuthProjectDomainImageComponent;
    imageDigest: string;
    incidentReference: string;
    expiresAt: string;
};
/** Auth domain image override set request component. */
export declare const AUTH_PROJECT_DOMAIN_IMAGE_COMPONENTS: {
    readonly gateway: "gateway";
    readonly hydra: "hydra";
};
/** Auth domain image override set request component. */
export type AuthProjectDomainImageComponent = (typeof AUTH_PROJECT_DOMAIN_IMAGE_COMPONENTS)[keyof typeof AUTH_PROJECT_DOMAIN_IMAGE_COMPONENTS];
/** Auth domain image override status. */
export type AuthProjectDomainImageOverride = {
    component: AuthProjectDomainImageComponent;
    imageDigest: string;
    incidentReference: string;
    actorKind: string;
    receiptId: string;
    state: AuthProjectDomainImageOverrideState;
    setAt: string;
    expiresAt: string;
    actorSubject?: string;
    endedAt?: string;
    endedBy?: string;
};
/** Auth domain image override status state. */
export type AuthProjectDomainImageOverrideState = "active" | "cleared" | "expired";
/** Auth domain image set. */
export type AuthProjectDomainImageSet = {
    gateway?: string;
    hydra?: string;
};
/** Auth domain images. */
export type AuthProjectDomainImages = {
    expected: AuthProjectDomainImageSet;
    running: AuthProjectDomainImageSet;
    source: AuthProjectDomainImageSource;
    convergence: AuthProjectDomainConvergence;
    override?: AuthProjectDomainImageOverride;
};
/** Auth domain images convergence. */
export declare const AUTH_PROJECT_DOMAIN_CONVERGENCES: {
    readonly converged: "converged";
    readonly drifted: "drifted";
    readonly notRunning: "not-running";
    readonly unverified: "unverified";
    readonly rollingOut: "rolling-out";
};
/** Auth domain images convergence. */
export type AuthProjectDomainConvergence = (typeof AUTH_PROJECT_DOMAIN_CONVERGENCES)[keyof typeof AUTH_PROJECT_DOMAIN_CONVERGENCES];
/** Auth domain images source. */
export declare const AUTH_PROJECT_DOMAIN_IMAGE_SOURCES: {
    readonly releaseDefault: "release-default";
    readonly override: "override";
    readonly undeclared: "undeclared";
};
/** Auth domain images source. */
export type AuthProjectDomainImageSource = (typeof AUTH_PROJECT_DOMAIN_IMAGE_SOURCES)[keyof typeof AUTH_PROJECT_DOMAIN_IMAGE_SOURCES];
/** Auth domain setup. */
export type AuthDomainSetup = {
    state: AuthDomainSetupState;
    slow: boolean;
    startedAt: string;
    steps: AuthDomainSetupStep[];
    finishedAt?: string;
    users?: AuthDomainSetupUsers;
};
/** Auth domain setup state. */
export declare const AUTH_DOMAIN_SETUP_STATES: {
    readonly inProgress: "in_progress";
    readonly ready: "ready";
    readonly failed: "failed";
};
/** Auth domain setup state. */
export type AuthDomainSetupState = (typeof AUTH_DOMAIN_SETUP_STATES)[keyof typeof AUTH_DOMAIN_SETUP_STATES];
/** Auth domain setup step. */
export type AuthDomainSetupStep = {
    name: AuthDomainSetupStepName;
    state: AuthDomainSetupStepState;
    finishedAt?: string;
    reason?: AuthDomainSetupStepReason;
    startedAt?: string;
};
/** Auth domain setup step name. */
export declare const AUTH_DOMAIN_SETUP_STEP_NAMES: {
    readonly directory: "directory";
    readonly service: "service";
    readonly address: "address";
    readonly loginPage: "login_page";
};
/** Auth domain setup step name. */
export type AuthDomainSetupStepName = (typeof AUTH_DOMAIN_SETUP_STEP_NAMES)[keyof typeof AUTH_DOMAIN_SETUP_STEP_NAMES];
/** Auth domain setup step reason. */
export declare const AUTH_DOMAIN_SETUP_STEP_REASONS: {
    readonly capacityUnavailable: "capacity_unavailable";
    readonly directoryUnavailable: "directory_unavailable";
    readonly serviceUnavailable: "service_unavailable";
    readonly dnsRecordMissing: "dns_record_missing";
    readonly certificatePending: "certificate_pending";
    readonly loginPageUnreachable: "login_page_unreachable";
    readonly previousServiceRestoring: "previous_service_restoring";
    readonly previousServiceErasing: "previous_service_erasing";
};
/** Auth domain setup step reason. */
export type AuthDomainSetupStepReason = (typeof AUTH_DOMAIN_SETUP_STEP_REASONS)[keyof typeof AUTH_DOMAIN_SETUP_STEP_REASONS];
/** Auth domain setup step state. */
export declare const AUTH_DOMAIN_SETUP_STEP_STATES: {
    readonly waiting: "waiting";
    readonly inProgress: "in_progress";
    readonly done: "done";
    readonly failed: "failed";
};
/** Auth domain setup step state. */
export type AuthDomainSetupStepState = (typeof AUTH_DOMAIN_SETUP_STEP_STATES)[keyof typeof AUTH_DOMAIN_SETUP_STEP_STATES];
/** Auth domain setup users. */
export declare const AUTH_DOMAIN_SETUP_USERS: {
    readonly restored: "restored";
    readonly empty: "empty";
};
/** Auth domain setup users. */
export type AuthDomainSetupUsers = (typeof AUTH_DOMAIN_SETUP_USERS)[keyof typeof AUTH_DOMAIN_SETUP_USERS];
/** Auth empty project. */
export type AuthEmptyProject = {
    companyUuid: string | null;
    projectId: string;
    slug: string;
    name: string;
};
/** Auth environment client cleanup. */
export type AuthEnvironmentClientCleanup = {
    status: string;
    clientsRemoved: number;
    errorCategory?: string;
};
/** Auth environment deletion preview. */
export type AuthProjectEnvironmentDeletionPreview = {
    projectId: string;
    environmentId: string;
    slug: string;
    name: string;
    releases: number;
    released: AuthProjectEnvironmentReleasedResources;
    managedSites: AuthDeletionSite[];
    linkedSites: AuthDeletionSite[];
    canDeleteLinkedSites: boolean;
    refusal?: string;
};
/** Auth environment hosting removal. */
export type AuthEnvironmentHostingRemoval = {
    releases: number;
    releaseObjects: number;
    shareCardObjects: number;
    sites: number;
    errorIssues: number;
    requestSummaries: number;
    items: number;
    links: number;
    collectionEntries: number;
    measurementProjects: number;
    meetings: number;
    uncertaintyModels: number;
    alertRules: number;
    alertSubscriptions: number;
    alertWebhooks: number;
    alertDeliveries: number;
};
/** Auth environment hosting withdrawal. */
export type AuthEnvironmentHostingWithdrawal = {
    status: string;
    activeReleases: number;
    sites: number;
    alertRules: number;
    alertDeliveries: number;
    errorCategory?: string;
};
/** Auth environment released resources. */
export type AuthProjectEnvironmentReleasedResources = {
    directories: number;
    organisations: number;
    memberships: number;
    invitations: number;
    audienceBindings: number;
    operations: number;
    profileValues: number;
};
/** Auth environment retained resources. */
export type AuthEnvironmentRetainedResources = {
    directories: number;
    organisations: number;
    memberships: number;
    invitations: number;
    profileValues: number;
    reservedSlots: number;
};
/** Auth project create request. */
export type AuthProjectCreateRequest = {
    /** 3 to 64 characters. */
    slug: string;
    /** 1 to 200 characters. */
    name: string;
    /** 3 to 64 characters. */
    environmentSlug: string;
    identityMode: AuthProjectIdentityMode;
    audienceEntitlementMode: AuthProjectAudienceEntitlementMode;
    purpose?: AuthProjectCreateRequestPurpose;
};
/** Auth project create request audience entitlement mode. */
export type AuthProjectAudienceEntitlementMode = "organisation_membership" | "explicit_grants";
/** Auth project create request identity mode. */
export type AuthProjectIdentityMode = "isolated" | "shared";
/** Auth project create request purpose. */
export type AuthProjectCreateRequestPurpose = "development" | "production";
/** Auth project creation. */
export type AuthProjectCreation = {
    project: AuthProjectSummary;
    operationId: string;
    replayed: boolean;
    runtimeReady: boolean;
};
/** Auth project deletion. */
export type AuthProjectDeletion = {
    projectId: string;
    slug: string;
    name: string;
    released: AuthProjectReleasedResources;
    hosting: AuthProjectHostingRemoval[];
    deletedLinkedSites: AuthDeletionSite[];
    activeSites: AuthDeletionSite[];
};
/** Auth project deletion preview. */
export type AuthProjectDeletionPreview = {
    projectId: string;
    slug: string;
    name: string;
    releases: number;
    released: AuthProjectReleasedResources;
    managedSites: AuthDeletionSite[];
    linkedSites: AuthDeletionSite[];
    canDeleteLinkedSites: boolean;
    refusal?: string;
};
/** Auth project deletion request. */
export type AuthProjectDeletionRequest = {
    /** 1 to 64 characters. */
    confirmSlug: string;
    /** At most 100 items. */
    deleteLinkedSiteUuids?: string[];
};
/** Auth project environment create request. */
export type AuthProjectEnvironmentCreateRequest = {
    /** 3 to 64 characters. */
    slug: string;
    /** 1 to 200 characters. */
    name: string;
    identityMode: AuthProjectIdentityMode;
    audienceEntitlementMode: AuthProjectAudienceEntitlementMode;
    purpose?: AuthProjectEnvironmentCreateRequestPurpose;
};
/** Auth project environment create request purpose. */
export type AuthProjectEnvironmentCreateRequestPurpose = "development" | "production";
/** Auth project environment deletion. */
export type AuthProjectEnvironmentDeletion = {
    projectId: string;
    projectSlug: string;
    environmentId: string;
    slug: string;
    name: string;
    released: AuthProjectEnvironmentReleasedResources;
    hosting: AuthEnvironmentHostingRemoval;
    deletedLinkedSites: AuthDeletionSite[];
    activeSites: AuthDeletionSite[];
};
/** Auth project environment deletion request. */
export type AuthProjectEnvironmentDeletionRequest = {
    /** 1 to 64 characters. */
    confirmSlug: string;
    /** At most 100 items. */
    deleteLinkedSiteUuids?: string[];
};
/** Auth project environment offboard request. */
export type AuthProjectEnvironmentOffboardRequest = {
    /** 1 to 64 characters. */
    confirmSlug: string;
};
/** Auth project environment offboarding. */
export type AuthProjectEnvironmentOffboarding = {
    projectId: string;
    projectSlug: string;
    environmentId: string;
    slug: string;
    name: string;
    clientCleanup: AuthEnvironmentClientCleanup;
    hosting: AuthEnvironmentHostingWithdrawal;
    retained: AuthEnvironmentRetainedResources;
    authorityWithdrawn: boolean;
    loginPaused: boolean;
    revision: number;
};
/** Auth project hosting removal. */
export type AuthProjectHostingRemoval = {
    environmentId: string;
    slug: string;
    removed: AuthEnvironmentHostingRemoval;
};
/** Auth project list response. */
export type AuthProjectListResponse = {
    projects: AuthProjectSummary[];
    emptyProjects: AuthEmptyProject[];
    nextAfter?: string;
};
/** Auth project released resources. */
export type AuthProjectReleasedResources = {
    environments: number;
    directories: number;
    organisations: number;
    memberships: number;
    invitations: number;
    audienceBindings: number;
    operations: number;
};
/** Auth project summary. */
export type AuthProjectSummary = {
    companyUuid: string | null;
    projectId: string;
    slug: string;
    name: string;
    environmentId: string;
    environmentSlug: string;
    purpose: AuthProjectSummaryPurpose;
    identityMode: AuthProjectIdentityMode;
    audienceEntitlementMode: AuthProjectAudienceEntitlementMode;
    defaultPhoneRegion?: string | null;
};
/** Auth project summary purpose. */
export type AuthProjectSummaryPurpose = "development" | "production";
/** Bind auth domain request. */
export type AuthProjectDomainBindRequest = {
    host: string;
};
/** Cache rule. */
export type AppReleaseCacheRule = {
    match: string;
    mode: AppReleaseCacheMode;
};
/** Cache rule mode. */
export type AppReleaseCacheMode = "immutable" | "revalidate" | "short" | "no-store";
/** Capability. */
export type AuthProjectCapability = {
    identityModes: AuthProjectCapabilityIdentityModes[];
    registrationPolicies: AuthProjectCapabilityRegistrationPolicies[];
    profileFieldKeys: string[];
    audienceConstraints: string;
    subjectUniqueness: string;
};
/** Capability identity modes. */
export type AuthProjectCapabilityIdentityModes = "isolated" | "shared";
/** Capability registration policies. */
export type AuthProjectCapabilityRegistrationPolicies = "invite_only" | "open";
/** Change. */
export type AuthProjectChange = {
    field: string;
    before: string;
    after: string;
};
/** Client registration. */
export type AuthProjectClientSyncRegistration = {
    audience: string;
    clientId: string;
    action: AuthProjectClientSyncRegistrationAction;
    reason?: string;
};
/** Client registration action. */
export type AuthProjectClientSyncRegistrationAction = "created" | "updated" | "unchanged" | "removed" | "refused";
/** Client registration status. */
export type AuthProjectClientRegistration = {
    audience: string;
    clientId: string;
    observed: boolean;
};
/** Client release. */
export type ClientRelease = {
    releaseId: string;
    version: string;
    state: ClientReleaseState;
    fileCount: number;
    totalBytes: number;
    createdAt: string;
    manifest: ClientReleaseManifest;
    minimumVersion?: string;
    verifiedAt?: string;
    withdrawnAt?: string;
};
/** Client release file. */
export type ClientReleaseFile = {
    os: string;
    arch: string;
    name: string;
    sha256: string;
    size: number;
};
/** Client release list. */
export type ClientReleaseList = {
    releases: ClientReleaseSummary[];
};
/** Client release manifest. */
export type ClientReleaseManifest = {
    schema: number;
    releaseId: string;
    releaseVersion: string;
    createdAt: string;
    files: ClientReleaseFile[];
    minimumVersion?: string;
};
/** Client release state. */
export type ClientReleaseState = "pending" | "verified" | "withdrawn";
/** Client release summary. */
export type ClientReleaseSummary = {
    releaseId: string;
    version: string;
    state: ClientReleaseState;
    fileCount: number;
    totalBytes: number;
    createdAt: string;
    minimumVersion?: string;
    verifiedAt?: string;
    withdrawnAt?: string;
};
/** Client release uploaded file. */
export type ClientReleaseUploadedFile = {
    os: string;
    arch: string;
    name: string;
    size: number;
    sha256: string;
};
/** Client sync report. */
export type AuthProjectClientSyncReport = {
    environmentId: string;
    revision: number;
    checkedAt: string;
    superseded: boolean;
    clients: AuthProjectClientSyncRegistration[];
    errorCategory?: string;
};
/** Client sync request. */
export type AuthProjectClientSyncRequest = {
    expectedRevision: number;
};
/** Client sync status. */
export type AuthProjectClientSync = {
    clientIds: string[];
    revision: number;
    checkedAt: string;
    current: boolean;
    registrations: AuthProjectClientRegistration[];
    errorCategory?: string;
    issuer?: string;
};
/** Company binding. */
export type AuthProjectCompanyBinding = {
    projectId: string;
    companyUuid: string;
};
/** Contact email point. */
export type ContactEmailPoint = {
    email: string;
    id: string;
    isPrimary: boolean;
    verified: boolean;
    createdAt: string;
    updatedAt: string;
    verificationMethod?: string;
    verifiedAt?: string;
};
/** Contact phone point. */
export type ContactPhonePoint = {
    id: string;
    isPrimary: boolean;
    verified: boolean;
    createdAt: string;
    updatedAt: string;
    e164: string;
    epp?: string;
    international?: string;
    national?: string;
    numberType?: string;
    verificationMethod?: string;
    verifiedAt?: string;
};
/** Create client release request. */
export type CreateClientReleaseRequest = {
    version: string;
    files: ClientReleaseFile[];
    minimumVersion?: string;
};
/** Create key request. */
export type CreateKeyRequest = {
    /** Human-readable key name. 1 to 128 characters. */
    name: string;
    /** Acting user; required for machines. At most 512 characters. */
    actorSubject?: string;
    /** Optional UTC expiration timestamp. */
    expiresAt?: string;
    /** Scopes, each a permission the actor holds. At most 32 items. */
    scopes?: string[];
};
/** Create release request. */
export type AppReleaseCreateRequest = {
    files: AppReleaseFile[];
    /** At most 200 characters. */
    label?: string;
    routing?: AppReleaseRouting;
};
/** Created key response. */
export type CreatedKeyResponse = {
    key: KeySummary;
    /** Secret: never log it. */
    rawKey: string;
};
/** Deploy credential. */
export type AppDeployCredential = {
    clientId: string;
    /** Secret: never log it. */
    clientSecret: string;
    app: string;
    scope: string;
};
/** Desired state. */
export type AuthProjectDesiredState = {
    identityMode: AuthProjectIdentityMode;
    registrationPolicy: AuthProjectDesiredStateRegistrationPolicy;
    audiences: AuthProjectAudienceBinding[];
    accountReturnLabel?: string | null;
    accountReturnUrl?: string | null;
    applicationSessionPolicy?: AuthProjectApplicationSessionPolicy;
    /**
     * The sign-in accent as #rrggbb. Omitted or null keeps the stored accent; "" clears it to the shared
     * default.
     */
    brandAccent?: string | null;
    /** Controls fallback product marks. Omitted or null keeps the stored mode. */
    brandMode?: AuthProjectBrandMode | null;
    /** Selects a fixed realm palette. Omitted or null keeps the stored palette. */
    brandPalette?: AuthProjectBrandPalette | null;
    /**
     * A privacy page at a verified HTTPS application origin. Omitted or null keeps it, and an empty string
     * clears it.
     */
    brandPrivacyUrl?: string | null;
    /**
     * A support page at a verified HTTPS application origin. Omitted or null keeps it, and an empty string
     * clears it.
     */
    brandSupportUrl?: string | null;
    /**
     * Optional uppercase ISO 3166-1 alpha-2 country code (e.g. ZA, GB, US) used as the default region for
     * parsing local phone numbers. Omitted or null keeps the stored region; "" clears it.
     */
    defaultPhoneRegion?: string | null;
    displayName?: string;
    /** Who owns displayName: application, or hosting. Empty leaves it unsaid, which records application. */
    displayNameSource?: AuthProjectDesiredStateDisplayNameSource;
    hosting?: AuthProjectHosting;
    /** Whether the realm's sign-in is paused. Omitted or null keeps the stored setting; true or false sets it. */
    loginPaused?: boolean | null;
    /**
     * The profile-field policy, replaced in full when sent. Omitted or null keeps the stored policy; [] clears
     * it.
     */
    profileFields?: AuthProjectProfileField[];
    purpose?: AuthProjectDesiredStatePurpose;
    /**
     * The app's source repository as owner/name, with more segments for hosts that nest groups. Omitted or null
     * keeps the stored repository; "" clears it.
     */
    repository?: string | null;
    /**
     * Narrows the sign-in methods the realm offers. Omitted or null keeps the stored set; [] clears it, so the
     * realm offers every method its credential store can complete.
     */
    signInMethods?: string[];
    socialSignIn?: AuthProjectSocialSignIn;
    withdrawDisplayName?: boolean;
};
/** Desired state application session policy. */
export type AuthProjectApplicationSessionPolicy = "offer_remember_me" | "short_only";
/** Controls fallback product marks. Omitted or null keeps the stored mode. */
export type AuthProjectBrandMode = "shared" | "white_label";
/** Selects a fixed realm palette. Omitted or null keeps the stored palette. */
export type AuthProjectBrandPalette = "default" | "light" | "dark";
/** Who owns displayName: application, or hosting. Empty leaves it unsaid, which records application. */
export type AuthProjectDesiredStateDisplayNameSource = "" | "application" | "hosting";
/** Desired state purpose. */
export type AuthProjectDesiredStatePurpose = "development" | "production";
/** Desired state registration policy. */
export type AuthProjectDesiredStateRegistrationPolicy = "invite_only" | "open";
/** Desired state request. */
export type AuthProjectDesiredStateRequest = {
    desiredState: AuthProjectDesiredState;
    expectedRevision: number;
};
/** Dev sample organisation. */
export type DevSampleOrganisation = {
    organisationId: string;
    slug: string;
    name: string;
    identityPoolId: string;
    created: boolean;
    people: DevSamplePerson[];
};
/** Dev sample people request. */
export type DevSamplePeopleRequest = {
    reset?: boolean;
};
/** Dev sample people response. */
export type DevSamplePeopleResponse = {
    projectId: string;
    environmentId: string;
    reset: boolean;
    organisations: DevSampleOrganisation[];
};
/** Dev sample person. */
export type DevSamplePerson = {
    principalId: string;
    email: string;
    displayName: string;
    role: string;
    organisationId: string;
    organisationSlug: string;
    created: boolean;
};
/** Dev session. */
export type DevSession = {
    clientId: string;
    /** Secret: never log it. */
    clientSecret: string;
    expiresAt: string;
    environmentId: string;
    purpose: string;
    services: string[];
    scopes: string[];
    tokenUrl: string;
    apiUrl: string;
    apiAudience: string;
    applicationAudience?: string;
    discovery?: AppDiscoveryDocument;
    issuer?: string;
};
/** Dev session create request. */
export type DevSessionCreateRequest = {
    /** Optional localhost origin (http://localhost:<port> or http://127.0.0.1:<port>). */
    devOrigin?: string;
    /** Optional label (default: default); reusing a label replaces its previous credential. */
    label?: string;
    /** Custd services to grant; defaults to all app services. */
    services?: string[];
    /** Credential lifetime in hours (1..24, default 12). 1 to 24. */
    ttlHours?: number;
};
/** Directory capacity. */
export type AuthProjectDirectoryCapacity = {
    declared: number;
    inUse: number;
    free: number;
};
/** Directory request. */
export type AuthProjectDirectoryRequest = {
    poolId: string;
    expectedRevision: number;
};
/** Directory status. */
export type AuthProjectDirectoryStatus = {
    projectId: string;
    environmentId: string;
    revision: number;
    directories: AuthProjectDirectoryView[];
    ready: boolean;
    capacity: AuthProjectDirectoryCapacity;
};
/** Directory view. */
export type AuthProjectDirectoryView = {
    poolId: string;
    poolSlug: string;
    state: AuthProjectDirectoryViewState;
    revision: number;
    attemptCount: number;
    lastErrorCategory?: string;
    readyAt?: string;
    runtimePublicUrl?: string;
    slotRef?: string;
};
/** Directory view state. */
export type AuthProjectDirectoryViewState = "draft" | "provisioning" | "ready" | "paused" | "failed" | "released";
/** Entitlement check request. */
export type EntitlementCheckRequest = {
    /** Current usage count for limitKey. At least 0. */
    currentUsage?: number;
    /** Optional feature or feature-flag key to check. */
    feature?: string;
    /** Optional numeric limit key to check. */
    limitKey?: string;
    /** True for mutating checks subject to read_only. */
    writeOperation?: boolean;
};
/** Entitlement check response. */
export type EntitlementCheckResponse = {
    allowed: boolean;
    reason: string;
    planKey: string;
    status: string;
    cacheTtlSeconds: number;
    limit?: number;
    remaining?: number;
};
/** Environment account webhook. */
export type EnvironmentAccountWebhook = {
    id: string;
    companyId: string;
    environmentId: string;
    endpointUrl: string;
    enabled: boolean;
    eventTypes: string[];
    createdAt: string;
    subscriptionId?: string;
};
/** Environment account webhook upsert request. */
export type EnvironmentAccountWebhookUpsertRequest = {
    endpointUrl: string;
    eventTypes: string[];
    /** Omitted means false. */
    enabled?: boolean;
};
/** Environment organisation. */
export type AuthProjectEnvironmentOrganisation = {
    organisationId: string;
    slug: string;
    name: string;
    identityPoolId: string;
    mfaRequired: boolean;
};
/** Environment organisation list. */
export type AuthProjectEnvironmentOrganisationList = {
    projectId: string;
    environmentId: string;
    organisations: AuthProjectEnvironmentOrganisation[];
};
/** Environment permission. */
export type EnvironmentPermission = {
    id: string;
    environmentId: string;
    slug: string;
    name: string;
    permissionGroup: string;
    description: string;
    createdAt: string;
};
/** Environment permission list. */
export type EnvironmentPermissionList = {
    projectId: string;
    environmentId: string;
    permissions: EnvironmentPermission[];
};
/** Environment permission upsert request. */
export type EnvironmentPermissionUpsertRequest = {
    name: string;
    permissionGroup: string;
    description?: string;
};
/** Environment role. */
export type EnvironmentRole = {
    id: string;
    environmentId: string;
    slug: string;
    name: string;
    isSystem: boolean;
    permissions: string[];
    createdAt: string;
    organisationId?: string;
};
/** Environment role create request. */
export type EnvironmentRoleCreateRequest = {
    slug: string;
    name: string;
    organisationId?: string;
    permissions?: string[];
};
/** Environment role list. */
export type EnvironmentRoleList = {
    projectId: string;
    environmentId: string;
    roles: EnvironmentRole[];
};
/** Environment role update request. */
export type EnvironmentRoleUpdateRequest = {
    name: string;
    permissions?: string[];
};
/** Evaluated feature flag. */
export type EvaluatedFeatureFlag = {
    flagKey: string;
    enabled: boolean;
    source: string;
    description: string;
};
/** Feature flag. */
export type FeatureFlag = {
    id: string;
    environmentId: string;
    flagKey: string;
    description: string;
    defaultEnabled: boolean;
    orgOverrides: Record<string, boolean>;
    rolloutPercent: number;
    createdAt: string;
    updatedAt: string;
};
/** Feature flag list response. */
export type FeatureFlagListResponse = {
    environmentId: string;
    flags: FeatureFlag[];
};
/** Header rule. */
export type AppReleaseHeaderRule = {
    route: string;
    framing?: AppReleaseFramingMode;
    headers?: AppReleaseResponseHeader[];
};
/** Header rule framing. */
export type AppReleaseFramingMode = "deny" | "same-origin" | "any";
/** Hosted app removal result. */
export type HostedAppRemoval = {
    environmentId: string;
    siteRemoved: boolean;
    releasesPurged: number;
    filesKept: boolean;
    environmentKept: boolean;
    credentialsKept: boolean;
};
/** Hosted sign in. */
export type AuthProjectHostedSignIn = {
    clientId: string;
    audience: string;
    redirectUri: string;
    postLogoutRedirectUri: string;
};
/** Hosting. */
export type AuthProjectHosting = {
    mode: AuthProjectHostingMode;
    capabilities: AuthProjectHostingCapability[];
    ingestTarget?: AuthProjectHostingIngestTarget;
    nativeSignIn?: AuthProjectNativeSignIn;
};
/** Hosting capabilities. */
export type AuthProjectHostingCapability = "tracking" | "error_capture" | "app_data" | "sign_in";
/** Hosting ingest target. */
export type AuthProjectHostingIngestTarget = {
    scopeUuid: string;
    resourceUuid: string;
};
/** Hosting mode. */
export type AuthProjectHostingMode = "disabled" | "enabled";
/** Hosting status. */
export type AuthProjectHostingStatus = {
    host: string;
    origin: string;
    signIn?: AuthProjectHostedSignIn;
};
/** Invitation issue request. */
export type AuthProjectInvitationIssueRequest = {
    poolId: string;
    email: string;
    membershipRole: string;
    expiresInSeconds: number;
    organisationId?: string;
};
/** Invitation issued. */
export type AuthProjectInvitationIssued = {
    invitation: AuthProjectInvitation;
    /** Secret: never log it. */
    inviteUrl: string;
    replayed: boolean;
};
/** Invitation list response. */
export type AuthProjectInvitationListResponse = {
    invitations: AuthProjectInvitation[];
};
/** Invitation redelivery request. */
export type AuthProjectInvitationRedeliveryRequest = {
    invitationId: string;
};
/** Invitation revocation request. */
export type AuthProjectInvitationRevocationRequest = {
    invitationId: string;
};
/** Invitation view. */
export type AuthProjectInvitation = {
    invitationId: string;
    email: string;
    membershipRole: string;
    poolId: string;
    organisationId: string;
    expiresAt: string;
    createdAt: string;
    state: string;
    acceptedPrincipalId: string | null;
    delivered?: boolean;
};
/** Key list response. */
export type KeyListResponse = {
    environmentId: string;
    organisationId: string;
    keys: KeySummary[];
};
/** Key summary. */
export type KeySummary = {
    id: string;
    environmentId: string;
    organisationId: string;
    name: string;
    keyPrefix: string;
    scopes: string[];
    createdBy: string;
    createdAt: string;
    expiresAt?: string;
    lastUsedAt?: string;
    revokedAt?: string;
};
/** Membership roles assignment. */
export type MembershipRolesAssignment = {
    projectId: string;
    environmentId: string;
    membershipId: string;
    organisationId: string;
    primaryRole: string;
    roles: string[];
    permissions: string[];
};
/** Membership roles set request. */
export type MembershipRolesSetRequest = {
    roles: string[];
};
/** Mint auth domain request. */
export type AuthProjectDomainMintRequest = {
    label: string;
};
/** Native sign in. */
export type AuthProjectNativeSignIn = {
    enabled: boolean;
    customScheme?: string;
};
/** Operation. */
export type AuthProjectOperation = {
    id: string;
    kind: string;
    status: string;
    revision: number;
    idempotencyKey: string;
    appliedAt: string;
    replayed: boolean;
};
/** Org audit event. */
export type OrgAuditEvent = {
    eventId: string;
    action: string;
    resourceType: string;
    outcome: string;
    createdAt: string;
    actorSubject?: string;
    changedFields?: string[];
    occurredAt?: string;
    resourceId?: string;
};
/** Org audit list response. */
export type OrgAuditListResponse = {
    environmentId: string;
    organisationId: string;
    events: OrgAuditEvent[];
};
/** Org feature flags response. */
export type OrgFeatureFlagsResponse = {
    environmentId: string;
    organisationId: string;
    flags: EvaluatedFeatureFlag[];
};
/** Org invitation. */
export type OrgInvitation = {
    invitationId: string;
    email: string;
    role: string;
    roles: string[];
    state: string;
    expiresAt: string;
    createdAt: string;
};
/** Org invitation create request. */
export type OrgInvitationCreateRequest = {
    /** Email address to invite. */
    email: string;
    /** Optional permissions narrowing DB authority. */
    actorPermissions?: string[];
    /** Optional end-user role to narrow DB authority. */
    actorRole?: string;
    /** Acting end-user subject (required for machine calls). */
    actorSubject?: string;
    /** 300 to 2592000. */
    expiresInSeconds?: number;
    /** Primary role slug to grant. */
    role?: string;
    /** Optional list of role slugs to grant. */
    roles?: string[];
};
/** Org invitation created. */
export type OrgInvitationCreated = {
    invitation: OrgInvitation;
    /** Secret: never log it. */
    inviteToken: string;
    expiresAt: string;
};
/** Org member. */
export type OrgMember = {
    membershipId: string;
    subject: string;
    /** Whether the member proved they own it. Never match on an unverified one. */
    emailVerified: boolean;
    role: string;
    roles: string[];
    permissions: string[];
    joinedAt: string;
    /** Primary sign-in address. Absent when the directory holds none. */
    email?: string;
};
/** Org member list response. */
export type OrgMemberListResponse = {
    environmentId: string;
    organisationId: string;
    members: OrgMember[];
    invitations: OrgInvitation[];
};
/** Org member roles response. */
export type OrgMemberRolesResponse = {
    membershipId: string;
    organisationId: string;
    role: string;
    roles: string[];
    permissions: string[];
};
/** Org member roles update request. */
export type OrgMemberRolesUpdateRequest = {
    /** Optional permissions narrowing DB authority. */
    actorPermissions?: string[];
    /** Optional end-user role to narrow DB authority. */
    actorRole?: string;
    /** Acting end-user subject (required for machine calls). */
    actorSubject?: string;
    /** Primary role to assign. */
    role?: string;
    /** Role slugs to assign to the member. */
    roles?: string[];
};
/** Org plan view. */
export type OrgPlanView = {
    subscription: OrgSubscription;
    plan?: AppPlan;
};
/** Org subscription. */
export type OrgSubscription = {
    id: string;
    environmentId: string;
    organisationId: string;
    planKey: string;
    status: string;
    createdAt: string;
    updatedAt: string;
    currentPeriodEnd?: string;
    graceEndsAt?: string;
    trialEndsAt?: string;
};
/** Organisation policy update request. */
export type OrganisationPolicyUpdateRequest = {
    mfaRequired: boolean;
};
/** Preview. */
export type AuthProjectPreview = {
    projectId: string;
    environmentId: string;
    revision: number;
    changes: AuthProjectChange[];
    sideEffects: string[];
    noOp: boolean;
};
/** Principal audience. */
export type PrincipalAudience = {
    audience: string;
    granted: boolean;
    managed: boolean;
};
/** Principal audiences. */
export type PrincipalAudiences = {
    audienceEntitlementMode: AuthProjectAudienceEntitlementMode;
    audiences: PrincipalAudience[];
};
/** Principal import request. */
export type PrincipalImportRequest = {
    rows: PrincipalImportRow[];
};
/** Principal import response. */
export type PrincipalImportResponse = {
    projectId: string;
    environmentId: string;
    total: number;
    created: number;
    linked: number;
    refused: number;
    results: PrincipalImportRowResult[];
};
/** Principal import row. */
export type PrincipalImportRow = {
    email: string;
    emails?: string[];
    firstName?: string;
    lastName?: string;
    organisationId?: string;
    organisationSlug?: string;
    /** Secret: never log it. */
    passwordHash?: string;
    phone?: string;
    phones?: string[];
    role?: string;
    roles?: string[];
};
/** Principal import row result. */
export type PrincipalImportRowResult = {
    row: number;
    email: string;
    status: PrincipalImportRowStatus;
    principalId?: string;
    reason?: string;
};
/** Principal import row result status. */
export type PrincipalImportRowStatus = "created" | "linked" | "refused";
/** Principal organisation. */
export type PrincipalOrganisation = {
    organisationId: string;
    slug: string;
    name: string;
    role: string;
    roles: string[];
    permissions: string[];
};
/** Principal organisations response. */
export type PrincipalOrganisationsResponse = {
    environmentId: string;
    subject: string;
    organisations: PrincipalOrganisation[];
};
/** Profile field. */
export type AuthProjectProfileField = {
    key: string;
    required: boolean;
    visibleToApplication: boolean;
    editableBy: AuthProjectProfileFieldEditableBy;
};
/** Profile field editable by. */
export type AuthProjectProfileFieldEditableBy = "user" | "provider" | "administrator";
/** Promotion. */
export type AppReleasePromotion = {
    releaseId: string;
    host: string;
    promotedAt: string;
    previousReleaseId?: string;
};
/** Purchase handoff credential. */
export type PurchaseHandoffCredential = {
    clientId: string;
    /** Secret: never log it. */
    clientSecret: string;
    app: string;
    scope: string;
};
/** Purchase handoff credential list. */
export type PurchaseHandoffCredentialList = {
    credentials: PurchaseHandoffCredentialSummary[];
};
/** Purchase handoff credential summary. */
export type PurchaseHandoffCredentialSummary = {
    clientId: string;
    createdAt: string;
};
/** Realm brand logo. */
export type AuthProjectBrandLogo = {
    contentType: string;
    updatedAt: string;
    byteSize: number;
    width: number;
    height: number;
};
/** Release. */
export type AppRelease = {
    releaseId: string;
    state: AppReleaseState;
    active: boolean;
    fileCount: number;
    totalBytes: number;
    createdAt: string;
    manifest: AppReleaseManifest;
    label?: string;
    verifiedAt?: string;
};
/** Release auth domain request. */
export type ReleaseAuthDomainRequest = {
    /** createdAt of the address, exactly as read. Omitted means the current one. */
    createdAt?: string;
};
/** Release file. */
export type AppReleaseFile = {
    path: string;
    size: number;
    sha256: string;
    contentType: string;
};
/** Release list. */
export type AppReleaseList = {
    releases: AppReleaseSummary[];
};
/** Release manifest. */
export type AppReleaseManifest = {
    version: number;
    releaseId: string;
    createdAt: string;
    files: AppReleaseFile[];
    routing: AppReleaseRouting;
};
/** Release state. */
export type AppReleaseState = "pending" | "verified";
/** Release summary. */
export type AppReleaseSummary = {
    releaseId: string;
    state: AppReleaseState;
    active: boolean;
    fileCount: number;
    totalBytes: number;
    createdAt: string;
    label?: string;
    verifiedAt?: string;
};
/** Response header. */
export type AppReleaseResponseHeader = {
    name: string;
    value: string;
};
/** Routing rules. */
export type AppReleaseRouting = {
    cache?: AppReleaseCacheRule[];
    headers?: AppReleaseHeaderRule[];
    indexFile?: string;
    notFoundPage?: string;
    shareableRoutes?: AppReleaseShareableRoute[];
    siteCard?: AppReleaseSiteCard;
    spaFallbacks?: AppReleaseSpaFallback[];
};
/** Spa fallback. */
export type AppReleaseSpaFallback = {
    prefix: string;
    file: string;
};
/** Server credential. */
export type EnvironmentServerCredential = {
    clientId: string;
    /** Secret: never log it. */
    clientSecret: string;
    scope: string;
    app?: string;
    environmentId?: string;
    expiresAt?: string;
    scopes?: string[];
    services?: string[];
};
/** Server credential create request. */
export type CreateEnvironmentServerCredentialRequest = {
    /** Custd services the credential may use; at least one. */
    services: string[];
    allowSupportErase?: boolean;
};
/** Server credential list. */
export type EnvironmentServerCredentialList = {
    credentials: EnvironmentServerCredentialSummary[];
};
/** Server credential summary. */
export type EnvironmentServerCredentialSummary = {
    clientId: string;
    createdAt: string;
    app?: string;
    environmentId?: string;
    expiresAt?: string;
    scopes?: string[];
    services?: string[];
};
/** Server credential update request. */
export type UpdateEnvironmentServerCredentialRequest = {
    services: string[];
    allowSupportErase?: boolean;
};
/** Shareable route. */
export type AppReleaseShareableRoute = {
    route: string;
    kind: string;
    cardTemplate: string;
    title: string;
    description?: string;
};
/** Site card. */
export type AppReleaseSiteCard = {
    title: string;
    cardTemplate: string;
    description?: string;
};
/** Social callback url. */
export type AuthProjectSocialCallbackUrl = {
    provider: AuthProjectSocialProviderName;
    url: string;
};
/** Social callback url provider. */
export type AuthProjectSocialProviderName = "google" | "github";
/** Social provider. */
export type AuthProjectSocialProvider = {
    provider: AuthProjectSocialProviderName;
    mode: AuthProjectSocialProviderMode;
    clientId?: string;
    /** Secret: never log it. */
    clientSecret?: string;
    clientSecretSet?: boolean;
};
/** Social provider mode. */
export type AuthProjectSocialProviderMode = "shared" | "own";
/** Social provider status. */
export type AuthProjectSocialProviderStatus = {
    provider: AuthProjectSocialProviderName;
    mode: AuthProjectSocialProviderStatusMode;
    state: AuthProjectSocialProviderStatusState;
    note: string;
};
/** Social provider status mode. */
export type AuthProjectSocialProviderStatusMode = "shared" | "own";
/** Social provider status state. */
export type AuthProjectSocialProviderStatusState = "active" | "applying" | "unavailable" | "waiting_for_directory";
/** Social sign in. */
export type AuthProjectSocialSignIn = {
    providers: AuthProjectSocialProvider[];
    status?: AuthProjectSocialSignInStatus;
};
/** Social sign in status. */
export type AuthProjectSocialSignInStatus = {
    providers: AuthProjectSocialProviderStatus[];
    callbackUrls: AuthProjectSocialCallbackUrl[];
};
/** Status. */
export type AuthProjectStatus = {
    projectId: string;
    environmentId: string;
    purpose: AuthProjectStatusPurpose;
    revision: number;
    desired: AuthProjectDesiredState;
    companyUuid: string | null;
    reconciled: boolean;
    reconcileNote: string;
    loginReady: boolean;
    loginNote: string;
    brandFaviconUrl?: string;
    brandLogoUrl?: string;
    clientSync?: AuthProjectClientSync;
    companySlug?: string;
    hosting?: AuthProjectHostingStatus;
    recommendations?: string[];
};
/** Status purpose. */
export type AuthProjectStatusPurpose = "development" | "production";
/** Uploaded file. */
export type AppReleaseUploadedFile = {
    path: string;
    size: number;
    sha256: string;
};
/** Upsert feature flag request. */
export type UpsertFeatureFlagRequest = {
    defaultEnabled?: boolean;
    /** At most 500 characters. */
    description?: string;
    orgOverrides?: Record<string, boolean>;
    /** 0 to 100. */
    rolloutPercent?: number;
};
/** Upsert org plan request. */
export type UpsertOrgPlanRequest = {
    /** Plan key to assign to the organisation. */
    planKey: string;
    currentPeriodEnd?: string;
    graceEndsAt?: string;
    status?: UpsertOrgPlanRequestStatus;
    trialEndsAt?: string;
};
/** Upsert org plan request status. */
export type UpsertOrgPlanRequestStatus = "trialing" | "active" | "past_due" | "cancelled" | "read_only";
/** Upsert plan request. */
export type UpsertPlanRequest = {
    /** Display name of the plan. 1 to 200 characters. */
    name: string;
    currency?: string;
    failedPaymentAction?: UpsertPlanRequestFailedPaymentAction;
    features?: string[];
    /** 0 to 90. */
    gracePeriodDays?: number;
    limits?: Record<string, number>;
    /** At least 0. */
    monthlyPriceCents?: number;
    /** 0 to 365. */
    trialDays?: number;
};
/** Upsert plan request failed payment action. */
export type UpsertPlanRequestFailedPaymentAction = "grace" | "downgrade" | "read_only";
/** Verify key request. */
export type VerifyKeyRequest = {
    /** Raw customer API key to verify. 16 to 256 characters. Secret: never log it. */
    key: string;
};
/** Verify key response. */
export type VerifyKeyResponse = {
    valid: boolean;
    reason: string;
    environmentId?: string;
    expiresAt?: string;
    keyId?: string;
    name?: string;
    organisationId?: string;
    scopes?: string[];
};
/** App processing config response. */
export type AppProcessingConfig = {
    environmentId: string;
    visionOptedIn: boolean;
    monthlyCapMicrosUsd: number;
    platformMaxCapMicrosUsd: number;
    categories: AppProcessingDocumentCategory[];
    currentMonthSpendMicrosUsd: number;
    preferredModel?: string;
    preferredProvider?: string;
};
/** App processing usage response. */
export type AppProcessingUsage = {
    monthKey: string;
    spendMicrosUsd: number;
    capMicrosUsd: number;
    platformMaxCapMicrosUsd: number;
    fallbackJobsCount: number;
    visionJobsCount: number;
};
/** Artifact record. */
export type ArtifactRecord = {
    fileId: string;
    currentVersionId: string;
    originalFilename: string;
    detectedContentType: string;
    byteSize: number;
    sha256Hex: string;
};
/** Cell error. */
export type CellError = {
    field: string;
    code: string;
    message: string;
};
/** Commit csv import request. */
export type CommitCSVImportRequest = {
    skipInvalid?: boolean;
};
/** Commit result. */
export type CommitResult = {
    importId: string;
    batchId: string;
    status: string;
    committedRows: number;
    skippedRows: number;
    committedAt: string;
};
/** Create csv import request. */
export type CreateCSVImportRequest = {
    filename: string;
    csvContent: string;
    mapping?: Record<string, string>;
    previewLimit?: number;
    schema?: FieldRule[];
};
/** Create job request. */
export type AppProcessingCreateJobRequest = {
    fileId: string;
    organisationId: string;
    mode?: AppProcessingMode;
    modelKey?: string;
    pipelineVersion?: string;
    promptVersion?: string;
};
/** Create job request mode. */
export declare const APP_PROCESSING_MODES: {
    readonly deterministic: "deterministic";
    readonly auto: "auto";
    readonly vision: "vision";
};
/** Create job request mode. */
export type AppProcessingMode = (typeof APP_PROCESSING_MODES)[keyof typeof APP_PROCESSING_MODES];
/** Document. */
export type Document = {
    docId: string;
    entityType: string;
    title: string;
    body: string;
    requiredPermissions: string[];
    metadata?: unknown;
    updatedAt?: string;
};
/** Document category. */
export type AppProcessingDocumentCategory = {
    slug: string;
    label: string;
    description?: string;
};
/** Field rule. */
export type FieldRule = {
    name: string;
    type: string;
    required?: boolean;
};
/** Hit. */
export type Hit = {
    docId: string;
    entityType: string;
    title: string;
    snippet: string;
    score: number;
    updatedAt: string;
    metadata?: unknown;
};
/** Import detail. */
export type ImportDetail = {
    rows: RowRecord[];
    importId: string;
    filename: string;
    status: string;
    headers: string[];
    mapping: Record<string, string>;
    schema: FieldRule[];
    totalRows: number;
    validRows: number;
    errorRows: number;
    createdAt: string;
    updatedAt: string;
    committedAt?: string;
    undoneAt?: string;
};
/** Import summary. */
export type ImportSummary = {
    importId: string;
    filename: string;
    status: string;
    headers: string[];
    mapping: Record<string, string>;
    schema: FieldRule[];
    totalRows: number;
    validRows: number;
    errorRows: number;
    createdAt: string;
    updatedAt: string;
    committedAt?: string;
    undoneAt?: string;
};
/** Index search documents request. */
export type IndexSearchDocumentsRequest = {
    documents: Document[];
};
/** Index search documents response. */
export type IndexSearchDocumentsResponse = {
    indexed: number;
};
/** Job config summary. */
export type AppProcessingJobConfigSummary = {
    categoriesCount?: number;
    /** Digest of the document categories. */
    categoriesDigest?: string;
    /** Monthly spend cap in millionths of a US dollar. */
    monthlyCapMicrosUsd?: number;
    preferredModel?: string;
    preferredProvider?: string;
    visionOptedIn?: boolean;
};
/** Job record. */
export type AppProcessingJob = {
    jobId: string;
    status: string;
    companyId: string;
    projectId: string;
    environmentId: string;
    organisationId: string;
    fileId: string;
    mode: AppProcessingMode;
    pipelineVersion: string;
    promptVersion: string;
    attemptCount: number;
    inputTokens: number;
    outputTokens: number;
    costMicrosUsd: number;
    billingStatus: string;
    resultArtifactFileIds: string[];
    createdAt: string;
    updatedAt: string;
    classificationCategory?: string;
    classificationConfidence?: number;
    classificationReason?: string;
    classificationStatus?: string;
    completedAt?: string;
    confidence?: number;
    /** The app's processing settings the job ran with. */
    configSummary?: AppProcessingJobConfigSummary;
    detectedContentType?: string;
    engineUsed?: string;
    errorCode?: string;
    errorMessage?: string;
    /** Facts read from the document, by its type. */
    extractedMetadata?: Record<string, unknown>;
    extractedText?: string;
    fallbackReason?: string;
    modelKey?: string;
    modelUsed?: string;
    sha256Hex?: string;
    tierUsed?: string;
    versionId?: string;
};
/** List jobs response. */
export type AppProcessingJobList = {
    jobs: AppProcessingJob[];
};
/** List pdf templates response. */
export type ListPDFTemplatesResponse = {
    templates: TemplateRecord[];
};
/** Merge candidates request. */
export type AppProcessingMergeCandidatesRequest = {
    organisationId: string;
    sourceResultUuids: string[];
    descriptionCandidateId?: string;
    descriptionOverride?: string;
    textCandidateId?: string;
    textOverride?: string;
};
/** Patch csv rows request. */
export type PatchCSVRowsRequest = {
    rows: RowPatch[];
};
/** Publish pdf template request. */
export type PublishPDFTemplateRequest = {
    templateKey: string;
    name: string;
    htmlTemplate: string;
};
/** Query result. */
export type QueryResult = {
    hits: Hit[];
    total: number;
};
/** Render pdf request. */
export type RenderPDFRequest = {
    templateKey: string;
    data?: Record<string, unknown>;
    filename?: string;
    organisationId?: string;
    responseFormat?: string;
    storeInFiles?: boolean;
    title?: string;
    version?: number;
};
/** Render pdf response. */
export type RenderPDFResponse = {
    templateKey: string;
    version: number;
    filename: string;
    contentType: string;
    byteSize: number;
    file?: ArtifactRecord;
    pdfBase64?: string;
};
/** Row patch. */
export type RowPatch = {
    rowNumber: number;
    values: Record<string, string>;
};
/** Row record. */
export type RowRecord = {
    rowNumber: number;
    raw: Record<string, string>;
    mapped: Record<string, unknown>;
    errors: CellError[];
    valid: boolean;
};
/** Search query request. */
export type SearchQueryRequest = {
    query: string;
    callerPermissions?: string[];
    entityTypes?: string[];
    limit?: number;
    offset?: number;
};
/** Status response. */
export type AppProcessingStatus = {
    status: string;
    environmentId: string;
    workerCount: number;
};
/** Template record. */
export type TemplateRecord = {
    templateKey: string;
    version: number;
    name: string;
    htmlTemplate: string;
    createdAt: string;
};
/** Undo result. */
export type UndoResult = {
    importId: string;
    status: string;
    undoneRows: number;
    undoneAt: string;
};
/** Update app processing config request. */
export type UpdateAppProcessingConfigRequest = {
    visionOptedIn: boolean;
    monthlyCapMicrosUsd: number;
    categories: AppProcessingDocumentCategory[];
    preferredModel?: string;
    preferredProvider?: string;
};
/** Update csv mapping request. */
export type UpdateCSVMappingRequest = {
    mapping: Record<string, string>;
    schema?: FieldRule[];
};
/** What `listEnvironmentOrgAuditEvents` asks for. */
export type ListEnvironmentOrgAuditEventsQuery = {
    /** Optional pseudonymous end-user actor subject filter. At most 128 characters. */
    actorSubject?: string;
    /** Optional action: the app's own, or Custd's (org_member.remove). At most 64 characters. */
    action?: string;
    /** Optional resource type: the app's own, or Custd's (org_member). At most 64 characters. */
    resourceType?: string;
    /** Maximum events to return (default 50, max 200). 1 to 200. */
    limit?: number;
};
/** What `listPrincipals` asks for. */
export type ApplicationPrincipalListQuery = {
    /** 1 to 100. Default 100. */
    limit?: number;
    /** At most 8192 characters. */
    cursor?: string;
};
/** The person a call acts on, and the directory that knows them. */
export type ApplicationPrincipalTarget = {
    projectId: string;
    environmentId: string;
    directoryId: string;
    /** At most 512 characters. */
    providerSubject: string;
};
/** The options of `listAppProcessingJobs`. */
export type AppProcessingListJobsOptions = RequestOptions & {
    /** Maximum jobs returned. */
    limit?: number;
    /** Result pagination offset. */
    offset?: number;
};
/** What `getProcessingCsvImport` asks for. */
export type GetProcessingCsvImportQuery = {
    /** Maximum rows returned. */
    limit?: number;
    /** Row pagination offset. */
    offset?: number;
    /** Return only rows with validation errors. */
    onlyErrors?: boolean;
};
/** What `getAppProcessingUsage` asks for. */
export type AppProcessingUsageQuery = {
    /** Optional UTC month key (YYYY-MM). */
    month?: string;
    /** Optional owning organisation UUID. */
    organisationId?: string;
};
/** Apps, their auth projects, environments, sign-in domains, releases, people and directories. */
export declare class AuthProjectCalls {
    protected readonly request: ApiRequester;
    constructor(request: ApiRequester);
    /** Create an app from its name. */
    createApp(body: AppCreateRequest, options?: RequestOptions): Promise<AppCreation>;
    /**
     * List apps with one status each.
     * @param after The nextAfter of the previous page.
     */
    listApps(after?: string, options?: RequestOptions): Promise<AppListResponse>;
    /**
     * Read one app.
     * @param slug The app's address label, for example done-when.
     */
    getApp(slug: string, options?: RequestOptions): Promise<AppOverview>;
    /**
     * Record an app's audit events.
     * @param slug The app's address label, for example done-when.
     */
    recordAppAuditEvents(slug: string, body: AppAuditEventBatch, options?: RequestOptions): Promise<AppWriteResult>;
    /**
     * Create a CI deploy credential for an app.
     * @param slug The app's address label, for example done-when.
     */
    createAppDeployCredential(slug: string, options?: RequestOptions): Promise<AppDeployCredential>;
    /**
     * List an app's CI deploy credentials.
     * @param slug The app's address label, for example done-when.
     */
    listAppDeployCredentials(slug: string, options?: RequestOptions): Promise<AppDeployCredentialList>;
    /**
     * Delete an app's CI deploy credential.
     * @param slug The app's address label, for example done-when.
     * @param clientId The deploy credential's client id.
     */
    deleteAppDeployCredential(slug: string, clientId: string, options?: RequestOptions): Promise<void>;
    /**
     * Remove an app's hosting only.
     * @param slug The app's address label, for example done-when.
     */
    removeHostedAppOnly(slug: string, options?: RequestOptions): Promise<HostedAppRemoval>;
    /**
     * Declare an app's native sign-in client.
     * @param slug The app's address label, for example done-when.
     */
    setAppNativeSignIn(slug: string, body: AppNativeSignInRequest, options?: RequestOptions): Promise<AppSummary>;
    /**
     * Pause an app.
     * @param slug The app's address label, for example done-when.
     */
    pauseApp(slug: string, options?: RequestOptions): Promise<AppSummary>;
    /**
     * Check a principal's authority for an app.
     * @param slug The app's address label, for example done-when.
     */
    checkAppPrincipalAuthority(slug: string, body: AppPrincipalAuthorityRequest, options?: RequestOptions): Promise<AppPrincipalAuthorityDecision>;
    /**
     * Create a purchase handoff credential.
     * @param slug The app's address label, for example done-when.
     */
    createPurchaseHandoffCredential(slug: string, options?: RequestOptions): Promise<PurchaseHandoffCredential>;
    /**
     * List an app's purchase handoff credentials.
     * @param slug The app's address label, for example done-when.
     */
    listPurchaseHandoffCredentials(slug: string, options?: RequestOptions): Promise<PurchaseHandoffCredentialList>;
    /**
     * Revoke a purchase handoff credential.
     * @param slug The app's address label, for example done-when.
     * @param clientId The purchase handoff credential's client ID.
     */
    deletePurchaseHandoffCredential(slug: string, clientId: string, options?: RequestOptions): Promise<void>;
    /**
     * Repair an app's setup.
     * @param slug The app's address label, for example done-when.
     */
    repairApp(slug: string, options?: RequestOptions): Promise<AppSummary>;
    /**
     * Resume an app.
     * @param slug The app's address label, for example done-when.
     */
    resumeApp(slug: string, options?: RequestOptions): Promise<AppSummary>;
    /**
     * Create a server credential for an app.
     * @param slug The app's address label, for example done-when.
     */
    createAppServerCredential(slug: string, body: CreateEnvironmentServerCredentialRequest, options?: RequestOptions): Promise<EnvironmentServerCredential>;
    /**
     * List an app's server credentials.
     * @param slug The app's address label, for example done-when.
     */
    listAppServerCredentials(slug: string, options?: RequestOptions): Promise<EnvironmentServerCredentialList>;
    /**
     * Update an app's server credential services.
     * @param slug The app's address label, for example done-when.
     * @param clientId The server credential's client id.
     */
    updateAppServerCredential(slug: string, clientId: string, body: UpdateEnvironmentServerCredentialRequest, options?: RequestOptions): Promise<EnvironmentServerCredentialSummary>;
    /**
     * Delete an app's server credential.
     * @param slug The app's address label, for example done-when.
     * @param clientId The server credential's client id.
     */
    deleteAppServerCredential(slug: string, clientId: string, options?: RequestOptions): Promise<void>;
    /**
     * Replace an app's server credential secret.
     * @param slug The app's address label, for example done-when.
     * @param clientId The server credential's client id.
     */
    replaceAppServerCredential(slug: string, clientId: string, options?: RequestOptions): Promise<EnvironmentServerCredential>;
    /**
     * Set an app's sign-in mode.
     * @param slug The app's address label, for example done-when.
     */
    setAppSignIn(slug: string, body: AppSignInRequest, options?: RequestOptions): Promise<AppSummary>;
    /**
     * Record an app's usage.
     * @param slug The app's address label, for example done-when.
     */
    recordAppUsage(slug: string, body: AppUsageBatch, options?: RequestOptions): Promise<AppWriteResult>;
    /** Audit app server credential scopes. */
    auditAppServerCredentialScopes(options?: RequestOptions): Promise<AppServerCredentialScopeAudit>;
    /**
     * Create a server credential for an environment.
     * @param environmentId The project environment UUID.
     */
    createEnvironmentServerCredential(environmentId: string, body: CreateEnvironmentServerCredentialRequest, options?: RequestOptions): Promise<EnvironmentServerCredential>;
    /**
     * List an environment's server credentials.
     * @param environmentId The project environment UUID.
     */
    listEnvironmentServerCredentials(environmentId: string, options?: RequestOptions): Promise<EnvironmentServerCredentialList>;
    /**
     * Update an environment server credential's services.
     * @param environmentId The project environment UUID.
     * @param clientId The server credential's client id.
     */
    updateEnvironmentServerCredential(environmentId: string, clientId: string, body: UpdateEnvironmentServerCredentialRequest, options?: RequestOptions): Promise<EnvironmentServerCredentialSummary>;
    /**
     * Delete an environment server credential.
     * @param environmentId The project environment UUID.
     * @param clientId The server credential's client id.
     */
    deleteEnvironmentServerCredential(environmentId: string, clientId: string, options?: RequestOptions): Promise<void>;
    /**
     * Replace an environment server credential secret.
     * @param environmentId The project environment UUID.
     * @param clientId The server credential's client id.
     */
    replaceEnvironmentServerCredential(environmentId: string, clientId: string, options?: RequestOptions): Promise<EnvironmentServerCredential>;
    /**
     * Record an environment's audit events.
     * @param environmentId The project environment UUID.
     */
    recordEnvironmentAuditEvents(environmentId: string, body: AppAuditEventBatch, options?: RequestOptions): Promise<AppWriteResult>;
    /**
     * Record an environment's usage.
     * @param environmentId The project environment UUID.
     */
    recordEnvironmentUsage(environmentId: string, body: AppUsageBatch, options?: RequestOptions): Promise<AppWriteResult>;
    /**
     * Check a principal's authority for an environment.
     * @param environmentId The project environment UUID.
     */
    checkEnvironmentPrincipalAuthority(environmentId: string, body: AppPrincipalAuthorityRequest, options?: RequestOptions): Promise<AppPrincipalAuthorityDecision>;
    /**
     * Open a short-lived local development session for a development environment.
     * @param environmentId The project environment UUID.
     */
    createEnvironmentDevSession(environmentId: string, body: DevSessionCreateRequest, options?: RequestOptions): Promise<DevSession>;
    /**
     * Revoke a local development session credential.
     * @param environmentId The project environment UUID.
     * @param clientId The dev-session credential's client id.
     */
    deleteEnvironmentDevSession(environmentId: string, clientId: string, options?: RequestOptions): Promise<void>;
    /**
     * Verify a customer API key against an environment.
     * @param environmentId The project environment UUID.
     */
    verifyEnvironmentApiKey(environmentId: string, body: VerifyKeyRequest, options?: RequestOptions): Promise<VerifyKeyResponse>;
    /**
     * List feature flags for an environment.
     * @param environmentId The project environment UUID.
     */
    listEnvironmentFeatureFlags(environmentId: string, options?: RequestOptions): Promise<FeatureFlagListResponse>;
    /**
     * Create or update a feature flag.
     * @param environmentId The project environment UUID.
     * @param flagKey Feature flag key slug within the environment.
     */
    upsertEnvironmentFeatureFlag(environmentId: string, flagKey: string, body: UpsertFeatureFlagRequest, options?: RequestOptions): Promise<FeatureFlag>;
    /**
     * Delete a feature flag.
     * @param environmentId The project environment UUID.
     * @param flagKey Feature flag key slug within the environment.
     */
    deleteEnvironmentFeatureFlag(environmentId: string, flagKey: string, options?: RequestOptions): Promise<void>;
    /**
     * List application plans for an environment.
     * @param environmentId The project environment UUID.
     */
    listEnvironmentPlans(environmentId: string, options?: RequestOptions): Promise<AppPlanListResponse>;
    /**
     * Create or update an application plan.
     * @param environmentId The project environment UUID.
     * @param planKey Plan key slug within the environment.
     */
    upsertEnvironmentPlan(environmentId: string, planKey: string, body: UpsertPlanRequest, options?: RequestOptions): Promise<AppPlan>;
    /**
     * Delete an application plan.
     * @param environmentId The project environment UUID.
     * @param planKey Plan key slug within the environment.
     */
    deleteEnvironmentPlan(environmentId: string, planKey: string, options?: RequestOptions): Promise<void>;
    /**
     * Create a customer API key for an organisation.
     * @param environmentId Project environment UUID.
     * @param organisationId Organisation UUID within the environment.
     */
    createEnvironmentOrgApiKey(environmentId: string, organisationId: string, body: CreateKeyRequest, options?: RequestOptions): Promise<CreatedKeyResponse>;
    /**
     * List customer API keys for an organisation.
     * @param environmentId Project environment UUID.
     * @param organisationId Organisation UUID within the environment.
     */
    listEnvironmentOrgApiKeys(environmentId: string, organisationId: string, options?: RequestOptions): Promise<KeyListResponse>;
    /**
     * Revoke a customer API key immediately.
     * @param environmentId Project environment UUID.
     * @param organisationId Organisation UUID within the environment.
     * @param keyId Customer API key UUID to revoke.
     * @param actorSubject Acting end-user subject (required for machine calls). At most 512 characters.
     */
    revokeEnvironmentOrgApiKey(environmentId: string, organisationId: string, keyId: string, actorSubject?: string, options?: RequestOptions): Promise<void>;
    /**
     * List an organisation's audit events.
     * @param environmentId Project environment UUID.
     * @param organisationId Organisation UUID within the environment.
     */
    listEnvironmentOrgAuditEvents(environmentId: string, organisationId: string, query?: ListEnvironmentOrgAuditEventsQuery, options?: RequestOptions): Promise<OrgAuditListResponse>;
    /**
     * Check an organisation's feature and limit entitlements.
     * @param environmentId Project environment UUID.
     * @param organisationId Organisation UUID within the environment.
     */
    checkEnvironmentOrgEntitlement(environmentId: string, organisationId: string, body: EntitlementCheckRequest, options?: RequestOptions): Promise<EntitlementCheckResponse>;
    /**
     * Evaluate all feature flags for an organisation.
     * @param environmentId Project environment UUID.
     * @param organisationId Organisation UUID within the environment.
     */
    listEnvironmentOrgFeatureFlags(environmentId: string, organisationId: string, options?: RequestOptions): Promise<OrgFeatureFlagsResponse>;
    /**
     * Invite a member to an organisation.
     * @param environmentId Project environment UUID.
     * @param organisationId Organisation UUID within the environment.
     */
    createEnvironmentOrgInvitation(environmentId: string, organisationId: string, body: OrgInvitationCreateRequest, options?: RequestOptions): Promise<OrgInvitationCreated>;
    /**
     * Revoke an open organisation invitation.
     * @param environmentId Project environment UUID.
     * @param organisationId Organisation UUID within the environment.
     * @param invitationId Invitation UUID to revoke.
     * @param actorSubject Acting end-user subject (required for machine calls). At most 512 characters.
     */
    revokeEnvironmentOrgInvitation(environmentId: string, organisationId: string, invitationId: string, actorSubject?: string, options?: RequestOptions): Promise<void>;
    /**
     * List organisation members and open invitations.
     * @param environmentId Project environment UUID.
     * @param organisationId Organisation UUID within the environment.
     */
    listEnvironmentOrgMembers(environmentId: string, organisationId: string, options?: RequestOptions): Promise<OrgMemberListResponse>;
    /**
     * Remove a member from an organisation.
     * @param environmentId Project environment UUID.
     * @param organisationId Organisation UUID within the environment.
     * @param membershipId Membership UUID to remove.
     * @param actorSubject Acting end-user subject (required for machine calls). At most 512 characters.
     */
    removeEnvironmentOrgMember(environmentId: string, organisationId: string, membershipId: string, actorSubject?: string, options?: RequestOptions): Promise<void>;
    /**
     * Update a member's roles in an organisation.
     * @param environmentId Project environment UUID.
     * @param organisationId Organisation UUID within the environment.
     * @param membershipId Membership UUID to update.
     */
    updateEnvironmentOrgMemberRoles(environmentId: string, organisationId: string, membershipId: string, body: OrgMemberRolesUpdateRequest, options?: RequestOptions): Promise<OrgMemberRolesResponse>;
    /**
     * Get an organisation's plan subscription.
     * @param environmentId Project environment UUID.
     * @param organisationId Organisation UUID within the environment.
     */
    getEnvironmentOrgPlan(environmentId: string, organisationId: string, options?: RequestOptions): Promise<OrgPlanView>;
    /**
     * Assign or upgrade an organisation's plan subscription.
     * @param environmentId Project environment UUID.
     * @param organisationId Organisation UUID within the environment.
     */
    upsertEnvironmentOrgPlan(environmentId: string, organisationId: string, body: UpsertOrgPlanRequest, options?: RequestOptions): Promise<OrgPlanView>;
    /**
     * List organisations a principal belongs to.
     * @param environmentId Project environment UUID.
     * @param subject Application principal provider subject or UUID.
     */
    listEnvironmentPrincipalOrganisations(environmentId: string, subject: string, options?: RequestOptions): Promise<PrincipalOrganisationsResponse>;
    /** Create an owned project and first environment. */
    createProject(body: AuthProjectCreateRequest, options?: RequestOptions): Promise<AuthProjectCreation>;
    /** List accessible project environments. */
    listProjects(after?: string, options?: RequestOptions): Promise<AuthProjectListResponse>;
    /** Bind an unbound historical project to the authenticated company. */
    bindProjectCompany(projectId: string, options?: RequestOptions): Promise<AuthProjectCompanyBinding>;
    /** Delete a project and everything scoped to it. */
    deleteProject(projectId: string, body: AuthProjectDeletionRequest, options?: RequestOptions): Promise<AuthProjectDeletion>;
    /** Show what deleting a project would remove and what stays active. */
    previewProjectDeletion(projectId: string, options?: RequestOptions): Promise<AuthProjectDeletionPreview>;
    /** Add a further environment to an existing project. */
    createEnvironment(projectId: string, body: AuthProjectEnvironmentCreateRequest, options?: RequestOptions): Promise<AuthProjectSummary>;
    /** Read the environment's account-change webhook config. */
    getAuthProjectAccountWebhook(projectId: string, environmentId: string, options?: RequestOptions): Promise<EnvironmentAccountWebhook>;
    /** Configure the environment's account-change webhook. */
    upsertAuthProjectAccountWebhook(projectId: string, environmentId: string, body: EnvironmentAccountWebhookUpsertRequest, options?: RequestOptions): Promise<EnvironmentAccountWebhook>;
    /** List the environment's app item links. */
    listEnvironmentAppLinks(projectId: string, environmentId: string, options?: RequestOptions): Promise<AuthProjectAppLinkList>;
    /** Apply an auth configuration change. */
    applyEnvironmentDesiredState(projectId: string, environmentId: string, body: AuthProjectDesiredStateRequest, options?: RequestOptions): Promise<AuthProjectOperation>;
    /** Remove the realm's favicon. */
    clearAuthProjectBrandFavicon(projectId: string, environmentId: string, options?: RequestOptions): Promise<void>;
    /** Remove the realm's brand logo. */
    clearAuthProjectBrandLogo(projectId: string, environmentId: string, options?: RequestOptions): Promise<void>;
    /** Read the environment's supported auth configuration. */
    getEnvironmentCapability(projectId: string, environmentId: string, options?: RequestOptions): Promise<AuthProjectCapability>;
    /** Register the environment's application clients with the provider. */
    reconcileEnvironmentClients(projectId: string, environmentId: string, body: AuthProjectClientSyncRequest, options?: RequestOptions): Promise<AuthProjectClientSyncReport>;
    /** Delete one environment without touching its siblings. */
    deleteEnvironment(projectId: string, environmentId: string, body: AuthProjectEnvironmentDeletionRequest, options?: RequestOptions): Promise<AuthProjectEnvironmentDeletion>;
    /** Show what deleting an environment would remove and what stays active. */
    previewEnvironmentDeletion(projectId: string, environmentId: string, options?: RequestOptions): Promise<AuthProjectEnvironmentDeletionPreview>;
    /** Seed or reset sample organisations and accounts in a development environment. */
    seedAuthProjectDevSamplePeople(projectId: string, environmentId: string, body: DevSamplePeopleRequest, options?: RequestOptions): Promise<DevSamplePeopleResponse>;
    /** Delete one linked site and keep its environment. */
    deleteEnvironmentLinkedSite(projectId: string, environmentId: string, siteUuid: string, options?: RequestOptions): Promise<AuthDeletionSite>;
    /** Withdraw one environment's authority while retaining its data. */
    offboardEnvironment(projectId: string, environmentId: string, body: AuthProjectEnvironmentOffboardRequest, options?: RequestOptions): Promise<AuthProjectEnvironmentOffboarding>;
    /** Preview an auth configuration change. */
    previewEnvironmentDesiredState(projectId: string, environmentId: string, body: AuthProjectDesiredStateRequest, options?: RequestOptions): Promise<AuthProjectPreview>;
    /** Read the environment's configured auth state. */
    getEnvironmentStatus(projectId: string, environmentId: string, options?: RequestOptions): Promise<AuthProjectStatus>;
    /** Read the environment's authentication domain. */
    getEnvironmentAuthDomain(projectId: string, environmentId: string, options?: RequestOptions): Promise<AuthProjectDomainBinding>;
    /** Reserve a hostname a proven company domain covers for the environment. */
    bindEnvironmentAuthDomain(projectId: string, environmentId: string, body: AuthProjectDomainBindRequest, options?: RequestOptions): Promise<AuthProjectDomainBinding>;
    /** Admit the environment's reserved realm into a slot. */
    admitEnvironmentAuthDomain(projectId: string, environmentId: string, options?: RequestOptions): Promise<AuthProjectDomainBinding>;
    /** Disable the authentication domain. */
    disableEnvironmentAuthDomain(projectId: string, environmentId: string, options?: RequestOptions): Promise<AuthProjectDomainBinding>;
    /** Pin one realm component to an exact incident image identity. */
    setEnvironmentAuthDomainImageOverride(projectId: string, environmentId: string, body: AuthProjectDomainImageOverrideRequest, options?: RequestOptions): Promise<AuthProjectDomainBinding>;
    /** End the realm's incident image override. */
    clearEnvironmentAuthDomainImageOverride(projectId: string, environmentId: string, options?: RequestOptions): Promise<AuthProjectDomainBinding>;
    /** Reserve a platform-managed sign-in hostname for the environment. */
    mintEnvironmentAuthDomain(projectId: string, environmentId: string, body: AuthProjectDomainMintRequest, options?: RequestOptions): Promise<AuthProjectDomainBinding>;
    /** Release the authentication domain. */
    releaseEnvironmentAuthDomain(projectId: string, environmentId: string, body?: ReleaseAuthDomainRequest, options?: RequestOptions): Promise<AuthProjectDomainBinding>;
    /** Retry authentication domain provisioning. */
    retryEnvironmentAuthDomain(projectId: string, environmentId: string, options?: RequestOptions): Promise<AuthProjectDomainBinding>;
    /** Create a release from its file manifest. */
    createAppRelease(projectId: string, environmentId: string, body: AppReleaseCreateRequest, options?: RequestOptions): Promise<AppRelease>;
    /**
     * List the environment's releases.
     * @param limit Releases to return, newest first; default 20. 1 to 100.
     */
    listAppReleases(projectId: string, environmentId: string, limit?: number, options?: RequestOptions): Promise<AppReleaseList>;
    /** Serve a verified release on the environment's host. */
    promoteAppRelease(projectId: string, environmentId: string, releaseId: string, options?: RequestOptions): Promise<AppReleasePromotion>;
    /** Verify a release's stored files. */
    verifyAppRelease(projectId: string, environmentId: string, releaseId: string, options?: RequestOptions): Promise<AppRelease>;
    /** Publish a client release version from its manifest. */
    createClientRelease(projectId: string, environmentId: string, body: CreateClientReleaseRequest, options?: RequestOptions): Promise<ClientRelease>;
    /**
     * List the environment's client releases.
     * @param limit Releases to return, newest first; default 20. 1 to 100.
     */
    listClientReleases(projectId: string, environmentId: string, limit?: number, options?: RequestOptions): Promise<ClientReleaseList>;
    /** Verify a client release's stored files. */
    verifyClientRelease(projectId: string, environmentId: string, releaseId: string, options?: RequestOptions): Promise<ClientRelease>;
    /** Withdraw a client release. */
    withdrawClientRelease(projectId: string, environmentId: string, releaseId: string, options?: RequestOptions): Promise<ClientRelease>;
    /** Create an environment or organisation-custom application role. */
    createAuthProjectRole(projectId: string, environmentId: string, body: EnvironmentRoleCreateRequest, options?: RequestOptions): Promise<EnvironmentRole>;
    /** List environment and organisation-custom application roles. */
    listAuthProjectRoles(projectId: string, environmentId: string, organisationId?: string, options?: RequestOptions): Promise<EnvironmentRoleList>;
    /** Update an application role's name and permission set. */
    updateAuthProjectRole(projectId: string, environmentId: string, roleId: string, body: EnvironmentRoleUpdateRequest, options?: RequestOptions): Promise<EnvironmentRole>;
    /** Delete an unassigned custom application role. */
    deleteAuthProjectRole(projectId: string, environmentId: string, roleId: string, options?: RequestOptions): Promise<void>;
    /** List environment-defined application permissions. */
    listAuthProjectPermissions(projectId: string, environmentId: string, options?: RequestOptions): Promise<EnvironmentPermissionList>;
    /**
     * Define or update an environment permission.
     * @param permissionSlug 1 to 128 characters.
     */
    upsertAuthProjectPermission(projectId: string, environmentId: string, permissionSlug: string, body: EnvironmentPermissionUpsertRequest, options?: RequestOptions): Promise<EnvironmentPermission>;
    /**
     * Delete an unused environment permission.
     * @param permissionSlug 1 to 128 characters.
     */
    deleteAuthProjectPermission(projectId: string, environmentId: string, permissionSlug: string, options?: RequestOptions): Promise<void>;
    /** Assign multiple application roles to a membership. */
    setAuthProjectMembershipRoles(projectId: string, environmentId: string, membershipId: string, body: MembershipRolesSetRequest, options?: RequestOptions): Promise<MembershipRolesAssignment>;
    /** Read the environment's directory organisations. */
    listEnvironmentOrganisations(projectId: string, environmentId: string, options?: RequestOptions): Promise<AuthProjectEnvironmentOrganisationList>;
    /** Update an organisation's MFA enforcement policy. */
    updateAuthProjectOrganisation(projectId: string, environmentId: string, organisationId: string, body: OrganisationPolicyUpdateRequest, options?: RequestOptions): Promise<AuthProjectEnvironmentOrganisation>;
    /** List application principal addresses. */
    listPrincipals(projectId: string, environmentId: string, query?: ApplicationPrincipalListQuery, options?: RequestOptions): Promise<ApplicationPrincipalListResponse>;
    /** Bulk import application principals (JSON or CSV, max 500). */
    importApplicationPrincipals(projectId: string, environmentId: string, body: PrincipalImportRequest, options?: RequestOptions): Promise<PrincipalImportResponse>;
    /** Read an addressed principal's registered audience entitlements. */
    listPrincipalAudiences(target: ApplicationPrincipalTarget, options?: RequestOptions): Promise<PrincipalAudiences>;
    /** Grant one workload audience to an addressed principal. */
    grantPrincipalAudience(target: ApplicationPrincipalTarget, body: AudienceGrantRequest, options?: RequestOptions): Promise<AudienceGrant>;
    /** Revoke one workload audience without changing organisation membership or siblings. */
    revokePrincipalAudience(target: ApplicationPrincipalTarget, body: AudienceGrantRequest, options?: RequestOptions): Promise<AudienceGrant>;
    /** Invite one address into a directory and deliver the link. */
    issueInvitation(projectId: string, environmentId: string, body: AuthProjectInvitationIssueRequest, options?: RequestOptions): Promise<AuthProjectInvitationIssued>;
    /** List the environment's invitations. */
    listInvitations(projectId: string, environmentId: string, options?: RequestOptions): Promise<AuthProjectInvitationListResponse>;
    /** Replace one live invitation's link and offer it again. */
    redeliverInvitation(projectId: string, environmentId: string, body: AuthProjectInvitationRedeliveryRequest, options?: RequestOptions): Promise<AuthProjectInvitationIssued>;
    /** Withdraw a live invitation before it is used. */
    revokeInvitation(projectId: string, environmentId: string, body: AuthProjectInvitationRevocationRequest, options?: RequestOptions): Promise<AuthProjectInvitation>;
    /** List one application principal's email and phone contact points. */
    listPrincipalContacts(target: ApplicationPrincipalTarget, options?: RequestOptions): Promise<ApplicationPrincipalContacts>;
    /** Add an email contact point to an application principal. */
    addPrincipalEmail(target: ApplicationPrincipalTarget, body: AddContactEmailRequest, options?: RequestOptions): Promise<ContactEmailPoint>;
    /** Remove an email contact point from an application principal. */
    removePrincipalEmail(target: ApplicationPrincipalTarget, linkId: string, options?: RequestOptions): Promise<ApplicationPrincipalContacts>;
    /** Promote one linked email contact point to primary. */
    promotePrincipalEmail(target: ApplicationPrincipalTarget, linkId: string, options?: RequestOptions): Promise<ContactEmailPoint>;
    /** Add a phone contact point to an application principal. */
    addPrincipalPhone(target: ApplicationPrincipalTarget, body: AddContactPhoneRequest, options?: RequestOptions): Promise<ContactPhonePoint>;
    /** Remove a phone contact point from an application principal. */
    removePrincipalPhone(target: ApplicationPrincipalTarget, linkId: string, options?: RequestOptions): Promise<ApplicationPrincipalContacts>;
    /** Promote one linked phone contact point to primary. */
    promotePrincipalPhone(target: ApplicationPrincipalTarget, linkId: string, options?: RequestOptions): Promise<ContactPhonePoint>;
    /** Erase one application principal and everything it owns. */
    erasePrincipal(target: ApplicationPrincipalTarget, body: ApplicationPrincipalErasureRequest, options?: RequestOptions): Promise<ApplicationPrincipalErasure>;
    /** Export one application principal's complete record. */
    exportPrincipal(target: ApplicationPrincipalTarget, options?: RequestOptions): Promise<ApplicationPrincipalExport>;
    /** List an application identity's organisations. */
    listPrincipalMemberships(target: ApplicationPrincipalTarget, options?: RequestOptions): Promise<ApplicationMembershipContext>;
    /** End an application identity's membership of one organisation. */
    revokePrincipalMembership(projectId: string, environmentId: string, directoryId: string, providerSubject: string, body: ApplicationMembershipRevokeRequest, options?: RequestOptions): Promise<ApplicationMembershipRevocation>;
    /** Set one application principal's profile values. */
    setPrincipalProfile(target: ApplicationPrincipalTarget, body: CurrentAppProfileUpdate, options?: RequestOptions): Promise<ApplicationPrincipalProfile>;
    /** Read one application principal's profile values. */
    getPrincipalProfile(target: ApplicationPrincipalTarget, options?: RequestOptions): Promise<ApplicationPrincipalProfile>;
    /** Restore one suspended application principal. */
    restorePrincipal(target: ApplicationPrincipalTarget, options?: RequestOptions): Promise<ApplicationPrincipalSuspension>;
    /** List one application principal's live sessions. */
    listPrincipalSessions(projectId: string, environmentId: string, directoryId: string, providerSubject: string, options?: RequestOptions): Promise<ApplicationSessionInventory>;
    /** Revoke exactly one of an application principal's sessions. */
    revokePrincipalSession(projectId: string, environmentId: string, directoryId: string, providerSubject: string, body: ApplicationSessionRevokeRequest, options?: RequestOptions): Promise<ApplicationSessionRevocation>;
    /** Revoke every session of one application principal. */
    revokePrincipalSessions(projectId: string, environmentId: string, directoryId: string, providerSubject: string, body: ApplicationSessionsRevokeAllRequest, options?: RequestOptions): Promise<ApplicationSessionRevocation>;
    /** Suspend one application principal. */
    suspendPrincipal(target: ApplicationPrincipalTarget, options?: RequestOptions): Promise<ApplicationPrincipalSuspension>;
    /** Read the environment's identity directories and credential-store state. */
    listDirectories(projectId: string, environmentId: string, options?: RequestOptions): Promise<AuthProjectDirectoryStatus>;
    /** Enable, pause, resume or release one directory credential store. */
    actOnDirectory(projectId: string, environmentId: string, action: AuthProjectDirectoryAction, body: AuthProjectDirectoryRequest, options?: RequestOptions): Promise<AuthProjectOperation>;
    /**
     * Record split-selection candidate merge.
     * @param environmentId Project environment UUID.
     */
    mergeAppProcessingCandidates(environmentId: string, body: AppProcessingMergeCandidatesRequest, options?: RequestOptions): Promise<AppProcessingJob>;
    /**
     * Get environment processing configuration.
     * @param environmentId Project environment UUID.
     */
    getAppProcessingConfig(environmentId: string, options?: RequestOptions): Promise<AppProcessingConfig>;
    /**
     * Update environment processing configuration.
     * @param environmentId Project environment UUID.
     */
    updateAppProcessingConfig(environmentId: string, body: UpdateAppProcessingConfigRequest, options?: RequestOptions): Promise<AppProcessingConfig>;
    /**
     * Enqueue an asset processing job.
     * @param environmentId Project environment UUID.
     */
    createAppProcessingJob(environmentId: string, body: AppProcessingCreateJobRequest, options?: RequestOptions): Promise<AppProcessingJob>;
    /**
     * List asset processing jobs.
     * @param environmentId Project environment UUID.
     * @param organisationId Owning organisation UUID.
     */
    listAppProcessingJobs(environmentId: string, organisationId?: string, options?: AppProcessingListJobsOptions): Promise<AppProcessingJobList>;
    /**
     * Get asset processing job.
     * @param environmentId Project environment UUID.
     * @param jobId Processing job UUID.
     * @param organisationId Owning organisation UUID.
     */
    getAppProcessingJob(environmentId: string, jobId: string, organisationId?: string, options?: RequestOptions): Promise<AppProcessingJob>;
    /**
     * Upload and preview a validated CSV import batch.
     * @param environmentId Project environment UUID.
     * @param organisationId Owning organisation UUID.
     */
    createProcessingCsvImport(environmentId: string, organisationId: string, body: CreateCSVImportRequest, options?: RequestOptions): Promise<ImportDetail>;
    /**
     * Get CSV import summary and paginated rows.
     * @param environmentId Project environment UUID.
     * @param organisationId Owning organisation UUID.
     * @param importId CSV import batch UUID.
     */
    getProcessingCsvImport(environmentId: string, organisationId: string, importId: string, query?: GetProcessingCsvImportQuery, options?: RequestOptions): Promise<ImportDetail>;
    /**
     * Commit a validated CSV import batch.
     * @param environmentId Project environment UUID.
     * @param organisationId Owning organisation UUID.
     * @param importId CSV import batch UUID.
     */
    commitProcessingCsvImport(environmentId: string, organisationId: string, importId: string, body: CommitCSVImportRequest, options?: RequestOptions): Promise<CommitResult>;
    /**
     * Update CSV column mapping and re-validate all rows.
     * @param environmentId Project environment UUID.
     * @param organisationId Owning organisation UUID.
     * @param importId CSV import batch UUID.
     */
    updateProcessingCsvImportMapping(environmentId: string, organisationId: string, importId: string, body: UpdateCSVMappingRequest, options?: RequestOptions): Promise<ImportSummary>;
    /**
     * Repair bad CSV import rows and re-validate.
     * @param environmentId Project environment UUID.
     * @param organisationId Owning organisation UUID.
     * @param importId CSV import batch UUID.
     */
    patchProcessingCsvImportRows(environmentId: string, organisationId: string, importId: string, body: PatchCSVRowsRequest, options?: RequestOptions): Promise<ImportSummary>;
    /**
     * Undo a committed CSV import batch.
     * @param environmentId Project environment UUID.
     * @param organisationId Owning organisation UUID.
     * @param importId CSV import batch UUID.
     */
    undoProcessingCsvImport(environmentId: string, organisationId: string, importId: string, options?: RequestOptions): Promise<UndoResult>;
    /**
     * Batch index permission-scoped search documents.
     * @param environmentId Project environment UUID.
     * @param organisationId Owning organisation UUID.
     */
    indexProcessingSearchDocuments(environmentId: string, organisationId: string, body: IndexSearchDocumentsRequest, options?: RequestOptions): Promise<IndexSearchDocumentsResponse>;
    /**
     * Delete one indexed search document.
     * @param environmentId Project environment UUID.
     * @param organisationId Owning organisation UUID.
     * @param docId Indexed document identifier.
     */
    deleteProcessingSearchDocument(environmentId: string, organisationId: string, docId: string, options?: RequestOptions): Promise<void>;
    /**
     * Execute a permission-scoped typo-tolerant search query.
     * @param environmentId Project environment UUID.
     * @param organisationId Owning organisation UUID.
     */
    queryProcessingSearch(environmentId: string, organisationId: string, body: SearchQueryRequest, options?: RequestOptions): Promise<QueryResult>;
    /**
     * Render a versioned HTML template to PDF via Gotenberg.
     * @param environmentId Project environment UUID.
     */
    renderProcessingPdf(environmentId: string, body: RenderPDFRequest, options?: RequestOptions): Promise<RenderPDFResponse>;
    /**
     * Publish an immutable versioned HTML PDF template.
     * @param environmentId Project environment UUID.
     */
    publishProcessingPdfTemplate(environmentId: string, body: PublishPDFTemplateRequest, options?: RequestOptions): Promise<TemplateRecord>;
    /**
     * List published HTML PDF templates.
     * @param environmentId Project environment UUID.
     * @param templateKey Optional template key filter.
     */
    listProcessingPdfTemplates(environmentId: string, templateKey?: string, options?: RequestOptions): Promise<ListPDFTemplatesResponse>;
    /**
     * Get environment processing status.
     * @param environmentId Project environment UUID.
     */
    getAppProcessingStatus(environmentId: string, options?: RequestOptions): Promise<AppProcessingStatus>;
    /**
     * Get environment processing monthly usage.
     * @param environmentId Project environment UUID.
     */
    getAppProcessingUsage(environmentId: string, query?: AppProcessingUsageQuery, options?: RequestOptions): Promise<AppProcessingUsage>;
}
