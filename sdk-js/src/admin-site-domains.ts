// SiteDomainAdminClient claims, verifies, audits and checks the domains a Site
// serves, and reads their findings, outages, alert address and search numbers.
// The routes live on the top-level /api/v1/site-domains surface, not under
// /api/v1/admin. A system administrator names the tenant with `companySlug`;
// a site-bound credential (site_domains.manage) reaches its own Site only.

import type { AlertMember } from "./admin-notification-destinations.js";
import type {
  SiteAIConsentRequest,
  SiteAIKeyRequest,
  SiteAIOwnerHandoff,
  SiteAIOwnerHandoffRequest,
  SiteAISettings,
  SiteAISettingsRequest,
  SiteAITenantUsage,
} from "./admin-site-ai.js";
import type {
  SiteAnalyticsConnection,
  SiteAnalyticsConnectionRequest,
  SiteAnalyticsReport,
} from "./admin-site-analytics.js";
import type {
  SiteAuditDelta,
  SiteAuditPageList,
  SiteLighthousePages,
  SiteLighthouseRequestOptions,
} from "./admin-site-audit-pages.js";
import type { SiteCampaignLink, SiteCampaignLinkList, SiteCampaignLinkRequest } from "./admin-site-campaign-links.js";
import type { SiteDMARCReportRequest, SiteDMARCReports } from "./admin-site-dmarc.js";
import type { SiteInsightsExport, SiteSearchMetricPage, SiteSearchMetricsQuery } from "./admin-site-export.js";
import type {
  IndexNowState,
  IndexNowSubmission,
  IndexNowSubmissionRequest,
  SiteLighthouseHistory,
  SiteObservedWording,
  SitePageCheckRequest,
  SitePageCheckResponse,
  SitePageFacts,
  SitePageRecheck,
  SitePageRecheckList,
  SitePageWordingQuery,
  SiteProjectContext,
  SiteProjectContextRequest,
  SiteRemedy,
  SiteReport,
  SiteReportShareCreated,
  SiteReportShareList,
  SiteReportShareRequest,
  SiteRobotsTestRequest,
  SiteRobotsTestResponse,
  SiteSearchInspection,
  SiteSearchInspectionList,
  SiteSearchRowPage,
  SiteSearchRowsQuery,
  SiteSearchSitemapInspections,
  SiteUptimeHistory,
  SiteWordingCompare,
  SiteWordingCompareRequest,
} from "./admin-site-insights.js";
import type { SiteReferringDomains } from "./admin-site-links.js";
import type { SiteMailCheck, SiteMailSendersRequest } from "./admin-site-mail.js";
import type { SiteMailComplaintRequest, SiteMailComplaints } from "./admin-site-mail-complaints.js";
import type { SitePostmasterReadingRequest, SitePostmasterSummary } from "./admin-site-mail-postmaster.js";
import type {
  PrivateUptimeCredential,
  PrivateUptimeMonitor,
  PrivateUptimeWork,
  SiteHeartbeatCreateRequest,
  SiteHeartbeatCredential,
  SiteHeartbeatList,
  SiteMaintenanceWindow,
  SiteMaintenanceWindowRequest,
  SiteMaintenanceWindows,
} from "./admin-site-monitors.js";
import type { SiteNextActions, SitePortfolioSummary } from "./admin-site-next-actions.js";
import type { SitePageSearchQueries } from "./admin-site-page-queries.js";
import type {
  SiteRankings,
  SiteTrackedKeyword,
  SiteTrackedKeywordUpdate,
  SiteTrackKeywordRequest,
} from "./admin-site-rankings.js";
import type { SiteRegionalTrends } from "./admin-site-regional-trends.js";
import type {
  SavedSiteReport,
  SavedSiteReportList,
  SavedSiteReportRequest,
  SiteReportRequestOptions,
} from "./admin-site-saved-reports.js";
import type { SearchPoolQueryPage, SearchPoolSetting } from "./admin-site-search-pool.js";
import type { SiteFindingImpact, SiteSearchValue } from "./admin-site-search-value.js";
import type {
  SiteStatusPage,
  SiteStatusPageDraft,
  SiteStatusPagePublication,
  SiteStatusPageSettings,
  SiteStatusUpdateHistory,
  SiteStatusUpdateRequest,
} from "./admin-site-status-page.js";
import type { AccessLogHourReplay, SiteAIVisibility, SiteTraffic } from "./admin-site-traffic.js";
import type {
  SiteContentGap,
  SiteKeywordClusters,
  SiteKeywordList,
  SiteKeywordListRequest,
  SiteKeywordLists,
  SiteTopicTrends,
  SiteWebDomains,
  SiteWebPages,
  SiteWebPagesQuery,
} from "./admin-site-web-data.js";
import type { RequestOptions } from "./index.js";

/** A 409 on requestAudit: the tenant has not proven control of the domain yet. */
export const SITE_DOMAIN_NOT_VERIFIED_CODE = "site_domain_not_verified";
/** A 409 on connectSearch: this Custd deployment has no account or key for the provider. */
export const SITE_SEARCH_NOT_CONFIGURED_CODE = "site_search_not_configured";
/** A 404 on disconnectSearch: the domain is not connected to that provider. */
export const SITE_SEARCH_CONNECTION_NOT_FOUND_CODE = "site_search_connection_not_found";
/** A 409 on retrySearchImport: only a failing connection retries now; reconnect a revoked one. */
export const SITE_SEARCH_RETRY_NOT_FAILING_CODE = "site_search_retry_not_failing";

/**
 * The stable rule IDs a SiteFinding carries in `rule`, from Custd's siteaudit
 * rule catalogue. Key a client-side fix or display on these, never on the title.
 * New rules can appear in findings before an SDK release names them.
 */
export const SiteRule = {
  PageStatus: "crawl.page-status",
  RedirectChain: "crawl.redirect-chain",
  Soft404: "crawl.soft-404",
  HTTPSRedirect: "host.https-redirect",
  CanonicalHost: "host.canonical-host",
  RobotsMissing: "robots.missing",
  RobotsInvalid: "robots.invalid",
  RobotsNoSitemap: "robots.no-sitemap",
  SitemapMissing: "sitemap.missing",
  SitemapInvalid: "sitemap.invalid",
  SitemapURLStatus: "sitemap.url-not-ok",
  SitemapNoindex: "sitemap.noindex-url",
  SitemapLastmod: "sitemap.lastmod-missing",
  CanonicalMissing: "canonical.missing",
  CanonicalInvalid: "canonical.invalid",
  CanonicalNotOK: "canonical.not-ok",
  TitleMissing: "title.missing",
  TitleLength: "title.length",
  TitleDuplicate: "title.duplicate",
  DescMissing: "description.missing",
  DescLength: "description.length",
  DescDuplicate: "description.duplicate",
  HeadingH1: "heading.h1",
  LangMissing: "html.lang-missing",
  HTMLTooLarge: "html.too-large",
  OpenGraphMissing: "og.missing",
  OpenGraphImageMissing: "og.image-missing",
  OpenGraphImageUnreachable: "og.image-unreachable",
  TwitterCardMissing: "twitter.card-missing",
  ImageAltMissing: "image.alt-missing",
  ImageTooLarge: "image.too-large",
  ImageLegacyFormat: "image.legacy-format",
  ImageDimensions: "image.missing-dimensions",
  ImageNotLazy: "image.not-lazy",
  NoCompression: "http.no-compression",
  StaticCache: "cache.static-assets",
  JSRequired: "ai.js-required",
  AnswerBotBlocked: "ai.answer-bot-blocked",
  TrainingBlocked: "ai.training-bot-blocked",
  BotRefused: "ai.bot-refused",
  JSONLDMissing: "jsonld.missing",
  JSONLDInvalid: "jsonld.invalid",
  JSONLDNoEntity: "jsonld.no-entity",
  LLMSMissing: "llms.missing",
  LLMSInvalid: "llms.invalid",
  RedirectLoop: "crawl.redirect-loop",
  OrphanPage: "crawl.orphan-page",
  DeepPage: "crawl.deep-page",
  NoInternalLinks: "crawl.no-internal-links",
  NoindexPage: "crawl.noindex-page",
  HomeNoindex: "crawl.home-noindex",
  NofollowPage: "robots.nofollow",
  CanonicalElsewhere: "canonical.points-elsewhere",
  CanonicalConflict: "canonical.conflict",
  HeadingSkip: "heading.order-skip",
  ThinContent: "content.thin",
  DuplicateContent: "content.duplicate",
  NearDuplicate: "content.near-duplicate",
  HreflangInvalidCode: "hreflang.invalid-code",
  HreflangMissingSelf: "hreflang.missing-self-reference",
  HreflangMissingReturn: "hreflang.missing-return-link",
  HreflangMissingXDefault: "hreflang.missing-x-default",
  HreflangTargetNotIndexable: "hreflang.target-not-indexable",
  SlowResponse: "http.slow-response",
  UptimeDown: "uptime.down",
  UptimeSlow: "uptime.slow",
  TLSInvalid: "tls.invalid",
  TLSExpiring: "tls.expiring",
  TLSExpiringSoon: "tls.expiring-soon",
  RegistrationExpiring: "registration.expiring",
  DNSUnexpected: "dns.unexpected-record",
  MailAddress: "mail.address",
  MailEncryption: "mail.encryption",
  MailReverseDNS: "mail.reverse-dns",
  MailForwardDNS: "mail.forward-dns",
  MailBlocklistNordSpam: "mail.blocklist-nordspam",
  MailBlocklistPSBL: "mail.blocklist-psbl",
  LighthouseDesktopDrop: "lighthouse.desktop-score-drop",
  LighthouseMobileDrop: "lighthouse.mobile-score-drop",
  SearchLowCTR: "search.low-ctr",
  SearchPositionDrop: "search.position-drop",
  BrokenFragment: "crawl.broken-fragment",
  SitemapBlockedURL: "sitemap.blocked-url",
  LogsCrawlerNotFound: "logs.crawler-not-found",
  RegistrationHold: "registration.hold",
  RegistrationNSMismatch: "registration.nameserver-mismatch",
  DNSDelegationMismatch: "dns.delegation-mismatch",
  DNSNSNotAuthoritative: "dns.nameserver-not-authoritative",
  DNSSOAMismatch: "dns.soa-mismatch",
  DNSNSRedundancy: "dns.nameserver-redundancy",
  DNSOpenRecursion: "dns.open-recursion",
  DNSOpenAXFR: "dns.open-axfr",
  DNSDanglingCNAME: "dns.dangling-cname",
  DNSCAAIssuerMismatch: "dns.caa-issuer-mismatch",
  DNSDNSSECDSMismatch: "dns.dnssec-ds-mismatch",
  DNSDNSSECSigExpiring: "dns.dnssec-signature-expiring",
  DNSDNSSECWeakAlgorithm: "dns.dnssec-weak-algorithm",
  HeaderHSTSMissing: "header.hsts-missing",
  HeaderCSPMissing: "header.csp-missing",
  HeaderContentTypeOptions: "header.x-content-type-options-missing",
  HeaderFramingMissing: "header.framing-protection-missing",
  HeaderReferrerPolicy: "header.referrer-policy-missing",
  HeaderPermissionsPolicy: "header.permissions-policy-missing",
  HeaderCookieInsecure: "header.cookie-insecure",
  HeaderServerVersionExposed: "header.server-version-exposed",
  CORSWildcardCredentials: "cors.wildcard-with-credentials",
  CORSOriginReflected: "cors.origin-reflected",
  CORSPreflightFailed: "cors.preflight-failed",
} as const;

export type SiteRuleId = (typeof SiteRule)[keyof typeof SiteRule];

/** Per-call options. `companySlug` names the tenant when a system administrator acts for one. */
export type SiteDomainRequestOptions = RequestOptions & { companySlug?: string };

/** uptime runs availability and TLS probes only; records reads DNS only, for a domain with no website. */
export type SiteDomainWatch = "website" | "uptime" | "records";

/** canonical is a live address; temporary is an interim platform or staging subdomain. */
export type SiteDomainAddressKind = "canonical" | "temporary";

export type SiteDomainCreateRequest = {
  /**
   * The Site the host belongs to. Omitted, a site-bound credential gets its own Site and anyone
   * else the Site Custd places the host on: the Site holding it with or without www., else the
   * Site named after it, else the only Site, or SITE_CHOICE_REQUIRED_CODE when none is decided. A
   * tenant with no Site gets one named after the host, which needs tenant-admin access.
   */
  siteUuid?: string;
  host: string;
  /** Omitted, the server watches the domain as a website. */
  watch?: SiteDomainWatch;
  /** Omitted, the server treats the domain as canonical. */
  addressKind?: SiteDomainAddressKind;
};

export type SiteDomainSettingsRequest = {
  watch?: SiteDomainWatch;
  addressKind?: SiteDomainAddressKind;
};

/**
 * How to prove control: publish either the DNS TXT record or the well-known file. The record proves
 * the company domain `dnsRecordDomain` and every name under it, once for the whole company; the file
 * proves this host alone. The DNS fields are absent when the company has no domain to prove for the
 * host yet.
 */
export type SiteDomainVerification = {
  dnsRecordName?: string;
  dnsRecordValue?: string;
  /** The company domain the record proves, covering this host and every name under that domain. */
  dnsRecordDomain?: string;
  fileUrl: string;
  fileContent: string;
};

export type SiteDomainVerifiedBy = "dns" | "file" | "attested" | "parent" | "operator";

/** The credential that vouched for a domain, and when. */
export type SiteDomainAttestation = {
  clientId: string;
  attestedAt: string;
};

export type SiteDomainOwnership = {
  verified: boolean;
  verifiedAt?: string;
  verifiedBy?: SiteDomainVerifiedBy;
  lastCheckedAt?: string;
  lastCheckFailure?: string;
  instructions: SiteDomainVerification;
  /** The company domain whose proof verifies this domain; set when verifiedBy is "dns", "operator" or "parent". */
  companyDomainUuid?: string;
  /** That company domain's name. */
  companyDomain?: string;
  attestation?: SiteDomainAttestation;
};

/** One audit run's findings counted by severity. */
export type SiteAuditSummary = {
  high: number;
  medium: number;
  low: number;
  info: number;
  pagesChecked: number;
  requests: number;
  truncated: boolean;
};

export type SiteDomainAudit = {
  requestedAt?: string;
  lastAuditedAt?: string;
  lastSummary?: SiteAuditSummary;
  lastFailure?: string;
};

/**
 * paused sends no requests; uptime (the default) checks the home page every
 * five minutes and the certificate every six hours; warm adds one anonymous
 * home page GET every minute.
 */
export type SiteCheckMode = "paused" | "uptime" | "warm";

/** failing is one failed check; down is an open incident (two or more in a row). */
export type SiteUptimeStatus = "unknown" | "up" | "failing" | "down" | "paused";

export type SiteProbeSpec =
  | { kind: "ping" }
  | { kind: "tcp"; port: number }
  | { kind: "http-delivery"; protocol?: "http1.1" | "http2" };

export type SiteProbeDetail = {
  resolvedIp?: string;
  statusCode?: number;
  negotiatedProtocol?: string;
  tlsVersion?: string;
  bytesRead?: number;
  timings?: {
    dnsMs?: number;
    connectMs?: number;
    tlsMs?: number;
    firstByteMs?: number;
    totalMs: number;
  };
  cache?: {
    cacheControl?: string;
    age?: string;
    cacheStatus?: string;
    server?: string;
    via?: string;
  };
};

export type SiteProbe = SiteProbeSpec & {
  status: SiteUptimeStatus;
  lastCheckedAt?: string;
  responseMs?: number;
  lastFailure?: string;
  detail?: SiteProbeDetail;
};

export type SiteProbeList = { probes: SiteProbe[] };

export type SiteDNSCheckState = "queued" | "running" | "completed" | "failed";

export type SiteDNSPurpose = "delegation" | "website" | "mail" | "spf" | "dmarc" | "dkim" | "safety";

export type SiteDNSRecordType =
  | "A"
  | "AAAA"
  | "CNAME"
  | "MX"
  | "NS"
  | "SOA"
  | "TXT"
  | "CAA"
  | "DS"
  | "DNSKEY"
  | "RRSIG";

/** unknown means no server gave an answer; never read it as missing. */
export type SiteDNSOutcome = "found" | "missing" | "unknown";

export type SiteDNSAnswerStatus = "answer" | "no_such_name" | "no_records" | "server_failure" | "timeout";

export type SiteDNSRecord = {
  recordType: SiteDNSRecordType;
  content: string;
  ttlSeconds: number;
};

/** What one DNS server, named by source, returned. */
export type SiteDNSAnswer = {
  source: string;
  authoritative: boolean;
  status: SiteDNSAnswerStatus;
  records: SiteDNSRecord[];
};

/** One name and record type. agreed is false when the servers that answered gave different records. */
export type SiteDNSLookup = {
  purpose: SiteDNSPurpose;
  host: string;
  recordType: SiteDNSRecordType;
  outcome: SiteDNSOutcome;
  records: SiteDNSRecord[];
  agreed: boolean;
  answers: SiteDNSAnswer[];
};

export type SiteDNSHealth = {
  parentNameservers?: string[];
  zoneNameservers?: string[];
  glueMatched?: boolean;
  authoritativeAll?: boolean;
  soaAgreed?: boolean;
  distinctNetworks?: number;
  openRecursion?: string[];
  openAxfr?: string[];
  danglingCnames?: string[];
  dnssecSigned?: boolean;
  dsMatchesDnskey?: boolean;
  rrsigEarliestExpiry?: string;
  /** Base64-encoded DNSSEC algorithm IDs (wire format from Go []uint8). */
  dnssecAlgorithms?: string;
  caaIssuers?: string[];
};

export type SiteDNSSnapshot = {
  checkedAt: string;
  lookups: SiteDNSLookup[];
  health?: SiteDNSHealth;
};

/** A domain's DNS check. snapshot is the last completed reading, absent before the first. */
export type SiteDNSCheck = {
  domainUuid: string;
  state: SiteDNSCheckState;
  lastFailure?: string;
  snapshot?: SiteDNSSnapshot;
};

/**
 * exact wants exactly the declared values and no others of that type; spf wants one policy that
 * lets every declared sender through; dmarc wants one valid policy with every declared tag.
 */
export type SiteDNSMatch = "exact" | "spf" | "dmarc";

/** unknown means no server gave an answer; never read it as missing. */
export type SiteDNSExpectationResult = "pending" | "matched" | "different" | "missing" | "unknown";

/** One record set the domain should publish. host is the domain or a name beneath it. */
export type DNSExpectation = {
  host: string;
  recordType: Exclude<SiteDNSRecordType, "SOA">;
  match: SiteDNSMatch;
  /** exact: record contents. spf: senders, as include:x or ip4:x. dmarc: tags, as rua=mailto:x, or none. */
  values: string[];
};

/** A declared record and its result. observed and since describe the last definite result. */
export type SiteDNSExpectation = DNSExpectation & {
  result: SiteDNSExpectationResult;
  observed: string[];
  since?: string;
  checkedAt?: string;
};

export type SiteDNSExpectationsRequest = { expectations: readonly DNSExpectation[] };

export type SiteDNSExpectationList = { expectations: SiteDNSExpectation[] };

/** SPF and DMARC are their TXT policies, followed apart from a name's other TXT records. */
export type SiteDNSRecordKind =
  | "A"
  | "AAAA"
  | "CNAME"
  | "MX"
  | "NS"
  | "TXT"
  | "SPF"
  | "DMARC"
  | "CAA"
  | "DS"
  | "DNSKEY";

/**
 * steady is every server giving the same answer; mixed is servers disagreeing, with everything they
 * gave in contents; rotating is an address changing inside the pool in contents.
 */
export type SiteDNSAnswerState = "steady" | "mixed" | "rotating";

/** A stretch of time during which one record's answer stayed the same. */
export type SiteDNSPeriod = {
  host: string;
  recordKind: SiteDNSRecordKind;
  /** Empty while there was no record. */
  contents: string[];
  state: SiteDNSAnswerState;
  /** True for the answer when watching began, which may be older than startedAt. */
  fromStart: boolean;
  startedAt: string;
  /** The last check that saw this answer. */
  confirmedAt: string;
  /** Absent while it is the current answer. */
  endedAt?: string;
};

/** A domain's record history, newest first. */
export type SiteDNSHistory = { periods: SiteDNSPeriod[] };

export type SiteRegistrationPeriod = {
  domain: string;
  source?: string;
  registrar?: string;
  createdAt?: string;
  expiresAt?: string;
  statuses: string[];
  nameservers: string[];
  fromStart: boolean;
  startedAt: string;
  confirmedAt: string;
  endedAt?: string;
};

export type SiteRegistrationHistory = { periods: SiteRegistrationPeriod[] };

export type SiteDomainMoveDirection = "move_in" | "move_out" | "nameserver_change";

export type SiteDomainMoveState = "active" | "completed" | "expired" | "cancelled";

export type SiteDomainMoveWarningCode = "high_ttl" | "dropped_record" | "mail_dropped" | "stale_ds" | "regressed";

export type SiteDomainMoveStep = {
  key: string;
  label: string;
  done: boolean;
  completedAt?: string;
  ttlRemainingSeconds?: number;
  detail?: string;
};

export type SiteDomainMoveWarning = {
  code: SiteDomainMoveWarningCode;
  message: string;
  detectedAt: string;
};

export type SiteDomainMoveDiffRecord = {
  host: string;
  recordType: SiteDNSRecordType;
  before: string[];
  after: string[];
};

export type SiteDomainMove = {
  uuid: string;
  domainUuid: string;
  direction: SiteDomainMoveDirection;
  state: SiteDomainMoveState;
  expectedRecords: DNSExpectation[];
  beforeSnapshot?: SiteDNSSnapshot;
  afterSnapshot?: SiteDNSSnapshot;
  steps: SiteDomainMoveStep[];
  warnings: SiteDomainMoveWarning[];
  diff?: SiteDomainMoveDiffRecord[];
  consecutiveMatches: number;
  requiredMatches: number;
  startedAt: string;
  expiresAt: string;
  completedAt?: string;
  lastCheckedAt?: string;
};

export type SiteDomainMoveList = { moves: SiteDomainMove[] };

export type StartSiteDomainMoveRequest = {
  direction: SiteDomainMoveDirection;
  expectedRecords: readonly DNSExpectation[];
  durationHours?: number;
  requiredMatches?: number;
};

export type ExtendSiteDomainMoveRequest = { addHours: number };

export type SiteUptime = {
  status: SiteUptimeStatus;
  lastCheckedAt?: string;
  statusCode?: number;
  responseMs?: number;
  lastFailure?: string;
  consecutiveFailures: number;
};

export type SiteTLS = {
  lastCheckedAt?: string;
  validTo?: string;
  issuer?: string;
  lastFailure?: string;
};

/** Average home page response time with warming off and on; each is absent until measured. */
export type SiteWarming = {
  lastWarmedAt?: string;
  unwarmedResponseMs?: number;
  warmedResponseMs?: number;
};

/** One outage, from the first failed check to the first passing one. resolvedAt is absent while open. */
export type SiteIncident = {
  incidentUuid: string;
  startedAt: string;
  openedAt: string;
  resolvedAt?: string;
  /** When a person acknowledged the open incident; absent until acknowledged. */
  acknowledgedAt?: string;
  cause: string;
  failedChecks: number;
};

export type SiteIncidentList = {
  incidents: SiteIncident[];
};

/** The field collection period and available 75th-percentile Web Vitals. */
export type SiteChromeUXObservation = {
  firstDate: string;
  lastDate: string;
  lcpMs?: number;
  inpMs?: number;
  cls?: number;
};

/** A lookup without an observation returned no field data for the origin. */
export type SiteChromeUX = {
  checkedAt: string;
  observation?: SiteChromeUXObservation;
};

/** Registry lookup. An absent expiry date means the registry did not supply one. */
export type SiteRegistration = {
  domain: string;
  source?: string;
  readAt: string;
  expiresAt?: string;
  registrar?: string;
  createdAt?: string;
  statuses?: string[];
  nameservers?: string[];
};

/** What a domain's uptime probe expects from the response, beyond a successful status. */
export type SiteHTTPExpectations = {
  /** Absolute path on the verified host. Omit to check /. */
  path?: string;
  statusCode?: number;
  bodyContains?: string;
  json?: { field: string; value: string };
  maxResponseMs?: number;
};

export type SiteDomainChecks = {
  mode: SiteCheckMode;
  httpExpectations?: SiteHTTPExpectations;
  uptime: SiteUptime;
  tls: SiteTLS;
  warming: SiteWarming;
  openIncident?: SiteIncident;
  chromeUx?: SiteChromeUX;
  registration?: SiteRegistration;
};

/** A host a Site has claimed. Only a verified domain is audited or checked. */
export type SiteDomain = {
  domainUuid: string;
  siteUuid: string;
  host: string;
  /** Absent from a server older than the field. */
  watch?: SiteDomainWatch;
  /** Absent from a server older than the field. */
  addressKind?: SiteDomainAddressKind;
  ownership: SiteDomainOwnership;
  audit: SiteDomainAudit;
  checks: SiteDomainChecks;
  createdAt: string;
};

export type SiteDomainList = {
  domains: SiteDomain[];
};

export type SiteFindingState = "open" | "fixed" | "all";

export type SiteFindingSeverity = "high" | "medium" | "low" | "info";

export type SiteFindingHistory = {
  firstSeenAt: string;
  lastSeenAt: string;
  fixed: boolean;
  fixedAt?: string;
};

export type SiteFindingSuggestion = {
  explanation: string;
  nextStep: string;
};

/** One problem found on a verified domain, with the advice to fix it. `rule` is a SiteRule ID. */
export type SiteFinding = {
  findingUuid: string;
  rule: string;
  severity: SiteFindingSeverity;
  title: string;
  url: string;
  evidence: string;
  fix: string;
  source: string;
  remedy: SiteRemedy;
  history: SiteFindingHistory;
  /** A one-page recheck decides this rule, so requestPageRecheck can confirm the fix. Absent before 3.51. */
  recheckable?: boolean;
  /** Whether the finding may be dismissed instead of fixed. */
  dismissible?: boolean;
  suggestion?: SiteFindingSuggestion;
};

/** A domain's findings, most severe first. */
export type SiteFindingList = {
  findings: SiteFinding[];
};

/** One external finding reported for a domain. */
export type SiteExternalFindingInput = {
  rule: string;
  url: string;
  severity: SiteFindingSeverity;
  title: string;
  evidence: string;
  fix: string;
  source: string;
};

/** Replaces the active external findings reported for a domain by one reporter. */
export type SiteExternalFindingsSyncRequest = {
  reporter: string;
  findings: SiteExternalFindingInput[];
};

/** Summary of external findings synced for a domain by one reporter. */
export type SiteExternalFindingsSyncResponse = {
  reporter: string;
  activeCount: number;
  openedCount: number;
  fixedCount: number;
  syncedAt: string;
};

export const SITE_FINDING_DISMISSAL_SCOPES = {
  rule: "rule",
  url: "url",
} as const;

/** Whether a dismissal hides the finding's rule everywhere or only at the finding's URL. */
export type SiteFindingDismissalScope =
  (typeof SITE_FINDING_DISMISSAL_SCOPES)[keyof typeof SITE_FINDING_DISMISSAL_SCOPES];

/** Hides a currently observed finding, with the reason a person gives. */
export type SiteFindingDismissalRequest = {
  findingUuid: string;
  scope: SiteFindingDismissalScope;
  reason: string;
};

/** A current dismissal. url is absent for a rule-wide dismissal. */
export type SiteFindingDismissal = {
  dismissalUuid: string;
  rule: string;
  url?: string;
  title: string;
  reason: string;
  dismissedAt: string;
};

export type SiteFindingDismissals = {
  dismissals: SiteFindingDismissal[];
};

export const SITE_BROWSER_COLLECTOR_MODES = {
  enabled: "enabled",
  disabled: "disabled",
} as const;

export type SiteBrowserCollectorMode = (typeof SITE_BROWSER_COLLECTOR_MODES)[keyof typeof SITE_BROWSER_COLLECTOR_MODES];

/** The desired collector state. environment is required when enabling. */
export type SiteBrowserCollectorRequest = {
  mode: SiteBrowserCollectorMode;
  environment?: string;
};

/** A Site's browser collector. browserKey is absent when disabled; treat it as a write credential. */
export type SiteBrowserCollector = {
  siteUuid: string;
  mode: SiteBrowserCollectorMode;
  browserKey?: string;
  environment?: string;
  allowedOrigin?: string;
};

export type SiteErrorAlertRoute = {
  source: string;
  channel?: string;
  recipientCount: number;
};

/**
 * Where one Site's alerts go. With no recipients the tenant's own alert destinations apply; with
 * some, the Site's alerts are emailed to those company members instead.
 */
export type SiteAlertDestination = {
  siteUuid: string;
  recipients: AlertMember[];
  errorAlerts?: SiteErrorAlertRoute;
};

export type SiteAlertDestinationList = { destinations: SiteAlertDestination[] };

export type SiteAlertDestinationRequest = {
  /** A site-bound credential may omit it for its own Site. */
  siteUuid?: string;
  /**
   * The company members, by user UUID, who receive the Site's alerts. An empty list sends them to
   * the tenant's destinations again. A non-member is refused with alert_member_unknown.
   */
  memberUuids: string[];
};

export type SiteSearchProvider = "google" | "bing";

export type SiteSearchConnectionStatus = "pending" | "active" | "failing" | "revoked";

/** Which providers this deployment imports from, and the Google account to add to a property. */
export type SiteSearchAccount = {
  googleConfigured: boolean;
  googleServiceAccountEmail?: string;
  bingConfigured: boolean;
};

/**
 * property is "sc-domain:example.com" or a URL prefix ending in "/" for Google,
 * and a URL prefix ending in "/" for Bing. apiKey is Bing only and write-only.
 */
export type SiteSearchConnectionRequest = {
  property: string;
  apiKey?: string;
};

export type SiteSearchConnection = {
  provider: SiteSearchProvider;
  property: string;
  status: SiteSearchConnectionStatus;
  /** The last day imported, YYYY-MM-DD. */
  importedThrough?: string;
  lastImportedAt?: string;
  lastFailure?: string;
  /** Advice about the connected property. */
  warning?: string;
};

/** Summed search numbers. ctr is 0..1; position is absent when unknown. */
export type SiteSearchTotals = {
  clicks: number;
  impressions: number;
  ctr: number;
  position?: number;
};

export type SiteSearchDay = {
  day: string;
  clicks: number;
  impressions: number;
};

export type SiteSearchSource = {
  provider: SiteSearchProvider;
  source: string;
  granularity: "daily" | "weekly";
  from?: string;
  to?: string;
  /** Days with data inside the window. */
  days: number;
  importedAt?: string;
  totals: SiteSearchTotals;
  /** Totals for the same number of days before the window, if any. */
  previous?: SiteSearchTotals;
  /** Each imported day's totals, oldest first; Bing's are week buckets. */
  daily: SiteSearchDay[];
};

export type SiteSearchQueryKind = "search" | "url" | "brand_navigational";

/** One page URL or query text and its totals. */
export type SiteSearchRow = {
  provider: SiteSearchProvider;
  key: string;
  totals: SiteSearchTotals;
  /** Absent on dimensions other than query. */
  queryKind?: SiteSearchQueryKind;
};

export type SiteSearchPerformance = {
  domainUuid: string;
  days: number;
  connections: SiteSearchConnection[];
  sources: SiteSearchSource[];
  topPages: SiteSearchRow[];
  topQueries: SiteSearchRow[];
  strikingDistance: SiteSearchRow[];
  /** URL-shaped and brand-navigational queries left out by default. */
  hiddenQueries?: number;
};

export type SiteSearchPerformanceOptions = SiteDomainRequestOptions & {
  /** Keeps URL-shaped and brand-navigational queries. */
  includeAllQueries?: boolean;
};

type NonAdminRequester = <T>(method: string, path: string, body?: unknown, options?: RequestOptions) => Promise<T>;

/** An array value repeats the parameter once per item. */
type QueryValues = Record<string, string | string[] | undefined>;

const siteDomainsPath = "/site-domains";
const siteAISettingsPath = `${siteDomainsPath}/ai-settings`;
const searchPoolPath = `${siteDomainsPath}/search-pool`;
const keywordListsPath = `${siteDomainsPath}/keyword-lists`;

export class SiteDomainAdminClient {
  constructor(private readonly request: NonAdminRequester) {}

  /** Reads the domain's network checks and their latest results. */
  listProbes(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteProbeList> {
    return this.send("GET", `${domainPath(domainUuid)}/probes`, {}, undefined, options);
  }

  /** Replaces the domain's network checks. Pass an empty array to disable them. */
  setProbes(
    domainUuid: string,
    probes: readonly SiteProbeSpec[],
    options?: SiteDomainRequestOptions,
  ): Promise<SiteProbeList> {
    return this.send("PUT", `${domainPath(domainUuid)}/probes`, {}, { probes }, options);
  }

  /** Reads the domain's DNS check state and its last completed reading. */
  getDNSCheck(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDNSCheck> {
    return this.send("GET", `${domainPath(domainUuid)}/dns-check`, {}, undefined, options);
  }

  /** Queues a DNS check (202); read the result with getDNSCheck. */
  requestDNSCheck(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDNSCheck> {
    return this.send("POST", `${domainPath(domainUuid)}/dns-check`, {}, undefined, options);
  }

  /** Reads the records the domain should publish and whether each does. */
  listDNSExpectations(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDNSExpectationList> {
    return this.send("GET", `${domainPath(domainUuid)}/dns-expectations`, {}, undefined, options);
  }

  /** Replaces the records the domain should publish. An empty list removes them all. */
  setDNSExpectations(
    domainUuid: string,
    body: SiteDNSExpectationsRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteDNSExpectationList> {
    return this.send("PUT", `${domainPath(domainUuid)}/dns-expectations`, {}, body, options);
  }

  /** Reads how the domain's records have changed, newest first. */
  listDNSHistory(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDNSHistory> {
    return this.send("GET", `${domainPath(domainUuid)}/dns-history`, {}, undefined, options);
  }

  /** Reads change-only RDAP registration readings for a domain, newest first. */
  getRegistrationHistory(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteRegistrationHistory> {
    return this.send("GET", `${domainPath(domainUuid)}/registration-history`, {}, undefined, options);
  }

  /** Lists a domain's move workflows, newest first. */
  listDomainMoves(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDomainMoveList> {
    return this.send("GET", `${domainPath(domainUuid)}/moves`, {}, undefined, options);
  }

  /** Starts tracking a move-in, move-out, or nameserver change. */
  startDomainMove(
    domainUuid: string,
    body: StartSiteDomainMoveRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteDomainMove> {
    return this.send("POST", `${domainPath(domainUuid)}/moves`, {}, body, options);
  }

  /** Reads one move workflow by UUID. */
  getDomainMove(domainUuid: string, moveUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDomainMove> {
    return this.send("GET", `${domainPath(domainUuid)}/moves/${encodeURIComponent(moveUuid)}`, {}, undefined, options);
  }

  /** Extends an active move's expiry window. */
  extendDomainMove(
    domainUuid: string,
    moveUuid: string,
    body: ExtendSiteDomainMoveRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteDomainMove> {
    return this.send(
      "POST",
      `${domainPath(domainUuid)}/moves/${encodeURIComponent(moveUuid)}/extend`,
      {},
      body,
      options,
    );
  }

  /** Cancels an active move workflow. */
  cancelDomainMove(domainUuid: string, moveUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDomainMove> {
    return this.send(
      "POST",
      `${domainPath(domainUuid)}/moves/${encodeURIComponent(moveUuid)}/cancel`,
      {},
      undefined,
      options,
    );
  }

  /** Reads what receivers reported about mail sent as the domain. */
  getDMARCReports(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDMARCReports> {
    return this.send("GET", `${domainPath(domainUuid)}/dmarc-reports`, {}, undefined, options);
  }

  /** Keeps one report. The same one again changes nothing; a different one under its key is refused (409). */
  addDMARCReport(
    domainUuid: string,
    body: SiteDMARCReportRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteDMARCReports> {
    return this.send("POST", `${domainPath(domainUuid)}/dmarc-reports`, {}, body, options);
  }

  /** Reads mail complaint summaries kept for a domain over the last 90 days. */
  getMailComplaints(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteMailComplaints> {
    return this.send("GET", `${domainPath(domainUuid)}/mail-complaints`, {}, undefined, options);
  }

  /** Keeps one mail complaint summary report; sending it again changes nothing. A conflict under the same key is refused (409). */
  addMailComplaint(
    domainUuid: string,
    body: SiteMailComplaintRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteMailComplaints> {
    return this.send("POST", `${domainPath(domainUuid)}/mail-complaints`, {}, body, options);
  }

  /** Reads Google Postmaster Tools spam-rate summary and freshness for a domain. */
  getMailPostmaster(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SitePostmasterSummary> {
    return this.send("GET", `${domainPath(domainUuid)}/mail-postmaster`, {}, undefined, options);
  }

  /** Records one daily Google Postmaster Tools spam-rate reading for a domain. */
  addMailPostmasterReading(
    domainUuid: string,
    body: SitePostmasterReadingRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SitePostmasterSummary> {
    return this.send("POST", `${domainPath(domainUuid)}/mail-postmaster`, {}, body, options);
  }

  /** Reads the domain's sending addresses and the latest check of them and its mail servers. */
  getMailCheck(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteMailCheck> {
    return this.send("GET", `${domainPath(domainUuid)}/mail-check`, {}, undefined, options);
  }

  /** Queues a mail check (202); read the result with getMailCheck. No mail is sent. */
  requestMailCheck(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteMailCheck> {
    return this.send("POST", `${domainPath(domainUuid)}/mail-check`, {}, undefined, options);
  }

  /** Replaces the addresses the domain sends mail from and queues a check. An empty list removes them all. */
  setMailSenders(
    domainUuid: string,
    body: SiteMailSendersRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteMailCheck> {
    return this.send("PUT", `${domainPath(domainUuid)}/mail-senders`, {}, body, options);
  }

  /** Claims a host for a Site and returns the verification instructions. */
  create(body: SiteDomainCreateRequest, options?: SiteDomainRequestOptions): Promise<SiteDomain> {
    return this.send("POST", siteDomainsPath, {}, body, options);
  }

  /**
   * Lists one Site's domains, or without siteUuid every Site's in one request; each domain names its
   * siteUuid. A site-bound credential always gets only its own Site's.
   */
  list(siteUuid?: string, options?: SiteDomainRequestOptions): Promise<SiteDomainList> {
    return this.send("GET", siteDomainsPath, { siteUuid }, undefined, options);
  }

  get(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDomain> {
    return this.send("GET", domainPath(domainUuid), {}, undefined, options);
  }

  /**
   * Checks the DNS record or well-known file now. An unproven domain comes back
   * with ownership.verified false and the reason in ownership.lastCheckFailure.
   */
  verify(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDomain> {
    return this.send("POST", `${domainPath(domainUuid)}/verify`, {}, undefined, options);
  }

  /**
   * Attests that this credential has proven the tenant controls the domain,
   * which verifies it (verifiedBy "attested") and its subdomains. Only a
   * site-bound credential holding site_domains.attest may attest its own Site's domains.
   */
  attest(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDomain> {
    return this.send("POST", `${domainPath(domainUuid)}/attestation`, {}, undefined, options);
  }

  /** Withdraws this credential's attestation; the domain stays verified only by its own proof or a verified parent. */
  unattest(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDomain> {
    return this.send("DELETE", `${domainPath(domainUuid)}/attestation`, {}, undefined, options);
  }

  /** Queues an audit for the scheduler's next tick. An unverified domain is refused with SITE_DOMAIN_NOT_VERIFIED_CODE. */
  requestAudit(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDomain> {
    return this.send("POST", `${domainPath(domainUuid)}/audit`, {}, undefined, options);
  }

  /** Lists a domain's findings, most severe first. An omitted state lets the server default to open. */
  listFindings(
    domainUuid: string,
    state?: SiteFindingState,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteFindingList> {
    return this.send("GET", `${domainPath(domainUuid)}/findings`, { state }, undefined, options);
  }

  /** Replaces the active external findings reported for a domain by one reporter. */
  syncExternalFindings(
    domainUuid: string,
    body: SiteExternalFindingsSyncRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteExternalFindingsSyncResponse> {
    return this.send("PUT", `${domainPath(domainUuid)}/external-findings`, {}, body, options);
  }

  /** Removes a domain and its findings. */
  delete(domainUuid: string, options?: SiteDomainRequestOptions): Promise<void> {
    return this.send("DELETE", domainPath(domainUuid), {}, undefined, options);
  }

  /** Updates how Custd watches this domain and whether it is canonical or temporary. */
  updateSettings(
    domainUuid: string,
    body: SiteDomainSettingsRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteDomain> {
    return this.send("PUT", `${domainPath(domainUuid)}/settings`, {}, body, options);
  }

  /**
   * Chooses how a domain is checked. It works before verification, so a domain can be paused before
   * its first check. Omitted expectations keep the saved ones; an empty object clears them.
   */
  setCheckMode(
    domainUuid: string,
    mode: SiteCheckMode,
    options?: SiteDomainRequestOptions,
    httpExpectations?: SiteHTTPExpectations,
  ): Promise<SiteDomain> {
    return this.send("PUT", `${domainPath(domainUuid)}/checks`, {}, { mode, httpExpectations }, options);
  }

  /** Lists a domain's recent outages, newest first (at most twenty). */
  listIncidents(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteIncidentList> {
    return this.send("GET", `${domainPath(domainUuid)}/incidents`, {}, undefined, options);
  }

  /** Reads a Site's alert recipients. A site-bound credential may omit siteUuid. */
  getAlertDestination(siteUuid?: string, options?: SiteDomainRequestOptions): Promise<SiteAlertDestination> {
    return this.send("GET", `${siteDomainsPath}/alert-destination`, { siteUuid }, undefined, options);
  }

  /** Lists every Site's alert recipients and who its error alerts reach. */
  listAlertDestinations(options?: SiteDomainRequestOptions): Promise<SiteAlertDestinationList> {
    return this.send("GET", `${siteDomainsPath}/alert-destinations`, {}, undefined, options);
  }

  /** Emails a Site's alerts to the named members, or back to the tenant's destinations when the list is empty. */
  setAlertDestination(
    body: SiteAlertDestinationRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteAlertDestination> {
    return this.send(
      "PUT",
      `${siteDomainsPath}/alert-destination`,
      { siteUuid: body.siteUuid },
      { memberUuids: body.memberUuids },
      options,
    );
  }

  /** Reads which search providers this Custd deployment can import from. */
  getSearchAccount(options?: SiteDomainRequestOptions): Promise<SiteSearchAccount> {
    return this.send("GET", `${siteDomainsPath}/search-account`, {}, undefined, options);
  }

  /** Reads the tenant's AI policy and current provider terms version. */
  getAISettings(options?: SiteDomainRequestOptions): Promise<SiteAISettings> {
    return this.send("GET", siteAISettingsPath, {}, undefined, options);
  }

  /** Replaces the tenant's AI mode, provider and cap. */
  setAISettings(body: SiteAISettingsRequest, options?: SiteDomainRequestOptions): Promise<SiteAISettings> {
    return this.send("PUT", siteAISettingsPath, {}, body, options);
  }

  /** Adds one own provider key. The key is write-only; Custd checks it with one small call before use. */
  addAIKey(body: SiteAIKeyRequest, options?: SiteDomainRequestOptions): Promise<SiteAISettings> {
    return this.send("POST", `${siteAISettingsPath}/keys`, {}, body, options);
  }

  /** Deletes one own provider key. */
  removeAIKey(keyUuid: string, options?: SiteDomainRequestOptions): Promise<SiteAISettings> {
    return this.send("DELETE", `${siteAISettingsPath}/keys/${encodeURIComponent(keyUuid)}`, {}, undefined, options);
  }

  /** Asks Custd to check an unchecked or refused key again. */
  checkAIKey(keyUuid: string, options?: SiteDomainRequestOptions): Promise<SiteAISettings> {
    return this.send("POST", `${siteAISettingsPath}/keys/${encodeURIComponent(keyUuid)}/check`, {}, undefined, options);
  }

  /** Records explicit acceptance of the supplied terms version or revokes consent. */
  setAIConsent(body: SiteAIConsentRequest, options?: SiteDomainRequestOptions): Promise<SiteAISettings> {
    return this.send("PUT", `${siteAISettingsPath}/consent`, {}, body, options);
  }

  /** Creates a one-time code the tenant owner redeems by form POST to manage AI settings. */
  createAIOwnerHandoff(body: SiteAIOwnerHandoffRequest, options?: RequestOptions): Promise<SiteAIOwnerHandoff> {
    return this.send("POST", `${siteDomainsPath}/ai-owner-handoffs`, {}, body, options);
  }

  /** Reads the tenant's current UTC month's AI usage. */
  getAIUsage(options?: SiteDomainRequestOptions): Promise<SiteAITenantUsage> {
    return this.send("GET", `${siteDomainsPath}/ai-usage`, {}, undefined, options);
  }

  /** Reads whether the tenant takes part in the shared search pool, and the pool's rules. */
  getSearchPool(options?: SiteDomainRequestOptions): Promise<SearchPoolSetting> {
    return this.send("GET", searchPoolPath, {}, undefined, options);
  }

  /** Joins (true) or leaves (false) the shared search pool for the whole tenant. */
  /**
   * Joins (with the terms version the caller accepted) or leaves the shared search pool.
   * Joining without a termsVersion is refused before any request; leaving sends only joined.
   */
  setSearchPool(
    joined: boolean,
    termsVersion?: string,
    options?: SiteDomainRequestOptions,
  ): Promise<SearchPoolSetting> {
    if (!joined) return this.send("PUT", searchPoolPath, {}, { joined }, options);
    if (typeof termsVersion !== "string" || termsVersion.trim() === "") {
      return Promise.reject(new Error("custd: joining the shared search pool needs the accepted termsVersion"));
    }
    return this.send("PUT", searchPoolPath, {}, { joined, termsVersion }, options);
  }

  /**
   * Reads pooled queries matching `search` (at most 100 characters), `limit` 1..200; omitted, 50.
   * Before joining it is refused with SITE_SEARCH_POOL_NOT_JOINED_CODE.
   */
  listSearchPoolQueries(
    search?: string,
    limit?: number,
    options?: SiteDomainRequestOptions,
  ): Promise<SearchPoolQueryPage> {
    const query = { limit: limit?.toString(), search };
    return this.send("GET", `${searchPoolPath}/queries`, query, undefined, options);
  }

  /** Reads a domain's search numbers over the last `days` days (1..90); omitted, the server uses 28. */
  getSearchPerformance(
    domainUuid: string,
    days?: number,
    options?: SiteSearchPerformanceOptions,
  ): Promise<SiteSearchPerformance> {
    const { includeAllQueries, ...requestOptions } = options ?? {};
    const query = { days: days?.toString(), includeAllQueries: includeAllQueries?.toString() };
    return this.send("GET", `${domainPath(domainUuid)}/search`, query, undefined, requestOptions);
  }

  /** Connects a domain to a provider, or replaces its property or key. Refused with SITE_SEARCH_NOT_CONFIGURED_CODE when the deployment lacks the provider. */
  connectSearch(
    domainUuid: string,
    provider: SiteSearchProvider,
    body: SiteSearchConnectionRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteSearchConnection> {
    return this.send("PUT", searchConnectionPath(domainUuid, provider), {}, body, options);
  }

  /** Removes a provider connection and the numbers imported through it. */
  disconnectSearch(
    domainUuid: string,
    provider: SiteSearchProvider,
    options?: SiteDomainRequestOptions,
  ): Promise<void> {
    return this.send("DELETE", searchConnectionPath(domainUuid, provider), {}, undefined, options);
  }

  /** Reads what the latest audit or recheck read from one page of the domain. */
  /** Retries a failing search import now; anything else is refused with SITE_SEARCH_RETRY_NOT_FAILING_CODE. */
  retrySearchImport(
    domainUuid: string,
    provider: SiteSearchProvider,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteSearchConnection> {
    return this.send("POST", `${searchConnectionPath(domainUuid, provider)}/retry`, {}, undefined, options);
  }

  /** Reads the searches one page shows for, with title options and pages that could link to it. */
  getPageSearchQueries(
    domainUuid: string,
    url: string,
    options?: SiteDomainRequestOptions,
  ): Promise<SitePageSearchQueries> {
    return this.send("GET", `${domainPath(domainUuid)}/page-search-queries`, { url }, undefined, options);
  }

  /** Reads the domain's GA4 landing pages, key events and channels; empty until connected and imported. */
  getAnalytics(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteAnalyticsReport> {
    return this.send("GET", analyticsPath(domainUuid), {}, undefined, options);
  }

  /** Connects the domain to a GA4 property; a bad ID is refused with SITE_ANALYTICS_PROPERTY_INVALID_CODE. */
  connectAnalytics(
    domainUuid: string,
    body: SiteAnalyticsConnectionRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteAnalyticsConnection> {
    const request: SiteAnalyticsConnectionRequest = { propertyId: body.propertyId };
    return this.send("PUT", `${analyticsPath(domainUuid)}/ga4`, {}, request, options);
  }

  /** Disconnects GA4; an unconnected domain is refused with SITE_ANALYTICS_CONNECTION_NOT_FOUND_CODE. */
  disconnectAnalytics(domainUuid: string, options?: SiteDomainRequestOptions): Promise<void> {
    return this.send("DELETE", `${analyticsPath(domainUuid)}/ga4`, {}, undefined, options);
  }

  /** Exports everything Site Insights holds for the domain and its Site, except the daily search metrics. */
  getExport(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteInsightsExport> {
    return this.send("GET", exportPath(domainUuid), {}, undefined, options);
  }

  /** Pages through the domain's daily search metrics; the export's search.metricRows is the total. */
  listExportSearchMetrics(
    domainUuid: string,
    query: SiteSearchMetricsQuery = {},
    options?: SiteDomainRequestOptions,
  ): Promise<SiteSearchMetricPage> {
    const values = { offset: query.offset?.toString(), limit: query.limit?.toString() };
    return this.send("GET", `${exportPath(domainUuid)}/search-metrics`, values, undefined, options);
  }

  /** Reads what the last audit or recheck saw on a page; an unread page is refused with SITE_PAGE_NOT_READ_CODE. */
  getPageFacts(domainUuid: string, url: string, options?: SiteDomainRequestOptions): Promise<SitePageFacts> {
    return this.send("GET", `${domainPath(domainUuid)}/page-facts`, { url }, undefined, options);
  }

  /**
   * Queues one page of a verified domain for recheck (202). A page already queued comes back as it is;
   * past the hourly allowance the server refuses with SITE_PAGE_RECHECK_LIMIT_CODE, and a page of
   * another host with SITE_PAGE_NOT_ON_DOMAIN_CODE.
   */
  requestPageRecheck(domainUuid: string, url: string, options?: SiteDomainRequestOptions): Promise<SitePageRecheck> {
    return this.send("POST", `${domainPath(domainUuid)}/page-rechecks`, {}, { url }, options);
  }

  getPageRecheck(
    domainUuid: string,
    recheckUuid: string,
    options?: SiteDomainRequestOptions,
  ): Promise<SitePageRecheck> {
    const path = `${domainPath(domainUuid)}/page-rechecks/${encodeURIComponent(recheckUuid)}`;
    return this.send("GET", path, {}, undefined, options);
  }

  /** Reads up to SITE_PAGE_RECHECK_READ_LIMIT of the domain's rechecks at once; unknown ids are left out. */
  listPageRechecks(
    domainUuid: string,
    recheckUuids: readonly string[],
    options?: SiteDomainRequestOptions,
  ): Promise<SitePageRecheckList> {
    return this.send(
      "GET",
      `${domainPath(domainUuid)}/page-rechecks`,
      { ids: recheckUuids.join(",") },
      undefined,
      options,
    );
  }

  /** Runs the one-page checks on draft HTML, and the draft tools it asks for; nothing is fetched or stored. */
  async checkPage(
    domainUuid: string,
    body: SitePageCheckRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SitePageCheckResponse> {
    const request: SitePageCheckRequest = { url: body.url, html: body.html };
    if (body.previousUrl) request.previousUrl = body.previousUrl;
    if (body.phrase) request.phrase = body.phrase;
    if (body.scope) request.scope = body.scope;
    return this.send<SitePageCheckResponse>("POST", `${domainPath(domainUuid)}/page-check`, {}, request, options);
  }

  /** Measures how much wording two drafts share, as the near-duplicate rule does; nothing is stored. */
  async compareWording(
    domainUuid: string,
    body: SiteWordingCompareRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteWordingCompare> {
    const request: SiteWordingCompareRequest = { first: body.first, second: body.second };
    const path = `${domainPath(domainUuid)}/wording-compare`;
    return this.send<SiteWordingCompare>("POST", path, {}, request, options);
  }

  /** Compares two stored page observations on a verified domain without fetching either URL. */
  async comparePageWording(
    domainUuid: string,
    { firstUrl, secondUrl }: SitePageWordingQuery,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteObservedWording> {
    const path = `${domainPath(domainUuid)}/page-wording`;
    return this.send<SiteObservedWording>("GET", path, { firstUrl, secondUrl }, undefined, options);
  }

  /** Tests a URL against a pasted robots.txt, or the domain's live file when robotsTxt is omitted. */
  testRobots(
    domainUuid: string,
    body: SiteRobotsTestRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteRobotsTestResponse> {
    const request: SiteRobotsTestRequest = { url: body.url, userAgent: body.userAgent };
    if (body.robotsTxt !== undefined) request.robotsTxt = body.robotsTxt;
    return this.send("POST", `${domainPath(domainUuid)}/robots-test`, {}, request, options);
  }

  /** Pages through one dimension of the domain's imported search rows; `unavailable` names providers without it. */
  listSearchRows(
    domainUuid: string,
    query: SiteSearchRowsQuery = {},
    options?: SiteDomainRequestOptions,
  ): Promise<SiteSearchRowPage> {
    const values = {
      dimension: query.dimension,
      provider: query.provider,
      days: query.days?.toString(),
      offset: query.offset?.toString(),
      limit: query.limit?.toString(),
      includeAllQueries: query.includeAllQueries?.toString(),
    };
    return this.send("GET", `${domainPath(domainUuid)}/search/rows`, values, undefined, options);
  }

  /** Lists the domain's latest URL inspections and the tenant's daily use. */
  listSearchInspections(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteSearchInspectionList> {
    return this.send("GET", `${domainPath(domainUuid)}/search/inspections`, {}, undefined, options);
  }

  /**
   * Queues a Search Console URL Inspection (202). Refusals carry SITE_SEARCH_INSPECTION_URL_INVALID_CODE,
   * SITE_SEARCH_INSPECTION_NOT_CONNECTED_CODE or SITE_SEARCH_INSPECTION_LIMIT_CODE.
   */
  requestSearchInspection(
    domainUuid: string,
    url: string,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteSearchInspection> {
    return this.send("POST", `${domainPath(domainUuid)}/search/inspections`, {}, { url }, options);
  }

  /** Queues inspections of the domain's known sitemap URLs (202), up to the tenant's remaining daily allowance. */
  requestSearchSitemapInspections(
    domainUuid: string,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteSearchSitemapInspections> {
    return this.send("POST", `${domainPath(domainUuid)}/search/inspections/sitemap`, {}, undefined, options);
  }

  /** Reads a Site's brands, competitors and markets. A site-bound credential may omit siteUuid. */
  getProjectContext(siteUuid?: string, options?: SiteDomainRequestOptions): Promise<SiteProjectContext> {
    return this.send("GET", `${siteDomainsPath}/project-context`, { siteUuid }, undefined, options);
  }

  /** Replaces a Site's project context; an omitted list is sent empty and clears it. */
  setProjectContext(body: SiteProjectContextRequest, options?: SiteDomainRequestOptions): Promise<SiteProjectContext> {
    const request = {
      brandNames: body.brandNames ?? [],
      competitorDomains: body.competitorDomains ?? [],
      markets: body.markets ?? [],
      hackerNewsEnabled: body.hackerNewsEnabled,
    };
    return this.send("PUT", `${siteDomainsPath}/project-context`, { siteUuid: body.siteUuid }, request, options);
  }

  /** Reads public trends matching a Site's audience and saved terms. A site token may omit siteUuid. */
  getRegionalTrends(siteUuid?: string, options?: SiteDomainRequestOptions): Promise<SiteRegionalTrends> {
    return this.send("GET", `${siteDomainsPath}/regional-trends`, { siteUuid }, undefined, options);
  }

  /** Reads the domain's status and its most important next actions, most important first. */
  getNextActions(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteNextActions> {
    return this.send("GET", `${domainPath(domainUuid)}/next-actions`, {}, undefined, options);
  }

  /** Reads every domain's status, open findings and first action, worst first (only its own Site's for a site-bound credential). */
  getPortfolioSummary(options?: SiteDomainRequestOptions): Promise<SitePortfolioSummary> {
    return this.send("GET", `${siteDomainsPath}/portfolio-summary`, {}, undefined, options);
  }

  /** Reads the client report without private verification or connection details, in options.template over options.days. */
  getReport(domainUuid: string, options?: SiteReportRequestOptions): Promise<SiteReport> {
    const { template, days, ...requestOptions } = options ?? {};
    const query = { template, days: days?.toString() };
    return this.send("GET", `${domainPath(domainUuid)}/report`, query, undefined, requestOptions);
  }

  /** Reads uptime windows, ninety daily bars and hourly response times over `responseDays` (1..90). */
  getUptimeHistory(
    domainUuid: string,
    responseDays?: number,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteUptimeHistory> {
    const query = { responseDays: responseDays?.toString() };
    return this.send("GET", `${domainPath(domainUuid)}/uptime-history`, query, undefined, options);
  }

  /**
   * Reads scheduled desktop and mobile lab runs over `days` (1..30); omitted, the server uses seven.
   * options.url reads one extra page's runs instead of the home page's.
   */
  getLighthouseHistory(
    domainUuid: string,
    days?: number,
    options?: SiteLighthouseRequestOptions,
  ): Promise<SiteLighthouseHistory> {
    const { url, ...requestOptions } = options ?? {};
    const query = { days: days?.toString(), url };
    return this.send("GET", `${domainPath(domainUuid)}/lighthouse`, query, undefined, requestOptions);
  }

  /** Reads the extra pages Lighthouse measures beside the home page. */
  getLighthousePages(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteLighthousePages> {
    return this.send("GET", `${domainPath(domainUuid)}/lighthouse/pages`, {}, undefined, options);
  }

  /** Replaces the extra pages (at most five); an empty list clears them. Refused with SITE_LIGHTHOUSE_PAGE_NOT_EXTRA_CODE. */
  setLighthousePages(
    domainUuid: string,
    urls: string[],
    options?: SiteDomainRequestOptions,
  ): Promise<SiteLighthousePages> {
    return this.send("PUT", `${domainPath(domainUuid)}/lighthouse/pages`, {}, { urls: [...urls] }, options);
  }

  /** Pages through the URLs the latest audit crawled; the server defaults limit to 50 (at most 200). */
  listAuditPages(
    domainUuid: string,
    offset?: number,
    limit?: number,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteAuditPageList> {
    const query = { offset: offset?.toString(), limit: limit?.toString() };
    return this.send("GET", `${domainPath(domainUuid)}/audit-pages`, query, undefined, options);
  }

  /** Reads the findings the latest audit opened, reopened and fixed. */
  getAuditDelta(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteAuditDelta> {
    return this.send("GET", `${domainPath(domainUuid)}/audit-delta`, {}, undefined, options);
  }

  /** Lists the domain's saved reports, newest content first. */
  listSavedReports(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SavedSiteReportList> {
    return this.send("GET", savedReportsPath(domainUuid), {}, undefined, options);
  }

  /** Generates and saves a report. Refused with SAVED_SITE_REPORT_NAME_TAKEN_CODE or SAVED_SITE_REPORT_LIMIT_CODE. */
  saveReport(
    domainUuid: string,
    body: SavedSiteReportRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SavedSiteReport> {
    return this.send("POST", savedReportsPath(domainUuid), {}, savedReportBody(body), options);
  }

  getSavedReport(domainUuid: string, reportUuid: string, options?: SiteDomainRequestOptions): Promise<SavedSiteReport> {
    return this.send("GET", savedReportPath(domainUuid, reportUuid), {}, undefined, options);
  }

  /** Renames or regenerates a saved report; its shares open the new content. */
  replaceSavedReport(
    domainUuid: string,
    reportUuid: string,
    body: SavedSiteReportRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SavedSiteReport> {
    return this.send("PUT", savedReportPath(domainUuid, reportUuid), {}, savedReportBody(body), options);
  }

  /** Deletes a saved report. */
  deleteSavedReport(domainUuid: string, reportUuid: string, options?: SiteDomainRequestOptions): Promise<void> {
    return this.send("DELETE", savedReportPath(domainUuid, reportUuid), {}, undefined, options);
  }

  /** Lists the domain's active campaign links, newest first, and archived ones too with includeArchived. */
  listCampaignLinks(
    domainUuid: string,
    includeArchived = false,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteCampaignLinkList> {
    const query = { archived: includeArchived ? "true" : undefined };
    return this.send("GET", campaignLinksPath(domainUuid), query, undefined, options);
  }

  /**
   * Saves a tagged page link (201). Refused with SITE_CAMPAIGN_LINK_TAKEN_CODE or
   * SITE_CAMPAIGN_LINK_LIMIT_CODE, and a page of another host with SITE_PAGE_NOT_ON_DOMAIN_CODE.
   */
  createCampaignLink(
    domainUuid: string,
    body: SiteCampaignLinkRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteCampaignLink> {
    const request: SiteCampaignLinkRequest = {
      url: body.url,
      source: body.source,
      medium: body.medium,
      campaign: body.campaign,
    };
    if (body.term) request.term = body.term;
    if (body.content) request.content = body.content;
    return this.send("POST", campaignLinksPath(domainUuid), {}, request, options);
  }

  /** Archives a link: it stays listed with archived links and its tagged URL is free again. */
  archiveCampaignLink(
    domainUuid: string,
    linkUuid: string,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteCampaignLink> {
    const path = `${campaignLinksPath(domainUuid)}/${encodeURIComponent(linkUuid)}/archive`;
    return this.send("POST", path, {}, undefined, options);
  }

  /** Reads the Site's saved status-page draft and current publication, if any. */
  getStatusPageSettings(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteStatusPageSettings> {
    return this.send("GET", statusPagePath(domainUuid), {}, undefined, options);
  }

  /** Shows the selected components as customers would see them, without publishing. */
  previewStatusPage(
    domainUuid: string,
    draft: SiteStatusPageDraft,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteStatusPage> {
    return this.send("POST", `${statusPagePath(domainUuid)}/preview`, {}, draft, options);
  }

  /** Publishes the selected components; build the customer link with siteStatusPagePublicUrl. */
  publishStatusPage(
    domainUuid: string,
    draft: SiteStatusPageDraft,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteStatusPagePublication> {
    return this.send("PUT", statusPagePath(domainUuid), {}, draft, options);
  }

  /** Removes public access and keeps the draft. */
  unpublishStatusPage(domainUuid: string, options?: SiteDomainRequestOptions): Promise<void> {
    return this.send("DELETE", statusPagePath(domainUuid), {}, undefined, options);
  }

  /** Publishes a reviewed message and notifies confirmed subscribers; requestUuid makes a retry safe. */
  postStatusPageUpdate(
    domainUuid: string,
    request: SiteStatusUpdateRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteStatusUpdateHistory> {
    return this.send("POST", `${statusPagePath(domainUuid)}/updates`, {}, request, options);
  }

  /** Lists live report shares. Tokens are returned only on creation. */
  listReportShares(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteReportShareList> {
    return this.send("GET", `${domainPath(domainUuid)}/report-shares`, {}, undefined, options);
  }

  /** Creates a public report share. Copy the token once; creation is never retried automatically. */
  createReportShare(
    domainUuid: string,
    body: SiteReportShareRequest = {},
    options?: SiteDomainRequestOptions,
  ): Promise<SiteReportShareCreated> {
    const request: SiteReportShareRequest = { expiresInDays: body.expiresInDays ?? 30 };
    if (body.reportUuid) request.reportUuid = body.reportUuid;
    return this.send("POST", `${domainPath(domainUuid)}/report-shares`, {}, request, options);
  }

  /** Revokes a share; later public reads fail. */
  revokeReportShare(domainUuid: string, shareUuid: string, options?: SiteDomainRequestOptions): Promise<void> {
    const path = `${domainPath(domainUuid)}/report-shares/${encodeURIComponent(shareUuid)}`;
    return this.send("DELETE", path, {}, undefined, options);
  }

  /** Reads the domain's IndexNow setup, today's use and its recent submissions. */
  getIndexNow(domainUuid: string, options?: SiteDomainRequestOptions): Promise<IndexNowState> {
    return this.send("GET", indexNowPath(domainUuid), {}, undefined, options);
  }

  /** Enables IndexNow and returns the key to host at keyLocation. An unverified domain is refused with SITE_INDEXNOW_DOMAIN_UNVERIFIED_CODE. */
  enableIndexNow(domainUuid: string, options?: SiteDomainRequestOptions): Promise<IndexNowState> {
    return this.send("PUT", indexNowPath(domainUuid), {}, undefined, options);
  }

  /** Disables IndexNow for the domain. */
  disableIndexNow(domainUuid: string, options?: SiteDomainRequestOptions): Promise<void> {
    return this.send("DELETE", indexNowPath(domainUuid), {}, undefined, options);
  }

  /** Checks the hosted key file now. A failed check is not an error: it comes back in lastCheckFailure. */
  verifyIndexNowKey(domainUuid: string, options?: SiteDomainRequestOptions): Promise<IndexNowState> {
    return this.send("POST", `${indexNowPath(domainUuid)}/verify`, {}, undefined, options);
  }

  /**
   * Queues URLs for IndexNow (202). Refusals carry SITE_INDEXNOW_NOT_ENABLED_CODE,
   * SITE_INDEXNOW_KEY_UNVERIFIED_CODE, SITE_INDEXNOW_URLS_INVALID_CODE or SITE_INDEXNOW_LIMIT_CODE.
   */
  submitIndexNow(
    domainUuid: string,
    body: IndexNowSubmissionRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<IndexNowSubmission> {
    return this.send("POST", `${indexNowPath(domainUuid)}/submissions`, {}, { urls: body.urls }, options);
  }

  /** Reads the Site's own and competitor domains and their inventory state. */
  getWebDomains(siteUuid?: string, options?: SiteDomainRequestOptions): Promise<SiteWebDomains> {
    return this.send("GET", `${siteDomainsPath}/web-domains`, { siteUuid }, undefined, options);
  }

  /** Pages through one inventoried domain's URLs; pass the previous page's `next` as `after`. */
  listWebPages(
    domain: string,
    query: SiteWebPagesQuery = {},
    options?: SiteDomainRequestOptions,
  ): Promise<SiteWebPages> {
    const values = { siteUuid: query.siteUuid, domain, after: query.after, limit: query.limit?.toString() };
    return this.send("GET", `${siteDomainsPath}/web-pages`, values, undefined, options);
  }

  /** Reads the domains linking to one of the Site's web domains, per source, with its authority and lost links. */
  getReferringDomains(
    domain: string,
    siteUuid?: string,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteReferringDomains> {
    return this.send("GET", `${siteDomainsPath}/referring-domains`, { domain, siteUuid }, undefined, options);
  }

  /** Reads monthly Wikipedia interest in the Site's brands and seed term. */
  getTopicTrends(siteUuid?: string, options?: SiteDomainRequestOptions): Promise<SiteTopicTrends> {
    return this.send("GET", `${siteDomainsPath}/topic-trends`, { siteUuid }, undefined, options);
  }

  /** Reads the topics competitors cover and the Site does not, optionally around a seed term. */
  getContentGap(siteUuid?: string, seed?: string, options?: SiteDomainRequestOptions): Promise<SiteContentGap> {
    return this.send("GET", `${siteDomainsPath}/content-gap`, { siteUuid, seed }, undefined, options);
  }

  listKeywordLists(siteUuid?: string, options?: SiteDomainRequestOptions): Promise<SiteKeywordLists> {
    return this.send("GET", keywordListsPath, { siteUuid }, undefined, options);
  }

  /** Creates or replaces the named list. A new list past the limit is refused with SITE_KEYWORD_LIST_LIMIT_CODE. */
  saveKeywordList(
    body: SiteKeywordListRequest,
    siteUuid?: string,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteKeywordList> {
    const request: SiteKeywordListRequest = { name: body.name, keywords: [...body.keywords] };
    if (body.seedTerm) request.seedTerm = body.seedTerm;
    if (body.marketSampleEnabled !== undefined) request.marketSampleEnabled = body.marketSampleEnabled;
    return this.send("PUT", keywordListsPath, { siteUuid }, request, options);
  }

  /** Deletes the named list. An unknown name is refused with SITE_KEYWORD_LIST_NOT_FOUND_CODE. */
  deleteKeywordList(name: string, siteUuid?: string, options?: SiteDomainRequestOptions): Promise<void> {
    return this.send("DELETE", keywordListsPath, { siteUuid, name }, undefined, options);
  }

  /** Groups the named list's keywords by shared stem with the Site's own search numbers. */
  getKeywordClusters(
    name: string,
    siteUuid?: string,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteKeywordClusters> {
    return this.send("GET", `${siteDomainsPath}/keyword-clusters`, { siteUuid, name }, undefined, options);
  }

  /** Compares search for a finding's page over `days` (7..90) before and after it was fixed; omitted, 28. */
  getFindingSearchImpact(
    domainUuid: string,
    findingUuid: string,
    days?: number,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteFindingImpact> {
    const path = `${domainPath(domainUuid)}/findings/${encodeURIComponent(findingUuid)}/search-impact`;
    return this.send("GET", path, { days: days?.toString() }, undefined, options);
  }

  /** Reads search landing pages with the goal events (1..5 event types) credited to them over `days` (1..90). */
  getSearchValue(
    domainUuid: string,
    goals: string[],
    days?: number,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteSearchValue> {
    const query = { goal: [...goals], days: days?.toString() };
    return this.send("GET", `${domainPath(domainUuid)}/search-value`, query, undefined, options);
  }

  /** Reads the domain's access-log traffic over UTC days `from`..`to` (YYYY-MM-DD); omitted, the server picks them. */
  getTraffic(domainUuid: string, from?: string, to?: string, options?: SiteDomainRequestOptions): Promise<SiteTraffic> {
    return this.send("GET", `${domainPath(domainUuid)}/traffic`, { from, to }, undefined, options);
  }

  /** Reads AI crawler requests and AI-assistant referrals over UTC days `from`..`to`. */
  getAIVisibility(
    domainUuid: string,
    from?: string,
    to?: string,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteAIVisibility> {
    return this.send("GET", `${domainPath(domainUuid)}/ai-visibility`, { from, to }, undefined, options);
  }

  /**
   * Has the access-log task read one UTC hour again (202). System administrators only; the route is
   * platform-wide. A bad hour is refused with ACCESS_LOG_HOUR_INVALID_CODE.
   */
  replayAccessLogHour(hourStart: Date | string, options?: RequestOptions): Promise<AccessLogHourReplay> {
    const body = { hourStart: typeof hourStart === "string" ? hourStart : utcSeconds(hourStart) };
    return this.send("POST", "/admin/access-log-hours/replay", {}, body, options);
  }

  /** Reads tracked keywords and each day's rank over `days` (1..90); omitted, the server uses 28. */
  getRankings(domainUuid: string, days?: number, options?: SiteDomainRequestOptions): Promise<SiteRankings> {
    return this.send("GET", `${domainPath(domainUuid)}/rankings`, { days: days?.toString() }, undefined, options);
  }

  /**
   * Starts tracking a keyword (201). Refusals carry SITE_TRACKED_KEYWORD_INVALID_CODE,
   * SITE_TRACKED_KEYWORD_LIMIT_CODE or SITE_TRACKED_KEYWORD_DUPLICATE_CODE.
   */
  trackKeyword(
    domainUuid: string,
    body: SiteTrackKeywordRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteTrackedKeyword> {
    const request: SiteTrackKeywordRequest = { keyword: body.keyword };
    if (body.country) request.country = body.country;
    if (body.device) request.device = body.device;
    if (body.notifyPosition !== undefined) request.notifyPosition = body.notifyPosition;
    return this.send("POST", rankingKeywordsPath(domainUuid), {}, request, options);
  }

  /** Pauses or resumes a keyword and, when notifyPosition is set, changes its alert position. */
  updateTrackedKeyword(
    domainUuid: string,
    keywordUuid: string,
    body: SiteTrackedKeywordUpdate,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteTrackedKeyword> {
    const request: SiteTrackedKeywordUpdate = { paused: body.paused };
    if (body.notifyPosition) request.notifyPosition = body.notifyPosition;
    return this.send("PUT", rankingKeywordPath(domainUuid, keywordUuid), {}, request, options);
  }

  /** Stops tracking a keyword and removes its observations. */
  untrackKeyword(domainUuid: string, keywordUuid: string, options?: SiteDomainRequestOptions): Promise<void> {
    return this.send("DELETE", rankingKeywordPath(domainUuid, keywordUuid), {}, undefined, options);
  }

  /** Queues a public uptime check for a verified domain with active checks and returns the domain. */
  requestUptimeCheck(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDomain> {
    return this.send("POST", `${domainPath(domainUuid)}/uptime-check`, {}, undefined, options);
  }

  /** Records that a person has seen the open incident without resolving it. */
  acknowledgeIncident(
    domainUuid: string,
    incidentUuid: string,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteIncident> {
    const path = `${domainPath(domainUuid)}/incidents/${encodeURIComponent(incidentUuid)}/acknowledgment`;
    return this.send("POST", path, {}, undefined, options);
  }

  /** Lists the domain's current rule- and URL-scoped finding dismissals. */
  async listFindingDismissals(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteFindingDismissals> {
    const list = await this.send<SiteFindingDismissals>(
      "GET",
      findingDismissalsPath(domainUuid),
      {},
      undefined,
      options,
    );
    return { ...list, dismissals: list.dismissals ?? [] };
  }

  /** Hides a currently observed finding at the requested scope. */
  dismissFinding(
    domainUuid: string,
    body: SiteFindingDismissalRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteFindingDismissal> {
    return this.send("POST", findingDismissalsPath(domainUuid), {}, body, options);
  }

  /** Removes a dismissal so a still-observed finding returns to active reporting. */
  restoreFinding(domainUuid: string, dismissalUuid: string, options?: SiteDomainRequestOptions): Promise<void> {
    const path = `${findingDismissalsPath(domainUuid)}/${encodeURIComponent(dismissalUuid)}`;
    return this.send("DELETE", path, {}, undefined, options);
  }

  /** Lists the domain's scheduled-job heartbeat monitors, without their tokens. */
  async listHeartbeats(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteHeartbeatList> {
    const list = await this.send<SiteHeartbeatList>("GET", heartbeatsPath(domainUuid), {}, undefined, options);
    return { ...list, monitors: list.monitors ?? [] };
  }

  /** Creates a heartbeat monitor and returns its one-time write credential. */
  createHeartbeat(
    domainUuid: string,
    body: SiteHeartbeatCreateRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteHeartbeatCredential> {
    return this.send("POST", heartbeatsPath(domainUuid), {}, body, options);
  }

  /** Revokes the heartbeat's write token and returns its replacement. */
  rotateHeartbeat(
    domainUuid: string,
    monitorUuid: string,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteHeartbeatCredential> {
    const path = `${heartbeatsPath(domainUuid)}/${encodeURIComponent(monitorUuid)}/credential`;
    return this.send("POST", path, {}, undefined, options);
  }

  /** Removes the heartbeat monitor and revokes its write token. */
  deleteHeartbeat(domainUuid: string, monitorUuid: string, options?: SiteDomainRequestOptions): Promise<void> {
    return this.send(
      "DELETE",
      `${heartbeatsPath(domainUuid)}/${encodeURIComponent(monitorUuid)}`,
      {},
      undefined,
      options,
    );
  }

  /** Lists the domain's current and historical maintenance windows. */
  async listMaintenance(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteMaintenanceWindows> {
    const list = await this.send<SiteMaintenanceWindows>("GET", maintenancePath(domainUuid), {}, undefined, options);
    return { ...list, windows: list.windows ?? [] };
  }

  /** Schedules a one-off maintenance window on a verified domain. */
  scheduleMaintenance(
    domainUuid: string,
    body: SiteMaintenanceWindowRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteMaintenanceWindow> {
    return this.send("POST", maintenancePath(domainUuid), {}, body, options);
  }

  /** Cancels a scheduled or active window and returns its historical record. */
  cancelMaintenance(
    domainUuid: string,
    windowUuid: string,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteMaintenanceWindow> {
    const path = `${maintenancePath(domainUuid)}/${encodeURIComponent(windowUuid)}`;
    return this.send("DELETE", path, {}, undefined, options);
  }

  /** Reads the domain's private uptime monitor and its latest result. */
  getPrivateUptime(domainUuid: string, options?: SiteDomainRequestOptions): Promise<PrivateUptimeMonitor> {
    return this.send("GET", privateUptimePath(domainUuid), {}, undefined, options);
  }

  /** Creates a private uptime monitor and returns its one-time write credential. */
  createPrivateUptime(
    domainUuid: string,
    networkLabel: string,
    options?: SiteDomainRequestOptions,
  ): Promise<PrivateUptimeCredential> {
    return this.send("POST", privateUptimePath(domainUuid), {}, { networkLabel }, options);
  }

  /** Queues a check for the private probe. */
  requestPrivateUptime(domainUuid: string, options?: SiteDomainRequestOptions): Promise<PrivateUptimeWork> {
    return this.send("POST", `${privateUptimePath(domainUuid)}/check`, {}, undefined, options);
  }

  /** Revokes the private probe's write token and returns its replacement. */
  rotatePrivateUptime(
    domainUuid: string,
    monitorUuid: string,
    options?: SiteDomainRequestOptions,
  ): Promise<PrivateUptimeCredential> {
    const path = `${privateUptimePath(domainUuid)}/${encodeURIComponent(monitorUuid)}/credential`;
    return this.send("POST", path, {}, undefined, options);
  }

  /** Removes the private uptime monitor and revokes its write token. */
  deletePrivateUptime(domainUuid: string, monitorUuid: string, options?: SiteDomainRequestOptions): Promise<void> {
    const path = `${privateUptimePath(domainUuid)}/${encodeURIComponent(monitorUuid)}`;
    return this.send("DELETE", path, {}, undefined, options);
  }

  /** Enables or disables the browser collector of a domain the Site credential owns. Repeating an enable returns the same key. */
  setBrowserCollector(
    domainUuid: string,
    body: SiteBrowserCollectorRequest,
    options?: SiteDomainRequestOptions,
  ): Promise<SiteBrowserCollector> {
    return this.send("PUT", `${domainPath(domainUuid)}/browser-collector`, {}, body, options);
  }

  private send<T>(
    method: string,
    path: string,
    query: QueryValues,
    body: unknown,
    options?: SiteDomainRequestOptions,
  ): Promise<T> {
    const { companySlug, ...requestOptions } = options ?? {};
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...query, companySlug })) {
      if (Array.isArray(value)) {
        for (const item of value) params.append(key, item);
      } else if (value) {
        params.set(key, value);
      }
    }
    const search = params.toString();
    return this.request(method, search ? `${path}?${search}` : path, body, requestOptions);
  }
}

function domainPath(domainUuid: string): string {
  return `${siteDomainsPath}/${encodeURIComponent(domainUuid)}`;
}

function findingDismissalsPath(domainUuid: string): string {
  return `${domainPath(domainUuid)}/finding-dismissals`;
}

function heartbeatsPath(domainUuid: string): string {
  return `${domainPath(domainUuid)}/heartbeats`;
}

function maintenancePath(domainUuid: string): string {
  return `${domainPath(domainUuid)}/maintenance`;
}

function privateUptimePath(domainUuid: string): string {
  return `${domainPath(domainUuid)}/private-uptime`;
}

function savedReportsPath(domainUuid: string): string {
  return `${domainPath(domainUuid)}/saved-reports`;
}

function savedReportPath(domainUuid: string, reportUuid: string): string {
  return `${savedReportsPath(domainUuid)}/${encodeURIComponent(reportUuid)}`;
}

function savedReportBody(body: SavedSiteReportRequest): SavedSiteReportRequest {
  const request: SavedSiteReportRequest = { name: body.name };
  if (body.template) request.template = body.template;
  if (body.days !== undefined) request.days = body.days;
  return request;
}

function campaignLinksPath(domainUuid: string): string {
  return `${domainPath(domainUuid)}/campaign-links`;
}

function statusPagePath(domainUuid: string): string {
  return `${domainPath(domainUuid)}/status-page`;
}

function rankingKeywordsPath(domainUuid: string): string {
  return `${domainPath(domainUuid)}/rankings/keywords`;
}

function rankingKeywordPath(domainUuid: string, keywordUuid: string): string {
  return `${rankingKeywordsPath(domainUuid)}/${encodeURIComponent(keywordUuid)}`;
}

/** RFC 3339 UTC to the second, as the server documents hour starts. */
function utcSeconds(value: Date): string {
  return value.toISOString().replace(/\.\d{3}Z$/, "Z");
}

function analyticsPath(domainUuid: string): string {
  return `${domainPath(domainUuid)}/analytics`;
}

function exportPath(domainUuid: string): string {
  return `${domainPath(domainUuid)}/export`;
}

function indexNowPath(domainUuid: string): string {
  return `${domainPath(domainUuid)}/indexnow`;
}

function searchConnectionPath(domainUuid: string, provider: SiteSearchProvider): string {
  return `${domainPath(domainUuid)}/search/${encodeURIComponent(provider)}`;
}
