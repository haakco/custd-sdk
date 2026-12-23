import type { AlertMember } from "./admin-notification-destinations.js";
import type { SiteAIConsentRequest, SiteAIKeyRequest, SiteAIOwnerHandoff, SiteAIOwnerHandoffRequest, SiteAISettings, SiteAISettingsRequest, SiteAITenantUsage } from "./admin-site-ai.js";
import type { SiteAnalyticsConnection, SiteAnalyticsConnectionRequest, SiteAnalyticsReport } from "./admin-site-analytics.js";
import type { SiteAuditDelta, SiteAuditPageList, SiteLighthousePages, SiteLighthouseRequestOptions } from "./admin-site-audit-pages.js";
import type { SiteCampaignLink, SiteCampaignLinkList, SiteCampaignLinkRequest } from "./admin-site-campaign-links.js";
import type { SiteDMARCReportRequest, SiteDMARCReports } from "./admin-site-dmarc.js";
import type { SiteInsightsExport, SiteSearchMetricPage, SiteSearchMetricsQuery } from "./admin-site-export.js";
import type { IndexNowState, IndexNowSubmission, IndexNowSubmissionRequest, SiteLighthouseHistory, SiteObservedWording, SitePageCheckRequest, SitePageCheckResponse, SitePageFacts, SitePageRecheck, SitePageRecheckList, SitePageWordingQuery, SiteProjectContext, SiteProjectContextRequest, SiteRemedy, SiteReport, SiteReportShareCreated, SiteReportShareList, SiteReportShareRequest, SiteRobotsTestRequest, SiteRobotsTestResponse, SiteSearchInspection, SiteSearchInspectionList, SiteSearchRowPage, SiteSearchRowsQuery, SiteSearchSitemapInspections, SiteUptimeHistory, SiteWordingCompare, SiteWordingCompareRequest } from "./admin-site-insights.js";
import type { SiteReferringDomains } from "./admin-site-links.js";
import type { SiteMailCheck, SiteMailSendersRequest } from "./admin-site-mail.js";
import type { SiteMailComplaintRequest, SiteMailComplaints } from "./admin-site-mail-complaints.js";
import type { SitePostmasterReadingRequest, SitePostmasterSummary } from "./admin-site-mail-postmaster.js";
import type { PrivateUptimeCredential, PrivateUptimeMonitor, PrivateUptimeWork, SiteHeartbeatCreateRequest, SiteHeartbeatCredential, SiteHeartbeatList, SiteMaintenanceWindow, SiteMaintenanceWindowRequest, SiteMaintenanceWindows } from "./admin-site-monitors.js";
import type { SiteNextActions, SitePortfolioSummary } from "./admin-site-next-actions.js";
import type { SitePageSearchQueries } from "./admin-site-page-queries.js";
import type { SiteRankings, SiteTrackedKeyword, SiteTrackedKeywordUpdate, SiteTrackKeywordRequest } from "./admin-site-rankings.js";
import type { SiteRegionalTrends } from "./admin-site-regional-trends.js";
import type { SavedSiteReport, SavedSiteReportList, SavedSiteReportRequest, SiteReportRequestOptions } from "./admin-site-saved-reports.js";
import type { SearchPoolQueryPage, SearchPoolSetting } from "./admin-site-search-pool.js";
import type { SiteFindingImpact, SiteSearchValue } from "./admin-site-search-value.js";
import type { SiteStatusPage, SiteStatusPageDraft, SiteStatusPagePublication, SiteStatusPageSettings, SiteStatusUpdateHistory, SiteStatusUpdateRequest } from "./admin-site-status-page.js";
import type { AccessLogHourReplay, SiteAIVisibility, SiteTraffic } from "./admin-site-traffic.js";
import type { SiteContentGap, SiteKeywordClusters, SiteKeywordList, SiteKeywordListRequest, SiteKeywordLists, SiteTopicTrends, SiteWebDomains, SiteWebPages, SiteWebPagesQuery } from "./admin-site-web-data.js";
import type { RequestOptions } from "./index.js";
/** A 409 on requestAudit: the tenant has not proven control of the domain yet. */
export declare const SITE_DOMAIN_NOT_VERIFIED_CODE = "site_domain_not_verified";
/** A 409 on connectSearch: this Custd deployment has no account or key for the provider. */
export declare const SITE_SEARCH_NOT_CONFIGURED_CODE = "site_search_not_configured";
/** A 404 on disconnectSearch: the domain is not connected to that provider. */
export declare const SITE_SEARCH_CONNECTION_NOT_FOUND_CODE = "site_search_connection_not_found";
/** A 409 on retrySearchImport: only a failing connection retries now; reconnect a revoked one. */
export declare const SITE_SEARCH_RETRY_NOT_FAILING_CODE = "site_search_retry_not_failing";
/**
 * The stable rule IDs a SiteFinding carries in `rule`, from Custd's siteaudit
 * rule catalogue. Key a client-side fix or display on these, never on the title.
 * New rules can appear in findings before an SDK release names them.
 */
export declare const SiteRule: {
    readonly PageStatus: "crawl.page-status";
    readonly RedirectChain: "crawl.redirect-chain";
    readonly Soft404: "crawl.soft-404";
    readonly HTTPSRedirect: "host.https-redirect";
    readonly CanonicalHost: "host.canonical-host";
    readonly RobotsMissing: "robots.missing";
    readonly RobotsInvalid: "robots.invalid";
    readonly RobotsNoSitemap: "robots.no-sitemap";
    readonly SitemapMissing: "sitemap.missing";
    readonly SitemapInvalid: "sitemap.invalid";
    readonly SitemapURLStatus: "sitemap.url-not-ok";
    readonly SitemapNoindex: "sitemap.noindex-url";
    readonly SitemapLastmod: "sitemap.lastmod-missing";
    readonly CanonicalMissing: "canonical.missing";
    readonly CanonicalInvalid: "canonical.invalid";
    readonly CanonicalNotOK: "canonical.not-ok";
    readonly TitleMissing: "title.missing";
    readonly TitleLength: "title.length";
    readonly TitleDuplicate: "title.duplicate";
    readonly DescMissing: "description.missing";
    readonly DescLength: "description.length";
    readonly DescDuplicate: "description.duplicate";
    readonly HeadingH1: "heading.h1";
    readonly LangMissing: "html.lang-missing";
    readonly HTMLTooLarge: "html.too-large";
    readonly OpenGraphMissing: "og.missing";
    readonly OpenGraphImageMissing: "og.image-missing";
    readonly OpenGraphImageUnreachable: "og.image-unreachable";
    readonly TwitterCardMissing: "twitter.card-missing";
    readonly ImageAltMissing: "image.alt-missing";
    readonly ImageTooLarge: "image.too-large";
    readonly ImageLegacyFormat: "image.legacy-format";
    readonly ImageDimensions: "image.missing-dimensions";
    readonly ImageNotLazy: "image.not-lazy";
    readonly NoCompression: "http.no-compression";
    readonly StaticCache: "cache.static-assets";
    readonly JSRequired: "ai.js-required";
    readonly AnswerBotBlocked: "ai.answer-bot-blocked";
    readonly TrainingBlocked: "ai.training-bot-blocked";
    readonly BotRefused: "ai.bot-refused";
    readonly JSONLDMissing: "jsonld.missing";
    readonly JSONLDInvalid: "jsonld.invalid";
    readonly JSONLDNoEntity: "jsonld.no-entity";
    readonly LLMSMissing: "llms.missing";
    readonly LLMSInvalid: "llms.invalid";
    readonly RedirectLoop: "crawl.redirect-loop";
    readonly OrphanPage: "crawl.orphan-page";
    readonly DeepPage: "crawl.deep-page";
    readonly NoInternalLinks: "crawl.no-internal-links";
    readonly NoindexPage: "crawl.noindex-page";
    readonly HomeNoindex: "crawl.home-noindex";
    readonly NofollowPage: "robots.nofollow";
    readonly CanonicalElsewhere: "canonical.points-elsewhere";
    readonly CanonicalConflict: "canonical.conflict";
    readonly HeadingSkip: "heading.order-skip";
    readonly ThinContent: "content.thin";
    readonly DuplicateContent: "content.duplicate";
    readonly NearDuplicate: "content.near-duplicate";
    readonly HreflangInvalidCode: "hreflang.invalid-code";
    readonly HreflangMissingSelf: "hreflang.missing-self-reference";
    readonly HreflangMissingReturn: "hreflang.missing-return-link";
    readonly HreflangMissingXDefault: "hreflang.missing-x-default";
    readonly HreflangTargetNotIndexable: "hreflang.target-not-indexable";
    readonly SlowResponse: "http.slow-response";
    readonly UptimeDown: "uptime.down";
    readonly UptimeSlow: "uptime.slow";
    readonly TLSInvalid: "tls.invalid";
    readonly TLSExpiring: "tls.expiring";
    readonly TLSExpiringSoon: "tls.expiring-soon";
    readonly RegistrationExpiring: "registration.expiring";
    readonly DNSUnexpected: "dns.unexpected-record";
    readonly MailAddress: "mail.address";
    readonly MailEncryption: "mail.encryption";
    readonly MailReverseDNS: "mail.reverse-dns";
    readonly MailForwardDNS: "mail.forward-dns";
    readonly MailBlocklistNordSpam: "mail.blocklist-nordspam";
    readonly MailBlocklistPSBL: "mail.blocklist-psbl";
    readonly LighthouseDesktopDrop: "lighthouse.desktop-score-drop";
    readonly LighthouseMobileDrop: "lighthouse.mobile-score-drop";
    readonly SearchLowCTR: "search.low-ctr";
    readonly SearchPositionDrop: "search.position-drop";
    readonly BrokenFragment: "crawl.broken-fragment";
    readonly SitemapBlockedURL: "sitemap.blocked-url";
    readonly LogsCrawlerNotFound: "logs.crawler-not-found";
    readonly RegistrationHold: "registration.hold";
    readonly RegistrationNSMismatch: "registration.nameserver-mismatch";
    readonly DNSDelegationMismatch: "dns.delegation-mismatch";
    readonly DNSNSNotAuthoritative: "dns.nameserver-not-authoritative";
    readonly DNSSOAMismatch: "dns.soa-mismatch";
    readonly DNSNSRedundancy: "dns.nameserver-redundancy";
    readonly DNSOpenRecursion: "dns.open-recursion";
    readonly DNSOpenAXFR: "dns.open-axfr";
    readonly DNSDanglingCNAME: "dns.dangling-cname";
    readonly DNSCAAIssuerMismatch: "dns.caa-issuer-mismatch";
    readonly DNSDNSSECDSMismatch: "dns.dnssec-ds-mismatch";
    readonly DNSDNSSECSigExpiring: "dns.dnssec-signature-expiring";
    readonly DNSDNSSECWeakAlgorithm: "dns.dnssec-weak-algorithm";
    readonly HeaderHSTSMissing: "header.hsts-missing";
    readonly HeaderCSPMissing: "header.csp-missing";
    readonly HeaderContentTypeOptions: "header.x-content-type-options-missing";
    readonly HeaderFramingMissing: "header.framing-protection-missing";
    readonly HeaderReferrerPolicy: "header.referrer-policy-missing";
    readonly HeaderPermissionsPolicy: "header.permissions-policy-missing";
    readonly HeaderCookieInsecure: "header.cookie-insecure";
    readonly HeaderServerVersionExposed: "header.server-version-exposed";
    readonly CORSWildcardCredentials: "cors.wildcard-with-credentials";
    readonly CORSOriginReflected: "cors.origin-reflected";
    readonly CORSPreflightFailed: "cors.preflight-failed";
};
export type SiteRuleId = (typeof SiteRule)[keyof typeof SiteRule];
/** Per-call options. `companySlug` names the tenant when a system administrator acts for one. */
export type SiteDomainRequestOptions = RequestOptions & {
    companySlug?: string;
};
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
export type SiteProbeSpec = {
    kind: "ping";
} | {
    kind: "tcp";
    port: number;
} | {
    kind: "http-delivery";
    protocol?: "http1.1" | "http2";
};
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
export type SiteProbeList = {
    probes: SiteProbe[];
};
export type SiteDNSCheckState = "queued" | "running" | "completed" | "failed";
export type SiteDNSPurpose = "delegation" | "website" | "mail" | "spf" | "dmarc" | "dkim" | "safety";
export type SiteDNSRecordType = "A" | "AAAA" | "CNAME" | "MX" | "NS" | "SOA" | "TXT" | "CAA" | "DS" | "DNSKEY" | "RRSIG";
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
export type SiteDNSExpectationsRequest = {
    expectations: readonly DNSExpectation[];
};
export type SiteDNSExpectationList = {
    expectations: SiteDNSExpectation[];
};
/** SPF and DMARC are their TXT policies, followed apart from a name's other TXT records. */
export type SiteDNSRecordKind = "A" | "AAAA" | "CNAME" | "MX" | "NS" | "TXT" | "SPF" | "DMARC" | "CAA" | "DS" | "DNSKEY";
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
export type SiteDNSHistory = {
    periods: SiteDNSPeriod[];
};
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
export type SiteRegistrationHistory = {
    periods: SiteRegistrationPeriod[];
};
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
export type SiteDomainMoveList = {
    moves: SiteDomainMove[];
};
export type StartSiteDomainMoveRequest = {
    direction: SiteDomainMoveDirection;
    expectedRecords: readonly DNSExpectation[];
    durationHours?: number;
    requiredMatches?: number;
};
export type ExtendSiteDomainMoveRequest = {
    addHours: number;
};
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
    json?: {
        field: string;
        value: string;
    };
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
export declare const SITE_FINDING_DISMISSAL_SCOPES: {
    readonly rule: "rule";
    readonly url: "url";
};
/** Whether a dismissal hides the finding's rule everywhere or only at the finding's URL. */
export type SiteFindingDismissalScope = (typeof SITE_FINDING_DISMISSAL_SCOPES)[keyof typeof SITE_FINDING_DISMISSAL_SCOPES];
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
export declare const SITE_BROWSER_COLLECTOR_MODES: {
    readonly enabled: "enabled";
    readonly disabled: "disabled";
};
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
export type SiteAlertDestinationList = {
    destinations: SiteAlertDestination[];
};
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
export declare class SiteDomainAdminClient {
    private readonly request;
    constructor(request: NonAdminRequester);
    /** Reads the domain's network checks and their latest results. */
    listProbes(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteProbeList>;
    /** Replaces the domain's network checks. Pass an empty array to disable them. */
    setProbes(domainUuid: string, probes: readonly SiteProbeSpec[], options?: SiteDomainRequestOptions): Promise<SiteProbeList>;
    /** Reads the domain's DNS check state and its last completed reading. */
    getDNSCheck(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDNSCheck>;
    /** Queues a DNS check (202); read the result with getDNSCheck. */
    requestDNSCheck(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDNSCheck>;
    /** Reads the records the domain should publish and whether each does. */
    listDNSExpectations(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDNSExpectationList>;
    /** Replaces the records the domain should publish. An empty list removes them all. */
    setDNSExpectations(domainUuid: string, body: SiteDNSExpectationsRequest, options?: SiteDomainRequestOptions): Promise<SiteDNSExpectationList>;
    /** Reads how the domain's records have changed, newest first. */
    listDNSHistory(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDNSHistory>;
    /** Reads change-only RDAP registration readings for a domain, newest first. */
    getRegistrationHistory(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteRegistrationHistory>;
    /** Lists a domain's move workflows, newest first. */
    listDomainMoves(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDomainMoveList>;
    /** Starts tracking a move-in, move-out, or nameserver change. */
    startDomainMove(domainUuid: string, body: StartSiteDomainMoveRequest, options?: SiteDomainRequestOptions): Promise<SiteDomainMove>;
    /** Reads one move workflow by UUID. */
    getDomainMove(domainUuid: string, moveUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDomainMove>;
    /** Extends an active move's expiry window. */
    extendDomainMove(domainUuid: string, moveUuid: string, body: ExtendSiteDomainMoveRequest, options?: SiteDomainRequestOptions): Promise<SiteDomainMove>;
    /** Cancels an active move workflow. */
    cancelDomainMove(domainUuid: string, moveUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDomainMove>;
    /** Reads what receivers reported about mail sent as the domain. */
    getDMARCReports(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDMARCReports>;
    /** Keeps one report. The same one again changes nothing; a different one under its key is refused (409). */
    addDMARCReport(domainUuid: string, body: SiteDMARCReportRequest, options?: SiteDomainRequestOptions): Promise<SiteDMARCReports>;
    /** Reads mail complaint summaries kept for a domain over the last 90 days. */
    getMailComplaints(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteMailComplaints>;
    /** Keeps one mail complaint summary report; sending it again changes nothing. A conflict under the same key is refused (409). */
    addMailComplaint(domainUuid: string, body: SiteMailComplaintRequest, options?: SiteDomainRequestOptions): Promise<SiteMailComplaints>;
    /** Reads Google Postmaster Tools spam-rate summary and freshness for a domain. */
    getMailPostmaster(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SitePostmasterSummary>;
    /** Records one daily Google Postmaster Tools spam-rate reading for a domain. */
    addMailPostmasterReading(domainUuid: string, body: SitePostmasterReadingRequest, options?: SiteDomainRequestOptions): Promise<SitePostmasterSummary>;
    /** Reads the domain's sending addresses and the latest check of them and its mail servers. */
    getMailCheck(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteMailCheck>;
    /** Queues a mail check (202); read the result with getMailCheck. No mail is sent. */
    requestMailCheck(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteMailCheck>;
    /** Replaces the addresses the domain sends mail from and queues a check. An empty list removes them all. */
    setMailSenders(domainUuid: string, body: SiteMailSendersRequest, options?: SiteDomainRequestOptions): Promise<SiteMailCheck>;
    /** Claims a host for a Site and returns the verification instructions. */
    create(body: SiteDomainCreateRequest, options?: SiteDomainRequestOptions): Promise<SiteDomain>;
    /**
     * Lists one Site's domains, or without siteUuid every Site's in one request; each domain names its
     * siteUuid. A site-bound credential always gets only its own Site's.
     */
    list(siteUuid?: string, options?: SiteDomainRequestOptions): Promise<SiteDomainList>;
    get(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDomain>;
    /**
     * Checks the DNS record or well-known file now. An unproven domain comes back
     * with ownership.verified false and the reason in ownership.lastCheckFailure.
     */
    verify(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDomain>;
    /**
     * Attests that this credential has proven the tenant controls the domain,
     * which verifies it (verifiedBy "attested") and its subdomains. Only a
     * site-bound credential holding site_domains.attest may attest its own Site's domains.
     */
    attest(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDomain>;
    /** Withdraws this credential's attestation; the domain stays verified only by its own proof or a verified parent. */
    unattest(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDomain>;
    /** Queues an audit for the scheduler's next tick. An unverified domain is refused with SITE_DOMAIN_NOT_VERIFIED_CODE. */
    requestAudit(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDomain>;
    /** Lists a domain's findings, most severe first. An omitted state lets the server default to open. */
    listFindings(domainUuid: string, state?: SiteFindingState, options?: SiteDomainRequestOptions): Promise<SiteFindingList>;
    /** Replaces the active external findings reported for a domain by one reporter. */
    syncExternalFindings(domainUuid: string, body: SiteExternalFindingsSyncRequest, options?: SiteDomainRequestOptions): Promise<SiteExternalFindingsSyncResponse>;
    /** Removes a domain and its findings. */
    delete(domainUuid: string, options?: SiteDomainRequestOptions): Promise<void>;
    /** Updates how Custd watches this domain and whether it is canonical or temporary. */
    updateSettings(domainUuid: string, body: SiteDomainSettingsRequest, options?: SiteDomainRequestOptions): Promise<SiteDomain>;
    /**
     * Chooses how a domain is checked. It works before verification, so a domain can be paused before
     * its first check. Omitted expectations keep the saved ones; an empty object clears them.
     */
    setCheckMode(domainUuid: string, mode: SiteCheckMode, options?: SiteDomainRequestOptions, httpExpectations?: SiteHTTPExpectations): Promise<SiteDomain>;
    /** Lists a domain's recent outages, newest first (at most twenty). */
    listIncidents(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteIncidentList>;
    /** Reads a Site's alert recipients. A site-bound credential may omit siteUuid. */
    getAlertDestination(siteUuid?: string, options?: SiteDomainRequestOptions): Promise<SiteAlertDestination>;
    /** Lists every Site's alert recipients and who its error alerts reach. */
    listAlertDestinations(options?: SiteDomainRequestOptions): Promise<SiteAlertDestinationList>;
    /** Emails a Site's alerts to the named members, or back to the tenant's destinations when the list is empty. */
    setAlertDestination(body: SiteAlertDestinationRequest, options?: SiteDomainRequestOptions): Promise<SiteAlertDestination>;
    /** Reads which search providers this Custd deployment can import from. */
    getSearchAccount(options?: SiteDomainRequestOptions): Promise<SiteSearchAccount>;
    /** Reads the tenant's AI policy and current provider terms version. */
    getAISettings(options?: SiteDomainRequestOptions): Promise<SiteAISettings>;
    /** Replaces the tenant's AI mode, provider and cap. */
    setAISettings(body: SiteAISettingsRequest, options?: SiteDomainRequestOptions): Promise<SiteAISettings>;
    /** Adds one own provider key. The key is write-only; Custd checks it with one small call before use. */
    addAIKey(body: SiteAIKeyRequest, options?: SiteDomainRequestOptions): Promise<SiteAISettings>;
    /** Deletes one own provider key. */
    removeAIKey(keyUuid: string, options?: SiteDomainRequestOptions): Promise<SiteAISettings>;
    /** Asks Custd to check an unchecked or refused key again. */
    checkAIKey(keyUuid: string, options?: SiteDomainRequestOptions): Promise<SiteAISettings>;
    /** Records explicit acceptance of the supplied terms version or revokes consent. */
    setAIConsent(body: SiteAIConsentRequest, options?: SiteDomainRequestOptions): Promise<SiteAISettings>;
    /** Creates a one-time code the tenant owner redeems by form POST to manage AI settings. */
    createAIOwnerHandoff(body: SiteAIOwnerHandoffRequest, options?: RequestOptions): Promise<SiteAIOwnerHandoff>;
    /** Reads the tenant's current UTC month's AI usage. */
    getAIUsage(options?: SiteDomainRequestOptions): Promise<SiteAITenantUsage>;
    /** Reads whether the tenant takes part in the shared search pool, and the pool's rules. */
    getSearchPool(options?: SiteDomainRequestOptions): Promise<SearchPoolSetting>;
    /** Joins (true) or leaves (false) the shared search pool for the whole tenant. */
    /**
     * Joins (with the terms version the caller accepted) or leaves the shared search pool.
     * Joining without a termsVersion is refused before any request; leaving sends only joined.
     */
    setSearchPool(joined: boolean, termsVersion?: string, options?: SiteDomainRequestOptions): Promise<SearchPoolSetting>;
    /**
     * Reads pooled queries matching `search` (at most 100 characters), `limit` 1..200; omitted, 50.
     * Before joining it is refused with SITE_SEARCH_POOL_NOT_JOINED_CODE.
     */
    listSearchPoolQueries(search?: string, limit?: number, options?: SiteDomainRequestOptions): Promise<SearchPoolQueryPage>;
    /** Reads a domain's search numbers over the last `days` days (1..90); omitted, the server uses 28. */
    getSearchPerformance(domainUuid: string, days?: number, options?: SiteSearchPerformanceOptions): Promise<SiteSearchPerformance>;
    /** Connects a domain to a provider, or replaces its property or key. Refused with SITE_SEARCH_NOT_CONFIGURED_CODE when the deployment lacks the provider. */
    connectSearch(domainUuid: string, provider: SiteSearchProvider, body: SiteSearchConnectionRequest, options?: SiteDomainRequestOptions): Promise<SiteSearchConnection>;
    /** Removes a provider connection and the numbers imported through it. */
    disconnectSearch(domainUuid: string, provider: SiteSearchProvider, options?: SiteDomainRequestOptions): Promise<void>;
    /** Reads what the latest audit or recheck read from one page of the domain. */
    /** Retries a failing search import now; anything else is refused with SITE_SEARCH_RETRY_NOT_FAILING_CODE. */
    retrySearchImport(domainUuid: string, provider: SiteSearchProvider, options?: SiteDomainRequestOptions): Promise<SiteSearchConnection>;
    /** Reads the searches one page shows for, with title options and pages that could link to it. */
    getPageSearchQueries(domainUuid: string, url: string, options?: SiteDomainRequestOptions): Promise<SitePageSearchQueries>;
    /** Reads the domain's GA4 landing pages, key events and channels; empty until connected and imported. */
    getAnalytics(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteAnalyticsReport>;
    /** Connects the domain to a GA4 property; a bad ID is refused with SITE_ANALYTICS_PROPERTY_INVALID_CODE. */
    connectAnalytics(domainUuid: string, body: SiteAnalyticsConnectionRequest, options?: SiteDomainRequestOptions): Promise<SiteAnalyticsConnection>;
    /** Disconnects GA4; an unconnected domain is refused with SITE_ANALYTICS_CONNECTION_NOT_FOUND_CODE. */
    disconnectAnalytics(domainUuid: string, options?: SiteDomainRequestOptions): Promise<void>;
    /** Exports everything Site Insights holds for the domain and its Site, except the daily search metrics. */
    getExport(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteInsightsExport>;
    /** Pages through the domain's daily search metrics; the export's search.metricRows is the total. */
    listExportSearchMetrics(domainUuid: string, query?: SiteSearchMetricsQuery, options?: SiteDomainRequestOptions): Promise<SiteSearchMetricPage>;
    /** Reads what the last audit or recheck saw on a page; an unread page is refused with SITE_PAGE_NOT_READ_CODE. */
    getPageFacts(domainUuid: string, url: string, options?: SiteDomainRequestOptions): Promise<SitePageFacts>;
    /**
     * Queues one page of a verified domain for recheck (202). A page already queued comes back as it is;
     * past the hourly allowance the server refuses with SITE_PAGE_RECHECK_LIMIT_CODE, and a page of
     * another host with SITE_PAGE_NOT_ON_DOMAIN_CODE.
     */
    requestPageRecheck(domainUuid: string, url: string, options?: SiteDomainRequestOptions): Promise<SitePageRecheck>;
    getPageRecheck(domainUuid: string, recheckUuid: string, options?: SiteDomainRequestOptions): Promise<SitePageRecheck>;
    /** Reads up to SITE_PAGE_RECHECK_READ_LIMIT of the domain's rechecks at once; unknown ids are left out. */
    listPageRechecks(domainUuid: string, recheckUuids: readonly string[], options?: SiteDomainRequestOptions): Promise<SitePageRecheckList>;
    /** Runs the one-page checks on draft HTML, and the draft tools it asks for; nothing is fetched or stored. */
    checkPage(domainUuid: string, body: SitePageCheckRequest, options?: SiteDomainRequestOptions): Promise<SitePageCheckResponse>;
    /** Measures how much wording two drafts share, as the near-duplicate rule does; nothing is stored. */
    compareWording(domainUuid: string, body: SiteWordingCompareRequest, options?: SiteDomainRequestOptions): Promise<SiteWordingCompare>;
    /** Compares two stored page observations on a verified domain without fetching either URL. */
    comparePageWording(domainUuid: string, { firstUrl, secondUrl }: SitePageWordingQuery, options?: SiteDomainRequestOptions): Promise<SiteObservedWording>;
    /** Tests a URL against a pasted robots.txt, or the domain's live file when robotsTxt is omitted. */
    testRobots(domainUuid: string, body: SiteRobotsTestRequest, options?: SiteDomainRequestOptions): Promise<SiteRobotsTestResponse>;
    /** Pages through one dimension of the domain's imported search rows; `unavailable` names providers without it. */
    listSearchRows(domainUuid: string, query?: SiteSearchRowsQuery, options?: SiteDomainRequestOptions): Promise<SiteSearchRowPage>;
    /** Lists the domain's latest URL inspections and the tenant's daily use. */
    listSearchInspections(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteSearchInspectionList>;
    /**
     * Queues a Search Console URL Inspection (202). Refusals carry SITE_SEARCH_INSPECTION_URL_INVALID_CODE,
     * SITE_SEARCH_INSPECTION_NOT_CONNECTED_CODE or SITE_SEARCH_INSPECTION_LIMIT_CODE.
     */
    requestSearchInspection(domainUuid: string, url: string, options?: SiteDomainRequestOptions): Promise<SiteSearchInspection>;
    /** Queues inspections of the domain's known sitemap URLs (202), up to the tenant's remaining daily allowance. */
    requestSearchSitemapInspections(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteSearchSitemapInspections>;
    /** Reads a Site's brands, competitors and markets. A site-bound credential may omit siteUuid. */
    getProjectContext(siteUuid?: string, options?: SiteDomainRequestOptions): Promise<SiteProjectContext>;
    /** Replaces a Site's project context; an omitted list is sent empty and clears it. */
    setProjectContext(body: SiteProjectContextRequest, options?: SiteDomainRequestOptions): Promise<SiteProjectContext>;
    /** Reads public trends matching a Site's audience and saved terms. A site token may omit siteUuid. */
    getRegionalTrends(siteUuid?: string, options?: SiteDomainRequestOptions): Promise<SiteRegionalTrends>;
    /** Reads the domain's status and its most important next actions, most important first. */
    getNextActions(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteNextActions>;
    /** Reads every domain's status, open findings and first action, worst first (only its own Site's for a site-bound credential). */
    getPortfolioSummary(options?: SiteDomainRequestOptions): Promise<SitePortfolioSummary>;
    /** Reads the client report without private verification or connection details, in options.template over options.days. */
    getReport(domainUuid: string, options?: SiteReportRequestOptions): Promise<SiteReport>;
    /** Reads uptime windows, ninety daily bars and hourly response times over `responseDays` (1..90). */
    getUptimeHistory(domainUuid: string, responseDays?: number, options?: SiteDomainRequestOptions): Promise<SiteUptimeHistory>;
    /**
     * Reads scheduled desktop and mobile lab runs over `days` (1..30); omitted, the server uses seven.
     * options.url reads one extra page's runs instead of the home page's.
     */
    getLighthouseHistory(domainUuid: string, days?: number, options?: SiteLighthouseRequestOptions): Promise<SiteLighthouseHistory>;
    /** Reads the extra pages Lighthouse measures beside the home page. */
    getLighthousePages(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteLighthousePages>;
    /** Replaces the extra pages (at most five); an empty list clears them. Refused with SITE_LIGHTHOUSE_PAGE_NOT_EXTRA_CODE. */
    setLighthousePages(domainUuid: string, urls: string[], options?: SiteDomainRequestOptions): Promise<SiteLighthousePages>;
    /** Pages through the URLs the latest audit crawled; the server defaults limit to 50 (at most 200). */
    listAuditPages(domainUuid: string, offset?: number, limit?: number, options?: SiteDomainRequestOptions): Promise<SiteAuditPageList>;
    /** Reads the findings the latest audit opened, reopened and fixed. */
    getAuditDelta(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteAuditDelta>;
    /** Lists the domain's saved reports, newest content first. */
    listSavedReports(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SavedSiteReportList>;
    /** Generates and saves a report. Refused with SAVED_SITE_REPORT_NAME_TAKEN_CODE or SAVED_SITE_REPORT_LIMIT_CODE. */
    saveReport(domainUuid: string, body: SavedSiteReportRequest, options?: SiteDomainRequestOptions): Promise<SavedSiteReport>;
    getSavedReport(domainUuid: string, reportUuid: string, options?: SiteDomainRequestOptions): Promise<SavedSiteReport>;
    /** Renames or regenerates a saved report; its shares open the new content. */
    replaceSavedReport(domainUuid: string, reportUuid: string, body: SavedSiteReportRequest, options?: SiteDomainRequestOptions): Promise<SavedSiteReport>;
    /** Deletes a saved report. */
    deleteSavedReport(domainUuid: string, reportUuid: string, options?: SiteDomainRequestOptions): Promise<void>;
    /** Lists the domain's active campaign links, newest first, and archived ones too with includeArchived. */
    listCampaignLinks(domainUuid: string, includeArchived?: boolean, options?: SiteDomainRequestOptions): Promise<SiteCampaignLinkList>;
    /**
     * Saves a tagged page link (201). Refused with SITE_CAMPAIGN_LINK_TAKEN_CODE or
     * SITE_CAMPAIGN_LINK_LIMIT_CODE, and a page of another host with SITE_PAGE_NOT_ON_DOMAIN_CODE.
     */
    createCampaignLink(domainUuid: string, body: SiteCampaignLinkRequest, options?: SiteDomainRequestOptions): Promise<SiteCampaignLink>;
    /** Archives a link: it stays listed with archived links and its tagged URL is free again. */
    archiveCampaignLink(domainUuid: string, linkUuid: string, options?: SiteDomainRequestOptions): Promise<SiteCampaignLink>;
    /** Reads the Site's saved status-page draft and current publication, if any. */
    getStatusPageSettings(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteStatusPageSettings>;
    /** Shows the selected components as customers would see them, without publishing. */
    previewStatusPage(domainUuid: string, draft: SiteStatusPageDraft, options?: SiteDomainRequestOptions): Promise<SiteStatusPage>;
    /** Publishes the selected components; build the customer link with siteStatusPagePublicUrl. */
    publishStatusPage(domainUuid: string, draft: SiteStatusPageDraft, options?: SiteDomainRequestOptions): Promise<SiteStatusPagePublication>;
    /** Removes public access and keeps the draft. */
    unpublishStatusPage(domainUuid: string, options?: SiteDomainRequestOptions): Promise<void>;
    /** Publishes a reviewed message and notifies confirmed subscribers; requestUuid makes a retry safe. */
    postStatusPageUpdate(domainUuid: string, request: SiteStatusUpdateRequest, options?: SiteDomainRequestOptions): Promise<SiteStatusUpdateHistory>;
    /** Lists live report shares. Tokens are returned only on creation. */
    listReportShares(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteReportShareList>;
    /** Creates a public report share. Copy the token once; creation is never retried automatically. */
    createReportShare(domainUuid: string, body?: SiteReportShareRequest, options?: SiteDomainRequestOptions): Promise<SiteReportShareCreated>;
    /** Revokes a share; later public reads fail. */
    revokeReportShare(domainUuid: string, shareUuid: string, options?: SiteDomainRequestOptions): Promise<void>;
    /** Reads the domain's IndexNow setup, today's use and its recent submissions. */
    getIndexNow(domainUuid: string, options?: SiteDomainRequestOptions): Promise<IndexNowState>;
    /** Enables IndexNow and returns the key to host at keyLocation. An unverified domain is refused with SITE_INDEXNOW_DOMAIN_UNVERIFIED_CODE. */
    enableIndexNow(domainUuid: string, options?: SiteDomainRequestOptions): Promise<IndexNowState>;
    /** Disables IndexNow for the domain. */
    disableIndexNow(domainUuid: string, options?: SiteDomainRequestOptions): Promise<void>;
    /** Checks the hosted key file now. A failed check is not an error: it comes back in lastCheckFailure. */
    verifyIndexNowKey(domainUuid: string, options?: SiteDomainRequestOptions): Promise<IndexNowState>;
    /**
     * Queues URLs for IndexNow (202). Refusals carry SITE_INDEXNOW_NOT_ENABLED_CODE,
     * SITE_INDEXNOW_KEY_UNVERIFIED_CODE, SITE_INDEXNOW_URLS_INVALID_CODE or SITE_INDEXNOW_LIMIT_CODE.
     */
    submitIndexNow(domainUuid: string, body: IndexNowSubmissionRequest, options?: SiteDomainRequestOptions): Promise<IndexNowSubmission>;
    /** Reads the Site's own and competitor domains and their inventory state. */
    getWebDomains(siteUuid?: string, options?: SiteDomainRequestOptions): Promise<SiteWebDomains>;
    /** Pages through one inventoried domain's URLs; pass the previous page's `next` as `after`. */
    listWebPages(domain: string, query?: SiteWebPagesQuery, options?: SiteDomainRequestOptions): Promise<SiteWebPages>;
    /** Reads the domains linking to one of the Site's web domains, per source, with its authority and lost links. */
    getReferringDomains(domain: string, siteUuid?: string, options?: SiteDomainRequestOptions): Promise<SiteReferringDomains>;
    /** Reads monthly Wikipedia interest in the Site's brands and seed term. */
    getTopicTrends(siteUuid?: string, options?: SiteDomainRequestOptions): Promise<SiteTopicTrends>;
    /** Reads the topics competitors cover and the Site does not, optionally around a seed term. */
    getContentGap(siteUuid?: string, seed?: string, options?: SiteDomainRequestOptions): Promise<SiteContentGap>;
    listKeywordLists(siteUuid?: string, options?: SiteDomainRequestOptions): Promise<SiteKeywordLists>;
    /** Creates or replaces the named list. A new list past the limit is refused with SITE_KEYWORD_LIST_LIMIT_CODE. */
    saveKeywordList(body: SiteKeywordListRequest, siteUuid?: string, options?: SiteDomainRequestOptions): Promise<SiteKeywordList>;
    /** Deletes the named list. An unknown name is refused with SITE_KEYWORD_LIST_NOT_FOUND_CODE. */
    deleteKeywordList(name: string, siteUuid?: string, options?: SiteDomainRequestOptions): Promise<void>;
    /** Groups the named list's keywords by shared stem with the Site's own search numbers. */
    getKeywordClusters(name: string, siteUuid?: string, options?: SiteDomainRequestOptions): Promise<SiteKeywordClusters>;
    /** Compares search for a finding's page over `days` (7..90) before and after it was fixed; omitted, 28. */
    getFindingSearchImpact(domainUuid: string, findingUuid: string, days?: number, options?: SiteDomainRequestOptions): Promise<SiteFindingImpact>;
    /** Reads search landing pages with the goal events (1..5 event types) credited to them over `days` (1..90). */
    getSearchValue(domainUuid: string, goals: string[], days?: number, options?: SiteDomainRequestOptions): Promise<SiteSearchValue>;
    /** Reads the domain's access-log traffic over UTC days `from`..`to` (YYYY-MM-DD); omitted, the server picks them. */
    getTraffic(domainUuid: string, from?: string, to?: string, options?: SiteDomainRequestOptions): Promise<SiteTraffic>;
    /** Reads AI crawler requests and AI-assistant referrals over UTC days `from`..`to`. */
    getAIVisibility(domainUuid: string, from?: string, to?: string, options?: SiteDomainRequestOptions): Promise<SiteAIVisibility>;
    /**
     * Has the access-log task read one UTC hour again (202). System administrators only; the route is
     * platform-wide. A bad hour is refused with ACCESS_LOG_HOUR_INVALID_CODE.
     */
    replayAccessLogHour(hourStart: Date | string, options?: RequestOptions): Promise<AccessLogHourReplay>;
    /** Reads tracked keywords and each day's rank over `days` (1..90); omitted, the server uses 28. */
    getRankings(domainUuid: string, days?: number, options?: SiteDomainRequestOptions): Promise<SiteRankings>;
    /**
     * Starts tracking a keyword (201). Refusals carry SITE_TRACKED_KEYWORD_INVALID_CODE,
     * SITE_TRACKED_KEYWORD_LIMIT_CODE or SITE_TRACKED_KEYWORD_DUPLICATE_CODE.
     */
    trackKeyword(domainUuid: string, body: SiteTrackKeywordRequest, options?: SiteDomainRequestOptions): Promise<SiteTrackedKeyword>;
    /** Pauses or resumes a keyword and, when notifyPosition is set, changes its alert position. */
    updateTrackedKeyword(domainUuid: string, keywordUuid: string, body: SiteTrackedKeywordUpdate, options?: SiteDomainRequestOptions): Promise<SiteTrackedKeyword>;
    /** Stops tracking a keyword and removes its observations. */
    untrackKeyword(domainUuid: string, keywordUuid: string, options?: SiteDomainRequestOptions): Promise<void>;
    /** Queues a public uptime check for a verified domain with active checks and returns the domain. */
    requestUptimeCheck(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteDomain>;
    /** Records that a person has seen the open incident without resolving it. */
    acknowledgeIncident(domainUuid: string, incidentUuid: string, options?: SiteDomainRequestOptions): Promise<SiteIncident>;
    /** Lists the domain's current rule- and URL-scoped finding dismissals. */
    listFindingDismissals(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteFindingDismissals>;
    /** Hides a currently observed finding at the requested scope. */
    dismissFinding(domainUuid: string, body: SiteFindingDismissalRequest, options?: SiteDomainRequestOptions): Promise<SiteFindingDismissal>;
    /** Removes a dismissal so a still-observed finding returns to active reporting. */
    restoreFinding(domainUuid: string, dismissalUuid: string, options?: SiteDomainRequestOptions): Promise<void>;
    /** Lists the domain's scheduled-job heartbeat monitors, without their tokens. */
    listHeartbeats(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteHeartbeatList>;
    /** Creates a heartbeat monitor and returns its one-time write credential. */
    createHeartbeat(domainUuid: string, body: SiteHeartbeatCreateRequest, options?: SiteDomainRequestOptions): Promise<SiteHeartbeatCredential>;
    /** Revokes the heartbeat's write token and returns its replacement. */
    rotateHeartbeat(domainUuid: string, monitorUuid: string, options?: SiteDomainRequestOptions): Promise<SiteHeartbeatCredential>;
    /** Removes the heartbeat monitor and revokes its write token. */
    deleteHeartbeat(domainUuid: string, monitorUuid: string, options?: SiteDomainRequestOptions): Promise<void>;
    /** Lists the domain's current and historical maintenance windows. */
    listMaintenance(domainUuid: string, options?: SiteDomainRequestOptions): Promise<SiteMaintenanceWindows>;
    /** Schedules a one-off maintenance window on a verified domain. */
    scheduleMaintenance(domainUuid: string, body: SiteMaintenanceWindowRequest, options?: SiteDomainRequestOptions): Promise<SiteMaintenanceWindow>;
    /** Cancels a scheduled or active window and returns its historical record. */
    cancelMaintenance(domainUuid: string, windowUuid: string, options?: SiteDomainRequestOptions): Promise<SiteMaintenanceWindow>;
    /** Reads the domain's private uptime monitor and its latest result. */
    getPrivateUptime(domainUuid: string, options?: SiteDomainRequestOptions): Promise<PrivateUptimeMonitor>;
    /** Creates a private uptime monitor and returns its one-time write credential. */
    createPrivateUptime(domainUuid: string, networkLabel: string, options?: SiteDomainRequestOptions): Promise<PrivateUptimeCredential>;
    /** Queues a check for the private probe. */
    requestPrivateUptime(domainUuid: string, options?: SiteDomainRequestOptions): Promise<PrivateUptimeWork>;
    /** Revokes the private probe's write token and returns its replacement. */
    rotatePrivateUptime(domainUuid: string, monitorUuid: string, options?: SiteDomainRequestOptions): Promise<PrivateUptimeCredential>;
    /** Removes the private uptime monitor and revokes its write token. */
    deletePrivateUptime(domainUuid: string, monitorUuid: string, options?: SiteDomainRequestOptions): Promise<void>;
    /** Enables or disables the browser collector of a domain the Site credential owns. Repeating an enable returns the same key. */
    setBrowserCollector(domainUuid: string, body: SiteBrowserCollectorRequest, options?: SiteDomainRequestOptions): Promise<SiteBrowserCollector>;
    private send;
}
export {};
