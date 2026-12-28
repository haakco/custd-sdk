import { type ApiRequester, type CompanyRequestOptions, type RequestOptions } from "./request.js";
import type { AlertMember, PrivateUptimeReport, PrivateUptimeWork, SiteAIConsentRequest, SiteAIKeyRequest, SiteAIMode, SiteAISettings, SiteAISettingsRequest, SiteAIUsagePeriod, SiteAIUsageRow, SiteAlertDestinationRequest, SiteAuditSummary, SiteFindingSeverity, SiteHeartbeatReceipt, SiteLighthouseMetrics, SiteLighthouseProfile, SiteLighthouseScores, SiteNextAction, SiteReport, SiteReportTemplate, SiteSearchProvider, SiteSearchRow, SiteSearchSource, SiteSearchTotals, SiteStatusPage, SiteStatusUpdate, SiteUptimeDay, SiteUptimeStatus, SiteUptimeWindows } from "./shared-types.js";
/** Access log hour replay. */
export type AccessLogHourReplay = {
    hourStart: string;
    /** How the hour stood; missing when unrecorded. */
    previousStatus: AccessLogHourStatus;
    requestedAt: string;
};
/** How the hour stood; missing when unrecorded. */
export declare const AccessLogHourStatus: {
    readonly Done: "done";
    readonly Partial: "partial";
    readonly Failed: "failed";
    readonly Missing: "missing";
};
/** How the hour stood; missing when unrecorded. */
export type AccessLogHourStatus = (typeof AccessLogHourStatus)[keyof typeof AccessLogHourStatus];
/** Browser collector. */
export type SiteBrowserCollector = {
    siteUuid: string;
    mode: SiteBrowserCollectorMode;
    allowedOrigin?: string;
    browserKey?: string;
    environment?: string;
};
/** Browser collector mode. */
export declare const SITE_BROWSER_COLLECTOR_MODES: {
    readonly enabled: "enabled";
    readonly disabled: "disabled";
};
/** Browser collector mode. */
export type SiteBrowserCollectorMode = (typeof SITE_BROWSER_COLLECTOR_MODES)[keyof typeof SITE_BROWSER_COLLECTOR_MODES];
/** Browser collector request. */
export type SiteBrowserCollectorRequest = {
    mode: SiteBrowserCollectorMode;
    environment?: string;
};
/** Certificate period. */
export type SiteCertificatePeriod = {
    validTo: string;
    fromStart: boolean;
    startedAt: string;
    confirmedAt: string;
    endedAt?: string;
    issuer?: string;
};
/** Dmarc day. */
export type DMARCDay = {
    date: string;
    reports: number;
    messages: number;
    passed: number;
    quarantined: number;
    rejected: number;
};
/** Dmarc source. */
export type DMARCSource = {
    /** The sending IP address. */
    address: string;
    /** At least 1. */
    messages: number;
    disposition: DMARCDisposition;
    /** Omitted means false. */
    dkimAligned?: boolean;
    /** Omitted means false. */
    spfAligned?: boolean;
};
/** Dmarc source disposition. */
export type DMARCDisposition = "none" | "quarantine" | "reject";
/** Dmarc source totals. */
export type DMARCSourceTotals = {
    address: string;
    messages: number;
    passed: number;
    quarantined: number;
    rejected: number;
};
/** Dns answer. */
export type SiteDNSAnswer = {
    /** The nameserver's host name, or the public resolver's name. */
    source: string;
    /** True for one of the domain's own nameservers. */
    authoritative: boolean;
    status: SiteDNSAnswerStatus;
    records: SiteDNSRecord[];
};
/** Dns answer status. */
export type SiteDNSAnswerStatus = "answer" | "no_such_name" | "no_records" | "server_failure" | "timeout";
/** Dns expectation. */
export type DNSExpectation = {
    /** The domain itself, or a name beneath it. */
    host: string;
    recordType: SiteDNSExpectationRecordType;
    match: SiteDNSMatch;
    /** exact: contents. spf: senders, as include:x. dmarc: tags, as rua=mailto:x. */
    values?: string[];
};
/** Dns expectation match. */
export type SiteDNSMatch = "exact" | "spf" | "dmarc";
/** Dns expectation record type. */
export type SiteDNSExpectationRecordType = "A" | "AAAA" | "CNAME" | "MX" | "NS" | "TXT";
/** Dns health. */
export type SiteDNSHealth = {
    authoritativeAll?: boolean;
    caaIssuers?: string[];
    danglingCnames?: string[];
    distinctNetworks?: number;
    /** DNSSEC algorithm numbers, a byte each, base64. */
    dnssecAlgorithms?: string;
    dnssecSigned?: boolean;
    dsMatchesDnskey?: boolean;
    glueMatched?: boolean;
    openAxfr?: string[];
    openRecursion?: string[];
    parentNameservers?: string[];
    rrsigEarliestExpiry?: string;
    soaAgreed?: boolean;
    zoneNameservers?: string[];
};
/** Dns lookup. */
export type SiteDNSLookup = {
    purpose: SiteDNSPurpose;
    host: string;
    recordType: SiteDNSLookupRecordType;
    /** Unknown when no server gave a definite answer. */
    outcome: SiteDNSOutcome;
    records: SiteDNSRecord[];
    /** False when servers that answered returned different records. */
    agreed: boolean;
    answers: SiteDNSAnswer[];
};
/** Unknown when no server gave a definite answer. */
export type SiteDNSOutcome = "found" | "missing" | "unknown";
/** Dns lookup purpose. */
export type SiteDNSPurpose = "delegation" | "website" | "mail" | "spf" | "dmarc" | "dkim" | "safety";
/** Dns lookup record type. */
export type SiteDNSLookupRecordType = "A" | "AAAA" | "MX" | "NS" | "SOA" | "TXT" | "CAA" | "DS" | "DNSKEY" | "RRSIG";
/** Dns operator. */
export type SiteDNSOperator = {
    role: SiteDNSOperatorRole;
    name: string;
    /** The nameserver, alias, address or mail server that names it. */
    evidence: string;
};
/** Dns operator role. */
export type SiteDNSOperatorRole = "dns" | "edge" | "host" | "mail";
/** Dns period. */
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
/** Dns period record kind. */
export type SiteDNSRecordKind = "A" | "AAAA" | "CNAME" | "MX" | "NS" | "TXT" | "SPF" | "DMARC" | "CAA" | "DS" | "DNSKEY";
/** Dns period state. */
export type SiteDNSAnswerState = "steady" | "mixed" | "rotating";
/** Dns record. */
export type SiteDNSRecord = {
    recordType: SiteDNSRecordType;
    content: string;
    /** At least 0. */
    ttlSeconds: number;
};
/** Dns record record type. */
export type SiteDNSRecordType = "A" | "AAAA" | "CNAME" | "MX" | "NS" | "SOA" | "TXT" | "CAA" | "DS" | "DNSKEY" | "RRSIG";
/** Dns snapshot. */
export type SiteDNSSnapshot = {
    checkedAt: string;
    lookups: SiteDNSLookup[];
    health?: SiteDNSHealth;
    /** Who runs the DNS, website edge or host, and mail, where a record shows it. */
    operators?: SiteDNSOperator[];
    /** Hidden when an edge answers for the website. */
    origin?: SiteDNSSnapshotOrigin;
};
/** Hidden when an edge answers for the website. */
export type SiteDNSSnapshotOrigin = "shown" | "hidden" | "unknown";
/** Delivery cache. */
export type SiteDeliveryCache = {
    age?: string;
    cacheControl?: string;
    /** Cache-Status, X-Cache or CF-Cache-Status, the first present. */
    cacheStatus?: string;
    server?: string;
    via?: string;
};
/** Delivery timings. */
export type SiteDeliveryTimings = {
    totalMs: number;
    connectMs?: number;
    dnsMs?: number;
    firstByteMs?: number;
    tlsMs?: number;
};
/** Domain move. */
export type SiteDomainMove = {
    uuid: string;
    domainUuid: string;
    direction: SiteDomainMoveDirection;
    state: SiteDomainMoveState;
    expectedRecords: DNSExpectation[];
    steps: SiteDomainMoveStep[];
    warnings: SiteDomainMoveWarning[];
    consecutiveMatches: number;
    requiredMatches: number;
    startedAt: string;
    expiresAt: string;
    afterSnapshot?: SiteDNSSnapshot;
    beforeSnapshot?: SiteDNSSnapshot;
    completedAt?: string;
    diff?: SiteDomainMoveDiffRecord[];
    lastCheckedAt?: string;
};
/** Domain move diff record. */
export type SiteDomainMoveDiffRecord = {
    host: string;
    recordType: SiteDomainMoveDiffRecordType;
    before: string[];
    after: string[];
};
/** Domain move diff record record type. */
export type SiteDomainMoveDiffRecordType = "A" | "AAAA" | "MX" | "NS" | "SOA" | "TXT" | "CAA" | "DS" | "DNSKEY" | "RRSIG";
/** Domain move direction. */
export type SiteDomainMoveDirection = "move_in" | "move_out" | "nameserver_change";
/** Domain move list. */
export type SiteDomainMoveList = {
    moves: SiteDomainMove[];
};
/** Domain move state. */
export type SiteDomainMoveState = "active" | "completed" | "expired" | "cancelled";
/** Domain move step. */
export type SiteDomainMoveStep = {
    key: string;
    label: string;
    done: boolean;
    completedAt?: string;
    detail?: string;
    /** At least 0. */
    ttlRemainingSeconds?: number;
};
/** Domain move warning. */
export type SiteDomainMoveWarning = {
    code: SiteDomainMoveWarningCode;
    message: string;
    detectedAt: string;
};
/** Domain move warning code. */
export type SiteDomainMoveWarningCode = "high_ttl" | "dropped_record" | "mail_dropped" | "stale_ds" | "regressed";
/** Encryption advisory endpoint. */
export type EncryptionAdvisoryEndpoint = {
    domainUuid: string;
    domain: string;
    verdict: EncryptionAdvisoryEndpointVerdict;
    checkedAt: string;
    service: EncryptionService;
    host: string;
    port: number;
};
/** Encryption advisory endpoint service. */
export type EncryptionService = "https" | "smtp" | "mail";
/** Encryption advisory endpoint verdict. */
export type EncryptionAdvisoryEndpointVerdict = "affected" | "unknown";
/** Encryption advisory report. */
export type EncryptionAdvisoryReport = {
    /** Endpoints the advisory applies to. */
    affected: number;
    /** Endpoints whose evidence is missing; check them again. */
    undecided: number;
    /** Domains whose encryption was not checked yet. */
    uncheckedDomains: number;
    /** The affected and undecided endpoints. */
    endpoints: EncryptionAdvisoryEndpoint[];
    id: EncryptionAdvisoryID;
    /** Grows when the question changes. */
    version: number;
    title: string;
    source: string;
};
/** Encryption advisory report id. */
export type EncryptionAdvisoryID = "quantum-key-exchange" | "quantum-authentication" | "legacy-tls";
/** Encryption advisory report list. */
export type EncryptionAdvisoryReportList = {
    advisories: EncryptionAdvisoryReport[];
};
/** Encryption advisory result. */
export type EncryptionAdvisoryResult = {
    advisoryId: EncryptionAdvisoryID;
    version: number;
    verdict: EncryptionVerdict;
};
/** Encryption advisory result verdict. */
export type EncryptionVerdict = "affected" | "not-affected" | "unknown";
/** Encryption certificate. */
export type EncryptionCertificate = {
    authentication: EncryptionCertificateAuthentication;
    keyType: string;
    /** How each certificate in the chain is signed, the endpoint's own first. */
    signatures: string[];
    issuer: string;
    expiresAt: string;
    keyBits?: number;
    /** Why the certificate is not trusted; absent when it is. */
    problem?: string;
};
/** Encryption certificate authentication. */
export type EncryptionCertificateAuthentication = "classical" | "post-quantum" | "unknown";
/** Encryption offer. */
export type EncryptionOffer = {
    /** A TLS version, an HTTP version or a key exchange group. */
    name: string;
    answer: EncryptionAnswer;
    evidence?: string;
};
/** Encryption offer answer. */
export type EncryptionAnswer = "accepted" | "refused" | "unknown";
/** Encryption recheck. */
export type EncryptionRecheck = {
    advisoryId: EncryptionAdvisoryID;
    /** Domains queued; one that is paused or not verified is left out. */
    domainUuids: string[];
};
/** Encryption recheck request. */
export type EncryptionRecheckRequest = {
    advisoryId: EncryptionAdvisoryID;
};
/** Encryption session. */
export type EncryptionSession = {
    tlsVersion: string;
    cipherSuite: string;
    /** Absent when the handshake ended before one was agreed. */
    keyExchange?: string;
};
/** Encryption weakness. */
export type EncryptionWeakness = {
    /** accepted when any weak choice was. */
    answer: EncryptionAnswer;
    /** Suites with a broken cipher. */
    cipherSuites: string[];
    /** Suites whose recorded traffic a leaked key would open. */
    keyExchanges: string[];
};
/** Error alert route. */
export type SiteErrorAlertRoute = {
    source: SiteErrorAlertRouteSource;
    recipientCount: number;
    channel?: string;
};
/** Error alert route source. */
export type SiteErrorAlertRouteSource = "site" | "tenant" | "administrators" | "off" | "nobody";
/** Extend domain move request. */
export type ExtendSiteDomainMoveRequest = {
    /** 1 to 168. */
    addHours: number;
};
/** Finding. */
export type SitePageFinding = {
    rule: SiteRule;
    severity: SiteFindingSeverity;
    title: string;
    url: string;
    evidence: string;
    fix: string;
    source: string;
    remedy: SiteRemedy;
    /** What an operational problem does to search. */
    searchEffect?: string;
};
/** Finding rule. */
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
    readonly SitemapBlockedURL: "sitemap.blocked-url";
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
    readonly ImageAltMissing: "image.alt-missing";
    readonly ImageTooLarge: "image.too-large";
    readonly ImageLegacyFormat: "image.legacy-format";
    readonly ImageDimensions: "image.missing-dimensions";
    readonly ImageNotLazy: "image.not-lazy";
    readonly NoCompression: "http.no-compression";
    readonly StaticCache: "cache.static-assets";
    readonly CachePageRefused: "cache.page-refused";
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
    readonly BrokenFragment: "crawl.broken-fragment";
    readonly DeepPage: "crawl.deep-page";
    readonly NoInternalLinks: "crawl.no-internal-links";
    readonly NoindexPage: "crawl.noindex-page";
    readonly HomeNoindex: "crawl.home-noindex";
    readonly CanonicalElsewhere: "canonical.points-elsewhere";
    readonly CanonicalConflict: "canonical.conflict";
    readonly HeadingSkip: "heading.order-skip";
    readonly ThinContent: "content.thin";
    readonly DuplicateContent: "content.duplicate";
    readonly NearDuplicate: "content.near-duplicate";
    readonly SlowResponse: "http.slow-response";
    readonly NofollowPage: "robots.nofollow";
    readonly OpenGraphImageMissing: "og.image-missing";
    readonly OpenGraphImageUnreachable: "og.image-unreachable";
    readonly TwitterCardMissing: "twitter.card-missing";
    readonly HreflangInvalidCode: "hreflang.invalid-code";
    readonly HreflangMissingSelf: "hreflang.missing-self-reference";
    readonly HreflangMissingReturn: "hreflang.missing-return-link";
    readonly HreflangMissingXDefault: "hreflang.missing-x-default";
    readonly HreflangTargetNotIndexable: "hreflang.target-not-indexable";
    readonly UptimeDown: "uptime.down";
    readonly UptimeSlow: "uptime.slow";
    readonly TLSInvalid: "tls.invalid";
    readonly TLSExpiring: "tls.expiring";
    readonly TLSExpiringSoon: "tls.expiring-soon";
    readonly RegistrationExpiring: "registration.expiring";
    readonly RegistrationHold: "registration.hold";
    readonly RegistrationNSMismatch: "registration.nameserver-mismatch";
    readonly DNSUnexpected: "dns.unexpected-record";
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
    readonly MailAddress: "mail.address";
    readonly MailEncryption: "mail.encryption";
    readonly MailReverseDNS: "mail.reverse-dns";
    readonly MailForwardDNS: "mail.forward-dns";
    readonly MailBlocklistNordSpam: "mail.blocklist-nordspam";
    readonly MailBlocklistPSBL: "mail.blocklist-psbl";
    readonly MailSpfRecord: "mail.spf-record";
    readonly MailSpfLookups: "mail.spf-lookups";
    readonly MailSpfSyntax: "mail.spf-syntax";
    readonly MailDmarcPolicy: "mail.dmarc-policy";
    readonly MailDmarcReports: "mail.dmarc-reports";
    readonly MailDkimKey: "mail.dkim-key";
    readonly MailDkimKeyLength: "mail.dkim-key-length";
    readonly MailDkimKeyRevoked: "mail.dkim-key-revoked";
    readonly MailMtaSts: "mail.mta-sts";
    readonly MailMtaStsPolicy: "mail.mta-sts-policy";
    readonly MailTlsRpt: "mail.tls-rpt";
    readonly MailDane: "mail.dane";
    readonly MailClientEncryption: "mail.client-encryption";
    readonly MailClientCleartext: "mail.client-cleartext";
    readonly TlsWeakVersion: "tls.weak-version";
    readonly TlsWeakCipher: "tls.weak-cipher";
    readonly TlsWeakKeyExchange: "tls.weak-key-exchange";
    readonly TlsVersionMissing: "tls.version-missing";
    readonly HttpVersionMissing: "http.version-missing";
    readonly LogsCrawlerNotFound: "logs.crawler-not-found";
    readonly LogsSlowEndpoints: "logs.slow-endpoints";
    readonly LogsSlowDelivery: "logs.slow-delivery";
    readonly MoveHomeRedirectsAway: "move.home-redirects-away";
    readonly MoveSitemapOtherHost: "move.sitemap-other-host";
    readonly MoveOldAddress: "move.old-address";
    readonly LighthouseDesktopDrop: "lighthouse.desktop-score-drop";
    readonly LighthouseMobileDrop: "lighthouse.mobile-score-drop";
    readonly SearchLowCTR: "search.low-ctr";
    readonly SearchPositionDrop: "search.position-drop";
};
/** Finding rule. */
export type SiteRule = (typeof SiteRule)[keyof typeof SiteRule];
/** Index now state. */
export type IndexNowState = {
    enabled: boolean;
    verified: boolean;
    dailyUrlLimit: number;
    /** URLs the tenant submitted in the last 24 hours. */
    urlsToday: number;
    submissions: IndexNowSubmission[];
    key?: string;
    /** Serve a text file here that holds only the key. */
    keyLocation?: string;
    lastCheckFailure?: string;
    verifiedAt?: string;
};
/** Index now submission. */
export type IndexNowSubmission = {
    submissionUuid: string;
    status: IndexNowSubmissionStatus;
    urls: string[];
    requestedAt: string;
    failure?: string;
    /** IndexNow's HTTP status; 202 means received while the key is validated. */
    providerStatus?: number;
    submittedAt?: string;
};
/** Index now submission request. */
export type IndexNowSubmissionRequest = {
    /** 1 to 100 URLs on the domain's own host. */
    urls: string[];
};
/** Index now submission status. */
export declare const IndexNowSubmissionStatus: {
    readonly Queued: "queued";
    readonly Accepted: "accepted";
    readonly Rejected: "rejected";
    readonly Failed: "failed";
};
/** Index now submission status. */
export type IndexNowSubmissionStatus = (typeof IndexNowSubmissionStatus)[keyof typeof IndexNowSubmissionStatus];
/** Lighthouse diagnostics. */
export type SiteLighthouseDiagnostics = {
    /** Largest contentful paint element, when reported. */
    lcpElement?: SiteLighthouseLCPElement;
    /** Top speed opportunities, largest savings first. At most 5 items. */
    opportunities?: SiteLighthouseOpportunity[];
};
/** Lighthouse history. */
export type SiteLighthouseHistory = {
    domainUuid: string;
    days: number;
    /** The page the runs measured: the home page unless ?url= names an extra page. */
    url: string;
    runs: SiteLighthouseRun[];
    pages: SiteLighthousePageComparison[];
};
/** Lighthouse lcp element. */
export type SiteLighthouseLCPElement = {
    /** Human-readable node label reported by Lighthouse. */
    label?: string;
    /** CSS selector of the LCP element. */
    selector?: string;
    /** Bounded HTML snippet of the LCP element. */
    snippet?: string;
    /** Largest contentful paint timing in milliseconds. At least 0. */
    timingMs?: number;
};
/** Lighthouse opportunity. */
export type SiteLighthouseOpportunity = {
    /** Lighthouse audit identifier, such as render-blocking-insight. */
    id: string;
    /** Human-readable opportunity title. */
    title: string;
    /** Lighthouse summary text, such as estimated savings. */
    displayValue?: string;
    /** Total offending items reported before truncation. At least 0. */
    itemCount?: number;
    /** Top offending resources, largest waste first. At most 5 items. */
    items?: SiteLighthouseOpportunityItem[];
    /** Estimated transfer saving in bytes. At least 0. */
    savingsBytes?: number;
    /** Estimated time saving in milliseconds. At least 0. */
    savingsMs?: number;
};
/** Lighthouse opportunity item. */
export type SiteLighthouseOpportunityItem = {
    /** Resource URL or label reported by Lighthouse. */
    url: string;
    /** Total transfer bytes for this resource. At least 0. */
    totalBytes?: number;
    /** Estimated wasted transfer bytes for this resource. At least 0. */
    wastedBytes?: number;
    /** Estimated wasted time in milliseconds for this resource. At least 0. */
    wastedMs?: number;
};
/** Lighthouse page comparison. */
export type SiteLighthousePageComparison = {
    url: string;
    profile: SiteLighthouseProfile;
    latestAt: string;
    /** 0 to 100. */
    latestScore: number;
    /** A lighthouse.* regression finding is open on this page and profile. */
    regressionOpen: boolean;
    previousAt?: string;
    /** 0 to 100. */
    previousScore?: number;
};
/** Lighthouse pages. */
export type SiteLighthousePages = {
    domainUuid: string;
    homePage: string;
    /** The extra pages, in the order they were set. */
    urls: string[];
    /** How many extra pages a domain may set. */
    maxPages: number;
};
/** Lighthouse run. */
export type SiteLighthouseRun = {
    profile: SiteLighthouseProfile;
    observedAt: string;
    outcome: SiteLighthouseRunOutcome;
    url: string;
    durationMs: number;
    scores: SiteLighthouseScores;
    metrics: SiteLighthouseMetrics;
    /** Top opportunities and LCP element for the latest successful run. */
    diagnostics?: SiteLighthouseDiagnostics;
    failure?: string;
    toolVersion?: string;
};
/** Lighthouse run outcome. */
export type SiteLighthouseRunOutcome = "success" | "failed";
/** Finding state filter; default open. */
export type SiteFindingState = "open" | "fixed" | "all";
/** Rows to page through; default query. */
export type SiteSearchRowsDimension = "page" | "query" | "country" | "device";
/** Mail check. */
export type MailCheck = {
    kind: SiteMailCheckKind;
    result: SiteMailCheckResult;
    /** What was found, for a person to read. */
    detail: string;
    lastResult?: SiteMailCheckLastResult;
    since?: string;
};
/** Mail check kind. */
export type SiteMailCheckKind = "address" | "encryption" | "reverse-dns" | "forward-dns" | "blocklist-nordspam" | "blocklist-psbl" | "spf-record" | "spf-lookups" | "spf-syntax" | "dmarc-policy" | "dmarc-reports" | "dkim-key" | "dkim-key-length" | "dkim-key-revoked" | "mta-sts" | "mta-sts-policy" | "tls-rpt" | "dane" | "client-encryption" | "client-cleartext";
/** Mail check last result. */
export type SiteMailCheckLastResult = "passed" | "failed";
/** Mail check result. */
export type SiteMailCheckResult = "passed" | "failed" | "unknown";
/** Mail dkim key. */
export type SiteMailDKIMKey = {
    selector: string;
    keyType: string;
    /** True when the record is there but its key was withdrawn. */
    revoked: boolean;
    /** Absent for a withdrawn key or one that cannot be read. */
    bits?: number;
};
/** Mail records. */
export type SiteMailRecords = {
    routing: SiteMailRouting;
    /** The brand logo record, for information. */
    bimi?: string;
    /** Keys at common selectors and those declared as expected records. */
    dkim?: SiteMailDKIMKey[];
    dmarc?: string;
    /** The domain whose DMARC policy applies: this one, or one above it. */
    dmarcHost?: string;
    mtaStsMode?: SiteMailMTASTSMode;
    spf?: string[];
    /** DNS lookups a receiver makes to read the SPF record; ten are allowed. */
    spfLookups?: number;
    tlsReports?: string;
};
/** Mail records mta sts mode. */
export type SiteMailMTASTSMode = "enforce" | "testing" | "none";
/** Mail records routing. */
export type SiteMailRouting = "servers" | "no-mail" | "address" | "nowhere" | "unknown";
/** Mail sender. */
export type SiteMailSender = {
    /** A public IPv4 or IPv6 address. */
    address: string;
    /** The host name its reverse DNS should give, such as mail1.example.com. */
    name: string;
};
/** Mail snapshot. */
export type SiteMailSnapshot = {
    checkedAt: string;
    subjects: SiteMailSubject[];
    /** What the domain publishes about its mail. */
    records?: SiteMailRecords;
};
/** Mail subject. */
export type SiteMailSubject = {
    host: string;
    checks: MailCheck[];
    /** Set for a sending address; absent for anything else. */
    address?: string;
    /** Set for a port mail apps use. */
    port?: number;
    /** Absent for a mail server or a sending address. */
    role?: SiteMailSubjectRole;
};
/** Absent for a mail server or a sending address. */
export type SiteMailSubjectRole = "domain" | "client";
/** Page file. */
export type SitePageFile = {
    /** The address without its query, which can carry sign-in tokens. */
    url: string;
    outcome: SitePageFileOutcome;
    bytes: number;
    totalMs: number;
    longestGapMs: number;
};
/** Page file outcome. */
export type SitePageFileOutcome = "complete" | "capped" | "stalled" | "cut-off";
/** Private uptime credential. */
export type PrivateUptimeCredential = {
    monitor: PrivateUptimeMonitor;
    reportPath: string;
    /** Secret: never log it. */
    token: string;
};
/** Private uptime monitor. */
export type PrivateUptimeMonitor = {
    monitorUuid: string;
    networkLabel: string;
    status: PrivateUptimeStatus;
    latest?: PrivateUptimeReport;
    requestedAt?: string;
};
/** Private uptime monitor status. */
export declare const PRIVATE_UPTIME_STATUSES: {
    readonly unknown: "unknown";
    readonly up: "up";
    readonly down: "down";
};
/** Private uptime monitor status. */
export type PrivateUptimeStatus = (typeof PRIVATE_UPTIME_STATUSES)[keyof typeof PRIVATE_UPTIME_STATUSES];
/** Probe detail. */
export type SiteProbeDetail = {
    bytesRead?: number;
    cache?: SiteDeliveryCache;
    /** What a page probe read in full, the home page first. */
    files?: SitePageFile[];
    /** http/1.1 or h2; a page probe's requested protocol. */
    negotiatedProtocol?: string;
    /** The home page's Alt-Svc header offers HTTP/3; page probes only. */
    offersHttp3?: boolean;
    /** The address connected to. */
    resolvedIp?: string;
    statusCode?: number;
    timings?: SiteDeliveryTimings;
    tlsVersion?: string;
};
/** Rank observation. */
export type SiteRankObservation = {
    /** The day, YYYY-MM-DD. */
    day: string;
    state: SiteRankState;
    clicks: number;
    impressions: number;
    position?: number;
    rankingUrl?: string;
};
/** Rank observation state. */
export declare const SiteRankState: {
    readonly Ranking: "ranking";
    readonly NotRanking: "not_ranking";
    readonly NoData: "no_data";
};
/** Rank observation state. */
export type SiteRankState = (typeof SiteRankState)[keyof typeof SiteRankState];
/** Registration expiry. */
export type SiteRegistration = {
    domain: string;
    readAt: string;
    createdAt?: string;
    expiresAt?: string;
    nameservers?: string[];
    registrar?: string;
    source?: string;
    statuses?: string[];
};
/** Registration period. */
export type SiteRegistrationPeriod = {
    domain: string;
    statuses: string[];
    nameservers: string[];
    fromStart: boolean;
    startedAt: string;
    confirmedAt: string;
    createdAt?: string;
    endedAt?: string;
    expiresAt?: string;
    registrar?: string;
    source?: string;
};
/** Remote reply. */
export type SiteRemoteReply = {
    status: string;
    records: SiteDNSRecord[];
};
/** Remote tls. */
export type SiteRemoteTLS = {
    issuer?: string;
    problem?: string;
    validTo?: string;
};
/** Saved site report. */
export type SavedSiteReport = {
    report: SiteReport;
    reportUuid: string;
    name: string;
    template: SiteReportTemplate;
    days: number;
    /** When the stored content was built; a replace builds it again. */
    generatedAt: string;
    createdAt: string;
    /** Share links that open this report and have not expired. */
    liveShares: number;
};
/** Saved site report list response. */
export type SavedSiteReportList = {
    reports: SavedSiteReportSummary[];
    /** How many saved reports a domain keeps. */
    maxReports: number;
};
/** Saved site report request. */
export type SavedSiteReportRequest = {
    /** Unique among the domain's saved reports. 1 to 80 characters. */
    name: string;
    /** Days of search numbers; default 28. 1 to 90. */
    days?: number;
    /** Default full. */
    template?: SiteReportTemplate;
};
/** Saved site report summary. */
export type SavedSiteReportSummary = {
    reportUuid: string;
    name: string;
    template: SiteReportTemplate;
    days: number;
    /** When the stored content was built; a replace builds it again. */
    generatedAt: string;
    createdAt: string;
    /** Share links that open this report and have not expired. */
    liveShares: number;
};
/** Search account. */
export type SiteSearchAccount = {
    googleConfigured: boolean;
    bingConfigured: boolean;
    googleServiceAccountEmail?: string;
};
/** Search connection. */
export type SiteSearchConnection = {
    provider: SiteSearchProvider;
    property: string;
    status: SiteSearchConnectionStatus;
    /** The last day imported, YYYY-MM-DD. */
    importedThrough?: string;
    lastFailure?: string;
    lastImportedAt?: string;
    /** Advisory note about the connected property, such as connecting a subdomain to a parent domain property. */
    warning?: string;
};
/** Search connection request. */
export type SiteSearchConnectionRequest = {
    property: string;
    /** Secret: never log it. */
    apiKey?: string;
};
/** Search connection status. */
export type SiteSearchConnectionStatus = "pending" | "active" | "failing" | "revoked";
/** Search impact period. */
export type SiteFindingImpactPeriod = {
    status: SiteFindingImpactPeriodStatus;
    coveredDays: number;
    expectedDays: number;
    clicks?: number;
    ctr?: number;
    impressions?: number;
    reason?: string;
};
/** Search impact period status. */
export type SiteFindingImpactPeriodStatus = "measured" | "insufficient";
/** Search impact window. */
export type SiteFindingImpactWindow = {
    from: string;
    to: string;
};
/** Search inspection. */
export type SiteSearchInspection = {
    inspectionUuid: string;
    url: string;
    status: SiteSearchInspectionStatus;
    requestedAt: string;
    /** Google's coverage text, such as Submitted and indexed. */
    coverageState?: string;
    /** DESKTOP or MOBILE. */
    crawledAs?: string;
    failure?: string;
    googleCanonical?: string;
    /** Whether a noindex rule blocks indexing. */
    indexingState?: string;
    inspectedAt?: string;
    /** Absent when Google never crawled the URL. */
    lastCrawlAt?: string;
    /** Absent when Google no longer reports mobile usability. */
    mobileUsabilityVerdict?: string;
    /** When the scheduler is next due to ask Google for a queued inspection. */
    nextRunAt?: string;
    pageFetchState?: string;
    /** The inspection in the Search Console UI. */
    resultLink?: string;
    robotsTxtState?: string;
    userCanonical?: string;
    /** Whether the URL is indexed: PASS, PARTIAL, FAIL or NEUTRAL. */
    verdict?: string;
};
/** Search inspection list. */
export type SiteSearchInspectionList = {
    inspections: SiteSearchInspection[];
    dailyLimit: number;
    /** Inspections the tenant requested in the last 24 hours. */
    usedToday: number;
    /** Per-domain summary of stored URL inspections by index status. */
    summary?: SiteSearchInspectionSummary;
};
/** Search inspection status. */
export type SiteSearchInspectionStatus = "queued" | "done" | "failed";
/** Search inspection summary. */
export type SiteSearchInspectionSummary = {
    /** Distinct URLs whose latest completed inspection is indexed by Google. */
    indexed: number;
    /** Distinct URLs Google crawled but did not index. */
    crawledNotIndexed: number;
    /** Distinct URLs Google discovered but has not crawled yet. */
    discoveredNotCrawled: number;
    /** Distinct URLs unknown to Google or without a classified verdict. */
    unknown: number;
    /** Total distinct URLs with a completed inspection (sum of the four buckets). */
    inspected: number;
    /** Distinct URLs currently queued for inspection. */
    queued: number;
    /** Distinct URLs whose latest inspection attempt failed. */
    failed: number;
    /** Known sitemap URLs stored for the domain from its public web inventory. */
    sitemapUrls: number;
    /** Most recent completed inspection timestamp for the domain. */
    lastInspectedAt?: string;
};
/** Search metric day. */
export type SiteSearchMetricDay = {
    provider: SiteSearchProvider;
    day: string;
    dimension: SiteSearchMetricDimension;
    key: string;
    clicks: number;
    impressions: number;
    avgPosition: number;
};
/** Search metric day dimension. */
export declare const SiteSearchMetricDimension: {
    readonly Total: "total";
    readonly Page: "page";
    readonly Query: "query";
    readonly Country: "country";
    readonly Device: "device";
};
/** Search metric day dimension. */
export type SiteSearchMetricDimension = (typeof SiteSearchMetricDimension)[keyof typeof SiteSearchMetricDimension];
/** Search metric export page. */
export type SiteSearchMetricPage = {
    domainUuid: string;
    offset: number;
    limit: number;
    total: number;
    rows: SiteSearchMetricDay[];
};
/** Search performance. */
export type SiteSearchPerformance = {
    domainUuid: string;
    days: number;
    connections: SiteSearchConnection[];
    sources: SiteSearchSource[];
    topPages: SiteSearchRow[];
    topQueries: SiteSearchRow[];
    strikingDistance: SiteSearchRow[];
    /** URL-shaped and brand-navigational queries left out of the default query list. */
    hiddenQueries?: number;
};
/** Search pool band. */
export type SearchPoolBand = {
    /** Pooled impressions over the window. */
    demandBand: SearchPoolDemandBand;
    positions: SearchPoolPositions;
};
/** Pooled impressions over the window. */
export declare const SearchPoolDemandBand: {
    readonly Hundreds: "100_999";
    readonly Thousands: "1k_10k";
    readonly TensOfThousands: "10k_100k";
    readonly HundredThousandPlus: "100k_plus";
};
/** Pooled impressions over the window. */
export type SearchPoolDemandBand = (typeof SearchPoolDemandBand)[keyof typeof SearchPoolDemandBand];
/** Search pool positions. */
export type SearchPoolPositions = {
    /** Positions 1 to 3. */
    top3: number;
    /** Positions 4 to 10. */
    top10: number;
    /** Positions 11 to 20. */
    top20: number;
    /** Positions after 20. */
    beyond20: number;
};
/** Search pool query. */
export type SearchPoolQuery = {
    query: string;
    /** Pooled impressions over the window. */
    demandBand: SearchPoolDemandBand;
    positions: SearchPoolPositions;
};
/** Search pool query page. */
export type SearchPoolQueryPage = {
    /** Busiest demand band first, then by query. */
    queries: SearchPoolQuery[];
    computedAt?: string;
    /** First day the pool covers, YYYY-MM-DD. */
    from?: string;
    /** Last day the pool covers, YYYY-MM-DD. */
    to?: string;
};
/** Search pool setting. */
export type SearchPoolSetting = {
    /** true while the tenant contributes to and may read the pool; false by default. */
    joined: boolean;
    /** Current pool terms version, which a join must accept. */
    termsVersion: string;
    /** Distinct tenants a query needs before it is pooled. */
    minContributors: number;
    /** Pooled impressions a query needs over the window. */
    minImpressions: number;
    windowDays: number;
    /** Pool terms version the member accepted. */
    acceptedTermsVersion?: string;
    joinedAt?: string;
};
/** Search row page. */
export type SiteSearchRowPage = {
    domainUuid: string;
    dimension: SiteSearchDimension;
    days: number;
    offset: number;
    limit: number;
    /** Rows matching the read before paging. */
    total: number;
    rows: SiteSearchRow[];
    /** Providers that cannot report this dimension, not zero traffic. */
    unavailable: SiteSearchUnavailable[];
    /** URL-shaped and brand-navigational queries left out by default. */
    hiddenQueries?: number;
    provider?: SiteSearchProvider;
};
/** Search row page dimension. */
export type SiteSearchDimension = "page" | "query" | "country" | "device";
/** Search sitemap inspection result. */
export type SiteSearchSitemapInspections = {
    /** Total known sitemap URLs stored for the domain. */
    sitemapUrlCount: number;
    /** Sitemap URLs newly queued for inspection. */
    queuedCount: number;
    /** Sitemap URLs skipped because an inspection is already queued. */
    skippedAlreadyQueuedCount: number;
    /** Sitemap URLs skipped because a completed inspection already exists within the last 24 hours. */
    skippedRecentlyDoneCount: number;
    /** Eligible sitemap URLs not queued because the tenant's daily inspection limit was reached. */
    skippedDailyLimitCount: number;
    /** Maximum URL inspections allowed per tenant in a rolling 24-hour window. */
    dailyLimit: number;
    /** Total URL inspections the tenant has requested in the last 24 hours, including this batch. */
    usedToday: number;
    /** Remaining URL inspections available in the current 24-hour window. */
    dailyRemaining: number;
    /** When the scheduler is next due to ask Google for queued inspections. */
    nextRunAt?: string;
};
/** Search unavailable. */
export type SiteSearchUnavailable = {
    provider: SiteSearchProvider;
    reason: string;
};
/** Site ai answer sample. */
export type SiteAIAnswerSample = {
    product: SiteAIAnswerSampleProduct;
    observedAt: string;
    /** AI-generated model text. An omitted answer means no answer was received. */
    answer?: string;
};
/** Site ai answer sample product. */
export type SiteAIAnswerSampleProduct = "hosting" | "custd" | "cb" | "awthy";
/** Site ai owner handoff request. */
export type SiteAIOwnerHandoffRequest = {
    /** Slug of a data space the calling broker owns. */
    tenantSlug: string;
    /** Opaque owner identifier chosen by the broker, 1-96 of A-Z, a-z, 0-9, _ or -. */
    ownerSubject: string;
};
/** Site ai owner handoff response. */
export type SiteAIOwnerHandoff = {
    /** Single-use handoff code; it expires after one minute. Secret: never log it. */
    code: string;
    /** Browser redemption endpoint for the code. */
    redeemUrl: string;
};
/** Site ai page. */
export type SiteAIPage = {
    /** (other) collects the pages beyond each day's top rows. */
    path: string;
    verifiedCrawlerHits: number;
    /** Requests from a User-Agent claiming an AI crawler that DNS did not confirm. */
    claimedCrawlerHits: number;
    /** Requests referred by an AI assistant, from the access logs. */
    referralVisits: number;
};
/** Site ai tenant usage. */
export type SiteAITenantUsage = {
    aiMode: SiteAIMode;
    monthlyCapUsdMicros: number;
    /** Usage counted toward the active monthly cap. */
    monthlyCapUsedUsdMicros: number;
    period: SiteAIUsagePeriod;
    from: string;
    until: string;
    rows: SiteAIUsageRow[];
};
/** Site ai visibility. */
export type SiteAIVisibility = {
    domainUuid: string;
    /** The Site; its browser-tracker AI referrals are read from reporting by this id. */
    siteUuid: string;
    /** First UTC day, YYYY-MM-DD. */
    from: string;
    /** Last UTC day, YYYY-MM-DD. */
    to: string;
    generatedAt: string;
    coverage: SiteTrafficCoverage;
    /** AI-crawler requests, verified apart from claims to be. */
    crawlers: SiteTrafficCrawler[];
    /** Referral visits by AI-assistant domain. */
    assistants: SiteTrafficCount[];
    /** Pages with an AI-crawler request or an AI-assistant referral, busiest first. */
    pages: SiteAIPage[];
    /** Latest provider sample, independent of the date range. */
    answerSample?: SiteAIAnswerSample;
};
/** Site alert destination. */
export type SiteAlertDestination = {
    siteUuid: string;
    recipients: AlertMember[];
    errorAlerts: SiteErrorAlertRoute;
};
/** Site alert destination list. */
export type SiteAlertDestinationList = {
    destinations: SiteAlertDestination[];
};
/** Site analytics connection. */
export type SiteAnalyticsConnection = {
    provider: SiteAnalyticsConnectionProvider;
    propertyId: string;
    status: SiteSearchConnectionStatus;
    lastFailure?: string;
    lastImportedAt?: string;
};
/** Site analytics connection provider. */
export type SiteAnalyticsConnectionProvider = "ga4";
/** Site analytics connection request. */
export type SiteAnalyticsConnectionRequest = {
    /** The GA4 property's numeric ID, as GA4's Property details show it; properties/ID is accepted. */
    propertyId: string;
};
/** Site analytics report. */
export type SiteAnalyticsReport = {
    domainUuid: string;
    /** False with no organic key event; key events are absent. */
    keyEventsRecorded: boolean;
    /** Organic Search sessions by landing page, busiest first. */
    landingPages: SiteAnalyticsRow[];
    /** Organic Search key events by event name. */
    keyEvents: SiteAnalyticsRow[];
    /** Sessions by default channel group, all traffic. */
    channels: SiteAnalyticsRow[];
    unavailable: SiteAnalyticsUnavailable[];
    connection?: SiteAnalyticsConnection;
    windowFrom?: string;
    windowTo?: string;
};
/** Site analytics row. */
export type SiteAnalyticsRow = {
    /** The landing page path, key event name or channel group. */
    key: string;
    engagedSessions?: number;
    keyEvents?: number;
    sessions?: number;
};
/** Site analytics unavailable. */
export type SiteAnalyticsUnavailable = {
    report: SiteAnalyticsUnavailableReport;
    reason: string;
};
/** Site analytics unavailable report. */
export declare const SiteAnalyticsUnavailableReport: {
    readonly Ecommerce: "ecommerce";
    readonly Audience: "audience";
};
/** Site analytics unavailable report. */
export type SiteAnalyticsUnavailableReport = (typeof SiteAnalyticsUnavailableReport)[keyof typeof SiteAnalyticsUnavailableReport];
/** Site audit delta. */
export type SiteAuditDelta = {
    domainUuid: string;
    run: SiteAuditRun;
    new: SiteFinding[];
    reopened: SiteFinding[];
    fixed: SiteFinding[];
    auditedAt?: string;
    failure?: string;
};
/** Site audit delta run. */
export declare const SiteAuditRun: {
    readonly NotAudited: "not_audited";
    readonly Failed: "failed";
    readonly Truncated: "truncated";
    readonly Complete: "complete";
};
/** Site audit delta run. */
export type SiteAuditRun = (typeof SiteAuditRun)[keyof typeof SiteAuditRun];
/** Site audit page. */
export type SiteAuditPage = {
    url: string;
    /** HTTP status of the first response; 0 when the request failed. */
    status: number;
    indexability: SiteAuditPageIndexability;
    /** Open findings on this URL; a site-wide finding counts on the page it names. */
    openFindings: number;
    /** Clicks from the home page; absent when not known. */
    depth?: number;
    /** Where the URL redirected to; empty when it did not redirect. */
    finalUrl?: string;
    /** Crawled pages that link here; absent on a truncated crawl. */
    inboundLinks?: number;
};
/** Site audit page indexability. */
export declare const SiteAuditPageIndexability: {
    readonly Indexable: "indexable";
    readonly Noindex: "noindex";
    readonly Canonicalized: "canonicalized";
    readonly Redirected: "redirected";
    readonly Error: "error";
    readonly NotHTML: "not_html";
};
/** Site audit page indexability. */
export type SiteAuditPageIndexability = (typeof SiteAuditPageIndexability)[keyof typeof SiteAuditPageIndexability];
/** Site audit page list. */
export type SiteAuditPageList = {
    domainUuid: string;
    /** The crawl stopped at its bound; depth and inbound links are left out. */
    truncated: boolean;
    offset: number;
    limit: number;
    total: number;
    pages: SiteAuditPage[];
    /** When the listed crawl ran; absent before the first audit. */
    auditedAt?: string;
};
/** Site campaign link. */
export type SiteCampaignLink = {
    linkUuid: string;
    url: string;
    source: string;
    medium: string;
    campaign: string;
    term: string;
    content: string;
    /** The link to share: url with its utm_* parameters. */
    taggedUrl: string;
    createdAt: string;
    archivedAt?: string;
};
/** Site campaign link batch item. */
export type SiteCampaignLinkBatchItem = {
    /** utm_source, such as linkedin, x or newsletter. */
    source: string;
    /** Optional utm_content override. */
    content?: string;
    /** Optional utm_medium override; defaults to batch medium or conventional medium for source. */
    medium?: string;
    /** Optional utm_term override. */
    term?: string;
};
/** Site campaign link batch request. */
export type SiteCampaignLinkBatchRequest = {
    /** The page the links open, on the domain's host. */
    url: string;
    /** utm_campaign shared by every link in the batch. */
    campaign: string;
    /** 1 to 20 sources to tag for this page and campaign. */
    sources: SiteCampaignLinkBatchItem[];
    /** Optional default utm_medium for items that omit medium. */
    medium?: string;
};
/** Site campaign link batch result. */
export type SiteCampaignLinkBatchResult = {
    url: string;
    campaign: string;
    createdCount: number;
    existingCount: number;
    links: SiteCampaignLink[];
};
/** Site campaign link list. */
export type SiteCampaignLinkList = {
    links: SiteCampaignLink[];
    /** How many active links a domain may keep. */
    maxLinks: number;
    suggestedSources: string[];
    suggestedMediums: string[];
};
/** Site campaign link request. */
export type SiteCampaignLinkRequest = {
    /** The page the link opens, on the domain's host. */
    url: string;
    /** utm_source, such as google or newsletter. */
    source: string;
    /** utm_medium, such as cpc, email or social. */
    medium: string;
    /** utm_campaign, such as spring_sale. */
    campaign: string;
    /** utm_content, which ad or link was clicked; optional. */
    content?: string;
    /** utm_term, the paid keyword; optional. */
    term?: string;
};
/** Site certificate history. */
export type SiteCertificateHistory = {
    periods: SiteCertificatePeriod[];
};
/** Site check settings request mode. */
export type SiteCheckMode = "paused" | "uptime" | "warm";
/** Site chrome ux. */
export type SiteChromeUX = {
    checkedAt: string;
    observation?: SiteChromeUXObservation;
};
/** Site chrome ux observation. */
export type SiteChromeUXObservation = {
    firstDate: string;
    lastDate: string;
    cls?: number;
    inpMs?: number;
    lcpMs?: number;
};
/** Site cluster brief. */
export type SiteClusterBrief = {
    /** Human-readable phrase shared by keywords in the cluster. */
    label?: string;
    pageTypeSource?: SiteClusterBriefPageTypeSource;
    /** Questions people ask in this cluster. */
    questions?: SiteClusterQuestion[];
    /** Page formats observed ranking for this cluster. */
    rankingPageTypes?: SiteRankingPageType[];
    /** Representative query used for market sampling. */
    sampleQuery?: string;
    /** When DeepSeek sampling last observed this cluster. */
    sampledAt?: string;
};
/** Site cluster brief page type source. */
export type SiteClusterBriefPageTypeSource = "deepseek_search" | "competitor_pages" | "unavailable";
/** Site cluster question. */
export type SiteClusterQuestion = {
    question: string;
    source: SiteClusterQuestionSource;
};
/** Site cluster question source. */
export type SiteClusterQuestionSource = "search_query" | "bing_related" | "deepseek_search";
/** Site content gap. */
export type SiteContentGap = {
    siteUuid: string;
    ownCoverage: SiteContentGapCoverage;
    ownPages: number;
    ownQueries: number;
    partial: boolean;
    competitors: SiteContentGapCompetitor[];
    topics: SiteContentGapTopic[];
    seed?: string;
};
/** Site content gap own coverage. */
export declare const SiteContentGapCoverage: {
    readonly Available: "available";
    readonly Unavailable: "unavailable";
};
/** Site content gap own coverage. */
export type SiteContentGapCoverage = (typeof SiteContentGapCoverage)[keyof typeof SiteContentGapCoverage];
/** Site dmarc report request. */
export type SiteDMARCReportRequest = {
    /** Identifies the report. Sending the same report again changes nothing. */
    reportKey: string;
    /** The domain the report is about; it must be this one. */
    policyDomain: string;
    /** The receiver's name, such as google.com. */
    reporter: string;
    periodStart: string;
    periodEnd: string;
    sources: DMARCSource[];
};
/** Site dmarc reports. */
export type SiteDMARCReports = {
    domainUuid: string;
    /** Newest first, for up to a year. */
    days: DMARCDay[];
    /** The busiest addresses of the last 90 days. */
    sources: DMARCSourceTotals[];
    /** Absent until the first report. */
    lastReceivedAt?: string;
};
/** Site dns check. */
export type SiteDNSCheck = {
    domainUuid: string;
    state: SiteDNSCheckState;
    lastFailure?: string;
    /** Absent until the first check completes. */
    snapshot?: SiteDNSSnapshot;
};
/** Site dns check state. */
export type SiteDNSCheckState = "queued" | "running" | "completed" | "failed";
/** Site dns expectation. */
export type SiteDNSExpectation = {
    result: SiteDNSExpectationResult;
    /** What was published at the last definite result. */
    observed: string[];
    /** The domain itself, or a name beneath it. */
    host: string;
    recordType: SiteDNSExpectationRecordType;
    match: SiteDNSMatch;
    checkedAt?: string;
    /** When the last definite result began. */
    since?: string;
    /** exact: contents. spf: senders, as include:x. dmarc: tags, as rua=mailto:x. */
    values?: string[];
};
/** Site dns expectation list. */
export type SiteDNSExpectationList = {
    expectations: SiteDNSExpectation[];
};
/** Site dns expectation result. */
export type SiteDNSExpectationResult = "pending" | "matched" | "different" | "missing" | "unknown";
/** Site dns expectations request. */
export type SiteDNSExpectationsRequest = {
    expectations?: DNSExpectation[];
};
/** Site dns history. */
export type SiteDNSHistory = {
    periods: SiteDNSPeriod[];
};
/** Site domain. */
export type SiteDomain = {
    domainUuid: string;
    siteUuid: string;
    host: string;
    watch: SiteDomainWatch;
    addressKind: SiteDomainAddressKind;
    /** Addresses the site had before it moved, for the audit to follow. */
    previousUrls: string[];
    ownership: SiteDomainOwnership;
    audit: SiteDomainAudit;
    checks: SiteDomainChecks;
    createdAt: string;
};
/** Site domain address kind. */
export type SiteDomainAddressKind = "canonical" | "temporary";
/** Site domain attestation. */
export type SiteDomainAttestation = {
    clientId: string;
    attestedAt: string;
};
/** Site domain audit. */
export type SiteDomainAudit = {
    lastAuditedAt?: string;
    lastFailure?: string;
    lastSummary?: SiteAuditSummary;
    requestedAt?: string;
};
/** Site domain authority. */
export type SiteDomainAuthority = {
    /** The Common Crawl web graph release, such as cc-main-2026-aug-sep-oct. */
    release: string;
    /** The registrable domain the graph ranks. */
    graphDomain: string;
    /** False when the release does not hold the domain; the ranks are then absent. */
    inGraph: boolean;
    harmonicCentrality?: number;
    /** Position by harmonic centrality, 1 is best. */
    harmonicRank?: number;
    /** Host names the graph holds under the domain. */
    hosts?: number;
    pageRank?: number;
    /** Position by PageRank, 1 is best. */
    pageRankRank?: number;
};
/** Site domain checks. */
export type SiteDomainChecks = {
    mode: SiteCheckMode;
    uptime: SiteUptime;
    tls: SiteTLS;
    warming: SiteWarming;
    chromeUx?: SiteChromeUX;
    httpExpectations?: SiteHTTPExpectations;
    openIncident?: SiteIncident;
    registration?: SiteRegistration;
};
/** Site domain create request. */
export type SiteDomainCreateRequest = {
    host: string;
    /** Host kind: canonical or temporary. */
    addressKind?: SiteDomainAddressKind;
    /** Target Site UUID; omit to have Custd place the host. */
    siteUuid?: string;
    /** Checks: website, uptime or records. */
    watch?: SiteDomainWatch;
};
/** Checks: website, uptime or records. */
export type SiteDomainWatch = "website" | "uptime" | "records";
/** Site domain list response. */
export type SiteDomainList = {
    domains: SiteDomain[];
};
/** Site domain ownership. */
export type SiteDomainOwnership = {
    verified: boolean;
    instructions: SiteDomainVerification;
    attestation?: SiteDomainAttestation;
    /** That company domain's name. */
    companyDomain?: string;
    /** The company domain whose proof verifies this domain. */
    companyDomainUuid?: string;
    lastCheckFailure?: string;
    lastCheckedAt?: string;
    verifiedAt?: string;
    verifiedBy?: SiteDomainVerifiedBy;
};
/** Site domain ownership verified by. */
export type SiteDomainVerifiedBy = "dns" | "file" | "attested" | "parent" | "operator";
/** Site domain settings request. */
export type SiteDomainSettingsRequest = {
    /** Host kind: canonical or temporary. */
    addressKind?: SiteDomainAddressKind;
    /** Full old addresses to follow; [] clears them. At most 20 items. */
    previousUrls?: string[];
    /** Checks: website, uptime or records. */
    watch?: SiteDomainWatch;
};
/** Site domain verification. */
export type SiteDomainVerification = {
    fileUrl: string;
    fileContent: string;
    /** The company domain the record proves, and every name under it. */
    dnsRecordDomain?: string;
    dnsRecordName?: string;
    dnsRecordValue?: string;
};
/** Site encryption check. */
export type SiteEncryptionCheck = {
    domainUuid: string;
    state: SiteEncryptionCheckState;
    endpoints: SiteEncryptionEndpoint[];
    /** Absent until the first check completes. */
    checkedAt?: string;
    profile?: number;
};
/** Site encryption check state. */
export type SiteEncryptionCheckState = "queued" | "running" | "completed" | "failed";
/** Site encryption endpoint. */
export type SiteEncryptionEndpoint = {
    advisories: EncryptionAdvisoryResult[];
    service: EncryptionService;
    host: string;
    port: number;
    certificate?: EncryptionCertificate;
    failure?: string;
    /** Each HTTP version; for websites only. */
    http?: EncryptionOffer[];
    /** The post-quantum hybrid key exchange, offered on its own. */
    hybrid?: EncryptionOffer;
    session?: EncryptionSession;
    /** Each TLS version, offered on its own. */
    versions?: EncryptionOffer[];
    weakness?: EncryptionWeakness;
};
/** Site external finding input. */
export type SiteExternalFindingInput = {
    /** Namespaced rule ID starting with external.<reporter>. 1 to 100 characters. */
    rule: string;
    /** Absolute http(s) URL on the domain's own host. 1 to 2048 characters. */
    url: string;
    severity: SiteFindingSeverity;
    /** 1 to 300 characters. */
    title: string;
    /** 1 to 1000 characters. */
    evidence: string;
    /** 1 to 1000 characters. */
    fix: string;
    /** HTTPS reference URL explaining why this finding matters. 1 to 500 characters. */
    source: string;
};
/** Site external findings sync request. */
export type SiteExternalFindingsSyncRequest = {
    /** Integration slug, e.g. awthy. 2 to 32 characters. */
    reporter: string;
    /** This reporter's open findings; empty clears. At most 100 items. */
    findings: SiteExternalFindingInput[];
};
/** Site external findings sync response. */
export type SiteExternalFindingsSyncResponse = {
    reporter: string;
    activeCount: number;
    openedCount: number;
    fixedCount: number;
    syncedAt: string;
};
/** Site finding. */
export type SiteFinding = {
    findingUuid: string;
    rule: SiteRule;
    severity: SiteFindingSeverity;
    title: string;
    url: string;
    evidence: string;
    fix: string;
    source: string;
    remedy: SiteRemedy;
    history: SiteFindingHistory;
    /** A one-page recheck decides this rule, so Check again can confirm the fix. */
    recheckable: boolean;
    dismissible?: boolean;
    /** What an operational problem does to search. */
    searchEffect?: string;
    /** Optional AI explanation for this active finding. */
    suggestion?: SiteFindingSuggestion;
};
/** Site finding counts. */
export type SiteFindingCounts = {
    high: number;
    medium: number;
    low: number;
    info: number;
};
/** Site finding dismissal. */
export type SiteFindingDismissal = {
    dismissalUuid: string;
    rule: string;
    title: string;
    reason: string;
    dismissedAt: string;
    url?: string;
};
/** Site finding dismissal request. */
export type SiteFindingDismissalRequest = {
    findingUuid: string;
    scope: SiteFindingDismissalScope;
    /** 1 to 500 characters. */
    reason: string;
};
/** Site finding dismissal request scope. */
export declare const SITE_FINDING_DISMISSAL_SCOPES: {
    readonly rule: "rule";
    readonly url: "url";
};
/** Site finding dismissal request scope. */
export type SiteFindingDismissalScope = (typeof SITE_FINDING_DISMISSAL_SCOPES)[keyof typeof SITE_FINDING_DISMISSAL_SCOPES];
/** Site finding dismissals. */
export type SiteFindingDismissals = {
    dismissals: SiteFindingDismissal[];
};
/** Site finding history. */
export type SiteFindingHistory = {
    firstSeenAt: string;
    lastSeenAt: string;
    fixed: boolean;
    fixedAt?: string;
};
/** Site finding impact. */
export type SiteFindingImpact = {
    findingUuid: string;
    rule: string;
    url: string;
    pageUrl: string;
    status: SiteFindingImpactStatus;
    windowDays: number;
    sources: SiteFindingImpactSource[];
    note: string;
    after?: SiteFindingImpactWindow;
    before?: SiteFindingImpactWindow;
    fixedAt?: string;
};
/** Site finding impact source. */
export type SiteFindingImpactSource = {
    provider: SiteSearchProvider;
    source: string;
    granularity: SiteFindingImpactSourceGranularity;
    status: SiteFindingImpactSourceStatus;
    before: SiteFindingImpactPeriod;
    after: SiteFindingImpactPeriod;
};
/** Site finding impact source granularity. */
export type SiteFindingImpactSourceGranularity = "daily" | "weekly";
/** Site finding impact source status. */
export type SiteFindingImpactSourceStatus = "measured" | "insufficient";
/** Site finding impact status. */
export declare const SiteFindingImpactStatus: {
    readonly Open: "open";
    readonly Measured: "measured";
    readonly Insufficient: "insufficient";
};
/** Site finding impact status. */
export type SiteFindingImpactStatus = (typeof SiteFindingImpactStatus)[keyof typeof SiteFindingImpactStatus];
/** Site finding list response. */
export type SiteFindingList = {
    findings: SiteFinding[];
};
/** Site finding suggestion. */
export type SiteFindingSuggestion = {
    explanation: string;
    nextStep: string;
};
/** Site gap competitor. */
export type SiteContentGapCompetitor = {
    domain: string;
    sitemapStatus: string;
    waybackStatus: string;
    pageCount: number;
    /** Summarised crawl state across sitemap and Wayback sources. */
    inventoryState?: SiteInventoryState;
};
/** Summarised crawl state across sitemap and Wayback sources. */
export declare const SiteInventoryState: {
    readonly NeverCrawled: "never_crawled";
    readonly Pending: "pending";
    readonly Crawled: "crawled";
    readonly Failed: "failed";
};
/** Summarised crawl state across sitemap and Wayback sources. */
export type SiteInventoryState = (typeof SiteInventoryState)[keyof typeof SiteInventoryState];
/** Site gap page. */
export type SiteContentGapPage = {
    domain: string;
    url: string;
    sources: string[];
    firstSeen: string;
    lastSeen: string;
};
/** Site gap topic. */
export type SiteContentGapTopic = {
    /** The shared word stem of the competitor pages. */
    topic: string;
    /** The most common wording of the topic in the page URLs. */
    label: string;
    competitors: string[];
    pageCount: number;
    /** Up to five of the pages, newest last-seen first. */
    pages: SiteContentGapPage[];
};
/** Site generated fix. */
export type SiteGeneratedFix = {
    format: SiteGeneratedFormat;
    code: string;
};
/** Site generated fix format. */
export declare const SiteGeneratedFormat: {
    readonly HTML: "html";
    readonly RobotsTxt: "robots.txt";
    readonly Redirect: "redirect";
};
/** Site generated fix format. */
export type SiteGeneratedFormat = (typeof SiteGeneratedFormat)[keyof typeof SiteGeneratedFormat];
/** Site http expectations. */
export type SiteHTTPExpectations = {
    bodyContains?: string;
    json?: SiteHTTPJSONExpectation;
    maxResponseMs?: number;
    /** An absolute path on the verified host. Omit to check /. At most 1024 characters. */
    path?: string;
    statusCode?: number;
};
/** Site httpjson expectation. */
export type SiteHTTPJSONExpectation = {
    field: string;
    value: string;
};
/** Site heartbeat create. */
export type SiteHeartbeatCreateRequest = {
    name: string;
    schedule: SiteHeartbeatSchedule;
};
/** Site heartbeat credential. */
export type SiteHeartbeatCredential = {
    monitor: SiteHeartbeatMonitor;
    /** Secret: never log it. */
    token: string;
    reportPath: string;
};
/** Site heartbeat list. */
export type SiteHeartbeatList = {
    monitors: SiteHeartbeatMonitor[];
};
/** Site heartbeat monitor. */
export type SiteHeartbeatMonitor = {
    monitorUuid: string;
    name: string;
    schedule: SiteHeartbeatSchedule;
    startedAt: string;
    nextExpectedAt: string;
    status: SiteHeartbeatStatus;
    latest?: SiteHeartbeatReceipt;
};
/** Site heartbeat monitor status. */
export declare const SITE_HEARTBEAT_STATUSES: {
    readonly pending: "pending";
    readonly onTime: "on-time";
    readonly late: "late";
    readonly missed: "missed";
    readonly failed: "failed";
};
/** Site heartbeat monitor status. */
export type SiteHeartbeatStatus = (typeof SITE_HEARTBEAT_STATUSES)[keyof typeof SITE_HEARTBEAT_STATUSES];
/** Site heartbeat schedule. */
export type SiteHeartbeatSchedule = {
    /** Five-field cron expression in the configured timezone. */
    cron: string;
    /** IANA timezone for the job's schedule. */
    timezone: string;
    /** 1 to 1440. */
    graceMinutes: number;
};
/** Site hreflang link. */
export type SiteHreflangLink = {
    code: string;
    href: string;
};
/** Site incident. */
export type SiteIncident = {
    incidentUuid: string;
    startedAt: string;
    openedAt: string;
    cause: string;
    failedChecks: number;
    acknowledgedAt?: string;
    /** Whether other countries could reach the site then. */
    regions?: SiteIncidentPlace[];
    resolvedAt?: string;
};
/** Site incident list response. */
export type SiteIncidentList = {
    incidents: SiteIncident[];
};
/** Site incident place. */
export type SiteIncidentPlace = {
    region: string;
    name: string;
    status: SiteIncidentPlaceStatus;
};
/** Site incident place status. */
export type SiteIncidentPlaceStatus = "up" | "down" | "unknown";
/** Site insights export. */
export type SiteInsightsExport = {
    schema: string;
    exportedAt: string;
    domain: SiteDomain;
    monitoring: SiteInsightsMonitoringExport;
    search: SiteInsightsSearchExport;
    reports: SiteInsightsReportsExport;
    site: SiteInsightsSiteExport;
};
/** Site insights monitoring export. */
export type SiteInsightsMonitoringExport = {
    findings: SiteFindingList;
    /** Every finding of the domain; more than findings holds only past 10000. */
    findingRows: number;
    incidents: SiteIncidentList;
    uptime: SiteUptimeHistory;
    /** One history per measured page, home page first. */
    lighthouse: SiteLighthouseHistory[];
};
/** Site insights reports export. */
export type SiteInsightsReportsExport = {
    savedReports: SavedSiteReport[];
    campaignLinks: SiteCampaignLinkList;
};
/** Site insights search export. */
export type SiteInsightsSearchExport = {
    rankings: SiteRankings;
    inspections: SiteSearchInspectionList;
    indexNow: IndexNowState;
    /** Daily search metric rows, read in pages at /export/search-metrics. */
    metricRows: number;
};
/** Site insights site export. */
export type SiteInsightsSiteExport = {
    projectContext: SiteProjectContext;
    keywordLists: SiteKeywordLists;
    webDomains: SiteWebDomains;
    topicTrends: SiteTopicTrends;
};
/** Site keyword cluster. */
export type SiteKeywordCluster = {
    /** The shared word stem that names the cluster. */
    cluster: string;
    keywords: string[];
    keywordCount: number;
    /** How many of the keywords have search numbers. */
    measuredKeywords: number;
    avgPosition?: number;
    /** Bing's latest weekly searches, summed. */
    bingWeeklyImpressions?: number;
    /** Article brief: phrase label, questions, and ranking formats. */
    brief?: SiteClusterBrief;
    clicks?: number;
    impressions?: number;
};
/** Site keyword clusters. */
export type SiteKeywordClusters = {
    siteUuid: string;
    name: string;
    /** Where numbers come from: site_search or publishing_domain. */
    metricsSource: string;
    metricsDays: number;
    totalKeywords: number;
    clusters: SiteKeywordCluster[];
    strikingDistance: SiteStrikingKeyword[];
    /** Bing keyword research for the list, apart from own numbers. */
    demand: SiteKeywordDemandSet;
    /** Publishing domain and tracked ranks following the list. */
    publishing?: SiteKeywordPublishing;
};
/** Site keyword demand. */
export type SiteKeywordDemand = {
    keyword: string;
    checkedAt: string;
    /** Bing searches that contain the keyword in the week. */
    broadImpressions?: number;
    /** Why the latest read failed; it is retried a day later. */
    lastFailure?: string;
    /** The week's first day, YYYY-MM-DD. */
    weekOf?: string;
    /** Bing searches for the exact keyword in the week. */
    weeklyImpressions?: number;
};
/** Site keyword demand set. */
export type SiteKeywordDemandSet = {
    state: SiteKeywordDemandState;
    /** Where the numbers come from: bing_keyword_research. */
    source: string;
    keywords: SiteKeywordDemand[];
    /** The market asked about, as a BCP 47 tag such as en-ZA. */
    market?: string;
};
/** Site keyword demand set state. */
export declare const SiteKeywordDemandState: {
    readonly Available: "available";
    readonly NoMarket: "no_market";
    readonly NoBing: "no_bing";
};
/** Site keyword demand set state. */
export type SiteKeywordDemandState = (typeof SiteKeywordDemandState)[keyof typeof SiteKeywordDemandState];
/** Site keyword list. */
export type SiteKeywordList = {
    name: string;
    keywords: string[];
    createdAt: string;
    updatedAt: string;
    marketSampleEnabled: boolean;
    marketSample?: SiteMarketSample;
    publishingDomain?: string;
    publishingDomainUuid?: string;
    related?: SiteRelatedKeywords;
    seedTerm?: string;
};
/** Site keyword list request. */
export type SiteKeywordListRequest = {
    /** The list's name, unique within the Site. */
    name: string;
    /** 1 to 500 keywords; repeats ignoring case and spacing are dropped. */
    keywords: string[];
    /** Allow DeepSeek sampling of the public seed and top clusters. */
    marketSampleEnabled?: boolean;
    /** Optional host where list articles publish. */
    publishingDomain?: string;
    /** An optional topic the list is about; its Wikipedia trend is read. */
    seedTerm?: string;
};
/** Site keyword lists. */
export type SiteKeywordLists = {
    siteUuid: string;
    lists: SiteKeywordList[];
};
/** Site keyword publishing. */
export type SiteKeywordPublishing = {
    domain?: string;
    domainUuid?: string;
    trackedRanks?: SiteKeywordTrackedRank[];
};
/** Site keyword striking. */
export type SiteStrikingKeyword = {
    keyword: string;
    clicks: number;
    impressions: number;
    position: number;
};
/** Site keyword tracked rank. */
export type SiteKeywordTrackedRank = {
    keyword: string;
    domain: string;
    domainUuid: string;
    clicks?: number;
    impressions?: number;
    observedDay?: string;
    paused?: boolean;
    position?: number;
    rankingUrl?: string;
};
/** Site link source. */
export type SitePageLinkSource = {
    url: string;
    title: string;
    /** The ranking query the linking page mentions; a natural link text. */
    query: string;
    where: SitePageLinkSourceWhere;
};
/** Site link source total. */
export type SiteLinkSourceTotal = {
    source: SiteLinkSource;
    status: SiteLinkSourceStatus;
    /** What the totals cover, in words. */
    scope: string;
    /** How many of the referring domains are listed below. */
    listed: number;
    /** Every referring domain the source knows in scope is listed. */
    complete: boolean;
    /** The day the source was read (YYYY-MM-DD), or the Common Crawl release. */
    asOf?: string;
    lastFailure?: string;
    /** Links in scope; absent when the source does not count links. */
    links?: number;
    /** Linking registrable domains in scope. */
    referringDomains?: number;
};
/** Site link source total source. */
export declare const SiteLinkSource: {
    readonly Bing: "bing";
    readonly CommonCrawl: "commoncrawl";
    readonly Crawl: "crawl";
};
/** Site link source total source. */
export type SiteLinkSource = (typeof SiteLinkSource)[keyof typeof SiteLinkSource];
/** Site link source total status. */
export declare const SiteLinkSourceStatus: {
    readonly Available: "available";
    readonly Pending: "pending";
    readonly Failed: "failed";
    readonly Unavailable: "unavailable";
};
/** Site link source total status. */
export type SiteLinkSourceStatus = (typeof SiteLinkSourceStatus)[keyof typeof SiteLinkSourceStatus];
/** Site link source where. */
export declare const SitePageLinkSourceWhere: {
    readonly Title: "title";
    readonly Heading: "heading";
};
/** Site link source where. */
export type SitePageLinkSourceWhere = (typeof SitePageLinkSourceWhere)[keyof typeof SitePageLinkSourceWhere];
/** Site lost links. */
export type SiteLostLinks = {
    status: SiteLostLinksStatus;
    scope: string;
    domains: SiteLostReferringDomain[];
    previousRelease?: string;
    release?: string;
};
/** Site lost links status. */
export type SiteLostLinksStatus = "available" | "pending" | "unavailable";
/** Site lost referring domain. */
export type SiteLostReferringDomain = {
    domain: string;
    /** Its position in the previous release. */
    harmonicRank?: number;
};
/** Site mail check. */
export type SiteMailCheck = {
    domainUuid: string;
    state: SiteDNSCheckState;
    senders: SiteMailSender[];
    /** Absent until the first check completes. */
    snapshot?: SiteMailSnapshot;
};
/** Site mail complaint day. */
export type SiteMailComplaintDay = {
    date: string;
    reports: number;
    incidents: number;
};
/** Site mail complaint record. */
export type SiteMailComplaintRecord = {
    reportKey: string;
    provider: MailComplaintProvider;
    incidents: number;
    reportedDomains: string[];
    receivedAt: string;
    reportedAt?: string;
};
/** Site mail complaint record provider. */
export type MailComplaintProvider = "yahoo" | "microsoft_jmrp" | "other";
/** Site mail complaint request. */
export type SiteMailComplaintRequest = {
    /** Identifies the complaint report. Resending it changes nothing. */
    reportKey: string;
    /** Mailbox provider or feedback loop. */
    provider: MailComplaintProvider;
    /** Complaint incidents in this report. 1 to 1000000. */
    incidents: number;
    /** Optional timestamp reported by the provider. */
    reportedAt?: string;
    /** Optional up to 20 normalized sending domains. */
    reportedDomains?: string[];
};
/** Site mail complaints. */
export type SiteMailComplaints = {
    domainUuid: string;
    /** Total incidents kept within the 90-day window. */
    totalIncidents: number;
    /** Newest first, for up to 90 days. */
    days: SiteMailComplaintDay[];
    /** Most recent complaint reports within the 90-day window. */
    recent: SiteMailComplaintRecord[];
    /** Absent until the first complaint report. */
    lastReceivedAt?: string;
};
/** Site mail senders request. */
export type SiteMailSendersRequest = {
    senders?: SiteMailSender[];
};
/** Site maintenance window. */
export type SiteMaintenanceWindow = {
    windowUuid: string;
    startsAt: string;
    endsAt: string;
    cancelledAt?: string;
};
/** Site maintenance window request. */
export type SiteMaintenanceWindowRequest = {
    /** A new UUID that you make for this window. A repeat is safe. */
    windowUuid: string;
    startsAt: string;
    endsAt: string;
};
/** Site maintenance windows. */
export type SiteMaintenanceWindows = {
    windows: SiteMaintenanceWindow[];
};
/** Site market. */
export type SiteMarket = {
    /** ISO 3166-1 alpha-2 country code, upper case, such as ZA. */
    country: string;
    /** ISO 639 language code, lower case, such as en. */
    language: string;
};
/** Site market sample. */
export type SiteMarketSample = {
    observedAt: string;
    /** Up to ten sampled results. */
    hits: SiteMarketSearchHit[];
};
/** Site market search hit. */
export type SiteMarketSearchHit = {
    title: string;
    url: string;
    /** DeepSeek's authority tier, or -1 when unknown. */
    authority: number;
    date?: string;
};
/** Site next actions. */
export type SiteNextActions = {
    domainUuid: string;
    host: string;
    status: SiteNextActionsStatus;
    /** One plain sentence: whether the site works and how much is left to do. */
    headline: string;
    /** What Custd cannot check yet: uptime, audit or search. */
    notChecked: string[];
    /** How many actions the domain has; at most three are returned. */
    actionCount: number;
    /** The most important actions, most important first. */
    actions: SiteNextAction[];
    /** Account AI mode. Absent when status is unavailable. */
    aiMode?: SiteAIMode;
    /** The latest uptime check. */
    checkedAt?: string;
};
/** Site next actions status. */
export type SiteNextActionsStatus = "unknown" | "up" | "failing" | "down" | "paused";
/** Site observed wording. */
export type SiteObservedWording = {
    first: SiteWordingObservation;
    second: SiteWordingObservation;
    /** Absent when a page is unread or unavailable. */
    comparison?: SiteWordingCompare;
};
/** Site page check request. */
export type SitePageCheckRequest = {
    /** The address the draft will be published at, on the domain's host. */
    url: string;
    /** The page's full HTML, or with scope content only its body content, at most 512 KiB. */
    html: string;
    /** A search phrase (at most 100 characters) to find in the draft. */
    phrase?: string;
    /** The page's current address, when publishing moves it. */
    previousUrl?: string;
    /** page or content (body only). Default page. */
    scope?: SitePageCheckScope;
};
/** page or content (body only). */
export declare const SitePageCheckScope: {
    readonly Page: "page";
    readonly Content: "content";
};
/** page or content (body only). */
export type SitePageCheckScope = (typeof SitePageCheckScope)[keyof typeof SitePageCheckScope];
/** Site page check response. */
export type SitePageCheckResponse = {
    page: SitePageFacts;
    findings: SitePageFinding[];
    /** With scope content, the rules checked; head rules are not among them. */
    checkedRules?: SiteRule[];
    /** Where the requested phrase appears in the draft. */
    phrase?: SitePhraseUse;
    /** The permanent redirect from previousUrl to url. */
    redirect?: SiteGeneratedFix;
    /** The draft's scope; a recheck leaves it empty. */
    scope?: SitePageCheckResponseScope;
    /** A URL slug made from the draft's first h1, else its title. */
    slug?: string;
};
/** The draft's scope; a recheck leaves it empty. */
export type SitePageCheckResponseScope = "page" | "content";
/** Site page facts. */
export type SitePageFacts = {
    url: string;
    observedAt: string;
    /** The page's HTTP status; 200 for a draft. */
    status: number;
    /** The <html lang> attribute, as written. */
    lang: string;
    title: string;
    description: string;
    /** The <link rel=canonical> href, as written. */
    canonical: string;
    robots: SitePageRobots;
    openGraph: SitePageOpenGraph;
    twitter: SitePageTwitter;
    hreflang: SiteHreflangLink[];
    /** The page's headings in order, at most 50. */
    headings: SitePageHeading[];
    /** Words of visible text in the HTML, before JavaScript runs. */
    wordCount: number;
    readability: SitePageReadability;
    /** An og:image candidate: the largest declared image, else the first unsized one. */
    shareImage: string;
    /** FAQPage JSON-LD from question headings. */
    faqSchema?: SiteGeneratedFix;
};
/** Site page heading. */
export type SitePageHeading = {
    /** 1 to 6. */
    level: number;
    text: string;
};
/** Site page open graph. */
export type SitePageOpenGraph = {
    title: string;
    description: string;
    image: string;
    url: string;
    type: string;
    siteName: string;
};
/** Site page query. */
export type SitePageQuery = {
    query: string;
    clicks: number;
    impressions: number;
    /** Average position, weighted by impressions. */
    position: number;
    inTitle: boolean;
    inDescription: boolean;
    inH1: boolean;
};
/** Site page query window. */
export type SitePageQueryWindow = {
    /** The provider the queries come from: google. */
    provider: SitePageQueryWindowProvider;
    /** First day of the window, YYYY-MM-DD. */
    from: string;
    /** Last day of the window, YYYY-MM-DD. */
    to: string;
    importedAt: string;
};
/** The provider the queries come from: google. */
export type SitePageQueryWindowProvider = "google" | "bing";
/** Site page readability. */
export type SitePageReadability = {
    sentences: number;
    wordsPerSentence: number;
    /** At 200 words a minute. */
    readingTimeSeconds: number;
    fleschReadingEase?: number;
};
/** Site page recheck. */
export type SitePageRecheck = {
    recheckUuid: string;
    url: string;
    state: SitePageRecheckState;
    requestedAt: string;
    openRules: SiteRule[];
    fixedRules: SiteRule[];
    checkedAt?: string;
    failure?: string;
};
/** Site page recheck list. */
export type SitePageRecheckList = {
    rechecks: SitePageRecheck[];
};
/** Site page recheck state. */
export declare const SitePageRecheckState: {
    readonly Queued: "queued";
    readonly Checked: "checked";
    readonly Failed: "failed";
};
/** Site page recheck state. */
export type SitePageRecheckState = (typeof SitePageRecheckState)[keyof typeof SitePageRecheckState];
/** Site page robots. */
export type SitePageRobots = {
    noindex: boolean;
    nofollow: boolean;
    /** The X-Robots-Tag response header, empty when absent. */
    header: string;
};
/** Site page search queries. */
export type SitePageSearchQueries = {
    domainUuid: string;
    url: string;
    state: SitePageQueriesState;
    /** How many queries a page keeps, busiest by impressions. */
    maxQueries: number;
    queries: SitePageQuery[];
    titleOptions: SiteTitleOption[];
    linkSources: SitePageLinkSource[];
    window?: SitePageQueryWindow;
};
/** Site page search queries state. */
export declare const SitePageQueriesState: {
    readonly Available: "available";
    readonly NotConnected: "not_connected";
    readonly NotImported: "not_imported";
    readonly NoQueries: "no_queries";
};
/** Site page search queries state. */
export type SitePageQueriesState = (typeof SitePageQueriesState)[keyof typeof SitePageQueriesState];
/** Site page twitter. */
export type SitePageTwitter = {
    card: string;
    title: string;
    description: string;
    image: string;
    site: string;
};
/** Site phrase use. */
export type SitePhraseUse = {
    phrase: string;
    inTitle: boolean;
    inDescription: boolean;
    inH1: boolean;
    /** How often the phrase appears in the visible text, ignoring case and punctuation. */
    count: number;
    /** Words of visible text the count is out of. */
    wordCount: number;
    /** Count divided by words, as a percentage; Custd sets no target. */
    densityPercent: number;
};
/** Site portfolio domain. */
export type SitePortfolioDomain = {
    domainUuid: string;
    siteUuid: string;
    host: string;
    status: SitePortfolioDomainStatus;
    headline: string;
    actionCount: number;
    openFindings: SiteFindingCounts;
    checkedAt?: string;
    /** Absent when there is nothing to do. */
    firstAction?: SiteNextAction;
};
/** Site portfolio domain status. */
export type SitePortfolioDomainStatus = "unknown" | "up" | "failing" | "down" | "paused";
/** Site portfolio summary. */
export type SitePortfolioSummary = {
    domains: SitePortfolioDomain[];
};
/** Site postmaster day. */
export type SitePostmasterDay = {
    date: string;
    status: SitePostmasterReadingStatus;
    polledAt: string;
    spamRate?: number;
};
/** Site postmaster day status. */
export type SitePostmasterReadingStatus = "ok" | "no_data";
/** Site postmaster reading request. */
export type SitePostmasterReadingRequest = {
    /** UTC date of the Postmaster metric in YYYY-MM-DD format. */
    metricDate: string;
    /** ok with a spam rate, or no_data when volume was too low. */
    status: SitePostmasterReadingStatus;
    /** When Google Postmaster Tools was polled. */
    polledAt: string;
    /** User-reported spam rate between 0 and 1; required when status is ok. */
    spamRate?: number;
};
/** Site postmaster summary. */
export type SitePostmasterSummary = {
    domainUuid: string;
    status: SitePostmasterStatus;
    stale: boolean;
    /** Newest first, for up to 14 days. */
    days: SitePostmasterDay[];
    /** Absent until the first Postmaster poll. */
    lastPolledAt?: string;
    latestMetricDate?: string;
    latestSpamRate?: number;
};
/** Site postmaster summary status. */
export type SitePostmasterStatus = "ok" | "no_data" | "stale" | "not_enrolled";
/** Site probe. */
export type SiteProbe = {
    status: SiteProbeStatus;
    detail?: SiteProbeDetail;
    lastCheckedAt?: string;
    lastFailure?: string;
    responseMs?: number;
} & ({
    kind: "ping";
} | {
    kind: "tcp";
    port: number;
} | {
    kind: "http-delivery";
    protocol?: SiteProbeProtocol;
} | {
    kind: "page";
    protocol?: SiteProbeProtocol;
});
/** Site probe kind. */
export type SiteProbeKind = "ping" | "tcp" | "http-delivery" | "page";
/** Site probe list response. */
export type SiteProbeList = {
    probes: SiteProbe[];
};
/** Site probe protocol. */
export type SiteProbeProtocol = "http1.1" | "http2" | "http3";
/** Site probe spec. */
export type SiteProbeSpec = {
    kind: "ping";
} | {
    kind: "tcp";
    port: number;
} | {
    kind: "http-delivery";
    protocol?: SiteProbeSpecProtocol;
} | {
    kind: "page";
    protocol?: SiteProbeSpecProtocol;
};
/** Site probe spec kind. */
export type SiteProbeSpecKind = "ping" | "tcp" | "http-delivery" | "page";
/** For http-delivery and page; http3 is for page only. */
export type SiteProbeSpecProtocol = "http1.1" | "http2" | "http3";
/** Site probe status. */
export type SiteProbeStatus = "unknown" | "up" | "down" | "paused";
/** Site project context. */
export type SiteProjectContext = {
    siteUuid: string;
    brandNames: string[];
    competitorDomains: string[];
    markets: SiteMarket[];
    /** Whether this Site opted in to technical discussion topics. */
    hackerNewsEnabled?: boolean;
    updatedAt?: string;
};
/** Site project context request. */
export type SiteProjectContextRequest = {
    /** Up to 5 brand names, 1 to 100 characters each. */
    brandNames?: string[];
    /** Up to 10 competitor DNS names, as competitor.example. */
    competitorDomains?: string[];
    /** Omit to keep the saved discussion topics setting. */
    hackerNewsEnabled?: boolean;
    /** Up to 10 markets, each a country and a language. */
    markets?: SiteMarket[];
};
/** Site ranking page type. */
export type SiteRankingPageType = {
    pageType: SiteRankingPageTypePageType;
    count: number;
    /** Percentage of sampled ranking pages matching this format (0 to 100). */
    share: number;
    /** Up to two representative ranking URLs. */
    examples?: string[];
};
/** Site ranking page type page type. */
export type SiteRankingPageTypePageType = "guide" | "comparison" | "pricing" | "docs" | "qa" | "tool" | "product" | "article";
/** Site rankings. */
export type SiteRankings = {
    source: SiteRankingsSource;
    pool: SearchPoolAccess;
    /** First day of the window, YYYY-MM-DD. */
    from: string;
    /** Last day of the window, YYYY-MM-DD: the newest day Search Console has final data for. */
    to: string;
    maxKeywords: number;
    keywords: SiteTrackedKeyword[];
    sourceFailure?: string;
};
/** Site rankings pool. */
export declare const SearchPoolAccess: {
    readonly Joined: "joined";
    readonly NotJoined: "not_joined";
};
/** Site rankings pool. */
export type SearchPoolAccess = (typeof SearchPoolAccess)[keyof typeof SearchPoolAccess];
/** Site rankings source. */
export declare const SiteRankingsSource: {
    readonly NotConnected: "not_connected";
    readonly Pending: "pending";
    readonly Active: "active";
    readonly Failing: "failing";
    readonly Revoked: "revoked";
};
/** Site rankings source. */
export type SiteRankingsSource = (typeof SiteRankingsSource)[keyof typeof SiteRankingsSource];
/**
 * The kind of site a visitor came from. `search`: a search engine; `ai`: an AI assistant; `social`: a social
 * network; `other`: any other site.
 */
export declare const SiteReferrerClass: {
    readonly Search: "search";
    readonly AI: "ai";
    readonly Social: "social";
    readonly Other: "other";
};
/**
 * The kind of site a visitor came from. `search`: a search engine; `ai`: an AI assistant; `social`: a social
 * network; `other`: any other site.
 */
export type SiteReferrerClass = (typeof SiteReferrerClass)[keyof typeof SiteReferrerClass];
/** Site referring domain. */
export type SiteReferringDomain = {
    domain: string;
    /** The sources that saw it link. */
    sources: SiteReferringDomainSources[];
    /** One anchor text Bing or the crawl saw. */
    anchorText?: string;
    /** Inbound links Bing listed from it; absent when Bing did not. */
    bingLinks?: number;
    /** Links Custd's audits of the Site's other domains saw from it. */
    crawlLinks?: number;
    /** A crawled link from it is followed; absent without crawled links. */
    followed?: boolean;
    /** Its harmonic centrality position in the Common Crawl release. */
    harmonicRank?: number;
    pageRankRank?: number;
};
/** Site referring domain sources. */
export type SiteReferringDomainSources = "bing" | "commoncrawl" | "crawl";
/** Site referring domains. */
export type SiteReferringDomains = {
    siteUuid: string;
    domain: string;
    role: SiteWebDomainRole;
    sources: SiteLinkSourceTotal[];
    referringDomains: SiteReferringDomain[];
    lost: SiteLostLinks;
    /** Absent until a Common Crawl release is read for the domain. */
    authority?: SiteDomainAuthority;
};
/** Site referring domains role. */
export declare const SiteWebDomainRole: {
    readonly Own: "own";
    readonly Competitor: "competitor";
};
/** Site referring domains role. */
export type SiteWebDomainRole = (typeof SiteWebDomainRole)[keyof typeof SiteWebDomainRole];
/** Site region. */
export type SiteRegion = {
    /** Region code, for example uk-lhr. */
    region: string;
    /** The country, for example United Kingdom. */
    name: string;
    /** The probe's own state, never the site's. */
    status: SiteRegionStatus;
    /** Whether this domain is checked from here. On unless its owner turned it off. */
    enabled: boolean;
    checks: SiteRegionCheck[];
};
/** Site region check. */
export type SiteRegionCheck = {
    kind: SiteRegionCheckKind;
    status: SiteRegionCheckStatus;
    detail?: SiteProbeDetail;
    lastCheckedAt?: string;
    lastFailure?: string;
    protocol?: SiteProbeProtocol;
    responseMs?: number;
};
/** Site region check kind. */
export type SiteRegionCheckKind = "uptime" | "http-delivery" | "page";
/** Site region check status. */
export type SiteRegionCheckStatus = "up" | "down" | "paused" | "unknown";
/** Site region place. */
export type SiteRegionPlace = {
    region: string;
    name: string;
    status: SiteRegionStatus;
    checks: SiteRegionRunCheck[];
};
/** Site region place status. */
export type SiteRegionStatus = "ready" | "unavailable" | "paused";
/** Site region run. */
export type SiteRegionRun = {
    domainUuid: string;
    /** none until the domain is first checked this way. */
    state: SiteRegionRunState;
    places: SiteRegionPlace[];
    finishedAt?: string;
    reason?: SiteRegionRunReason;
    requestedAt?: string;
};
/** Site region run check. */
export type SiteRegionRunCheck = {
    /** Unknown when the probe did not finish the check. */
    status: SiteRegionRunCheckStatus;
    responseMs: number;
    kind: SiteRegionRunCheckKind;
    host: string;
    detail?: SiteProbeDetail;
    dns?: SiteRemoteReply;
    failure?: string;
    port?: number;
    protocol?: SiteProbeProtocol;
    recordType?: SiteRegionRunCheckRecordType;
    /** The DNS server asked, by name. */
    server?: string;
    tls?: SiteRemoteTLS;
};
/** Site region run check kind. */
export type SiteRegionRunCheckKind = "uptime" | "ping" | "tcp" | "tls" | "mail" | "dns" | "http-delivery";
/** Site region run check record type. */
export type SiteRegionRunCheckRecordType = "A" | "MX" | "NS";
/** Unknown when the probe did not finish the check. */
export type SiteRegionRunCheckStatus = "up" | "down" | "unknown";
/** Site region run reason. */
export type SiteRegionRunReason = "manual" | "move" | "outage";
/** none until the domain is first checked this way. */
export type SiteRegionRunState = "none" | "queued" | "running" | "completed";
/** Site regional trend market. */
export type SiteRegionalTrendMarket = {
    supported: boolean;
    country: string;
    stale: boolean;
    matches: SiteRegionalTrendMatch[];
    checkedAt?: string;
    /** Why this market has no matches. */
    emptyCause?: SiteTrendEmptyCause;
};
/** Why this market has no matches. */
export declare const SiteTrendEmptyCause: {
    readonly NoMatchingTerms: "no_matching_terms";
    readonly NoDataYet: "no_data_yet";
    readonly SourceUnavailable: "source_unavailable";
};
/** Why this market has no matches. */
export type SiteTrendEmptyCause = (typeof SiteTrendEmptyCause)[keyof typeof SiteTrendEmptyCause];
/** Site regional trend match. */
export type SiteRegionalTrendMatch = {
    matchedTerm: string;
    topic: string;
    sourceUrl: string;
    publishedAt: string;
    /** The original Hacker News discussion, when present. */
    discussionUrl?: string;
};
/** Site regional trends. */
export type SiteRegionalTrends = {
    siteUuid: string;
    source: string;
    hasSavedTerms: boolean;
    markets: SiteRegionalTrendMarket[];
    /** Why no regional or technical trends matched. */
    emptyCause?: SiteTrendEmptyCause;
    technical?: SiteTechnicalTrends;
};
/** Site regions. */
export type SiteRegions = {
    domainUuid: string;
    regions: SiteRegion[];
};
/** Site regions request. */
export type SiteRegionsRequest = {
    /** Region codes from the regions list. */
    regions: string[];
};
/** Site registration history. */
export type SiteRegistrationHistory = {
    periods: SiteRegistrationPeriod[];
};
/** Site related keyword. */
export type SiteRelatedKeyword = {
    keyword: string;
    impressions: number;
    broadImpressions: number;
};
/** Site related keywords. */
export type SiteRelatedKeywords = {
    /** Where the keywords come from: bing_keyword_research. */
    source: string;
    market: string;
    from: string;
    to: string;
    checkedAt: string;
    keywords: SiteRelatedKeyword[];
};
/** Site remedy. */
export type SiteRemedy = {
    /** The element, file or setting the fix changes. */
    element: string;
    generated?: SiteGeneratedFix;
    kind?: SiteRemedyKind;
};
/** Site remedy kind. */
export declare const SiteRemedyKind: {
    readonly Markup: "markup";
    readonly Setting: "setting";
    readonly Content: "content";
    readonly Server: "server";
};
/** Site remedy kind. */
export type SiteRemedyKind = (typeof SiteRemedyKind)[keyof typeof SiteRemedyKind];
/** Site report share. */
export type SiteReportShare = {
    shareUuid: string;
    createdAt: string;
    expiresAt: string;
    reportUuid?: string;
};
/** Site report share created. */
export type SiteReportShareCreated = {
    share: SiteReportShare;
    /** Open the report at /shared-report#<token>; shown once. Secret: never log it. */
    token: string;
};
/** Site report share list response. */
export type SiteReportShareList = {
    shares: SiteReportShare[];
};
/** Site report share request. */
export type SiteReportShareRequest = {
    /** Days the link works; default 30. 1 to 90. */
    expiresInDays?: number;
    /** A saved report of the domain to share. */
    reportUuid?: string;
};
/** Site response hour. */
export type SiteResponseHour = {
    hourStart: string;
    checks: number;
    upChecks: number;
    avgMs?: number;
    maxMs?: number;
};
/** Site robots rule. */
export type SiteRobotsRule = {
    /** The rule's line number in robots.txt, from 1. */
    line: number;
    directive: SiteRobotsRuleDirective;
    pattern: string;
};
/** Site robots rule directive. */
export type SiteRobotsRuleDirective = "allow" | "disallow";
/** Site robots test request. */
export type SiteRobotsTestRequest = {
    /** The URL or path to test, such as /blog/post?id=1. */
    url: string;
    /** The crawler's product token, such as Googlebot or GPTBot. */
    userAgent: string;
    /** A robots.txt to test; omit to read the domain's live file. */
    robotsTxt?: string;
};
/** Site robots test response. */
export type SiteRobotsTestResponse = {
    allowed: boolean;
    userAgent: string;
    /** The path and query the rules were matched against. */
    path: string;
    source: SiteRobotsTestResponseSource;
    groups: string[];
    /** Why a live file decided without a rule: missing, or unreachable. */
    note?: string;
    /** The live file's HTTP status; 0 when pasted or unreachable. */
    robotsStatus?: number;
    rule?: SiteRobotsRule;
};
/** Site robots test response source. */
export type SiteRobotsTestResponseSource = "pasted" | "live";
/** Site search value. */
export type SiteSearchValue = {
    domainUuid: string;
    siteUuid: string;
    days: number;
    from: string;
    to: string;
    goals: string[];
    goalStatus: SiteSearchGoalStatus;
    attribution: string;
    pages: SiteSearchValuePage[];
    goalReason?: string;
};
/** Site search value goal status. */
export declare const SiteSearchGoalStatus: {
    readonly Measured: "measured";
    readonly Partial: "partial";
    readonly Unavailable: "unavailable";
};
/** Site search value goal status. */
export type SiteSearchGoalStatus = (typeof SiteSearchGoalStatus)[keyof typeof SiteSearchGoalStatus];
/** Site search value page. */
export type SiteSearchValuePage = {
    provider: SiteSearchProvider;
    source: string;
    pageUrl: string;
    path: string;
    search: SiteSearchTotals;
    goalConversions?: number;
    landings?: number;
};
/** Site status page preview request. */
export type SiteStatusPageDraft = {
    /** At most 100 characters. */
    title: string;
    /** 1 to 20 items. */
    components: SiteStatusPageSelection[];
};
/** Site status page publication. */
export type SiteStatusPagePublication = {
    publicKey: string;
    publishedAt: string;
};
/** Site status page selection. */
export type SiteStatusPageSelection = {
    domainUuid: string;
    /** At most 100 characters. */
    label: string;
};
/** Site status page settings. */
export type SiteStatusPageSettings = {
    draft?: SiteStatusPageDraft;
    publication?: SiteStatusPagePublication;
};
/** Site status update history. */
export type SiteStatusUpdateHistory = {
    updates: SiteStatusUpdate[];
};
/** Site status update request. */
export type SiteStatusUpdateRequest = {
    requestUuid: string;
    /** At most 1000 characters. */
    message: string;
};
/** Site tls. */
export type SiteTLS = {
    issuer?: string;
    lastCheckedAt?: string;
    lastFailure?: string;
    validTo?: string;
};
/** Site technical trends. */
export type SiteTechnicalTrends = {
    source: string;
    stale: boolean;
    matches: SiteRegionalTrendMatch[];
    checkedAt?: string;
    /** Why no technical discussions matched. */
    emptyCause?: SiteTrendEmptyCause;
};
/** Site title option. */
export type SiteTitleOption = {
    title: string;
    template: SiteTitleTemplate;
    /** The ranking query the title is built from. */
    query: string;
    /** The query's impressions; options are ranked by them. */
    impressions: number;
};
/** Site title option template. */
export declare const SiteTitleTemplate: {
    readonly General: "general";
    readonly Guide: "guide";
};
/** Site title option template. */
export type SiteTitleTemplate = (typeof SiteTitleTemplate)[keyof typeof SiteTitleTemplate];
/** Site topic trend. */
export type SiteTopicTrend = {
    term: string;
    source: SiteTopicTrendSource;
    /** The Wikipedia read, such as en.wikipedia. */
    project: string;
    article: string;
    status: SiteTopicTrendStatus;
    months: SiteTopicTrendMonth[];
    checkedAt?: string;
    lastFailure?: string;
};
/** Site topic trend source. */
export declare const SiteTopicTrendSource: {
    readonly Brand: "brand";
    readonly Seed: "seed";
};
/** Site topic trend source. */
export type SiteTopicTrendSource = (typeof SiteTopicTrendSource)[keyof typeof SiteTopicTrendSource];
/** Site topic trend status. */
export declare const SiteTopicTrendStatus: {
    readonly Pending: "pending";
    readonly Found: "found";
    readonly NoArticle: "no_article";
    readonly Failed: "failed";
};
/** Site topic trend status. */
export type SiteTopicTrendStatus = (typeof SiteTopicTrendStatus)[keyof typeof SiteTopicTrendStatus];
/** Site topic trends. */
export type SiteTopicTrends = {
    siteUuid: string;
    trends: SiteTopicTrend[];
    /** Why no trend data is shown when empty. */
    emptyCause?: SiteTrendEmptyCause;
};
/** Site traffic. */
export type SiteTraffic = {
    domainUuid: string;
    /** First UTC day, YYYY-MM-DD. */
    from: string;
    /** Last UTC day, YYYY-MM-DD. */
    to: string;
    generatedAt: string;
    coverage: SiteTrafficCoverage;
    /** Every day of the range, oldest first. */
    days: SiteTrafficDay[];
    /** Requests by 2xx, 3xx, 4xx, 5xx and other. */
    statusClasses: SiteTrafficCount[];
    /** The most requested paths that answered 404. */
    notFoundPaths: SiteTrafficCount[];
    /** The paths with the slowest p95, from each day's slowest. */
    slowPaths: SiteTrafficSlowPath[];
    countries: SiteTrafficCount[];
    /** Referred requests by class; empty when none was recorded. */
    referrerClasses: SiteTrafficReferrerClass[];
    /** The external referrer domains with the most requests. */
    referrers: SiteTrafficReferrer[];
    /** Crawler requests, verified apart from claims to be. */
    crawlers: SiteTrafficCrawler[];
    /** Absent when no hour of the range was read. */
    totals?: SiteTrafficTotals;
};
/** Site traffic count. */
export type SiteTrafficCount = {
    /** (other) collects the rest beyond each day's top rows. */
    key: string;
    requests: number;
};
/** Site traffic coverage. */
export type SiteTrafficCoverage = {
    hoursExpected: number;
    /** Hours read whole. */
    hoursRead: number;
    /** Hours read in part (a line cap or read budget); their numbers are a lower bound. */
    hoursPartial: number;
    /** Hours whose read failed; they are retried. */
    hoursFailed: number;
    /** Hours not read yet, or read before the domain was added. */
    hoursMissing: number;
    /** Every expected hour was read whole. */
    complete: boolean;
};
/** Site traffic crawler. */
export type SiteTrafficCrawler = {
    /** Crawler slug, such as googlebot or gptbot; other-bot is any other self-declared bot. */
    crawler: string;
    identity: SiteCrawlerIdentity;
    /** The crawler fetches pages for an AI assistant or its training. */
    ai: boolean;
    requests: number;
    /** Requests answered 404. */
    notFound: number;
};
/** Site traffic crawler identity. */
export declare const SiteCrawlerIdentity: {
    readonly Verified: "verified";
    readonly ClaimsToBe: "claims_to_be";
};
/** Site traffic crawler identity. */
export type SiteCrawlerIdentity = (typeof SiteCrawlerIdentity)[keyof typeof SiteCrawlerIdentity];
/** Site traffic day. */
export type SiteTrafficDay = {
    /** UTC day, YYYY-MM-DD. */
    date: string;
    coverage: SiteTrafficDayCoverage;
    hoursRead: number;
    hoursPartial: number;
    hoursFailed: number;
    hoursMissing: number;
    bytes?: number;
    notFound?: number;
    requests?: number;
};
/** Site traffic day coverage. */
export declare const SiteTrafficDayCoverage: {
    readonly Complete: "complete";
    readonly Partial: "partial";
    readonly Missing: "missing";
};
/** Site traffic day coverage. */
export type SiteTrafficDayCoverage = (typeof SiteTrafficDayCoverage)[keyof typeof SiteTrafficDayCoverage];
/** Site traffic referrer. */
export type SiteTrafficReferrer = {
    class: SiteReferrerClass;
    domain: string;
    requests: number;
};
/** Site traffic referrer class. */
export type SiteTrafficReferrerClass = {
    class: SiteReferrerClass;
    requests: number;
};
/** Site traffic slow path. */
export type SiteTrafficSlowPath = {
    path: string;
    requests: number;
    errorCount: number;
    p95Ms: number;
    maxMs: number;
    /** Daily slow-path response series, oldest first. */
    days?: SiteTrafficSlowPathDay[];
    /** HTTP method when captured. */
    method?: string;
    p50Ms?: number;
    p99Ms?: number;
    /** UTC hour (RFC3339) or day of peak p95. */
    peakAt?: string;
    /** p95 response time during the peak slow window. */
    peakP95Ms?: number;
};
/** Site traffic slow path day. */
export type SiteTrafficSlowPathDay = {
    /** UTC day, YYYY-MM-DD. */
    date: string;
    requests: number;
    errorCount: number;
    p50Ms: number;
    p95Ms: number;
    p99Ms: number;
    maxMs: number;
};
/** Site traffic totals. */
export type SiteTrafficTotals = {
    requests: number;
    bytes: number;
    /** Requests answered 404. */
    notFound: number;
    /** Median response time; absent without a request. */
    p50Ms?: number;
    /** 95th percentile response time; absent without a request. */
    p95Ms?: number;
    /** 99th percentile response time; absent without a request. */
    p99Ms?: number;
};
/** Site trend month. */
export type SiteTopicTrendMonth = {
    /** YYYY-MM. */
    month: string;
    views: number;
};
/** Site uptime. */
export type SiteUptime = {
    status: SiteUptimeStatus;
    consecutiveFailures: number;
    lastCheckedAt?: string;
    lastFailure?: string;
    responseMs?: number;
    statusCode?: number;
};
/** Site uptime history. */
export type SiteUptimeHistory = {
    domainUuid: string;
    generatedAt: string;
    responseDays: number;
    windows: SiteUptimeWindows;
    /** Ninety UTC days, oldest first, ending today. */
    days: SiteUptimeDay[];
    /** Each hour with a check in the response window, oldest first. */
    hours: SiteResponseHour[];
    /** When uptime checks started; absent before the first. */
    monitoredSince?: string;
    /** Where the checks ran from; absent for Custd's own. */
    region?: string;
};
/** Site warm page. */
export type SiteWarmPage = {
    url: string;
    stopped: boolean;
    cacheStatus?: SiteWarmPageCacheStatus;
    lastFailure?: string;
    lastWarmedAt?: string;
};
/** Site warm page cache status. */
export type SiteWarmPageCacheStatus = "hit" | "miss" | "unknown";
/** Site warming. */
export type SiteWarming = {
    /** Average when a cache answered. */
    cachedResponseMs?: number;
    lastWarmedAt?: string;
    /** Top pages kept in cache in warm mode. */
    pages?: SiteWarmPage[];
    /** Average when the site itself answered. */
    uncachedResponseMs?: number;
    unwarmedResponseMs?: number;
    warmedResponseMs?: number;
};
/** Site web domain. */
export type SiteWebDomain = {
    domain: string;
    role: SiteWebDomainRole;
    trancoBand: SiteTrancoBand;
    sitemapStatus: SiteWebInventoryStatus;
    waybackStatus: SiteWebInventoryStatus;
    /** Page URLs found so far; read with the statuses, a pending inventory has none yet. */
    pageCount: number;
    nextInventoryAt: string;
    /** When the last full inventory pass finished. */
    inventoryAt?: string;
    /** Summarised crawl state across sitemap and Wayback sources. */
    inventoryState?: SiteInventoryState;
    lastFailure?: string;
    /** The day of the Tranco list read, YYYY-MM-DD. */
    trancoListDay?: string;
    /** The rank on the Tranco list; absent when unranked or unknown. */
    trancoRank?: number;
};
/** Site web domain sitemap status. */
export declare const SiteWebInventoryStatus: {
    readonly Pending: "pending";
    readonly Done: "done";
    readonly Partial: "partial";
    readonly Unavailable: "unavailable";
    readonly Failed: "failed";
};
/** Site web domain sitemap status. */
export type SiteWebInventoryStatus = (typeof SiteWebInventoryStatus)[keyof typeof SiteWebInventoryStatus];
/** Site web domain tranco band. */
export declare const SiteTrancoBand: {
    readonly Top1K: "top-1k";
    readonly Top10K: "top-10k";
    readonly Top100K: "top-100k";
    readonly Top1M: "top-1m";
    readonly Unranked: "unranked";
    readonly Unknown: "unknown";
};
/** Site web domain tranco band. */
export type SiteTrancoBand = (typeof SiteTrancoBand)[keyof typeof SiteTrancoBand];
/** Site web domains. */
export type SiteWebDomains = {
    siteUuid: string;
    domains: SiteWebDomain[];
};
/** Site web page. */
export type SiteWebPage = {
    url: string;
    /** sitemap, wayback or both. */
    sources: string[];
    /** YYYY-MM-DD: a Wayback capture's day, or the day the sitemap was read. */
    firstSeen: string;
    /** YYYY-MM-DD. */
    lastSeen: string;
};
/** Site web pages. */
export type SiteWebPages = {
    siteUuid: string;
    domain: string;
    pages: SiteWebPage[];
    next?: string;
};
/** Site wording compare. */
export type SiteWordingCompare = {
    firstWords: number;
    secondWords: number;
    /** Texts shorter than this are not compared, as the crawl does not compare them. */
    minWords: number;
    /** False when either text is under minWords. */
    compared: boolean;
    /** Estimated share of five-word phrases in common; 0 when not compared. */
    sharedPercent: number;
    /** The share at which the crawl reports two pages as near-duplicates. */
    thresholdPercent: number;
    nearDuplicate: boolean;
};
/** Site wording compare request. */
export type SiteWordingCompareRequest = {
    /** The first page's HTML or plain text, at most 512 KiB. */
    first: string;
    /** The second page's HTML or plain text, at most 512 KiB. */
    second: string;
};
/** Site wording observation. */
export type SiteWordingObservation = {
    state: SiteWordingObservationState;
    observedAt?: string;
};
/** Site wording observation state. */
export type SiteWordingObservationState = "unread" | "unavailable" | "short" | "ready";
/** Start domain move request. */
export type StartSiteDomainMoveRequest = {
    direction: SiteDomainMoveDirection;
    expectedRecords: DNSExpectation[];
    /** Default 72, max 336. */
    durationHours?: number;
    /** Default 3, max 10. */
    requiredMatches?: number;
};
/** Tracked keyword. */
export type SiteTrackedKeyword = {
    keywordUuid: string;
    keyword: string;
    country: string;
    device: string;
    status: SiteTrackedKeywordStatus;
    notifyPosition: number;
    createdAt: string;
    /** The newest day in the window; no_data when nothing was read. */
    latest: SiteRankObservation;
    /** Every day of the window, oldest first. */
    observations: SiteRankObservation[];
    /** The shared search pool's bands for the keyword, over every country and device. */
    pool?: SearchPoolBand;
};
/** Tracked keyword request. */
export type SiteTrackKeywordRequest = {
    /** The search query, 1 to 100 characters, stored lower-case with single spaces. */
    keyword: string;
    /** ISO 3166-1 alpha-3 code such as zaf, or all (the default). */
    country?: string;
    /** desktop, mobile, tablet or all (the default). */
    device?: string;
    /** Alert when the position crosses this one, 1 to 100; 10 by default. */
    notifyPosition?: number;
};
/** Tracked keyword status. */
export declare const SiteTrackedKeywordStatus: {
    readonly Active: "active";
    readonly Paused: "paused";
};
/** Tracked keyword status. */
export type SiteTrackedKeywordStatus = (typeof SiteTrackedKeywordStatus)[keyof typeof SiteTrackedKeywordStatus];
/** Tracked keyword update. */
export type SiteTrackedKeywordUpdate = {
    /** Alert position, 1 to 100; omitted keeps the current one. */
    notifyPosition?: number;
    /** true stops tracking: no observations are kept and no alert fires. */
    paused?: boolean;
};
/** The options of `setProjectContext`. */
export type SiteScopeRequestOptions = CompanyRequestOptions & {
    /** The Site; a site-bound credential may omit it. */
    siteUuid?: string;
};
/** What `comparePageWording` asks for. */
export type SitePageWordingQuery = {
    /** First absolute page URL on the verified domain. */
    firstUrl: string;
    /** Second absolute page URL on the verified domain. */
    secondUrl: string;
};
/** The options of `getLighthouseHistory`. */
export type SiteLighthouseRequestOptions = CompanyRequestOptions & {
    /** An extra page whose runs to return; the home page when omitted. */
    url?: string;
};
/** The options of `getUptimeHistory`. */
export type SiteUptimeRequestOptions = CompanyRequestOptions & {
    /** A region code from the regions list; empty is Custd's own checks. */
    region?: string;
};
/** The options of `getReport`. */
export type SiteReportRequestOptions = CompanyRequestOptions & {
    /** Report template; default full. */
    template?: SiteReportTemplate;
    /** Days of search numbers; default 28. 1 to 90. */
    days?: number;
};
/** What `listExportSearchMetrics` asks for. */
export type SiteSearchMetricsQuery = {
    /** Rows to skip; default 0. At least 0. */
    offset?: number;
    /** Rows per page; default 10000. 1 to 10000. */
    limit?: number;
};
/** The options of `getSearchPerformance`. */
export type SiteSearchPerformanceOptions = CompanyRequestOptions & {
    /** Include URL-shaped and brand-navigational queries; default false. */
    includeAllQueries?: boolean;
};
/** What `listSearchRows` asks for. */
export type SiteSearchRowsQuery = {
    /** Rows to page through; default query. */
    dimension?: SiteSearchRowsDimension;
    /** One provider's rows; default every provider. */
    provider?: SiteSearchProvider;
    /** Window length in days; default 28. 1 to 90. */
    days?: number;
    /** Rows to skip; default 0. At least 0. */
    offset?: number;
    /** Rows to return; default 100. 1 to 1000. */
    limit?: number;
    /** Include URL-shaped and brand-navigational queries; default false. */
    includeAllQueries?: boolean;
};
/** What `listWebPages` asks for. */
export type SiteWebPagesQuery = {
    /** The Site; a site-bound credential may omit it. */
    siteUuid?: string;
    /** The next value of the previous page; omit for the first page. */
    after?: string;
    /** 1 to 1000. Default 100. */
    limit?: number;
};
/** Domains of a site with their checks, monitoring, search, reports and analytics. */
export declare class SiteDomainCalls {
    protected readonly request: ApiRequester;
    constructor(request: ApiRequester);
    /**
     * Read one access-log hour again.
     * @param hourStart Start of the UTC hour, for example 2026-11-17T10:00:00Z.
     */
    replayAccessLogHour(hourStart: string, options?: RequestOptions): Promise<AccessLogHourReplay>;
    /** Claim a host for a Site and get its verification token. */
    create(body: SiteDomainCreateRequest, options?: CompanyRequestOptions): Promise<SiteDomain>;
    /**
     * List a Site's domains, or every Site's.
     * @param siteUuid The Site. Omitted: every live Site's domains, or 422 site_domains_list_too_large past 1000.
     */
    list(siteUuid?: string, options?: CompanyRequestOptions): Promise<SiteDomainList>;
    /** Get every domain's status, open findings and first action, worst first. */
    getPortfolioSummary(options?: CompanyRequestOptions): Promise<SitePortfolioSummary>;
    /**
     * Get a Site's brand names, named competitors and markets.
     * @param siteUuid The Site; a site-bound credential may omit it.
     */
    getProjectContext(siteUuid?: string, options?: CompanyRequestOptions): Promise<SiteProjectContext>;
    /** Replace a Site's brand names, named competitors and markets. */
    setProjectContext(body: SiteProjectContextRequest, options?: SiteScopeRequestOptions): Promise<SiteProjectContext>;
    /**
     * Get a domain and how to verify it.
     * @param domainUuid Site domain UUID.
     */
    get(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteDomain>;
    /**
     * Remove a domain from a Site.
     * @param domainUuid Site domain UUID.
     */
    delete(domainUuid: string, options?: CompanyRequestOptions): Promise<void>;
    /**
     * Attest that the tenant controls a domain, verifying it and its subdomains.
     * @param domainUuid Site domain UUID.
     */
    attest(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteDomain>;
    /**
     * Withdraw a domain's attestation.
     * @param domainUuid Site domain UUID.
     */
    unattest(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteDomain>;
    /**
     * Update how Custd watches this domain and whether it is a canonical or temporary address.
     * @param domainUuid Site domain UUID.
     */
    updateSettings(domainUuid: string, body: SiteDomainSettingsRequest, options?: CompanyRequestOptions): Promise<SiteDomain>;
    /**
     * Check now whether a proven company domain covers the domain, else its well-known file.
     * @param domainUuid Site domain UUID.
     */
    verify(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteDomain>;
    /** Read the tenant's Site Insights AI settings. */
    getAISettings(options?: CompanyRequestOptions): Promise<SiteAISettings>;
    /** Replace the tenant's Site Insights AI mode and cap. */
    setAISettings(body: SiteAISettingsRequest, options?: CompanyRequestOptions): Promise<SiteAISettings>;
    /** Grant or revoke the tenant's Site Insights AI consent. */
    setAIConsent(body: SiteAIConsentRequest, options?: CompanyRequestOptions): Promise<SiteAISettings>;
    /** Add a Site Insights AI provider key. */
    addAIKey(body: SiteAIKeyRequest, options?: CompanyRequestOptions): Promise<SiteAISettings>;
    /** Remove a Site Insights AI provider key. */
    removeAIKey(keyUuid: string, options?: CompanyRequestOptions): Promise<SiteAISettings>;
    /** Check a Site Insights AI provider key again. */
    checkAIKey(keyUuid: string, options?: CompanyRequestOptions): Promise<SiteAISettings>;
    /** Read the tenant's current month of Site Insights AI usage. */
    getAIUsage(options?: CompanyRequestOptions): Promise<SiteAITenantUsage>;
    /** Issue a one-time browser handoff for a data space owner's Site Insights AI settings. */
    createAIOwnerHandoff(body: SiteAIOwnerHandoffRequest, options?: RequestOptions): Promise<SiteAIOwnerHandoff>;
    /**
     * Get a domain's AI-crawler requests and AI-assistant referrals per page over a range of days.
     * @param domainUuid Site domain UUID.
     * @param from First UTC day, YYYY-MM-DD; default 27 days before to.
     * @param to Last UTC day, YYYY-MM-DD, no later than today; default today. At most 400 days.
     */
    getAIVisibility(domainUuid: string, from?: string, to?: string, options?: CompanyRequestOptions): Promise<SiteAIVisibility>;
    /**
     * Get the company members a Site's alerts go to, and who its error alerts reach.
     * @param siteUuid The Site; a site-bound credential may omit it.
     */
    getAlertDestination(siteUuid?: string, options?: CompanyRequestOptions): Promise<SiteAlertDestination>;
    /** Send a Site's finding, outage and error alerts to chosen company members, or clear them. */
    setAlertDestination(body: SiteAlertDestinationRequest, options?: SiteScopeRequestOptions): Promise<SiteAlertDestination>;
    /** List every Site's alert members and who its error alerts reach, in one read. */
    listAlertDestinations(options?: CompanyRequestOptions): Promise<SiteAlertDestinationList>;
    /**
     * Get a domain's GA4 organic landing pages, key events and channels.
     * @param domainUuid Site domain UUID.
     */
    getAnalytics(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteAnalyticsReport>;
    /**
     * Connect a domain to its GA4 property.
     * @param domainUuid Site domain UUID.
     */
    connectAnalytics(domainUuid: string, body: SiteAnalyticsConnectionRequest, options?: CompanyRequestOptions): Promise<SiteAnalyticsConnection>;
    /**
     * Disconnect a domain's GA4 property and delete its imported rows.
     * @param domainUuid Site domain UUID.
     */
    disconnectAnalytics(domainUuid: string, options?: CompanyRequestOptions): Promise<void>;
    /**
     * Enable or disable collection for a verified browser origin.
     * @param domainUuid Site domain UUID.
     */
    setBrowserCollector(domainUuid: string, body: SiteBrowserCollectorRequest, options?: CompanyRequestOptions): Promise<SiteBrowserCollector>;
    /**
     * Save a page link tagged with UTM campaign values.
     * @param domainUuid Site domain UUID.
     */
    createCampaignLink(domainUuid: string, body: SiteCampaignLinkRequest, options?: CompanyRequestOptions): Promise<SiteCampaignLink>;
    /**
     * List a domain's saved campaign links, newest first.
     * @param domainUuid Site domain UUID.
     * @param archived Include archived links; default false.
     */
    listCampaignLinks(domainUuid: string, archived?: boolean, options?: CompanyRequestOptions): Promise<SiteCampaignLinkList>;
    /**
     * Create or return tagged UTM links for one page across multiple sources.
     * @param domainUuid Site domain UUID.
     */
    createCampaignLinksBatch(domainUuid: string, body: SiteCampaignLinkBatchRequest, options?: CompanyRequestOptions): Promise<SiteCampaignLinkBatchResult>;
    /**
     * Archive a campaign link, keeping it listed.
     * @param domainUuid Site domain UUID.
     * @param linkUuid Campaign link UUID.
     */
    archiveCampaignLink(domainUuid: string, linkUuid: string, options?: CompanyRequestOptions): Promise<SiteCampaignLink>;
    /**
     * Get a domain's access-log traffic, errors, referrers and crawlers over a range of days.
     * @param domainUuid Site domain UUID.
     * @param from First UTC day, YYYY-MM-DD; default 27 days before to.
     * @param to Last UTC day, YYYY-MM-DD, no later than today; default today. At most 400 days.
     */
    getTraffic(domainUuid: string, from?: string, to?: string, options?: CompanyRequestOptions): Promise<SiteTraffic>;
    /**
     * List encryption advisories and the endpoints of every domain each one affects, from the latest checks.
     * @param advisoryId Only this advisory; every one when absent.
     */
    listEncryptionAdvisories(advisoryId?: EncryptionAdvisoryID, options?: CompanyRequestOptions): Promise<EncryptionAdvisoryReportList>;
    /** Check again only the domains one encryption advisory affects or could not be decided for. */
    recheckEncryption(body: EncryptionRecheckRequest, options?: CompanyRequestOptions): Promise<EncryptionRecheck>;
    /**
     * Get what a domain's website and mail servers accept when a connection is encrypted; a mail check
     * refreshes it.
     * @param domainUuid Site domain UUID.
     */
    getEncryptionCheck(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteEncryptionCheck>;
    /**
     * Pause a domain's checks, check its uptime and certificate, or also keep its home page and top pages warm.
     * @param domainUuid Site domain UUID.
     * @param httpExpectations Omit to keep settings; send an empty object to clear.
     */
    setCheckMode(domainUuid: string, mode: SiteCheckMode, httpExpectations?: SiteHTTPExpectations, options?: CompanyRequestOptions): Promise<SiteDomain>;
    /**
     * Audit a verified domain on the scheduler's next tick.
     * @param domainUuid Site domain UUID.
     */
    requestAudit(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteDomain>;
    /**
     * Get what the latest audit opened, reopened and fixed against the one before.
     * @param domainUuid Site domain UUID.
     */
    getAuditDelta(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteAuditDelta>;
    /**
     * List the URLs the latest audit crawled, with status, indexability, depth and inbound links.
     * @param domainUuid Site domain UUID.
     * @param offset The first page to return, counting from 0; default 0. At least 0.
     * @param limit How many pages to return; default 50. 1 to 200.
     */
    listAuditPages(domainUuid: string, offset?: number, limit?: number, options?: CompanyRequestOptions): Promise<SiteAuditPageList>;
    /**
     * Check draft HTML before publishing: page facts and findings, nothing stored.
     * @param domainUuid Site domain UUID.
     */
    checkPage(domainUuid: string, body: SitePageCheckRequest, options?: CompanyRequestOptions): Promise<SitePageCheckResponse>;
    /**
     * Get what the latest check read from one page, for snippet and share previews.
     * @param domainUuid Site domain UUID.
     * @param url The page's absolute URL, as the findings name it.
     */
    getPageFacts(domainUuid: string, url: string, options?: CompanyRequestOptions): Promise<SitePageFacts>;
    /**
     * Check one page again on the scheduler's next tick.
     * @param domainUuid Site domain UUID.
     * @param url The page to check again, on the domain's host.
     */
    requestPageRecheck(domainUuid: string, url: string, options?: CompanyRequestOptions): Promise<SitePageRecheck>;
    /**
     * Get several page rechecks at once, so a group of pages is followed with one read.
     * @param domainUuid Site domain UUID.
     * @param ids Recheck UUIDs, one to 30, comma-joined. 1 to 30 items.
     */
    listPageRechecks(domainUuid: string, ids: string[], options?: CompanyRequestOptions): Promise<SitePageRecheckList>;
    /**
     * Get a page recheck's state and the rules it found open or fixed.
     * @param domainUuid Site domain UUID.
     * @param recheckUuid Recheck UUID, as the request returned it.
     */
    getPageRecheck(domainUuid: string, recheckUuid: string, options?: CompanyRequestOptions): Promise<SitePageRecheck>;
    /**
     * Compare wording from the latest stored observations of two pages on one verified domain.
     * @param domainUuid Site domain UUID.
     */
    comparePageWording(domainUuid: string, query: SitePageWordingQuery, options?: CompanyRequestOptions): Promise<SiteObservedWording>;
    /**
     * Compare how much wording two drafts share, as the near-duplicate rule measures it.
     * @param domainUuid Site domain UUID.
     */
    compareWording(domainUuid: string, body: SiteWordingCompareRequest, options?: CompanyRequestOptions): Promise<SiteWordingCompare>;
    /**
     * Test whether a crawler may fetch a URL, and which robots.txt rule decides.
     * @param domainUuid Site domain UUID.
     */
    testRobots(domainUuid: string, body: SiteRobotsTestRequest, options?: CompanyRequestOptions): Promise<SiteRobotsTestResponse>;
    /**
     * List a domain's audit findings, most severe first.
     * @param domainUuid Site domain UUID.
     * @param state Finding state filter; default open.
     */
    listFindings(domainUuid: string, state?: SiteFindingState, options?: CompanyRequestOptions): Promise<SiteFindingList>;
    /**
     * Get a fixed finding's page clicks and impressions before and after the fix.
     * @param domainUuid Site domain UUID.
     * @param findingUuid Finding UUID.
     * @param days Days in each window either side of the fix; default 28. 7 to 90.
     */
    getFindingSearchImpact(domainUuid: string, findingUuid: string, days?: number, options?: CompanyRequestOptions): Promise<SiteFindingImpact>;
    /**
     * Dismiss an observed audit finding rule or URL with a reason.
     * @param domainUuid Site domain UUID.
     */
    dismissFinding(domainUuid: string, body: SiteFindingDismissalRequest, options?: CompanyRequestOptions): Promise<SiteFindingDismissal>;
    /**
     * List this domain's current audit finding dismissals.
     * @param domainUuid Site domain UUID.
     */
    listFindingDismissals(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteFindingDismissals>;
    /**
     * Restore an audit finding to active reporting if it is still observed.
     * @param domainUuid Site domain UUID.
     */
    restoreFinding(domainUuid: string, dismissalUuid: string, options?: CompanyRequestOptions): Promise<void>;
    /**
     * Replace a reporter's open site-origin external findings for this domain.
     * @param domainUuid Site domain UUID.
     */
    syncExternalFindings(domainUuid: string, body: SiteExternalFindingsSyncRequest, options?: CompanyRequestOptions): Promise<SiteExternalFindingsSyncResponse>;
    /**
     * Get one page's Lighthouse scores and timings, newest first, and compare every measured page.
     * @param domainUuid Site domain UUID.
     * @param days Window length in days; default 7. 1 to 30.
     */
    getLighthouseHistory(domainUuid: string, days?: number, options?: SiteLighthouseRequestOptions): Promise<SiteLighthouseHistory>;
    /**
     * Get the pages a domain's Lighthouse runs measure.
     * @param domainUuid Site domain UUID.
     */
    getLighthousePages(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteLighthousePages>;
    /**
     * Set up to five extra pages for a domain's Lighthouse runs to measure daily.
     * @param domainUuid Site domain UUID.
     * @param urls Pages on the domain's host beyond its home page; at most five. At most 5 items.
     */
    setLighthousePages(domainUuid: string, urls?: string[], options?: CompanyRequestOptions): Promise<SiteLighthousePages>;
    /**
     * Get a domain's status and its three most important next actions.
     * @param domainUuid Site domain UUID.
     */
    getNextActions(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteNextActions>;
    /**
     * Queue a check of a verified domain's website and mail.
     * @param domainUuid Site domain UUID.
     */
    requestDNSCheck(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteDNSCheck>;
    /**
     * Get a domain's website and mail DNS records, as its nameservers and public resolvers answered.
     * @param domainUuid Site domain UUID.
     */
    getDNSCheck(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteDNSCheck>;
    /**
     * List the DNS records a domain is expected to publish and whether it does.
     * @param domainUuid Site domain UUID.
     */
    listDNSExpectations(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteDNSExpectationList>;
    /**
     * Replace the DNS records a domain is expected to publish and queue a check; an empty list removes them.
     * @param domainUuid Site domain UUID.
     */
    setDNSExpectations(domainUuid: string, body: SiteDNSExpectationsRequest, options?: CompanyRequestOptions): Promise<SiteDNSExpectationList>;
    /**
     * List what a domain's DNS records have said and when each changed, newest first.
     * @param domainUuid Site domain UUID.
     */
    listDNSHistory(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteDNSHistory>;
    /** Start tracking a domain move-in, move-out, or nameserver change. */
    startDomainMove(domainUuid: string, body: StartSiteDomainMoveRequest, options?: CompanyRequestOptions): Promise<SiteDomainMove>;
    /**
     * List tracked domain moves (move-in, move-out, nameserver change), newest first.
     * @param domainUuid Site domain UUID.
     */
    listDomainMoves(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteDomainMoveList>;
    /** Get one domain move with steps, warnings, and before/after snapshot diff. */
    getDomainMove(domainUuid: string, moveUuid: string, options?: CompanyRequestOptions): Promise<SiteDomainMove>;
    /** Cancel an active domain move. */
    cancelDomainMove(domainUuid: string, moveUuid: string, options?: CompanyRequestOptions): Promise<SiteDomainMove>;
    /** Extend an active domain move's expiry window. */
    extendDomainMove(domainUuid: string, moveUuid: string, body: ExtendSiteDomainMoveRequest, options?: CompanyRequestOptions): Promise<SiteDomainMove>;
    /**
     * List change-only RDAP registration readings for a domain, newest first.
     * @param domainUuid Site domain UUID.
     */
    getRegistrationHistory(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteRegistrationHistory>;
    /**
     * Check a domain's mail, and the encryption of its website and mail servers, now; no mail is sent.
     * @param domainUuid Site domain UUID.
     */
    requestMailCheck(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteMailCheck>;
    /**
     * Get a domain's sending addresses and the latest check of its mail records, servers and mail app ports.
     * @param domainUuid Site domain UUID.
     */
    getMailCheck(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteMailCheck>;
    /**
     * Keep one mail complaint summary report; sending it again changes nothing.
     * @param domainUuid Site domain UUID.
     */
    addMailComplaint(domainUuid: string, body: SiteMailComplaintRequest, options?: CompanyRequestOptions): Promise<SiteMailComplaints>;
    /**
     * Get mail complaint summaries kept for a domain over the last 90 days.
     * @param domainUuid Site domain UUID.
     */
    getMailComplaints(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteMailComplaints>;
    /**
     * Record one daily Google Postmaster Tools spam-rate reading for a domain.
     * @param domainUuid Site domain UUID.
     */
    addMailPostmasterReading(domainUuid: string, body: SitePostmasterReadingRequest, options?: CompanyRequestOptions): Promise<SitePostmasterSummary>;
    /**
     * Get Google Postmaster Tools spam-rate summary and freshness for a domain.
     * @param domainUuid Site domain UUID.
     */
    getMailPostmaster(domainUuid: string, options?: CompanyRequestOptions): Promise<SitePostmasterSummary>;
    /**
     * Replace the addresses a domain sends mail from and check them.
     * @param domainUuid Site domain UUID.
     */
    setMailSenders(domainUuid: string, body: SiteMailSendersRequest, options?: CompanyRequestOptions): Promise<SiteMailCheck>;
    /**
     * Keep one DMARC aggregate report; sending it again changes nothing.
     * @param domainUuid Site domain UUID.
     */
    addDMARCReport(domainUuid: string, body: SiteDMARCReportRequest, options?: CompanyRequestOptions): Promise<SiteDMARCReports>;
    /**
     * Get what mailbox providers reported about mail sent as a domain.
     * @param domainUuid Site domain UUID.
     */
    getDMARCReports(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteDMARCReports>;
    /**
     * Queue an uptime check for a verified domain with active checks.
     * @param domainUuid Site domain UUID.
     */
    requestUptimeCheck(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteDomain>;
    /**
     * Get a domain's uptime percentages, ninety daily bars and hourly response times.
     * @param domainUuid Site domain UUID.
     * @param responseDays Days of hourly response times; default 7. 1 to 90.
     */
    getUptimeHistory(domainUuid: string, responseDays?: number, options?: SiteUptimeRequestOptions): Promise<SiteUptimeHistory>;
    /**
     * List a domain's recent outages, newest first.
     * @param domainUuid Site domain UUID.
     */
    listIncidents(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteIncidentList>;
    /**
     * Record acknowledgment of an open uptime incident.
     * @param domainUuid Site domain UUID.
     */
    acknowledgeIncident(domainUuid: string, incidentUuid: string, options?: CompanyRequestOptions): Promise<SiteIncident>;
    /**
     * Create a job monitor and return its one-time write credential.
     * @param domainUuid Site domain UUID.
     */
    createHeartbeat(domainUuid: string, body: SiteHeartbeatCreateRequest, options?: CompanyRequestOptions): Promise<SiteHeartbeatCredential>;
    /**
     * List a domain’s heartbeat monitors and latest receipts.
     * @param domainUuid Site domain UUID.
     */
    listHeartbeats(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteHeartbeatList>;
    /**
     * Remove a job monitor and revoke its write credential.
     * @param domainUuid Site domain UUID.
     */
    deleteHeartbeat(domainUuid: string, monitorUuid: string, options?: CompanyRequestOptions): Promise<void>;
    /**
     * Replace the monitor’s write credential.
     * @param domainUuid Site domain UUID.
     */
    rotateHeartbeat(domainUuid: string, monitorUuid: string, options?: CompanyRequestOptions): Promise<SiteHeartbeatCredential>;
    /**
     * Schedule a one-off maintenance window for a verified domain.
     * @param domainUuid Site domain UUID.
     */
    scheduleMaintenance(domainUuid: string, body: SiteMaintenanceWindowRequest, options?: CompanyRequestOptions): Promise<SiteMaintenanceWindow>;
    /**
     * List a domain's maintenance windows, upcoming and active first.
     * @param domainUuid Site domain UUID.
     */
    listMaintenance(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteMaintenanceWindows>;
    /**
     * Cancel an upcoming or active maintenance window.
     * @param domainUuid Site domain UUID.
     */
    cancelMaintenance(domainUuid: string, windowUuid: string, options?: CompanyRequestOptions): Promise<SiteMaintenanceWindow>;
    /**
     * Create a private monitor and return its one-time write credential.
     * @param domainUuid Site domain UUID.
     */
    createPrivateUptime(domainUuid: string, networkLabel: string, options?: CompanyRequestOptions): Promise<PrivateUptimeCredential>;
    /**
     * Read the private uptime monitor and its latest result.
     * @param domainUuid Site domain UUID.
     */
    getPrivateUptime(domainUuid: string, options?: CompanyRequestOptions): Promise<PrivateUptimeMonitor>;
    /**
     * Request a new observation from the private network probe.
     * @param domainUuid Site domain UUID.
     */
    requestPrivateUptime(domainUuid: string, options?: CompanyRequestOptions): Promise<PrivateUptimeWork>;
    /**
     * Remove the private monitor and revoke its write credential.
     * @param domainUuid Site domain UUID.
     */
    deletePrivateUptime(domainUuid: string, monitorUuid: string, options?: CompanyRequestOptions): Promise<void>;
    /**
     * Replace the private monitor’s write credential.
     * @param domainUuid Site domain UUID.
     */
    rotatePrivateUptime(domainUuid: string, monitorUuid: string, options?: CompanyRequestOptions): Promise<PrivateUptimeCredential>;
    /**
     * List a domain's network probes (ping, tcp, http-delivery, page) and their latest results.
     * @param domainUuid Site domain UUID.
     */
    listProbes(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteProbeList>;
    /**
     * Replace a domain's network probes; an empty list turns them off.
     * @param domainUuid Site domain UUID.
     */
    setProbes(domainUuid: string, probes?: SiteProbeSpec[], options?: CompanyRequestOptions): Promise<SiteProbeList>;
    /**
     * List the places a domain can be checked from and the latest results of those turned on.
     * @param domainUuid Site domain UUID.
     */
    listRegions(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteRegions>;
    /**
     * Replace the places a domain is checked from; it starts with every place on, and an empty list turns them
     * off.
     * @param domainUuid Site domain UUID.
     */
    setRegions(domainUuid: string, body: SiteRegionsRequest, options?: CompanyRequestOptions): Promise<SiteRegions>;
    /**
     * Queue a one-off check of a verified domain from every country.
     * @param domainUuid Site domain UUID.
     */
    requestRegionCheck(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteRegionRun>;
    /**
     * Get a domain's latest one-off check of its website, DNS and mail ports from every country Custd checks
     * from.
     * @param domainUuid Site domain UUID.
     */
    getRegionCheck(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteRegionRun>;
    /**
     * List the certificates a domain has served, newest first.
     * @param domainUuid Site domain UUID.
     */
    getCertificateHistory(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteCertificateHistory>;
    /**
     * Read the Site's private status page configuration and publication state.
     * @param domainUuid Site domain UUID.
     */
    getStatusPageSettings(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteStatusPageSettings>;
    /**
     * Publish selected verified domains on the Site's public status page.
     * @param domainUuid A domain belonging to the Site of the selected components.
     */
    publishStatusPage(domainUuid: string, body: SiteStatusPageDraft, options?: CompanyRequestOptions): Promise<SiteStatusPagePublication>;
    /**
     * Close the Site's public status page.
     * @param domainUuid Site domain UUID.
     */
    unpublishStatusPage(domainUuid: string, options?: CompanyRequestOptions): Promise<void>;
    /**
     * Privately preview the public status of selected verified domains from the same Site.
     * @param domainUuid A domain belonging to the Site of the selected components.
     */
    previewStatusPage(domainUuid: string, body: SiteStatusPageDraft, options?: CompanyRequestOptions): Promise<SiteStatusPage>;
    /**
     * Post a customer-written update to the published status page.
     * @param domainUuid A domain belonging to the Site with the status page.
     */
    postStatusPageUpdate(domainUuid: string, body: SiteStatusUpdateRequest, options?: CompanyRequestOptions): Promise<SiteStatusUpdateHistory>;
    /**
     * Get a domain's client report: uptime, certificate, speed, search and what to fix.
     * @param domainUuid Site domain UUID.
     */
    getReport(domainUuid: string, options?: SiteReportRequestOptions): Promise<SiteReport>;
    /**
     * Create a link that opens the domain's report without a login.
     * @param domainUuid Site domain UUID.
     */
    createReportShare(domainUuid: string, body?: SiteReportShareRequest, options?: CompanyRequestOptions): Promise<SiteReportShareCreated>;
    /**
     * List a domain's live report share links.
     * @param domainUuid Site domain UUID.
     */
    listReportShares(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteReportShareList>;
    /**
     * Revoke a report share link.
     * @param domainUuid Site domain UUID.
     * @param shareUuid Share link UUID.
     */
    revokeReportShare(domainUuid: string, shareUuid: string, options?: CompanyRequestOptions): Promise<void>;
    /**
     * Build the domain's report now and save it under a name.
     * @param domainUuid Site domain UUID.
     */
    saveReport(domainUuid: string, body: SavedSiteReportRequest, options?: CompanyRequestOptions): Promise<SavedSiteReport>;
    /**
     * List a domain's saved reports, newest first.
     * @param domainUuid Site domain UUID.
     */
    listSavedReports(domainUuid: string, options?: CompanyRequestOptions): Promise<SavedSiteReportList>;
    /**
     * Get a saved report and its stored content.
     * @param domainUuid Site domain UUID.
     * @param reportUuid Saved report UUID.
     */
    getSavedReport(domainUuid: string, reportUuid: string, options?: CompanyRequestOptions): Promise<SavedSiteReport>;
    /**
     * Rebuild a saved report now, keeping its address and share links.
     * @param domainUuid Site domain UUID.
     * @param reportUuid Saved report UUID.
     */
    replaceSavedReport(domainUuid: string, reportUuid: string, body: SavedSiteReportRequest, options?: CompanyRequestOptions): Promise<SavedSiteReport>;
    /**
     * Delete a saved report and revoke every link that opens it.
     * @param domainUuid Site domain UUID.
     * @param reportUuid Saved report UUID.
     */
    deleteSavedReport(domainUuid: string, reportUuid: string, options?: CompanyRequestOptions): Promise<void>;
    /**
     * Export a domain's Site Insights data.
     * @param domainUuid Site domain UUID.
     */
    getExport(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteInsightsExport>;
    /**
     * Page a domain's stored daily search metrics.
     * @param domainUuid Site domain UUID.
     */
    listExportSearchMetrics(domainUuid: string, query?: SiteSearchMetricsQuery, options?: CompanyRequestOptions): Promise<SiteSearchMetricPage>;
    /**
     * Get a domain's search clicks, impressions and positions with their source and coverage.
     * @param domainUuid Site domain UUID.
     * @param days Window length in days; default 28. 1 to 90.
     */
    getSearchPerformance(domainUuid: string, days?: number, options?: SiteSearchPerformanceOptions): Promise<SiteSearchPerformance>;
    /**
     * Ask Google Search Console how one URL stands in its index.
     * @param domainUuid Site domain UUID.
     * @param url An http or https URL on the domain's own host.
     */
    requestSearchInspection(domainUuid: string, url: string, options?: CompanyRequestOptions): Promise<SiteSearchInspection>;
    /**
     * List a domain's recent Search Console URL inspections and per-domain index-status summary.
     * @param domainUuid Site domain UUID.
     */
    listSearchInspections(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteSearchInspectionList>;
    /**
     * Queue Search Console URL inspections for a domain's known sitemap URLs inside the daily limit.
     * @param domainUuid Site domain UUID.
     */
    requestSearchSitemapInspections(domainUuid: string, options?: CompanyRequestOptions): Promise<SiteSearchSitemapInspections>;
    /**
     * Page through a domain's imported search pages, queries, countries or devices.
     * @param domainUuid Site domain UUID.
     */
    listSearchRows(domainUuid: string, query?: SiteSearchRowsQuery, options?: CompanyRequestOptions): Promise<SiteSearchRowPage>;
    /**
     * Connect a domain to Google Search Console or Bing Webmaster Tools.
     * @param domainUuid Site domain UUID.
     * @param provider Search data provider.
     */
    connectSearch(domainUuid: string, provider: SiteSearchProvider, body: SiteSearchConnectionRequest, options?: CompanyRequestOptions): Promise<SiteSearchConnection>;
    /**
     * Disconnect a provider and delete its imported numbers.
     * @param domainUuid Site domain UUID.
     * @param provider Search data provider.
     */
    disconnectSearch(domainUuid: string, provider: SiteSearchProvider, options?: CompanyRequestOptions): Promise<void>;
    /**
     * Retry a failing search import now.
     * @param domainUuid Site domain UUID.
     * @param provider Search data provider.
     */
    retrySearchImport(domainUuid: string, provider: SiteSearchProvider, options?: CompanyRequestOptions): Promise<SiteSearchConnection>;
    /**
     * Get a domain's busiest search pages with the analytics goals each lands.
     * @param domainUuid Site domain UUID.
     * @param goal Goal event types, one to five, such as signup. 1 to 5 items.
     * @param days Days the read covers, ending today; default 28. 1 to 90.
     */
    getSearchValue(domainUuid: string, goal: string[], days?: number, options?: CompanyRequestOptions): Promise<SiteSearchValue>;
    /**
     * Get the searches one page shows for, with title options and pages that could link to it.
     * @param domainUuid Site domain UUID.
     * @param url The page's absolute URL, as the findings name it.
     */
    getPageSearchQueries(domainUuid: string, url: string, options?: CompanyRequestOptions): Promise<SitePageSearchQueries>;
    /**
     * Get a domain's tracked keywords with their ranking URL and position per day.
     * @param domainUuid Site domain UUID.
     * @param days Window length in days; default 28. 1 to 90.
     */
    getRankings(domainUuid: string, days?: number, options?: CompanyRequestOptions): Promise<SiteRankings>;
    /**
     * Start tracking a keyword of a domain in one country and device.
     * @param domainUuid Site domain UUID.
     */
    trackKeyword(domainUuid: string, body: SiteTrackKeywordRequest, options?: CompanyRequestOptions): Promise<SiteTrackedKeyword>;
    /**
     * Pause or resume a tracked keyword and set its alert position.
     * @param domainUuid Site domain UUID.
     * @param keywordUuid Tracked keyword UUID.
     */
    updateTrackedKeyword(domainUuid: string, keywordUuid: string, body: SiteTrackedKeywordUpdate, options?: CompanyRequestOptions): Promise<SiteTrackedKeyword>;
    /**
     * Stop tracking a keyword and delete its observations.
     * @param domainUuid Site domain UUID.
     * @param keywordUuid Tracked keyword UUID.
     */
    untrackKeyword(domainUuid: string, keywordUuid: string, options?: CompanyRequestOptions): Promise<void>;
    /**
     * Get a domain's IndexNow key, its check and its latest submissions.
     * @param domainUuid Site domain UUID.
     */
    getIndexNow(domainUuid: string, options?: CompanyRequestOptions): Promise<IndexNowState>;
    /**
     * Give a verified domain an IndexNow key, or keep the one it has.
     * @param domainUuid Site domain UUID.
     */
    enableIndexNow(domainUuid: string, options?: CompanyRequestOptions): Promise<IndexNowState>;
    /**
     * Delete a domain's IndexNow key and its submissions.
     * @param domainUuid Site domain UUID.
     */
    disableIndexNow(domainUuid: string, options?: CompanyRequestOptions): Promise<void>;
    /**
     * Submit changed URLs of a domain to IndexNow.
     * @param domainUuid Site domain UUID.
     */
    submitIndexNow(domainUuid: string, body: IndexNowSubmissionRequest, options?: CompanyRequestOptions): Promise<IndexNowSubmission>;
    /**
     * Check now that the site serves its IndexNow key file.
     * @param domainUuid Site domain UUID.
     */
    verifyIndexNowKey(domainUuid: string, options?: CompanyRequestOptions): Promise<IndexNowState>;
    /** Get which search providers this deployment imports from. */
    getSearchAccount(options?: CompanyRequestOptions): Promise<SiteSearchAccount>;
    /** Get whether the tenant has joined the shared search pool. */
    getSearchPool(options?: CompanyRequestOptions): Promise<SearchPoolSetting>;
    /**
     * Join or leave the shared search pool.
     * @param joined true joins the pool, false leaves it.
     * @param termsVersion Required to join: the current terms version, accepted for the organisation.
     */
    setSearchPool(joined: boolean, termsVersion?: string, options?: CompanyRequestOptions): Promise<SearchPoolSetting>;
    /**
     * Read the shared search pool's demand and position bands per query.
     * @param search Only queries containing this text. At most 100 characters.
     * @param limit At most this many queries; default 50. 1 to 200.
     */
    listSearchPoolQueries(search?: string, limit?: number, options?: CompanyRequestOptions): Promise<SearchPoolQueryPage>;
    /**
     * List the topics competitors publish pages about that the Site does not cover.
     * @param siteUuid The Site; a site-bound credential may omit it.
     * @param seed Keep only competitor pages about this term. At most 100 characters.
     */
    getContentGap(siteUuid?: string, seed?: string, options?: CompanyRequestOptions): Promise<SiteContentGap>;
    /**
     * Cluster one saved keyword list with the Site's own search numbers.
     * @param name The keyword list's name.
     * @param siteUuid The Site; a site-bound credential may omit it.
     */
    getKeywordClusters(name: string, siteUuid?: string, options?: CompanyRequestOptions): Promise<SiteKeywordClusters>;
    /**
     * List a Site's saved keyword lists.
     * @param siteUuid The Site; a site-bound credential may omit it.
     */
    listKeywordLists(siteUuid?: string, options?: CompanyRequestOptions): Promise<SiteKeywordLists>;
    /**
     * Create or replace a Site's named keyword list.
     * @param siteUuid The Site; a site-bound credential may omit it.
     */
    saveKeywordList(body: SiteKeywordListRequest, siteUuid?: string, options?: CompanyRequestOptions): Promise<SiteKeywordList>;
    /**
     * Delete a Site's named keyword list.
     * @param name The keyword list's name.
     * @param siteUuid The Site; a site-bound credential may omit it.
     */
    deleteKeywordList(name: string, siteUuid?: string, options?: CompanyRequestOptions): Promise<void>;
    /**
     * Get Wikipedia pageview trends for a Site's brand names and seed terms.
     * @param siteUuid The Site; a site-bound credential may omit it.
     */
    getTopicTrends(siteUuid?: string, options?: CompanyRequestOptions): Promise<SiteTopicTrends>;
    /**
     * Get recent public trends matching a Site's saved terms.
     * @param siteUuid The Site; a site-bound credential may omit it.
     */
    getRegionalTrends(siteUuid?: string, options?: CompanyRequestOptions): Promise<SiteRegionalTrends>;
    /**
     * Get who links to one of a Site's domains, by source, with lost links since last quarter.
     * @param domain One of the Site's own or competitor domains.
     * @param siteUuid The Site; a site-bound credential may omit it.
     */
    getReferringDomains(domain: string, siteUuid?: string, options?: CompanyRequestOptions): Promise<SiteReferringDomains>;
    /**
     * Get a Site's own and competitor domains with their inventory and Tranco band.
     * @param siteUuid The Site; a site-bound credential may omit it.
     */
    getWebDomains(siteUuid?: string, options?: CompanyRequestOptions): Promise<SiteWebDomains>;
    /**
     * Page through one domain's page URLs with their sources and seen days.
     * @param domain One of the Site's own or competitor domains.
     */
    listWebPages(domain: string, query?: SiteWebPagesQuery, options?: CompanyRequestOptions): Promise<SiteWebPages>;
}
