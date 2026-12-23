// AuthProjectAdminClient manages Custd projects, their environments, and the
// application principals a directory holds inside an environment through
// /api/v1/admin/auth-projects.
//
// Every call is a control-plane call that a machine credential may make only
// when it names the platform user it acts for. Set `owningUserUuid` on the
// call's RequestOptions and it is sent as X-Custd-Owning-User-UUID; Custd
// validates the named user as a live member of the machine caller's own
// company. A human administrator's own token subject is the actor and leaves
// the option unset.

import {
  type AppProcessingConfig,
  type AppProcessingCreateJobRequest,
  type AppProcessingJob,
  type AppProcessingJobList,
  type AppProcessingMergeCandidatesRequest,
  type AppProcessingStatus,
  type AppProcessingUsage,
  type AppProcessingUsageQuery,
  appProcessingPath,
  type UpdateAppProcessingConfigRequest,
} from "./admin-app-processing.js";
import {
  APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT_MS,
  type AppRealtimeGrant,
  type AppRealtimeGrantRequest,
  type AppRealtimePublishBatch,
  type AppRealtimePublishResult,
  type AppRealtimeStatus,
  appRealtimePath,
} from "./admin-app-realtime.js";
import type {
  AppRelease,
  AppReleaseCreateRequest,
  AppReleaseList,
  AppReleasePromotion,
  AppReleaseUploadedFile,
} from "./admin-app-releases.js";
import type {
  EnvironmentPermission,
  EnvironmentPermissionList,
  EnvironmentPermissionUpsertRequest,
  EnvironmentRole,
  EnvironmentRoleCreateRequest,
  EnvironmentRoleList,
  EnvironmentRoleUpdateRequest,
  MembershipRolesAssignment,
  MembershipRolesSetRequest,
} from "./admin-app-roles.js";
import type {
  AppAuditEventBatch,
  AppPrincipalAuthorityDecision,
  AppPrincipalAuthorityRequest,
  AppServerCredential,
  AppServerCredentialList,
  AppServerCredentialScopeAudit,
  AppUsageBatch,
  AppWriteResult,
} from "./admin-app-writes.js";
import {
  type AppCreateRequest,
  type AppCreation,
  type AppDeployCredential,
  type AppDeployCredentialList,
  type AppListResponse,
  type AppNativeSignInRequest,
  type AppOverview,
  type AppSignInRequest,
  type AppSummary,
  appPath,
  type HostedAppRemoval,
  type PurchaseHandoffCredential,
  type PurchaseHandoffCredentialList,
} from "./admin-apps.js";
import type {
  AuthProjectAppLinkList,
  AuthProjectBrandLogo,
  AuthProjectDomainBinding,
  AuthProjectDomainBindRequest,
  AuthProjectDomainImageOverrideRequest,
  AuthProjectDomainMintRequest,
} from "./admin-auth-project-domain.js";
import type {
  ClientRelease,
  ClientReleaseList,
  ClientReleaseUploadedFile,
  CreateClientReleaseRequest,
} from "./admin-client-releases.js";
import type { ApplicationProfileAddress } from "./app-account.js";
import type { RequestOptions } from "./index.js";

/** How an environment's identity boundary is shared. Custd owns both values. */
export type AuthProjectIdentityMode = "isolated" | "shared";

/**
 * How an environment decides which principals an audience admits.
 *
 * "organisation_membership" is the pre-existing behaviour: any live member of the environment's
 * organisation is admitted for every registered audience. "explicit_grants" admits an audience only
 * when the principal holds a grant for that exact audience. The caller must declare it on creation
 * and it cannot be changed afterwards.
 */
export type AuthProjectAudienceEntitlementMode = "organisation_membership" | "explicit_grants";

/** Body of POST /api/v1/admin/auth-projects. */
export type AuthProjectCreateRequest = {
  slug: string;
  name: string;
  environmentSlug: string;
  identityMode: AuthProjectIdentityMode;
  audienceEntitlementMode: AuthProjectAudienceEntitlementMode;
};

/** Body of POST /api/v1/admin/auth-projects/{projectId}/environments. */
export type AuthProjectEnvironmentCreateRequest = {
  slug: string;
  name: string;
  identityMode: AuthProjectIdentityMode;
  audienceEntitlementMode: AuthProjectAudienceEntitlementMode;
};

/** One project and the environment the call is scoped to. */
export type AuthProjectSummary = {
  projectId: string;
  slug: string;
  name: string;
  environmentId: string;
  environmentSlug: string;
  identityMode: AuthProjectIdentityMode;
  audienceEntitlementMode: AuthProjectAudienceEntitlementMode;
  /** Persisted company of this project; null means explicitly unbound, never inferred. */
  companyUuid: string | null;
};

/** Result of binding an explicitly unbound project to the authenticated human owner's company. */
export type AuthProjectCompanyBinding = {
  projectId: string;
  companyUuid: string;
};

/** Response to creating a project. */
export type AuthProjectCreation = {
  project: AuthProjectSummary;
  operationId: string;
  /** The same body and Idempotency-Key returned the original operation. */
  replayed: boolean;
  /** The environment is serving; it does not mean application login is enabled. */
  runtimeReady: boolean;
};

/** A project with no environment. Give it one with `createEnvironment` or remove it with `deleteProject`. */
export type AuthEmptyProject = {
  projectId: string;
  slug: string;
  name: string;
  /** Persisted company of this project; null means explicitly unbound, never inferred. */
  companyUuid: string | null;
};

/** One page of GET /api/v1/admin/auth-projects: an entry per environment, and each project with none. */
export type AuthProjectListResponse = {
  projects: AuthProjectSummary[];
  emptyProjects: AuthEmptyProject[];
  /** Cursor for the next page; absent on the last page. */
  nextAfter?: string;
};

/** One session a directory holds for an application principal. No token or credential. */
export type ApplicationSession = {
  sessionId: string;
  active: boolean;
  authenticatedAt?: string;
  authenticatorAssuranceLevel?: string;
  expiresAt?: string;
  issuedAt?: string;
};

/** Response to listing one application principal's live sessions. */
export type ApplicationSessionInventory = {
  projectId: string;
  environmentId: string;
  directoryId: string;
  principalId: string;
  sessions: ApplicationSession[];
};

/**
 * Query for GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/principals.
 * `cursor` is the opaque `nextCursor` the previous page returned and is left off when
 * empty. `limit` bounds the page; Custd applies its own default of 100 and maximum of
 * 100, so a positive limit is passed through unchanged.
 */
export type ApplicationPrincipalListQuery = {
  cursor?: string;
  limit?: number;
};

/**
 * One application principal admitted to one directory. `providerSubject` is the
 * opaque management address the principal routes take; `principalId` is the
 * application identity UUID it resolves to.
 */
export type ApplicationPrincipalListItem = {
  principalId: string;
  directoryId: string;
  providerSubject: string;
  enabled: boolean;
};

/** One page of an environment's application principals. */
export type ApplicationPrincipalListResponse = {
  /** Empty, never null, when the environment holds no principals. */
  principals: ApplicationPrincipalListItem[];
  /** Cursor for the next page; absent on the last page. */
  nextCursor?: string;
};

/** Body of POST .../principals/{providerSubject}/sessions/revoke. */
export type ApplicationSessionRevokeRequest = {
  sessionId: string;
};

/** Response to revoking sessions. */
export type ApplicationSessionRevocation = {
  projectId: string;
  directoryId: string;
  principalId: string;
  /** Number of sessions ended. */
  revoked: number;
  sessionId?: string;
};

/** Body of POST .../principals/{providerSubject}/sessions/revoke-all. */
export type ApplicationSessionsRevokeAllRequest = {
  /** Must be true; a missing field is never read as the strongest action. */
  confirm: boolean;
};

/** Body of POST .../principals/{providerSubject}/memberships/revoke. */
export type ApplicationMembershipRevokeRequest = {
  organisationId: string;
};

/** Response to ending a membership. The row is kept with removedAt stamped. */
export type ApplicationMembershipRevocation = {
  projectId: string;
  environmentId: string;
  directoryId: string;
  principalId: string;
  organisationId: string;
  removedAt: string;
  removed: boolean;
};

/** Server-owned principal address; every identifier is escaped as a path segment. */
export type ApplicationPrincipalTarget = {
  projectId: string;
  environmentId: string;
  directoryId: string;
  providerSubject: string;
};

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

export type ApplicationPrincipalMembershipView = {
  organisationId: string;
  organisationSlug: string;
  organisationName: string;
  role: "administrator" | "member" | "viewer";
  createdAt: string;
  removedAt?: string;
};

export type ApplicationPrincipalProfileValueView = { fieldKey: string; value: string };
export type ApplicationIdentityTraitValue =
  | string
  | number
  | boolean
  | null
  | ApplicationIdentityTraitValue[]
  | { [name: string]: ApplicationIdentityTraitValue };

export type ApplicationIdentityTrait = { name: string; value: ApplicationIdentityTraitValue };
export type ApplicationIdentityTraitsStatus =
  | "included"
  | "incomplete"
  | "identity_absent"
  | "directory_unavailable"
  | "provider_unreadable";

export type ApplicationPrincipalIdentityExport = {
  providerIssuer: string;
  providerSubject: string;
  traitsStatus: ApplicationIdentityTraitsStatus;
  traits: ApplicationIdentityTrait[] | null;
};

/** Every public identity carries its own completeness status; never credential material. */
export type ApplicationPrincipalExport = {
  projectId: string;
  environmentId: string;
  directoryId: string;
  principalId: string;
  enabled: boolean;
  createdAt: string;
  identities: ApplicationPrincipalIdentityExport[] | null;
  memberships: ApplicationPrincipalMembershipView[] | null;
  profileValues: ApplicationPrincipalProfileValueView[] | null;
  profileAddress?: ApplicationProfileAddress;
};

/** Explicit confirmation is mandatory; erasure has no default strongest action. */
export type ApplicationPrincipalErasureRequest = { confirm: true };

export type ApplicationPrincipalErasure = {
  projectId: string;
  environmentId: string;
  directoryId: string;
  principalId: string;
  status: string;
  invitations: number;
  magicLinks: number;
  memberships: number;
  mappings: number;
  profileValues: number;
  principals: number;
  revision: number;
  replayed: boolean;
  /** False on a replay whose receipt does not carry the original deletion counts. */
  countsRecorded: boolean;
};

/** One application audience the environment admits and its provider registration settings. */
export type AuthProjectAudienceBinding = {
  audience: string;
  publicClient: boolean;
  redirectUris: string[] | null;
  postLogoutRedirectUris: string[] | null;
  allowedOrigins: string[] | null;
};

/** One profile field's policy inside the environment's desired state. */
export type AuthProjectProfileField = {
  key: string;
  required: boolean;
  visibleToApplication: boolean;
  editableBy: string;
};

/** Whether hosted realm surfaces show shared product marks. */
export type AuthProjectBrandMode = "shared" | "white_label";

/** The realm’s color scheme. */
export type AuthProjectBrandPalette = "default" | "light" | "dark";

/**
 * The environment configuration an apply writes. A consumer builds it from these
 * fields alone: `audiences` carries the audience binding, and the remaining
 * fields carry the rest. The legal scalar vocabularies are read from the
 * environment's capability operation, not fixed here.
 *
 * The realm fields `loginPaused`, `brandAccent`, `signInMethods` and
 * `profileFields` follow one rule: leaving a field out, or sending null, keeps the
 * stored value; `""` or `[]` clears it; `loginPaused` true or false sets the pause.
 * A tool that manages only its own sections therefore never wipes the others.
 */
export type AuthProjectDesiredState = {
  identityMode: AuthProjectIdentityMode;
  registrationPolicy: string;
  /** Pauses the realm's sign-in. Leaving it out keeps the stored pause. */
  loginPaused?: boolean | null;
  audiences: AuthProjectAudienceBinding[] | null;
  /** The profile-field policy, replaced in full when sent. Leaving it out keeps it; `[]` clears it. */
  profileFields?: AuthProjectProfileField[] | null;
  /** The sign-in accent as #rrggbb. Leaving it out keeps it; `""` restores the shared default. */
  brandAccent?: string | null;
  /** Leaving it out or sending null keeps the stored mode. `shared` restores product marks. */
  brandMode?: AuthProjectBrandMode | null;
  /** Leaving it out or sending null keeps the stored palette. `default` restores the shared theme. */
  brandPalette?: AuthProjectBrandPalette | null;
  /** An HTTPS support link on the verified app origin. Null or omission keeps it; `""` clears it. */
  brandSupportUrl?: string | null;
  /** An HTTPS privacy link on the verified app origin. Null or omission keeps it; `""` clears it. */
  brandPrivacyUrl?: string | null;
  /** Registered HTTPS destination from hosted account settings. Null or omission keeps it; `""` clears it. */
  accountReturnUrl?: string | null;
  /** Label for the hosted account return destination. Null or omission keeps it; `""` clears it. */
  accountReturnLabel?: string | null;
  /** The application name shown on invitations and hosted sign-in; empty when none is chosen. */
  displayName?: string;
  /** Which surface owns the display name: `application` or `hosting`. Provenance, never authority. */
  displayNameSource?: string;
  /** With an empty displayName and a declared source, gives up a name that source set. Never returned. */
  withdrawDisplayName?: boolean;
  /**
   * Narrows the offered sign-in methods. Leaving it out keeps the stored set; `[]` clears it, which
   * offers whatever the credential store can complete.
   */
  signInMethods?: string[] | null;
  /** The remembered-session offer. Leaving it out keeps the stored setting. */
  applicationSessionPolicy?: AuthProjectApplicationSessionPolicy;
  /** The social providers offered. Leaving it out keeps the stored section. */
  socialSignIn?: AuthProjectSocialSignIn;
  /**
   * Serves the environment as a hosted application. Leaving it out keeps the
   * stored section, so an apply cannot switch an app off by omission.
   */
  hosting?: AuthProjectHosting;
};

/**
 * The environment configuration a status reports. It always carries the realm fields an
 * apply may leave out: `brandAccent` is `""` when unset, and `loginPaused`
 * is false when sign-in is not paused.
 */
export type AuthProjectConfiguredState = AuthProjectDesiredState & {
  loginPaused: boolean;
  profileFields: AuthProjectProfileField[] | null;
  brandAccent: string;
  signInMethods: string[] | null;
};

export type AuthProjectApplicationSessionPolicy = "offer_remember_me" | "short_only";

export type AuthProjectSocialProviderName = "google" | "github";

/** One social provider. `shared` uses Custd's provider app; `own` needs the owner's clientId and, once, its secret. */
export type AuthProjectSocialProvider = {
  provider: AuthProjectSocialProviderName;
  mode: "shared" | "own";
  clientId?: string;
  /** Write-only; leaving it out keeps the stored secret while clientId is unchanged. */
  clientSecret?: string;
  /** Read-only: whether a secret is stored. */
  clientSecretSet?: boolean;
};

/** Read-only: what the sign-in directory offers now, and the callback URLs to register with an own provider app. */
export type AuthProjectSocialSignInStatus = {
  callbackUrls: Array<{ provider: AuthProjectSocialProviderName; url: string }> | null;
  providers: Array<{
    provider: AuthProjectSocialProviderName;
    mode: "shared" | "own";
    state: "active" | "applying" | "unavailable" | "waiting_for_directory";
    note: string;
  }> | null;
};

export type AuthProjectSocialSignIn = {
  providers: AuthProjectSocialProvider[] | null;
  status?: AuthProjectSocialSignInStatus;
};

/** Whether an environment is served as a hosted application. */
export type AuthProjectHostingMode = "disabled" | "enabled";

/** One capability a hosted application turns on; the discovery document lists the enabled ones. */
export type AuthProjectHostingCapability = "tracking" | "error_capture" | "app_data" | "sign_in";

/** The tenant data scope and resource the hosted Site writes to. */
export type AuthProjectHostingIngestTarget = {
  scopeUuid: string;
  resourceUuid: string;
};

/**
 * The environment's application hosting section. The host is not part of it:
 * the server derives it from the project and environment slugs and reports it
 * on `AuthProjectStatus.hosting`. `ingestTarget` is required while enabled.
 */
export type AuthProjectHosting = {
  mode: AuthProjectHostingMode;
  capabilities: AuthProjectHostingCapability[];
  ingestTarget?: AuthProjectHostingIngestTarget;
};

/** The public client a hosted app signs people in with. */
export type AuthProjectHostedSignIn = {
  clientId: string;
  audience: string;
  redirectUri: string;
  postLogoutRedirectUri: string;
};

/** A hosted environment's derived serving identity. `signIn` is absent unless `sign_in` is on. */
export type AuthProjectHostingStatus = {
  host: string;
  origin: string;
  signIn?: AuthProjectHostedSignIn;
};

/**
 * Body of both the apply and preview operations. `expectedRevision` is the
 * revision the caller read; Custd refuses an apply when the stored revision has
 * moved.
 */
export type AuthProjectDesiredStateRequest = {
  desiredState: AuthProjectDesiredState;
  expectedRevision: number;
};

/** The receipt an apply returns. */
export type AuthProjectOperation = {
  id: string;
  kind: string;
  status: string;
  revision: number;
  idempotencyKey: string;
  appliedAt: string;
  /** The same body and Idempotency-Key returned the original operation. */
  replayed: boolean;
};

/** One field-level change a preview reports. */
export type AuthProjectChange = {
  field: string;
  before: string;
  after: string;
};

/** The field-level change set an apply would write. A preview writes nothing. */
export type AuthProjectPreview = {
  projectId: string;
  environmentId: string;
  revision: number;
  changes: AuthProjectChange[] | null;
  sideEffects: string[] | null;
  noOp: boolean;
};

/**
 * One audience's provider registration read back from status. `clientId` is the
 * derived `custd-app-<environmentId>-<audienceSlug>` the binding resolves to.
 */
export type AuthProjectClientRegistration = {
  audience: string;
  clientId: string;
  observed: boolean;
};

/** The registration half of status: the provider clients Custd is known to hold. */
export type AuthProjectClientSync = {
  clientIds: string[] | null;
  revision: number;
  checkedAt: string;
  current: boolean;
  registrations: AuthProjectClientRegistration[] | null;
  issuer?: string;
  errorCategory?: string;
};

/**
 * The environment's configured state and applied revision. `desired.audiences`
 * is the audience binding the caller applied, so the
 * project/environment/audience mapping is readable here after an apply.
 * `reconciled` describes the configuration and `loginReady` describes
 * execution; neither is inferred from the other. `clientSync` is absent until
 * registration has run.
 */
export type AuthProjectStatus = {
  projectId: string;
  environmentId: string;
  revision: number;
  desired: AuthProjectConfiguredState;
  reconciled: boolean;
  reconcileNote: string;
  loginReady: boolean;
  loginNote: string;
  /** Non-failing configuration guidance, when available. */
  recommendations?: string[] | null;
  clientSync?: AuthProjectClientSync;
  /** Persisted company of this environment's project; null means explicitly unbound, never inferred. */
  companyUuid: string | null;
  companySlug?: string;
  /** The URL of the realm's uploaded logo, absent when it has none. */
  brandLogoUrl?: string;
  /** The URL of the realm's own favicon, absent when it has none and its pages show the logo. */
  brandFaviconUrl?: string;
  /** The derived serving identity of a hosted environment, absent when it is not served. */
  hosting?: AuthProjectHostingStatus;
};

/** One directory credential-store action Custd defines. */
export type AuthProjectDirectoryAction = "enable" | "pause" | "resume" | "release";

/**
 * The configured modes one environment may use, so a caller can show
 * unavailable options honestly rather than offering them. The legal
 * vocabularies are server-owned and surfaced unchanged.
 */
export type AuthProjectCapability = {
  identityModes: string[] | null;
  registrationPolicies: string[] | null;
  profileFieldKeys: string[] | null;
  audienceConstraints: string;
  subjectUniqueness: string;
};

/** One directory's credential-store state as reported. */
export type AuthProjectDirectoryView = {
  poolId: string;
  poolSlug: string;
  state: string;
  slotRef?: string;
  runtimePublicUrl?: string;
  revision: number;
  attemptCount: number;
  lastErrorCategory?: string;
  readyAt?: string;
};

/**
 * The deployment's declared credential-store pool. The pool is deployment-wide,
 * so every environment's report carries the same numbers.
 */
export type AuthProjectDirectoryCapacity = { declared: number; inUse: number; free: number };

/**
 * The environment's identity directories and their credential-store readiness.
 * `ready` is true only when every directory that has a store row is serving.
 */
export type AuthProjectDirectoryStatus = {
  projectId: string;
  environmentId: string;
  revision: number;
  directories: AuthProjectDirectoryView[] | null;
  ready: boolean;
  capacity: AuthProjectDirectoryCapacity;
};

/** Body of a directory action. It cannot name a store, runtime URL or state. */
export type AuthProjectDirectoryRequest = { poolId: string; expectedRevision: number };

/** One organisation an environment's directory holds. It carries no member data. */
export type AuthProjectEnvironmentOrganisation = {
  organisationId: string;
  slug: string;
  name: string;
  identityPoolId: string;
  mfaRequired: boolean;
};

/** The named list an environment's organisation read answers with. */
export type AuthProjectEnvironmentOrganisationList = {
  projectId: string;
  environmentId: string;
  organisations: AuthProjectEnvironmentOrganisation[] | null;
};

/** Request options for listing app processing jobs with optional pagination. */
export type AppProcessingListJobsOptions = RequestOptions & {
  limit?: number;
  offset?: number;
};

/** One row in a bulk principal import. Never log `passwordHash`. */
export type PrincipalImportRow = {
  email: string;
  firstName?: string;
  lastName?: string;
  organisationId?: string;
  organisationSlug?: string;
  passwordHash?: string;
  role?: string;
  roles?: string[];
};

export type PrincipalImportRequest = {
  rows: PrincipalImportRow[];
};

export type PrincipalImportRowStatus = "created" | "linked" | "refused";

export type PrincipalImportRowResult = {
  row: number;
  email: string;
  status: PrincipalImportRowStatus;
  principalId?: string;
  reason?: string;
};

export type PrincipalImportResponse = {
  projectId: string;
  environmentId: string;
  total: number;
  created: number;
  linked: number;
  refused: number;
  results: PrincipalImportRowResult[];
};

export type OrganisationPolicyUpdateRequest = {
  mfaRequired: boolean | null;
};

export type EnvironmentAccountWebhookUpsertRequest = {
  endpointUrl: string;
  enabled: boolean;
  eventTypes: string[];
};

export type EnvironmentAccountWebhook = {
  id: string;
  companyId: string;
  environmentId: string;
  subscriptionId?: string;
  endpointUrl: string;
  enabled: boolean;
  eventTypes: string[];
  createdAt: string;
};

/** Body of clients/reconcile: the revision the caller read. */
export type AuthProjectClientSyncRequest = { expectedRevision: number };

/** One audience's reconcile outcome, reporting what the provider was observed to hold. */
export type AuthProjectClientSyncRegistration = {
  audience: string;
  clientId: string;
  action: string;
  reason?: string;
};

/**
 * One reconcile's outcome. `superseded` reports that the environment's
 * configuration moved while this run was writing.
 */
export type AuthProjectClientSyncReport = {
  environmentId: string;
  revision: number;
  checkedAt: string;
  errorCategory?: string;
  superseded: boolean;
  clients: AuthProjectClientSyncRegistration[] | null;
};

/** One invitation as a caller sees it. It never carries the token or its hash. */
export type AuthProjectInvitation = {
  invitationId: string;
  email: string;
  membershipRole: string;
  poolId: string;
  organisationId: string;
  expiresAt: string;
  createdAt: string;
  /** open, accepted, revoked or expired. */
  state: string;
  /** Only meaningful on the response to issuing an invitation; absent elsewhere. */
  delivered?: boolean;
  /** Server-recorded acceptance linkage. Unavailable when absent/null; never infer from email. */
  acceptedPrincipalId?: string | null;
};

/** Body of POST .../invitations. It cannot name a project, environment, token or state. */
export type AuthProjectInvitationIssueRequest = {
  poolId: string;
  organisationId: string;
  email: string;
  membershipRole: string;
  expiresInSeconds: number;
};

/** Response to issuing one invitation; `inviteUrl` is returned exactly once. */
export type AuthProjectInvitationIssued = {
  invitation: AuthProjectInvitation;
  inviteUrl: string;
  replayed: boolean;
};

/** An environment's invitations, newest first. */
export type AuthProjectInvitationListResponse = { invitations: AuthProjectInvitation[] | null };

/** Body of POST .../invitations/revoke. */
export type AuthProjectInvitationRevocationRequest = { invitationId: string };

/** Body of POST .../invitations/redeliver. It cannot carry a link. */
export type AuthProjectInvitationRedeliveryRequest = { invitationId: string };

/** One audience's admission state; managed means explicit grants are required. */
export type PrincipalAudience = { audience: string; granted: boolean; managed: boolean };
export type PrincipalAudiences = {
  audienceEntitlementMode: AuthProjectAudienceEntitlementMode;
  audiences: PrincipalAudience[];
};
/** Directory, organisation and exact registered audience for a grant or revoke. */
export type AudienceGrantRequest = { directoryId: string; audience: string; organisationId: string };
export type AudienceGrant = {
  principalId: string;
  organisationId: string;
  audience: string;
  granted: boolean;
  managed: boolean;
};

/** One field of a principal's profile as the policy discloses it. */
export type ApplicationProfileField = {
  fieldKey: string;
  value?: string;
  present: boolean;
  required: boolean;
  editableBy: "user" | "provider" | "administrator";
  editable: boolean;
};

/**
 * One principal's profile. It carries only the fields the policy marks visible
 * and names required fields with no stored value as `missingRequired`.
 */
export type ApplicationPrincipalProfile = {
  projectId: string;
  environmentId: string;
  directoryId: string;
  principalId: string;
  fields: ApplicationProfileField[] | null;
  missingRequired: string[] | null;
  address?: ApplicationProfileAddress;
  /** False until Custd can verify a phone number. */
  phoneNumberVerified: boolean;
};

/** One field value a caller asks to store. An empty `value` clears an optional field. */
export type ApplicationProfileValue = { fieldKey: string; value: string };

/**
 * Body of POST .../profile. The boundary comes from the URL, not the body. A given `address` replaces
 * the stored one; an address whose parts are all empty clears it.
 */
export type ApplicationProfileValuesRequest = {
  values?: ApplicationProfileValue[];
  address?: ApplicationProfileAddress;
};

/** One organisation an application principal may act for, with its role there. */
export type ApplicationMembershipChoice = {
  organisationId: string;
  organisationSlug: string;
  organisationName: string;
  role: "administrator" | "member" | "viewer";
};

/** The set of organisations one application principal may act for. */
export type ApplicationMembershipContext = {
  projectId: string;
  environmentId: string;
  directoryId: string;
  principalId: string;
  memberships: ApplicationMembershipChoice[] | null;
};

/**
 * Body of POST /auth-projects/{projectId}/delete. `confirmSlug` must equal the
 * stored project slug exactly.
 */
export type AuthProjectDeletionRequest = { confirmSlug: string };

/** What deleting a project released, grouped so the receipt documents the cascade. */
export type AuthProjectReleasedResources = {
  environments: number;
  directories: number;
  organisations: number;
  memberships: number;
  invitations: number;
  audienceBindings: number;
  operations: number;
};

/** The receipt for a deleted project. */
export type AuthProjectDeletion = {
  projectId: string;
  slug: string;
  name: string;
  released: AuthProjectReleasedResources;
  /** The hosted application data removed from each environment. */
  hosting: AuthProjectHostingRemoval[] | null;
};

/** The hosted application rows removed with one environment. */
export type AuthEnvironmentHostingRemoval = {
  sites: number;
  releases: number;
  releaseObjects: number;
  shareCardObjects: number;
  items: number;
  links: number;
  collectionEntries: number;
  measurementProjects: number;
  meetings: number;
  uncertaintyModels: number;
  requestSummaries: number;
  alertRules: number;
  alertSubscriptions: number;
  alertWebhooks: number;
  alertDeliveries: number;
};

export type AuthProjectHostingRemoval = {
  environmentId: string;
  slug: string;
  removed: AuthEnvironmentHostingRemoval;
};

/**
 * Body of POST .../environments/{environmentId}/delete. `confirmSlug` must equal
 * the stored environment slug exactly.
 */
export type AuthProjectEnvironmentDeletionRequest = { confirmSlug: string };

/** What deleting one environment released, grouped for the receipt. */
export type AuthProjectEnvironmentReleasedResources = {
  directories: number;
  organisations: number;
  memberships: number;
  invitations: number;
  audienceBindings: number;
  operations: number;
  profileValues: number;
};

/** The receipt for a deleted environment; it names both project and environment. */
export type AuthProjectEnvironmentDeletion = {
  projectId: string;
  projectSlug: string;
  environmentId: string;
  slug: string;
  name: string;
  released: AuthProjectEnvironmentReleasedResources;
  hosting: AuthEnvironmentHostingRemoval;
};

/**
 * Body of POST .../environments/{environmentId}/offboard. `confirmSlug` must equal
 * the stored environment slug exactly.
 */
export type AuthProjectEnvironmentOffboardRequest = { confirmSlug: string };

/** The provider half of one offboard; `status` is complete, pending or unavailable. */
export type AuthEnvironmentClientCleanup = {
  status: string;
  clientsRemoved: number;
  errorCategory?: string;
};

/** What an offboard kept, so the receipt states plainly that nothing was destroyed. */
export type AuthEnvironmentRetainedResources = {
  directories: number;
  organisations: number;
  memberships: number;
  invitations: number;
  profileValues: number;
  reservedSlots: number;
};

/**
 * The receipt for one offboarded environment: its authority is withdrawn and its
 * owned provider clients reconciled away, while the environment and its identity
 * data are retained.
 */
export type AuthProjectEnvironmentOffboarding = {
  projectId: string;
  projectSlug: string;
  environmentId: string;
  slug: string;
  name: string;
  authorityWithdrawn: boolean;
  loginPaused: boolean;
  revision: number;
  clientCleanup: AuthEnvironmentClientCleanup;
  retained: AuthEnvironmentRetainedResources;
  hosting: AuthEnvironmentHostingWithdrawal;
};

/** What offboarding withdrew from a hosted environment; `status` says whether it finished. */
export type AuthEnvironmentHostingWithdrawal = {
  status: string;
  sites: number;
  activeReleases: number;
  alertRules: number;
  alertDeliveries: number;
  errorCategory?: string;
};

/**
 * One step of a realm provision, reported so a caller knows where it stopped.
 * The names match the service's ordering: the apply's implicit registration is
 * re-reconciled after the directory enable moves the authority revision.
 */
export type AuthProjectRealmStep = "apply" | "directory_enable" | "client_reconcile" | "status";

/**
 * One environment's realm setup: the state to apply and the directory to enable.
 * It carries no directory revision: the directory enable must name the revision
 * the apply produced, which the helper derives rather than trusting a caller.
 */
export type AuthProjectRealmProvisionRequest = {
  desiredStateRequest: AuthProjectDesiredStateRequest;
  directoryPoolId: string;
};

/**
 * What a realm provision wrote and, on failure, which step failed. Completed
 * steps are always kept so a caller can resume from `failedStep`.
 */
export type AuthProjectRealmProvisionReceipt = {
  projectId: string;
  environmentId: string;
  apply?: AuthProjectOperation;
  directory?: AuthProjectOperation;
  reconcile?: AuthProjectClientSyncReport;
  status?: AuthProjectStatus;
  /** Empty only when every step completed and the realm converged. */
  failedStep?: AuthProjectRealmStep;
};

/**
 * Raised when every step ran but the provider registrations are not known to
 * describe the environment's current configuration: the honest answer for a
 * provision that is not finished, rather than a success whose status is
 * visibly unreconciled.
 */
export class AuthProjectRealmNotConvergedError extends Error {
  constructor(readonly reconcileNote: string) {
    super(`custd: auth-project realm did not converge${reconcileNote ? `: ${reconcileNote}` : ""}`);
    this.name = "AuthProjectRealmNotConvergedError";
  }
}

/**
 * Raised when a realm provision stops early. It carries the failed step and the
 * receipt of every step that completed.
 */
export class AuthProjectRealmProvisionError extends Error {
  readonly cause?: unknown;

  constructor(
    readonly failedStep: AuthProjectRealmStep,
    readonly receipt: AuthProjectRealmProvisionReceipt,
    cause?: unknown,
  ) {
    super(`custd: realm provision failed at step ${failedStep}`);
    this.name = "AuthProjectRealmProvisionError";
    this.cause = cause;
  }
}

type AdminRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;

export class AuthProjectAdminClient {
  private readonly nonAdminRequest: AdminRequester;

  constructor(
    private readonly request: AdminRequester,
    nonAdminRequest?: AdminRequester,
  ) {
    this.nonAdminRequest = nonAdminRequest ?? request;
  }

  /**
   * List up to 100 environments the named owning user owns or operates. Pass the
   * previous page's `nextAfter` as `after` for the next page.
   */
  listProjects(after?: string, options?: RequestOptions): Promise<AuthProjectListResponse> {
    const cursor = after === undefined ? "" : after.trim();
    const path = cursor === "" ? "/auth-projects" : `/auth-projects?after=${encodeURIComponent(cursor)}`;
    return this.request<AuthProjectListResponse>("GET", path, undefined, options);
  }

  /** Create the named owning user's project ownership, identity pool and first paused environment. */
  async createProject(body: AuthProjectCreateRequest, options?: RequestOptions): Promise<AuthProjectCreation> {
    return this.request<AuthProjectCreation>("POST", "/auth-projects", body, requireIdempotencyKey(options));
  }

  /**
   * Record the authenticated human owner's company on an explicitly unbound historical project.
   *
   * It is the actionable step a `company_binding_required` refusal names: the body is empty, Custd
   * refuses a machine credential and a foreign rebind, and repeating it for the same company is
   * safe, so it carries no idempotency key.
   */
  bindProjectCompany(projectId: string, options?: RequestOptions): Promise<AuthProjectCompanyBinding> {
    const path = `/auth-projects/${encodeURIComponent(projectId)}/company-binding`;
    return this.request<AuthProjectCompanyBinding>("POST", path, undefined, options);
  }

  /** Add a further environment to an existing project. The new environment starts paused. */
  createEnvironment(
    projectId: string,
    body: AuthProjectEnvironmentCreateRequest,
    options?: RequestOptions,
  ): Promise<AuthProjectSummary> {
    const path = `/auth-projects/${encodeURIComponent(projectId)}/environments`;
    return this.request<AuthProjectSummary>("POST", path, body, options);
  }

  /** Report the sessions the directory currently holds for one application principal. */
  listPrincipalSessions(
    projectId: string,
    environmentId: string,
    directoryId: string,
    providerSubject: string,
    options?: RequestOptions,
  ): Promise<ApplicationSessionInventory> {
    const path = `${applicationPrincipalPath(projectId, environmentId, directoryId, providerSubject)}/sessions`;
    return this.request<ApplicationSessionInventory>("GET", path, undefined, options);
  }

  /** End exactly one of a principal's sessions, leaving its other sessions untouched. */
  async revokePrincipalSession(
    projectId: string,
    environmentId: string,
    directoryId: string,
    providerSubject: string,
    body: ApplicationSessionRevokeRequest,
    options?: RequestOptions,
  ): Promise<ApplicationSessionRevocation> {
    const path = `${applicationPrincipalPath(projectId, environmentId, directoryId, providerSubject)}/sessions/revoke`;
    return this.request<ApplicationSessionRevocation>("POST", path, body, requireIdempotencyKey(options));
  }

  /** End every session the directory holds for one application principal. */
  async revokePrincipalSessions(
    projectId: string,
    environmentId: string,
    directoryId: string,
    providerSubject: string,
    body: ApplicationSessionsRevokeAllRequest,
    options?: RequestOptions,
  ): Promise<ApplicationSessionRevocation> {
    const path = `${applicationPrincipalPath(projectId, environmentId, directoryId, providerSubject)}/sessions/revoke-all`;
    return this.request<ApplicationSessionRevocation>("POST", path, body, requireIdempotencyKey(options));
  }

  /** Withdraw authority and revoke the sessions of every identity owned by this principal. */
  async suspendPrincipal(
    target: ApplicationPrincipalTarget,
    options?: RequestOptions,
  ): Promise<ApplicationPrincipalSuspension> {
    const path = `${applicationPrincipalPath(target.projectId, target.environmentId, target.directoryId, target.providerSubject)}/suspend`;
    return this.request<ApplicationPrincipalSuspension>("POST", path, undefined, requireIdempotencyKey(options));
  }

  /** Restore authority without changing factors; a pending erasure cannot be restored. */
  async restorePrincipal(
    target: ApplicationPrincipalTarget,
    options?: RequestOptions,
  ): Promise<ApplicationPrincipalSuspension> {
    const path = `${applicationPrincipalPath(target.projectId, target.environmentId, target.directoryId, target.providerSubject)}/restore`;
    return this.request<ApplicationPrincipalSuspension>("POST", path, undefined, requireIdempotencyKey(options));
  }

  /** Read the portable public record and its provider-trait completeness status. */
  exportPrincipal(target: ApplicationPrincipalTarget, options?: RequestOptions): Promise<ApplicationPrincipalExport> {
    const path = `${applicationPrincipalPath(target.projectId, target.environmentId, target.directoryId, target.providerSubject)}/export`;
    return this.request<ApplicationPrincipalExport>("GET", path, undefined, options);
  }

  /** Erase the complete principal-owned mapping set through the server's durable operation. */
  async erasePrincipal(
    target: ApplicationPrincipalTarget,
    body: ApplicationPrincipalErasureRequest,
    options?: RequestOptions,
  ): Promise<ApplicationPrincipalErasure> {
    const path = `${applicationPrincipalPath(target.projectId, target.environmentId, target.directoryId, target.providerSubject)}/erase`;
    return this.request<ApplicationPrincipalErasure>("POST", path, body, requireIdempotencyKey(options));
  }

  /** End one application identity's membership of one organisation. */
  revokePrincipalMembership(
    projectId: string,
    environmentId: string,
    directoryId: string,
    providerSubject: string,
    body: ApplicationMembershipRevokeRequest,
    options?: RequestOptions,
  ): Promise<ApplicationMembershipRevocation> {
    const path = `${applicationPrincipalPath(projectId, environmentId, directoryId, providerSubject)}/memberships/revoke`;
    return this.request<ApplicationMembershipRevocation>("POST", path, body, options);
  }

  /**
   * Write the environment's desired state and return the operation receipt.
   * Custd makes it retry-safe per Idempotency-Key, so the key is required. The
   * audience binding the consumer's edge admits against is written here and read
   * back through `getEnvironmentStatus`.
   */
  async applyEnvironmentDesiredState(
    projectId: string,
    environmentId: string,
    body: AuthProjectDesiredStateRequest,
    options?: RequestOptions,
  ): Promise<AuthProjectOperation> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/apply`;
    return this.request<AuthProjectOperation>("POST", path, body, requireIdempotencyKey(options));
  }

  /** Report the field-level changes an apply would make. A preview writes nothing. */
  previewEnvironmentDesiredState(
    projectId: string,
    environmentId: string,
    body: AuthProjectDesiredStateRequest,
    options?: RequestOptions,
  ): Promise<AuthProjectPreview> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/preview`;
    return this.request<AuthProjectPreview>("POST", path, body, options);
  }

  /**
   * Read the environment's configured state and applied revision. `status.desired.audiences`
   * carries the applied audience binding and `status.environmentId` the
   * environment binding, so a caller reads the mapping back here after an apply.
   */
  getEnvironmentStatus(projectId: string, environmentId: string, options?: RequestOptions): Promise<AuthProjectStatus> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/status`;
    return this.request<AuthProjectStatus>("GET", path, undefined, options);
  }

  /** Read the environment's most recent releases. Omit `limit` for the server default (20, capped at 100). */
  listAppReleases(
    projectId: string,
    environmentId: string,
    limit?: number,
    options?: RequestOptions,
  ): Promise<AppReleaseList> {
    const path = appReleasesPath(projectId, environmentId);
    return this.request<AppReleaseList>("GET", limit ? `${path}?limit=${limit}` : path, undefined, options);
  }

  /** Record a new, pending release from its manifest. */
  createAppRelease(
    projectId: string,
    environmentId: string,
    body: AppReleaseCreateRequest,
    options?: RequestOptions,
  ): Promise<AppRelease> {
    return this.request<AppRelease>("POST", appReleasesPath(projectId, environmentId), body, options);
  }

  /**
   * Store one manifest file of a pending release as its raw bytes. The server
   * refuses bytes whose size or sha256 differ from the manifest.
   */
  uploadAppReleaseFile(
    projectId: string,
    environmentId: string,
    releaseId: string,
    filePath: string,
    bytes: Uint8Array,
    options?: RequestOptions,
  ): Promise<AppReleaseUploadedFile> {
    const path = `${appReleasePath(projectId, environmentId, releaseId)}/files?path=${encodeURIComponent(filePath)}`;
    return this.request<AppReleaseUploadedFile>("POST", path, bytes, options);
  }

  /** Read every file back and mark the release verified when all of them match the manifest. */
  verifyAppRelease(
    projectId: string,
    environmentId: string,
    releaseId: string,
    options?: RequestOptions,
  ): Promise<AppRelease> {
    const path = `${appReleasePath(projectId, environmentId, releaseId)}/verify`;
    return this.request<AppRelease>("POST", path, undefined, options);
  }

  /** Make a verified release the one the environment's host serves. */
  promoteAppRelease(
    projectId: string,
    environmentId: string,
    releaseId: string,
    options?: RequestOptions,
  ): Promise<AppReleasePromotion> {
    const path = `${appReleasePath(projectId, environmentId, releaseId)}/promote`;
    return this.request<AppReleasePromotion>("POST", path, undefined, options);
  }

  /** Read the environment's most recent client releases. Omit `limit` for the server default. */
  listClientReleases(
    projectId: string,
    environmentId: string,
    limit?: number,
    options?: RequestOptions,
  ): Promise<ClientReleaseList> {
    const path = clientReleasesPath(projectId, environmentId);
    return this.request<ClientReleaseList>("GET", limit ? `${path}?limit=${limit}` : path, undefined, options);
  }

  /** Record a new, pending client release from its manifest. */
  createClientRelease(
    projectId: string,
    environmentId: string,
    body: CreateClientReleaseRequest,
    options?: RequestOptions,
  ): Promise<ClientRelease> {
    return this.request<ClientRelease>("POST", clientReleasesPath(projectId, environmentId), body, options);
  }

  /**
   * Store one manifest file of a pending client release as its raw bytes, addressed by operating
   * system, architecture and file name. The server refuses bytes whose size or sha256 differ
   * from the manifest.
   */
  uploadClientReleaseFile(
    projectId: string,
    environmentId: string,
    releaseId: string,
    os: string,
    arch: string,
    name: string,
    bytes: Uint8Array,
    options?: RequestOptions,
  ): Promise<ClientReleaseUploadedFile> {
    const path =
      `${clientReleasePath(projectId, environmentId, releaseId)}/files/` +
      `${encodeURIComponent(os)}/${encodeURIComponent(arch)}/${encodeURIComponent(name)}`;
    return this.request<ClientReleaseUploadedFile>("POST", path, bytes, options);
  }

  /** Read every file back and mark the release verified when all of them match the manifest. */
  verifyClientRelease(
    projectId: string,
    environmentId: string,
    releaseId: string,
    options?: RequestOptions,
  ): Promise<ClientRelease> {
    const path = `${clientReleasePath(projectId, environmentId, releaseId)}/verify`;
    return this.request<ClientRelease>("POST", path, undefined, options);
  }

  /** Stop offering a withdrawn release; latest falls back to the newest good version. */
  withdrawClientRelease(
    projectId: string,
    environmentId: string,
    releaseId: string,
    options?: RequestOptions,
  ): Promise<ClientRelease> {
    const path = `${clientReleasePath(projectId, environmentId, releaseId)}/withdraw`;
    return this.request<ClientRelease>("POST", path, undefined, options);
  }

  /**
   * Create an app with hosting, traffic, error capture and app data on; `signIn` also turns on
   * invite-only sign-in. Repeating the same body and Idempotency-Key finishes a create that did
   * not complete (`app_setup_incomplete`) or reads the same app back, so the key is required.
   */
  async createApp(body: AppCreateRequest, options?: RequestOptions): Promise<AppCreation> {
    return this.request<AppCreation>("POST", "/apps", body, requireIdempotencyKey(options));
  }

  /** List one page of the caller's apps, worst status first. Pass the previous `nextAfter` as `after`. */
  listApps(after?: string, options?: RequestOptions): Promise<AppListResponse> {
    const path = after ? `/apps?after=${encodeURIComponent(after)}` : "/apps";
    return this.request<AppListResponse>("GET", path, undefined, options);
  }

  /** Read one app by its slug, with its latest release and link counts. */
  getApp(slug: string, options?: RequestOptions): Promise<AppOverview> {
    return this.request<AppOverview>("GET", appPath(slug), undefined, options);
  }

  /** Create a CI credential that can deploy only this app, acting for the caller. Its secret is shown once. */
  createAppDeployCredential(slug: string, options?: RequestOptions): Promise<AppDeployCredential> {
    return this.request<AppDeployCredential>("POST", `${appPath(slug)}/deploy-credentials`, undefined, options);
  }

  /** List the app's deploy credentials, newest first. */
  async listAppDeployCredentials(slug: string, options?: RequestOptions): Promise<AppDeployCredentialList> {
    const path = `${appPath(slug)}/deploy-credentials`;
    const list = await this.request<AppDeployCredentialList>("GET", path, undefined, options);
    return { credentials: list.credentials ?? [] };
  }

  /** Create a credential that can create purchase handoffs for this app. Its secret is shown once. */
  createPurchaseHandoffCredential(slug: string, options?: RequestOptions): Promise<PurchaseHandoffCredential> {
    return this.request<PurchaseHandoffCredential>(
      "POST",
      `${appPath(slug)}/purchase-handoff-credentials`,
      undefined,
      options,
    );
  }

  /** List the app's purchase handoff credentials, newest first. */
  async listPurchaseHandoffCredentials(slug: string, options?: RequestOptions): Promise<PurchaseHandoffCredentialList> {
    const path = `${appPath(slug)}/purchase-handoff-credentials`;
    const list = await this.request<PurchaseHandoffCredentialList>("GET", path, undefined, options);
    return { credentials: list.credentials ?? [] };
  }

  /** Take the app offline, keeping its releases and data. The Idempotency-Key finishes an incomplete pause. */
  pauseApp(slug: string, options?: RequestOptions): Promise<AppSummary> {
    return this.request<AppSummary>("POST", `${appPath(slug)}/pause`, undefined, requireIdempotencyKey(options));
  }

  /** Serve the app again, with its newest verified release when none is active. */
  resumeApp(slug: string, options?: RequestOptions): Promise<AppSummary> {
    return this.request<AppSummary>("POST", `${appPath(slug)}/resume`, undefined, requireIdempotencyKey(options));
  }

  /** Retry the app's Site registration and sign-in setup from its saved hosting configuration. */
  repairApp(slug: string, options?: RequestOptions): Promise<AppSummary> {
    return this.request<AppSummary>("POST", `${appPath(slug)}/repair`, undefined, requireIdempotencyKey(options));
  }

  /** Change who may sign in to the app. Only the project owner may. */
  setAppSignIn(slug: string, body: AppSignInRequest, options?: RequestOptions): Promise<AppSummary> {
    return this.request<AppSummary>("POST", `${appPath(slug)}/sign-in`, body, requireIdempotencyKey(options));
  }

  /**
   * Stop hosting and remove only what hosting made: the server app, releases, release objects, items
   * and hosted Site. The environment, its logins, files and project secrets stay.
   */
  removeHostedAppOnly(slug: string, options?: RequestOptions): Promise<HostedAppRemoval> {
    return this.request<HostedAppRemoval>("DELETE", `${appPath(slug)}/hosting`, undefined, options);
  }

  /** Declare or remove the app's native sign-in client for desktop and CLI clients. */
  setAppNativeSignIn(slug: string, body: AppNativeSignInRequest, options?: RequestOptions): Promise<AppSummary> {
    return this.request<AppSummary>("POST", `${appPath(slug)}/native-sign-in`, body, requireIdempotencyKey(options));
  }

  /** Remove a deploy credential. Repeating a delete that failed part-way finishes it. */
  async deleteAppDeployCredential(slug: string, clientId: string, options?: RequestOptions): Promise<void> {
    const path = `${appPath(slug)}/deploy-credentials/${encodeURIComponent(clientId)}`;
    await this.request<null>("DELETE", path, undefined, options);
  }

  /** List the app's server credentials, newest first. */
  async listAppServerCredentials(slug: string, options?: RequestOptions): Promise<AppServerCredentialList> {
    const path = `${appPath(slug)}/server-credentials`;
    const list = await this.request<AppServerCredentialList>("GET", path, undefined, options);
    return { credentials: list.credentials ?? [] };
  }

  /** Create an app server credential holding only the chosen services, at least one. Its secret is shown once. */
  createAppServerCredential(
    slug: string,
    request: CreateEnvironmentServerCredentialRequest,
    options?: RequestOptions,
  ): Promise<AppServerCredential> {
    return this.request<AppServerCredential>("POST", `${appPath(slug)}/server-credentials`, request, options);
  }

  /** Update the selected services and scopes on an app server credential. */
  updateAppServerCredential(
    slug: string,
    clientId: string,
    request: UpdateEnvironmentServerCredentialRequest,
    options?: RequestOptions,
  ): Promise<EnvironmentServerCredentialSummary> {
    const path = `${appPath(slug)}/server-credentials/${encodeURIComponent(clientId)}`;
    return this.request<EnvironmentServerCredentialSummary>("PATCH", path, request, options);
  }

  /** Audit every company's live app server credentials for empty or unreadable scopes. Platform operators only. */
  auditAppServerCredentialScopes(options?: RequestOptions): Promise<AppServerCredentialScopeAudit> {
    const path = "/platform/app-server-credentials/scope-audit";
    return this.request<AppServerCredentialScopeAudit>("GET", path, undefined, options);
  }

  /** Replace an app server credential's secret and return the new credential once. */
  replaceAppServerCredential(
    slug: string,
    clientId: string,
    options?: RequestOptions,
  ): Promise<EnvironmentServerCredential> {
    const path = `${appPath(slug)}/server-credentials/${encodeURIComponent(clientId)}/replace`;
    return this.request<EnvironmentServerCredential>("POST", path, undefined, options);
  }

  /** Remove a server credential. Repeating a delete that failed part-way finishes it. */
  async deleteAppServerCredential(slug: string, clientId: string, options?: RequestOptions): Promise<void> {
    const path = `${appPath(slug)}/server-credentials/${encodeURIComponent(clientId)}`;
    await this.request<null>("DELETE", path, undefined, options);
  }

  /** List active server credentials bound to a project environment (with or without a hosted app). */
  async listEnvironmentServerCredentials(
    environmentId: string,
    options?: RequestOptions,
  ): Promise<EnvironmentServerCredentialList> {
    const path = environmentServerCredentialsPath(environmentId);
    const list = await this.request<EnvironmentServerCredentialList>("GET", path, undefined, options);
    return { credentials: list.credentials ?? [] };
  }

  /** Create an environment server credential holding only the chosen services. Secret is shown once. */
  createEnvironmentServerCredential(
    environmentId: string,
    request: CreateEnvironmentServerCredentialRequest,
    options?: RequestOptions,
  ): Promise<EnvironmentServerCredential> {
    return this.request<EnvironmentServerCredential>(
      "POST",
      environmentServerCredentialsPath(environmentId),
      request,
      options,
    );
  }

  /** Update the selected services and scopes on an environment server credential. */
  updateEnvironmentServerCredential(
    environmentId: string,
    clientId: string,
    request: UpdateEnvironmentServerCredentialRequest,
    options?: RequestOptions,
  ): Promise<EnvironmentServerCredentialSummary> {
    const path = `${environmentServerCredentialsPath(environmentId)}/${encodeURIComponent(clientId)}`;
    return this.request<EnvironmentServerCredentialSummary>("PATCH", path, request, options);
  }

  /** Replace an environment server credential's secret and return the new credential once. */
  replaceEnvironmentServerCredential(
    environmentId: string,
    clientId: string,
    options?: RequestOptions,
  ): Promise<EnvironmentServerCredential> {
    const path = `${environmentServerCredentialsPath(environmentId)}/${encodeURIComponent(clientId)}/replace`;
    return this.request<EnvironmentServerCredential>("POST", path, undefined, options);
  }

  /** Delete an environment server credential and its OAuth client. */
  async deleteEnvironmentServerCredential(
    environmentId: string,
    clientId: string,
    options?: RequestOptions,
  ): Promise<void> {
    const path = `${environmentServerCredentialsPath(environmentId)}/${encodeURIComponent(clientId)}`;
    await this.request<null>("DELETE", path, undefined, options);
  }

  /** List the permissions the environment's application defines. */
  listAuthProjectPermissions(
    projectId: string,
    environmentId: string,
    options?: RequestOptions,
  ): Promise<EnvironmentPermissionList> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/permissions`;
    return this.request<EnvironmentPermissionList>("GET", path, undefined, options);
  }

  /** Create or update one permission by its slug. */
  upsertAuthProjectPermission(
    projectId: string,
    environmentId: string,
    permissionSlug: string,
    body: EnvironmentPermissionUpsertRequest,
    options?: RequestOptions,
  ): Promise<EnvironmentPermission> {
    const path = environmentPermissionPath(projectId, environmentId, permissionSlug);
    return this.request<EnvironmentPermission>("PUT", path, body, options);
  }

  /** Delete a permission. One a role still holds is refused. */
  async deleteAuthProjectPermission(
    projectId: string,
    environmentId: string,
    permissionSlug: string,
    options?: RequestOptions,
  ): Promise<void> {
    const path = environmentPermissionPath(projectId, environmentId, permissionSlug);
    await this.request<null>("DELETE", path, undefined, options);
  }

  /** List the environment's roles; `organisationId` adds that organisation's custom roles. */
  listAuthProjectRoles(
    projectId: string,
    environmentId: string,
    organisationId?: string,
    options?: RequestOptions,
  ): Promise<EnvironmentRoleList> {
    const path = environmentRolesPath(projectId, environmentId);
    const query = organisationId ? `?organisationId=${encodeURIComponent(organisationId)}` : "";
    return this.request<EnvironmentRoleList>("GET", `${path}${query}`, undefined, options);
  }

  createAuthProjectRole(
    projectId: string,
    environmentId: string,
    body: EnvironmentRoleCreateRequest,
    options?: RequestOptions,
  ): Promise<EnvironmentRole> {
    return this.request<EnvironmentRole>("POST", environmentRolesPath(projectId, environmentId), body, options);
  }

  /** Replace a role's name and permission set. */
  updateAuthProjectRole(
    projectId: string,
    environmentId: string,
    roleId: string,
    body: EnvironmentRoleUpdateRequest,
    options?: RequestOptions,
  ): Promise<EnvironmentRole> {
    const path = `${environmentRolesPath(projectId, environmentId)}/${encodeURIComponent(roleId)}`;
    return this.request<EnvironmentRole>("PUT", path, body, options);
  }

  /** Delete a role. A built-in role, or one an active membership holds, is refused. */
  async deleteAuthProjectRole(
    projectId: string,
    environmentId: string,
    roleId: string,
    options?: RequestOptions,
  ): Promise<void> {
    const path = `${environmentRolesPath(projectId, environmentId)}/${encodeURIComponent(roleId)}`;
    await this.request<null>("DELETE", path, undefined, options);
  }

  /** Replace the roles one membership holds. */
  setAuthProjectMembershipRoles(
    projectId: string,
    environmentId: string,
    membershipId: string,
    body: MembershipRolesSetRequest,
    options?: RequestOptions,
  ): Promise<MembershipRolesAssignment> {
    const environment = environmentDesiredStatePath(projectId, environmentId);
    const path = `${environment}/memberships/${encodeURIComponent(membershipId)}/roles`;
    return this.request<MembershipRolesAssignment>("PUT", path, body, options);
  }

  /** Record the app's audit events. Call it with the app's server credential. */
  recordAppAuditEvents(slug: string, batch: AppAuditEventBatch, options?: RequestOptions): Promise<AppWriteResult> {
    return this.request<AppWriteResult>("POST", `${appPath(slug)}/audit-events`, batch, options);
  }

  /** Record the app's usage facts. Call it with the app's server credential. */
  recordAppUsage(slug: string, batch: AppUsageBatch, options?: RequestOptions): Promise<AppWriteResult> {
    return this.request<AppWriteResult>("POST", `${appPath(slug)}/usage`, batch, options);
  }

  /**
   * Ask whether a principal is still an enabled member of the organisation with access to the app.
   * Call it with the app's server credential. A rejection means Custd could not answer, never a refusal.
   */
  checkAppPrincipalAuthority(
    slug: string,
    request: AppPrincipalAuthorityRequest,
    options?: RequestOptions,
  ): Promise<AppPrincipalAuthorityDecision> {
    const path = `${appPath(slug)}/principal-authority`;
    return this.request<AppPrincipalAuthorityDecision>("POST", path, request, options);
  }

  /**
   * Publish a batch of channel revision changes for the app. Call it with the app's server
   * credential holding `apps.realtime.publish`. Applies a short default timeout when no `signal`
   * is passed so publishing never blocks an app write.
   */
  async publishAppRealtimeChanges(
    slug: string,
    batch: AppRealtimePublishBatch,
    options?: RequestOptions,
  ): Promise<AppRealtimePublishResult> {
    const path = `${appRealtimePath(slug)}/changes`;
    if (options?.signal) {
      return this.nonAdminRequest<AppRealtimePublishResult>("POST", path, batch, options);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT_MS);
    try {
      return await this.nonAdminRequest<AppRealtimePublishResult>("POST", path, batch, {
        ...options,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Mint a short-lived listen-only grant for up to 16 channels. Call it with the app's server
   * credential holding `apps.realtime.publish` and hand the grant to the client.
   */
  createAppRealtimeGrant(
    slug: string,
    request: AppRealtimeGrantRequest,
    options?: RequestOptions,
  ): Promise<AppRealtimeGrant> {
    return this.nonAdminRequest<AppRealtimeGrant>("POST", `${appRealtimePath(slug)}/grants`, request, options);
  }

  /**
   * Read visible realtime live-update state for the app. Callable with an app server credential
   * holding `apps.realtime.publish` or by a signed-in member allowed to read the app.
   */
  getAppRealtimeStatus(slug: string, options?: RequestOptions): Promise<AppRealtimeStatus> {
    return this.nonAdminRequest<AppRealtimeStatus>("GET", `${appRealtimePath(slug)}/status`, undefined, options);
  }

  /** Submit a file in an organisation for asynchronous asset processing. */
  createAppProcessingJob(
    slug: string,
    request: AppProcessingCreateJobRequest,
    options?: RequestOptions,
  ): Promise<AppProcessingJob> {
    return this.nonAdminRequest<AppProcessingJob>("POST", `${appProcessingPath(slug)}/jobs`, request, options);
  }

  /** List processing jobs for an organisation. */
  listAppProcessingJobs(
    slug: string,
    organisationId: string,
    options?: AppProcessingListJobsOptions,
  ): Promise<AppProcessingJobList> {
    const query = new URLSearchParams({ organisationId });
    if (options?.limit !== undefined) query.set("limit", String(options.limit));
    if (options?.offset !== undefined) query.set("offset", String(options.offset));
    return this.nonAdminRequest<AppProcessingJobList>(
      "GET",
      `${appProcessingPath(slug)}/jobs?${query.toString()}`,
      undefined,
      options
        ? {
            signal: options.signal,
            idempotencyKey: options.idempotencyKey,
            owningUserUuid: options.owningUserUuid,
            metadata: options.metadata,
          }
        : undefined,
    );
  }

  /** Fetch one processing job by UUID for an organisation. */
  getAppProcessingJob(
    slug: string,
    jobId: string,
    organisationId: string,
    options?: RequestOptions,
  ): Promise<AppProcessingJob> {
    const query = new URLSearchParams({ organisationId });
    return this.nonAdminRequest<AppProcessingJob>(
      "GET",
      `${appProcessingPath(slug)}/jobs/${encodeURIComponent(jobId)}?${query.toString()}`,
      undefined,
      options,
    );
  }

  /** Read visible asset-processing readiness and worker count for an app. */
  getAppProcessingStatus(slug: string, options?: RequestOptions): Promise<AppProcessingStatus> {
    return this.nonAdminRequest<AppProcessingStatus>("GET", `${appProcessingPath(slug)}/status`, undefined, options);
  }

  /** Record a merged candidate provenance result for split text/description selection. */
  mergeAppProcessingCandidates(
    slug: string,
    request: AppProcessingMergeCandidatesRequest,
    options?: RequestOptions,
  ): Promise<AppProcessingJob> {
    return this.nonAdminRequest<AppProcessingJob>(
      "POST",
      `${appProcessingPath(slug)}/candidates/merge`,
      request,
      options,
    );
  }

  /** Get app processing configuration (vision opt-in, model, cap, categories, month spend). */
  getAppProcessingConfig(slug: string, options?: RequestOptions): Promise<AppProcessingConfig> {
    return this.nonAdminRequest<AppProcessingConfig>("GET", `${appProcessingPath(slug)}/config`, undefined, options);
  }

  /** Update app processing configuration. */
  updateAppProcessingConfig(
    slug: string,
    request: UpdateAppProcessingConfigRequest,
    options?: RequestOptions,
  ): Promise<AppProcessingConfig> {
    return this.nonAdminRequest<AppProcessingConfig>("PUT", `${appProcessingPath(slug)}/config`, request, options);
  }

  /** Get app processing monthly usage and fallback/vision job counts. */
  getAppProcessingUsage(
    slug: string,
    query: AppProcessingUsageQuery = {},
    options?: RequestOptions,
  ): Promise<AppProcessingUsage> {
    const params = new URLSearchParams();
    if (query.month !== undefined && query.month !== "") params.set("month", query.month);
    if (query.organisationId !== undefined && query.organisationId !== "") {
      params.set("organisationId", query.organisationId);
    }
    const qs = params.toString();
    return this.nonAdminRequest<AppProcessingUsage>(
      "GET",
      `${appProcessingPath(slug)}/usage${qs ? `?${qs}` : ""}`,
      undefined,
      options,
    );
  }

  /** Remove a purchase handoff credential. Repeating a delete that failed part-way finishes it. */
  async deletePurchaseHandoffCredential(slug: string, clientId: string, options?: RequestOptions): Promise<void> {
    const path = `${appPath(slug)}/purchase-handoff-credentials/${encodeURIComponent(clientId)}`;
    await this.request<null>("DELETE", path, undefined, options);
  }

  /** Read the environment's authentication hostname, its state and the CNAME target it needs. */
  getEnvironmentAuthDomain(
    projectId: string,
    environmentId: string,
    options?: RequestOptions,
  ): Promise<AuthProjectDomainBinding> {
    return this.authDomainRequest("GET", projectId, environmentId, "", undefined, options);
  }

  /** Reserve a hostname a proven company domain covers for the environment. An uncovered host is refused with 422 auth_domain_unverified. */
  bindEnvironmentAuthDomain(
    projectId: string,
    environmentId: string,
    body: AuthProjectDomainBindRequest,
    options?: RequestOptions,
  ): Promise<AuthProjectDomainBinding> {
    return this.authDomainRequest("PUT", projectId, environmentId, "", body, options);
  }

  /** Reserve a platform-generated issuer hostname (<label>.auth.custd.com) for an installed environment. Operators only. */
  mintEnvironmentAuthDomain(
    projectId: string,
    environmentId: string,
    body: AuthProjectDomainMintRequest,
    options?: RequestOptions,
  ): Promise<AuthProjectDomainBinding> {
    return this.authDomainRequest("POST", projectId, environmentId, "/mint", body, options);
  }

  /** Claim installed capacity for a reserved realm. A replay returns the same claim. */
  admitEnvironmentAuthDomain(
    projectId: string,
    environmentId: string,
    options?: RequestOptions,
  ): Promise<AuthProjectDomainBinding> {
    return this.authDomainRequest("POST", projectId, environmentId, "/admit", undefined, options);
  }

  /** Ask for the hostname to be reconciled again. */
  retryEnvironmentAuthDomain(
    projectId: string,
    environmentId: string,
    options?: RequestOptions,
  ): Promise<AuthProjectDomainBinding> {
    return this.authDomainRequest("POST", projectId, environmentId, "/retry", undefined, options);
  }

  /** Disable the issuer while keeping the hostname reserved. */
  disableEnvironmentAuthDomain(
    projectId: string,
    environmentId: string,
    options?: RequestOptions,
  ): Promise<AuthProjectDomainBinding> {
    return this.authDomainRequest("POST", projectId, environmentId, "/disable", undefined, options);
  }

  /** Start the cleanup that frees the hostname for a new binding. */
  releaseEnvironmentAuthDomain(
    projectId: string,
    environmentId: string,
    options?: RequestOptions,
  ): Promise<AuthProjectDomainBinding> {
    return this.authDomainRequest("POST", projectId, environmentId, "/release", undefined, options);
  }

  /** Pin one realm component to an exact incident image until it expires. System operators only. */
  setEnvironmentAuthDomainImageOverride(
    projectId: string,
    environmentId: string,
    body: AuthProjectDomainImageOverrideRequest,
    options?: RequestOptions,
  ): Promise<AuthProjectDomainBinding> {
    return this.authDomainRequest("PUT", projectId, environmentId, "/image-override", body, options);
  }

  /** End the realm's incident image override. */
  clearEnvironmentAuthDomainImageOverride(
    projectId: string,
    environmentId: string,
    options?: RequestOptions,
  ): Promise<AuthProjectDomainBinding> {
    return this.authDomainRequest("DELETE", projectId, environmentId, "/image-override", undefined, options);
  }

  /** Upload or replace the realm's brand logo. The server checks the image format from its bytes. */
  setAuthProjectBrandLogo(
    projectId: string,
    environmentId: string,
    logo: Blob,
    filename = "logo",
    options?: RequestOptions,
  ): Promise<AuthProjectBrandLogo> {
    const form = new FormData();
    form.append("logo", logo, filename);
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/brand/logo`;
    return this.request<AuthProjectBrandLogo>("POST", path, form, options);
  }

  /** Upload or replace the realm's browser-tab icon. A realm without one shows its logo. */
  setAuthProjectBrandFavicon(
    projectId: string,
    environmentId: string,
    favicon: Blob,
    filename = "favicon",
    options?: RequestOptions,
  ): Promise<AuthProjectBrandLogo> {
    const form = new FormData();
    form.append("favicon", favicon, filename);
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/brand/favicon`;
    return this.request<AuthProjectBrandLogo>("POST", path, form, options);
  }

  /** Remove the realm's favicon. */
  async clearAuthProjectBrandFavicon(
    projectId: string,
    environmentId: string,
    options?: RequestOptions,
  ): Promise<void> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/brand/favicon`;
    await this.request<null>("DELETE", path, undefined, options);
  }

  /** Remove the realm's brand logo. */
  async clearAuthProjectBrandLogo(projectId: string, environmentId: string, options?: RequestOptions): Promise<void> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/brand/logo`;
    await this.request<null>("DELETE", path, undefined, options);
  }

  /** List the owner and share links to app items in the environment. */
  async listEnvironmentAppLinks(
    projectId: string,
    environmentId: string,
    options?: RequestOptions,
  ): Promise<AuthProjectAppLinkList> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/app-links`;
    const list = await this.request<AuthProjectAppLinkList>("GET", path, undefined, options);
    return { links: list.links ?? [] };
  }

  private authDomainRequest(
    method: string,
    projectId: string,
    environmentId: string,
    action: string,
    body: unknown,
    options: RequestOptions | undefined,
  ): Promise<AuthProjectDomainBinding> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/domain${action}`;
    return this.request<AuthProjectDomainBinding>(method, path, body, options);
  }

  /** Read the environment's supported auth configuration. */
  getEnvironmentCapability(
    projectId: string,
    environmentId: string,
    options?: RequestOptions,
  ): Promise<AuthProjectCapability> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/capability`;
    return this.request<AuthProjectCapability>("GET", path, undefined, options);
  }

  /** Report every directory in the environment and whether it is fully stored. */
  listDirectories(
    projectId: string,
    environmentId: string,
    options?: RequestOptions,
  ): Promise<AuthProjectDirectoryStatus> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/directories`;
    return this.request<AuthProjectDirectoryStatus>("GET", path, undefined, options);
  }

  /** Enable, pause, resume or release one directory credential store. */
  async actOnDirectory(
    projectId: string,
    environmentId: string,
    action: AuthProjectDirectoryAction,
    body: AuthProjectDirectoryRequest,
    options?: RequestOptions,
  ): Promise<AuthProjectOperation> {
    if (!directoryActions.includes(action)) {
      throw new Error(
        `custd: auth-project directory action ${String(action)} is not one of enable, pause, resume or release`,
      );
    }
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/directories/${encodeURIComponent(action)}`;
    return this.request<AuthProjectOperation>("POST", path, body, requireIdempotencyKey(options));
  }

  /** Report the organisations one environment's directory holds. */
  listEnvironmentOrganisations(
    projectId: string,
    environmentId: string,
    options?: RequestOptions,
  ): Promise<AuthProjectEnvironmentOrganisationList> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/organisations`;
    return this.request<AuthProjectEnvironmentOrganisationList>("GET", path, undefined, options);
  }

  /** Update an organisation's MFA enforcement policy. */
  updateAuthProjectOrganisation(
    projectId: string,
    environmentId: string,
    organisationId: string,
    request: OrganisationPolicyUpdateRequest,
    options?: RequestOptions,
  ): Promise<AuthProjectEnvironmentOrganisation> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/organisations/${encodeURIComponent(organisationId)}`;
    return this.request<AuthProjectEnvironmentOrganisation>("PATCH", path, request, options);
  }

  /** Bulk import application principals from structured JSON rows or a CSV string (max 500 rows). */
  importApplicationPrincipals(
    projectId: string,
    environmentId: string,
    input: PrincipalImportRequest | string,
    options?: RequestOptions,
  ): Promise<PrincipalImportResponse> {
    const body: PrincipalImportRequest = typeof input === "string" ? { rows: parsePrincipalImportCsv(input) } : input;
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/principals/import`;
    return this.request<PrincipalImportResponse>("POST", path, body, options);
  }

  /** Read the environment's account-change webhook config. */
  getAuthProjectAccountWebhook(
    projectId: string,
    environmentId: string,
    options?: RequestOptions,
  ): Promise<EnvironmentAccountWebhook> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/account-webhooks`;
    return this.request<EnvironmentAccountWebhook>("GET", path, undefined, options);
  }

  /** Configure the environment's account-change webhook. */
  upsertAuthProjectAccountWebhook(
    projectId: string,
    environmentId: string,
    request: EnvironmentAccountWebhookUpsertRequest,
    options?: RequestOptions,
  ): Promise<EnvironmentAccountWebhook> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/account-webhooks`;
    return this.request<EnvironmentAccountWebhook>("PUT", path, request, options);
  }

  /**
   * List the application principals every directory in the environment holds. The
   * owning-user header is taken from `options` like the other project-auth reads,
   * and paging continues with the opaque `nextCursor` the previous page returned.
   */
  listPrincipals(
    projectId: string,
    environmentId: string,
    query: ApplicationPrincipalListQuery = {},
    options?: RequestOptions,
  ): Promise<ApplicationPrincipalListResponse> {
    const parts: string[] = [];
    // The cursor is opaque: only an absent or genuinely empty value is dropped, and
    // every other string is url-encoded byte-for-byte without normalization.
    const cursor = query.cursor;
    if (cursor !== undefined && cursor !== "") {
      parts.push(`cursor=${encodeURIComponent(cursor)}`);
    }
    if (query.limit !== undefined && query.limit > 0) {
      parts.push(`limit=${encodeURIComponent(String(query.limit))}`);
    }
    const suffix = parts.length === 0 ? "" : `?${parts.join("&")}`;
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/principals${suffix}`;
    return this.request<ApplicationPrincipalListResponse>("GET", path, undefined, options);
  }

  /** Register the environment's application clients with the provider. */
  async reconcileEnvironmentClients(
    projectId: string,
    environmentId: string,
    body: AuthProjectClientSyncRequest,
    options?: RequestOptions,
  ): Promise<AuthProjectClientSyncReport> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/clients/reconcile`;
    return this.request<AuthProjectClientSyncReport>("POST", path, body, requireIdempotencyKey(options));
  }

  /** Report the environment's invitations, newest first. */
  listInvitations(
    projectId: string,
    environmentId: string,
    options?: RequestOptions,
  ): Promise<AuthProjectInvitationListResponse> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/invitations`;
    return this.request<AuthProjectInvitationListResponse>("GET", path, undefined, options);
  }

  /** Invite one address into a directory and return the one-time link. */
  async issueInvitation(
    projectId: string,
    environmentId: string,
    body: AuthProjectInvitationIssueRequest,
    options?: RequestOptions,
  ): Promise<AuthProjectInvitationIssued> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/invitations`;
    return this.request<AuthProjectInvitationIssued>("POST", path, body, requireIdempotencyKey(options));
  }

  /** Withdraw a live invitation before it is used. */
  async revokeInvitation(
    projectId: string,
    environmentId: string,
    body: AuthProjectInvitationRevocationRequest,
    options?: RequestOptions,
  ): Promise<AuthProjectInvitation> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/invitations/revoke`;
    return this.request<AuthProjectInvitation>("POST", path, body, requireIdempotencyKey(options));
  }

  /** Replace one live invitation's link and return the fresh one-time link. */
  async redeliverInvitation(
    projectId: string,
    environmentId: string,
    body: AuthProjectInvitationRedeliveryRequest,
    options?: RequestOptions,
  ): Promise<AuthProjectInvitationIssued> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/invitations/redeliver`;
    return this.request<AuthProjectInvitationIssued>("POST", path, body, requireIdempotencyKey(options));
  }

  /** List admission state for the existing directory/provider-subject address. */
  listPrincipalAudiences(target: ApplicationPrincipalTarget, options?: RequestOptions): Promise<PrincipalAudiences> {
    const path = `${principalAudiencesPath(target)}?${new URLSearchParams({ directoryId: target.directoryId })}`;
    return this.request<PrincipalAudiences>("GET", path, undefined, options);
  }

  /** Grant exactly one audience; idempotent and audited server-side. */
  async grantPrincipalAudience(
    target: ApplicationPrincipalTarget,
    body: AudienceGrantRequest,
    options?: RequestOptions,
  ): Promise<AudienceGrant> {
    return this.request<AudienceGrant>(
      "POST",
      `${principalAudiencesPath(target)}/grant`,
      body,
      requireIdempotencyKey(options),
    );
  }

  /** Revoke only this audience, leaving sibling audiences and organisation membership untouched.
   * Idempotent and audited server-side; no replacement audience is required.
   */
  async revokePrincipalAudience(
    target: ApplicationPrincipalTarget,
    body: AudienceGrantRequest,
    options?: RequestOptions,
  ): Promise<AudienceGrant> {
    return this.request<AudienceGrant>(
      "POST",
      `${principalAudiencesPath(target)}/revoke`,
      body,
      requireIdempotencyKey(options),
    );
  }

  /** Read one application principal's profile values. */
  getPrincipalProfile(
    target: ApplicationPrincipalTarget,
    options?: RequestOptions,
  ): Promise<ApplicationPrincipalProfile> {
    const path = `${applicationPrincipalPath(target.projectId, target.environmentId, target.directoryId, target.providerSubject)}/profile`;
    return this.request<ApplicationPrincipalProfile>("GET", path, undefined, options);
  }

  /** Set one application principal's profile values as an upsert. */
  async setPrincipalProfile(
    target: ApplicationPrincipalTarget,
    body: ApplicationProfileValuesRequest,
    options?: RequestOptions,
  ): Promise<ApplicationPrincipalProfile> {
    const path = `${applicationPrincipalPath(target.projectId, target.environmentId, target.directoryId, target.providerSubject)}/profile`;
    return this.request<ApplicationPrincipalProfile>("POST", path, body, requireIdempotencyKey(options));
  }

  /** List the organisations one application principal may act for. */
  listPrincipalMemberships(
    target: ApplicationPrincipalTarget,
    options?: RequestOptions,
  ): Promise<ApplicationMembershipContext> {
    const path = `${applicationPrincipalPath(target.projectId, target.environmentId, target.directoryId, target.providerSubject)}/memberships`;
    return this.request<ApplicationMembershipContext>("GET", path, undefined, options);
  }

  /** Delete a project and everything scoped to it. `confirmSlug` must name the stored project slug. */
  deleteProject(
    projectId: string,
    body: AuthProjectDeletionRequest,
    options?: RequestOptions,
  ): Promise<AuthProjectDeletion> {
    const path = `/auth-projects/${encodeURIComponent(projectId)}/delete`;
    return this.request<AuthProjectDeletion>("POST", path, body, options);
  }

  /** Delete one environment without touching its siblings. `confirmSlug` must name the stored environment slug. */
  deleteEnvironment(
    projectId: string,
    environmentId: string,
    body: AuthProjectEnvironmentDeletionRequest,
    options?: RequestOptions,
  ): Promise<AuthProjectEnvironmentDeletion> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/delete`;
    return this.request<AuthProjectEnvironmentDeletion>("POST", path, body, options);
  }

  /**
   * Withdraw one environment's authority and reconcile its owned provider clients
   * away while retaining the environment and its identity data. It is the safe step
   * for an environment whose directory still holds a credential store, which a
   * physical delete refuses. `confirmSlug` must name the stored environment slug.
   * The route has no idempotency key: a retry resumes the provider stage.
   */
  offboardEnvironment(
    projectId: string,
    environmentId: string,
    body: AuthProjectEnvironmentOffboardRequest,
    options?: RequestOptions,
  ): Promise<AuthProjectEnvironmentOffboarding> {
    const path = `${environmentDesiredStatePath(projectId, environmentId)}/offboard`;
    return this.request<AuthProjectEnvironmentOffboarding>("POST", path, body, options);
  }

  /**
   * Set one environment's identity realm up through the public control plane in
   * the order the service requires, so a consumer does not have to sequence
   * separate calls itself. Each write advances the environment's authority
   * revision, so the order matters:
   *
   * 1. Apply the desired state (which also runs the client registration it implies).
   * 2. Enable the directory credential store, naming the revision the apply produced.
   *    The service compares that revision against the environment's current revision,
   *    so a caller-supplied revision would conflict on every fresh setup.
   * 3. Reconcile the environment's clients at the revision the directory enable
   *    produced, because the enable moved the revision past the observation the apply
   *    recorded and status reports a stale observation as unreconciled.
   * 4. Read status and refuse to report success while the provider is not known to
   *    hold the configured registrations.
   *
   * Each mutating step derives a stable key from the base `idempotencyKey` in
   * options, so retrying the whole call with the same base key resumes rather
   * than duplicating. The base must be 8 to 111 characters, so every derived key
   * stays within the service's 8 to 128 bound. On failure the thrown
   * {@link AuthProjectRealmProvisionError} carries `failedStep` and the receipt
   * of every step that completed, with the original error as its `cause`.
   */
  async provisionRealm(
    projectId: string,
    environmentId: string,
    request: AuthProjectRealmProvisionRequest,
    options?: RequestOptions,
  ): Promise<AuthProjectRealmProvisionReceipt> {
    const base = requireRealmBaseKey(options);
    const receipt: AuthProjectRealmProvisionReceipt = { projectId, environmentId };

    let apply: AuthProjectOperation;
    try {
      apply = await this.applyEnvironmentDesiredState(projectId, environmentId, request.desiredStateRequest, {
        ...options,
        idempotencyKey: `${base}:apply`,
      });
    } catch (error) {
      receipt.failedStep = "apply";
      throw new AuthProjectRealmProvisionError("apply", receipt, error);
    }
    receipt.apply = apply;

    // The enable names the revision the apply committed. The service compares the
    // expected revision against the environment's current revision, which the apply
    // just advanced, so the caller's read must not be reused here.
    let directory: AuthProjectOperation;
    try {
      directory = await this.actOnDirectory(
        projectId,
        environmentId,
        "enable",
        { poolId: request.directoryPoolId, expectedRevision: apply.revision },
        { ...options, idempotencyKey: `${base}:directory-enable` },
      );
    } catch (error) {
      receipt.failedStep = "directory_enable";
      throw new AuthProjectRealmProvisionError("directory_enable", receipt, error);
    }
    receipt.directory = directory;

    // Enabling advanced the revision again, so the observation the apply recorded is
    // behind the environment. Reconcile at the directory's revision to record the
    // provider state that describes the configuration as it is now.
    let reconcile: AuthProjectClientSyncReport;
    try {
      reconcile = await this.reconcileEnvironmentClients(
        projectId,
        environmentId,
        { expectedRevision: directory.revision },
        { ...options, idempotencyKey: `${base}:client-reconcile` },
      );
    } catch (error) {
      receipt.failedStep = "client_reconcile";
      throw new AuthProjectRealmProvisionError("client_reconcile", receipt, error);
    }
    receipt.reconcile = reconcile;

    // Status is a read, so it does not carry the workflow's write key.
    let status: AuthProjectStatus;
    try {
      status = await this.getEnvironmentStatus(projectId, environmentId, {
        ...options,
        idempotencyKey: undefined,
      });
    } catch (error) {
      receipt.failedStep = "status";
      throw new AuthProjectRealmProvisionError("status", receipt, error);
    }
    receipt.status = status;
    if (!status.reconciled) {
      receipt.failedStep = "status";
      throw new AuthProjectRealmProvisionError(
        "status",
        receipt,
        new AuthProjectRealmNotConvergedError(status.reconcileNote),
      );
    }

    return receipt;
  }
}

/** One directory credential-store action Custd defines. */
const directoryActions: readonly AuthProjectDirectoryAction[] = ["enable", "pause", "resume", "release"];

// environmentDesiredStatePath addresses one environment under one project. Every
// segment is escaped so a caller-supplied identifier cannot reshape the path.
function environmentDesiredStatePath(projectId: string, environmentId: string): string {
  return `/auth-projects/${encodeURIComponent(projectId)}` + `/environments/${encodeURIComponent(environmentId)}`;
}

/**
 * Parse a CSV string into `PrincipalImportRow[]`. Accepts camelCase or snake_case headers:
 * `email` (required), `firstName`/`first_name`, `lastName`/`last_name`, `passwordHash`/`password_hash`,
 * `organisationId`/`organisation_id`, `organisationSlug`/`organisation_slug`, `role`, `roles` (`;` or `|` separated).
 */
export function parsePrincipalImportCsv(csv: string): PrincipalImportRow[] {
  const records = parseCsvRecords(csv);
  if (records.length === 0) return [];
  const headerRow = records[0];
  if (!headerRow) return [];
  const headers = headerRow.map((h) => h.trim().toLowerCase().replace(/_/g, ""));
  if (!headers.includes("email")) {
    throw new Error("custd: principal import CSV requires an 'email' header column");
  }
  const rows: PrincipalImportRow[] = [];
  for (let i = 1; i < records.length; i += 1) {
    const cells = records[i];
    if (!cells || cells.every((c) => c.trim() === "")) continue;
    const row: PrincipalImportRow = { email: "" };
    for (let col = 0; col < headers.length; col += 1) {
      const value = (cells[col] ?? "").trim();
      if (value === "") continue;
      switch (headers[col]) {
        case "email":
          row.email = value;
          break;
        case "firstname":
          row.firstName = value;
          break;
        case "lastname":
          row.lastName = value;
          break;
        case "passwordhash":
          row.passwordHash = value;
          break;
        case "organisationid":
          row.organisationId = value;
          break;
        case "organisationslug":
          row.organisationSlug = value;
          break;
        case "role":
          row.role = value;
          break;
        case "roles":
          row.roles = value
            .split(/[;|]/)
            .map((r) => r.trim())
            .filter((r) => r.length > 0);
          break;
        default:
          break;
      }
    }
    if (row.email === "") {
      throw new Error(`custd: principal import CSV row ${i + 1} is missing required email`);
    }
    rows.push(row);
  }
  return rows;
}

function parseCsvRecords(csv: string): string[][] {
  const input = csv.replace(/^\uFEFF/, "");
  const records: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r") {
      if (input[i + 1] === "\n") i += 1;
      row.push(cell);
      records.push(row);
      row = [];
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      records.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (inQuotes) {
    throw new Error("custd: principal import CSV has an unterminated quoted field");
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    records.push(row);
  }
  return records;
}

function environmentPermissionPath(projectId: string, environmentId: string, permissionSlug: string): string {
  return `${environmentDesiredStatePath(projectId, environmentId)}/permissions/${encodeURIComponent(permissionSlug)}`;
}

function environmentRolesPath(projectId: string, environmentId: string): string {
  return `${environmentDesiredStatePath(projectId, environmentId)}/roles`;
}

function appReleasesPath(projectId: string, environmentId: string): string {
  return `${environmentDesiredStatePath(projectId, environmentId)}/releases`;
}

function appReleasePath(projectId: string, environmentId: string, releaseId: string): string {
  return `${appReleasesPath(projectId, environmentId)}/${encodeURIComponent(releaseId)}`;
}

function clientReleasesPath(projectId: string, environmentId: string): string {
  return `${environmentDesiredStatePath(projectId, environmentId)}/client-releases`;
}

function clientReleasePath(projectId: string, environmentId: string, releaseId: string): string {
  return `${clientReleasesPath(projectId, environmentId)}/${encodeURIComponent(releaseId)}`;
}

// applicationPrincipalPath addresses one application principal inside one
// directory. Every segment is escaped so a caller-supplied identifier cannot
// reshape the path.
function applicationPrincipalPath(
  projectId: string,
  environmentId: string,
  directoryId: string,
  providerSubject: string,
): string {
  return (
    `/auth-projects/${encodeURIComponent(projectId)}` +
    `/environments/${encodeURIComponent(environmentId)}` +
    `/directories/${encodeURIComponent(directoryId)}` +
    `/principals/${encodeURIComponent(providerSubject)}`
  );
}

// requireIdempotencyKey rejects an empty key on the routes Custd makes
// retry-safe, so a caller gets one clear error instead of a service 400.
function requireIdempotencyKey(options: RequestOptions | undefined): RequestOptions {
  const key = options?.idempotencyKey;
  if (typeof key !== "string" || key.trim() === "") {
    throw new Error("custd: auth-project idempotency key is required");
  }
  return options ?? {};
}

// The service bounds an Idempotency-Key at 8 to 128 characters. A realm provision
// derives one key per mutating step by appending a suffix to the caller's base key,
// so the base itself is bounded here to keep every derived key legal. The longest
// suffix is ":directory-enable" (17 characters), matching the Go contract.
const realmMinKeyLength = 8;
const realmMaxKeyLength = 128;
const realmLongestSuffix = ":directory-enable";

// requireRealmBaseKey validates the workflow's base key before any request is sent,
// so a caller gets one clear error instead of a service rejection on a derived key
// whose suffix pushed it past the bound.
function requireRealmBaseKey(options: RequestOptions | undefined): string {
  const base = options?.idempotencyKey?.trim() ?? "";
  if (base === "") {
    throw new Error("custd: auth-project realm provision requires a base idempotency key");
  }
  if (base.length < realmMinKeyLength) {
    throw new Error(`custd: auth-project realm base idempotency key must be at least ${realmMinKeyLength} characters`);
  }
  const maxBase = realmMaxKeyLength - realmLongestSuffix.length;
  if (base.length > maxBase) {
    throw new Error(
      `custd: auth-project realm base idempotency key must be at most ${maxBase} characters so every per-step key stays within ${realmMaxKeyLength}`,
    );
  }
  return base;
}

// Audience routes use the same provider-subject identity, with directoryId outside the path.
function principalAudiencesPath(target: ApplicationPrincipalTarget): string {
  return `${environmentDesiredStatePath(target.projectId, target.environmentId)}/principals/${encodeURIComponent(target.providerSubject)}/audiences`;
}

export type CreateEnvironmentServerCredentialRequest = {
  services?: string[];
  allowSupportErase?: boolean;
};

export type UpdateEnvironmentServerCredentialRequest = {
  services: string[];
  allowSupportErase?: boolean;
};

export type EnvironmentServerCredential = {
  clientId: string;
  clientSecret: string;
  app?: string;
  environmentId?: string;
  scope: string;
  scopes?: string[];
  services?: string[];
};

export type EnvironmentServerCredentialSummary = {
  clientId: string;
  createdAt: string;
  app?: string;
  environmentId?: string;
  scopes?: string[];
  services?: string[];
};

export type EnvironmentServerCredentialList = {
  credentials: EnvironmentServerCredentialSummary[];
};

function environmentServerCredentialsPath(environmentId: string): string {
  const trimmed = environmentId.trim();
  if (!trimmed) {
    throw new Error("custd: environmentId is required");
  }
  return `/environments/${encodeURIComponent(trimmed)}/server-credentials`;
}
