<?php

declare(strict_types=1);

namespace HaakCo\Custd;

final class CustdClient
{
    /**
     * Released SDK version. scripts/check-sdk-version-identity.sh asserts it
     * equals VERSION and scripts/bump-version.sh updates it, so a release cannot
     * leave it behind.
     */
    public const VERSION = "3.233.0";

    /** Product named in X-Custd-Sdk. The Laravel and WordPress wrappers override it. */
    public const PRODUCT = "php";

    private string $baseUrl;
    /** Process default environment for events that do not declare their own. */
    private string $environment;
    private ?string $token;
    /** @var array<string, mixed>|null */
    private ?array $oauthOptions;
    /** @var array{token:string, expires_at:int}|null */
    private ?array $oauthToken = null;
    /** @var array<string, mixed> */
    private array $retryOptions;
    /** @var array<string, mixed>|null */
    private ?array $batchOptions;
    private bool $compressionEnabled;
    private int $compressionThresholdBytes;
    private bool $queueEnabled;
    private QueueStore $queueStore;
    /** @var array<int, array<string, mixed>> */
    private array $queue;
    private int $maxQueueSize;
    /** @var callable|null */
    private $httpClient;
    /** @var callable|null */
    private $adminHttpClient;
    /** Product named in X-Custd-Sdk for this instance. */
    private string $product;
    /** The company a system administrator's cleanup jobs act for; null uses the credential's own. */
    private ?string $actingCompanySlug;
    private string $environmentId;
    private string $issuer;
    private string $applicationAudience;
    private string $applicationNativeAudience;
    private string $errorWriteKey;
    private string $jwksUrl;
    /** @var null|callable(string):array{status:int, body:string} */
    private mixed $jwksHttpClient;

    /** @var list<string> */
    private const REQUIRED_ENV_VARS = [
        "CUSTD_API_URL",
        "CUSTD_TOKEN_URL",
        "CUSTD_API_AUDIENCE",
        "CUSTD_APP_CLIENT_ID",
        "CUSTD_APP_CLIENT_SECRET",
        "CUSTD_ENVIRONMENT_ID",
    ];

    /**
     * @param array<string, mixed> $options Client options:
     *     - `retry`: array<string, mixed> — Retry policy. Keys are merged
     *       SHALLOWLY against the defaults below using `array_merge`, which
     *       means any key the caller supplies REPLACES the default for that
     *       key wholesale. In particular `retry_statuses` is NOT deep-merged.
     *         - `max_attempts` (int, default 3)
     *         - `base_delay_ms` (int, default 200)
     *         - `max_delay_ms` (int, default 2000)
     *         - `jitter` (float, default 0.2)
     *         - `retry_statuses` (int[], default [408, 429, 500, 502, 503, 504])
     *           — REPLACES the defaults wholesale when provided. To extend the
     *           default set, the caller MUST pass the full list (e.g.
     *           `[408, 429, 500, 502, 503, 504, 522]`). Passing only `[503]`
     *           means a 500 response surfaces as a non-retryable
     *           `\RuntimeException` instead of being retried. This is
     *           regression-tested by `testCustomRetryStatusesReplacesDefaults`
     *           and `testDefaultRetryStatusesIncludes500_502_504`.
     *         - `sleeper` (callable(int $delayMs): void, default null) — backoff
     *           sleep strategy. By default the retry loop blocks the current
     *           thread via `usleep`. Synchronous callers (e.g. a WordPress
     *           request hook) can stall page render while retrying, so they
     *           may pass a non-blocking sleeper — e.g. a no-op
     *           `static fn (int $ms) => null` to retry immediately without
     *           blocking. Regression-tested by `RetryBackoffTest`.
     *     - `batch`: array{max_batch_size:int}|null
     *     - `compression`: array{enabled?:bool, threshold_bytes?:int} — gzip
     *       request-body compression on the batch send path (`/api/v1/events/batch`).
     *       The custd ingest server decodes `Content-Encoding: gzip`. Enabled by
     *       default; when the serialized JSON body is at least `threshold_bytes`
     *       (default 1024) the body is gzipped (zlib level 6, no PECL needed) and
     *       `Content-Encoding: gzip` is set. Smaller bodies are sent raw. Set
     *       `enabled` to false to always send raw bytes. zstd is a documented
     *       follow-up and is intentionally not implemented here.
     *     - `queue`: array{enabled?:bool, store?:QueueStore, max_size?:int}
     *     - `http_client`: callable|null Custom HTTP transport. When provided,
     *       it receives `(string $url, array|string $payload, string $token,
     *       array<string, string> $headers, string $method)`. A callback MAY
     *       declare only the first three; PHP ignores the extra arguments.
     *       `$headers` is empty on the JSON event paths and `$method` is the
     *       HTTP method the request uses.
     *       It MUST return `array{status:int, body:string}`. The status is
     *       translated the same way as the built-in curl path: a status in
     *       `retry["retry_statuses"]` raises {@see RetryableException}, any
     *       other `>= 400` raises a `\RuntimeException`. The callable MAY
     *       throw `RetryableException` directly to force a retry without a
     *       status code (e.g. transport error). On a raw line upload
     *       ({@see ingestRawLines}) a thrown `RetryableException` is surfaced
     *       as {@see RawAcceptanceUnknownException} (no replay); the non-raw
     *       paths keep the retry semantics. Raw line uploads send a raw string
     *       payload and pass the request headers (including `X-Parser-UUID`
     *       and the raw content type) as that fourth argument; a callback that
     *       declares only three parameters cannot observe the parser binding.
     *     - `acting_company_slug`: string|null The company a system
     *       administrator's billing calls and ingest-api cleanup jobs act for.
     *       {@see storefronts()} sends it as the `companySlug` query, and the
     *       cleanup-job calls send it as `X-Custd-Effective-Company`; unset,
     *       the credential's own company applies.
     *     - `admin_http_client`: callable|null Custom admin HTTP transport.
     *       When provided, it receives
     *       `(string $method, string $url, array|string|null $body, string $token, array<string, string> $headers)`
     *       and MUST return `array{status:int, body:string}`. `$body` is the
     *       JSON request as an array, except on the two auth-project uploads
     *       (release files and the brand logo), which pass the encoded bytes as
     *       a string with their `Content-Type` in `$headers`. The headers are
     *       otherwise empty unless a request option needs an extra header;
     *       existing four-argument callbacks remain valid.
     */
    public function __construct(string $baseUrl, ?string $token = null, array $options = [])
    {
        $this->baseUrl = rtrim($baseUrl, "/");
        self::assertSecureOrLocalHttp($this->baseUrl, "baseUrl");
        // One credential serves every environment, so this is the process
        // default for events that do not declare their own.
        self::validateEnvironmentValue((string) ($options["environment"] ?? ""));
        $this->environment = isset($options["environment"]) ? (string) $options["environment"] : "";
        $this->token = $token;
        $this->oauthOptions = $options["oauth"] ?? null;
        if ($this->oauthOptions !== null) {
            self::assertSecureOrLocalHttp((string) ($this->oauthOptions["token_url"] ?? ""), "tokenUrl");
        } elseif ($this->token === null || $this->token === "") {
            throw new \InvalidArgumentException("custd: token or oauth config is required");
        }
        $this->retryOptions = array_merge([
            "max_attempts" => 3,
            "base_delay_ms" => 200,
            "max_delay_ms" => 2000,
            "jitter" => 0.2,
            "retry_statuses" => [408, 429, 500, 502, 503, 504],
            "sleeper" => null,
        ], $options["retry"] ?? []);
        $this->batchOptions = $options["batch"] ?? null;
        $this->compressionEnabled = (bool) ($options["compression"]["enabled"] ?? true);
        $this->compressionThresholdBytes = (int) ($options["compression"]["threshold_bytes"] ?? 1024);
        $this->queueEnabled = $options["queue"]["enabled"] ?? ($this->batchOptions !== null);
        $this->queueStore = $options["queue"]["store"] ?? new MemoryQueueStore();
        $this->queue = $this->queueEnabled ? $this->queueStore->load() : [];
        $this->maxQueueSize = $options["queue"]["max_size"] ?? 1000;
        $this->httpClient = $options["http_client"] ?? null;
        $this->adminHttpClient = $options["admin_http_client"] ?? null;
        $this->product = self::normalizeProduct($options["product"] ?? self::PRODUCT);
        $acting = trim((string) ($options["acting_company_slug"] ?? ""));
        $this->actingCompanySlug = $acting === "" ? null : $acting;
        $this->environmentId = trim((string) ($options["environment_id"] ?? ""));
        $this->issuer = trim((string) ($options["issuer"] ?? ""));
        $this->applicationAudience = trim((string) ($options["application_audience"] ?? ""));
        $this->applicationNativeAudience = trim((string) ($options["application_native_audience"] ?? ""));
        $this->errorWriteKey = trim((string) ($options["error_write_key"] ?? ""));
        $this->jwksUrl = trim((string) ($options["jwks_url"] ?? ""));
        $this->jwksHttpClient = is_callable($options["jwks_http_client"] ?? null)
            ? $options["jwks_http_client"]
            : null;
    }

    /**
     * Build an application server client from the standard `CUSTD_*` environment variables.
     *
     * Names every missing required variable in a single InvalidArgumentException so deployment
     * drift is immediately actionable.
     *
     * @param array<string, mixed>|null $env Optional env map; null reads $_ENV, $_SERVER, and getenv().
     * @param array<string, mixed> $options Optional transport/client overrides (http_client, admin_http_client, jwks_http_client, oauth_transport, product, retry, batch, queue).
     */
    public static function fromEnvironment(?array $env = null, array $options = []): self
    {
        $read = static function (string $name) use ($env): string {
            if ($env !== null) {
                $value = $env[$name] ?? "";
                return is_scalar($value) ? trim((string) $value) : "";
            }
            if (isset($_ENV[$name]) && is_scalar($_ENV[$name])) {
                return trim((string) $_ENV[$name]);
            }
            if (isset($_SERVER[$name]) && is_scalar($_SERVER[$name])) {
                return trim((string) $_SERVER[$name]);
            }
            $raw = getenv($name);
            return is_string($raw) ? trim($raw) : "";
        };

        $missing = [];
        $values = [];
        foreach (self::REQUIRED_ENV_VARS as $name) {
            $value = $read($name);
            if ($value === "") {
                $missing[] = $name;
            }
            $values[$name] = $value;
        }
        if ($missing !== []) {
            throw new \InvalidArgumentException(
                "custd: missing required environment variables: " . implode(", ", $missing)
            );
        }

        $oauth = [
            "client_id" => $values["CUSTD_APP_CLIENT_ID"],
            "client_secret" => $values["CUSTD_APP_CLIENT_SECRET"],
            "token_url" => $values["CUSTD_TOKEN_URL"],
            "audience" => $values["CUSTD_API_AUDIENCE"],
        ];
        if (is_callable($options["oauth_transport"] ?? null)) {
            $oauth["transport"] = $options["oauth_transport"];
        }
        unset($options["oauth_transport"]);

        $clientOptions = array_merge($options, [
            "oauth" => $oauth,
            "environment_id" => $values["CUSTD_ENVIRONMENT_ID"],
            "issuer" => $read("CUSTD_ISSUER"),
            "application_audience" => $read("CUSTD_APPLICATION_AUDIENCE"),
            "application_native_audience" => $read("CUSTD_APPLICATION_NATIVE_AUDIENCE"),
            "error_write_key" => $read("CUSTD_ERROR_WRITE_KEY"),
            "jwks_url" => $read("CUSTD_JWKS_URL"),
        ]);

        return new self($values["CUSTD_API_URL"], null, $clientOptions);
    }

    /** Application server façade grouping environmentId, files, notifications, realtime, processing, audit, usage, authority, and verifier(). */
    public function app(): App\Client
    {
        return new App\Client(
            $this,
            environmentId: $this->environmentId,
            issuer: $this->issuer,
            applicationAudience: $this->applicationAudience,
            applicationNativeAudience: $this->applicationNativeAudience,
            jwksUrl: $this->jwksUrl,
            jwksHttpClient: $this->jwksHttpClient,
        );
    }

    public function environmentId(): string
    {
        return $this->environmentId;
    }

    public function errorWriteKey(): string
    {
        return $this->errorWriteKey;
    }

    /**
     * The X-Custd-Sdk product reaches Custd as recorded metadata, so it stays a
     * lowercase token rather than carrying caller-controlled text.
     */
    private static function normalizeProduct(mixed $product): string
    {
        $value = is_string($product) ? $product : "";
        if (preg_match('/^[a-z][a-z0-9-]{0,31}$/', $value) !== 1) {
            throw new \InvalidArgumentException("custd: product must be a lowercase token");
        }

        return $value;
    }

    public function adminCampaignEmailRevisions(): Admin\CampaignEmailRevisionClient
    {
        return new Admin\CampaignEmailRevisionClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminTenants(): Admin\TenantClient
    {
        return new Admin\TenantClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminOAuthClients(): Admin\OAuthClient
    {
        return new Admin\OAuthClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminSites(): Admin\SiteClient
    {
        return new Admin\SiteClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminSiteDomains(): Admin\SiteDomainClient
    {
        return new Admin\SiteDomainClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    /** The tenant's event schemas on the schema registry (/api/v1/schemas). */
    public function schemas(): Schemas\Client
    {
        return new Schemas\Client($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminMeasurementProjects(): Admin\MeasurementProjectClient
    {
        return new Admin\MeasurementProjectClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminWorkflowTimings(): Admin\WorkflowTimingClient
    {
        return new Admin\WorkflowTimingClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminMeasurementPredictions(): Admin\PredictionClient
    {
        return new Admin\PredictionClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminTenantStorage(): Admin\TenantStorageClient
    {
        return new Admin\TenantStorageClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminSubjectExports(): Admin\SubjectExportClient
    {
        return new Admin\SubjectExportClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminPrivacyErasures(): Admin\PrivacyErasureClient
    {
        return new Admin\PrivacyErasureClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminRetention(): Admin\RetentionClient
    {
        return new Admin\RetentionClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminOffboarding(): Admin\OffboardingClient
    {
        return new Admin\OffboardingClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminDataLabels(): Admin\DataLabelClient
    {
        return new Admin\DataLabelClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminDataScopes(): Admin\DataScopeClient
    {
        return new Admin\DataScopeClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminReportingPacks(): Admin\ReportingPackClient
    {
        return new Admin\ReportingPackClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    /**
     * Read current application authority, not merely HTTP success. This operation
     * needs only the application token; never send the client's platform token,
     * mint a machine token, or attach an owning-user header to this request.
     * Consumers still validate signature, issuer, audience, group and freshness.
     */
    public function checkApplicationAuthority(Auth\ApplicationAuthorityRequest $request): Auth\ApplicationAuthorityDecision
    {
        return Auth\ApplicationAuthorityDecision::fromPayload(Admin\Http::requestStructured(
            $this->baseUrl,
            $request->accessToken,
            $this->adminHttpClient,
            "POST",
            "/oauth/authority-check",
            $request->toPayload(),
            "",
        ));
    }

    public function adminTimePlans(): Admin\TimePlanClient
    {
        return new Admin\TimePlanClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminAudit(): Admin\AuditClient
    {
        return new Admin\AuditClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminUsage(): Admin\UsageClient
    {
        return new Admin\UsageClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminAuthProjects(): Admin\AuthProjectClient
    {
        return new Admin\AuthProjectClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminUsers(): Admin\UserClient
    {
        return new Admin\UserClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminImpersonation(): Admin\ImpersonationClient
    {
        return new Admin\ImpersonationClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminMachineAccess(): Admin\MachineAccessClient
    {
        return new Admin\MachineAccessClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminClientSetup(): Admin\ClientSetupClient
    {
        return new Admin\ClientSetupClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminStorage(): Admin\StorageClient
    {
        return new Admin\StorageClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminOAuthClientAdmissions(): Admin\OAuthClientAdmissionClient
    {
        return new Admin\OAuthClientAdmissionClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminProtectedDomains(): Admin\ProtectedDomainClient
    {
        return new Admin\ProtectedDomainClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function protectedDomainSync(): Admin\ProtectedDomainSyncClient
    {
        return new Admin\ProtectedDomainSyncClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminDomains(): Admin\CompanyDomainClient
    {
        return new Admin\CompanyDomainClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminDomainReleases(): Admin\DomainReleaseClient
    {
        return new Admin\DomainReleaseClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminMeasurementWork(): Admin\MeasurementWorkClient
    {
        return new Admin\MeasurementWorkClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function measurement(): Analytics\MeasurementClient
    {
        return new Analytics\MeasurementClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminTimePlanOperations(): Admin\TimePlanOperationsClient
    {
        return new Admin\TimePlanOperationsClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminUncertaintyModels(): Admin\UncertaintyModelClient
    {
        return new Admin\UncertaintyModelClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminCompanyRoles(): Admin\CompanyRoleClient
    {
        return new Admin\CompanyRoleClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminSuperusers(): Admin\SuperuserClient
    {
        return new Admin\SuperuserClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminReportingGenerations(): Admin\ReportingGenerationClient
    {
        return new Admin\ReportingGenerationClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function reportingData(): Reporting\DashboardDataClient
    {
        return new Reporting\DashboardDataClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminAccountingEvidence(): Admin\AccountingEvidenceClient
    {
        return new Admin\AccountingEvidenceClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function analyticsReads(): Analytics\ReadClient
    {
        return new Analytics\ReadClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminOperations(): Admin\OperationsClient
    {
        return new Admin\OperationsClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminSchemaActions(): Admin\SchemaActionClient
    {
        return new Admin\SchemaActionClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminEventConfig(): Admin\EventConfigClient
    {
        return new Admin\EventConfigClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminEnvironmentPolicy(): Admin\EnvironmentPolicyClient
    {
        return new Admin\EnvironmentPolicyClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminPrivacy(): Admin\PrivacyClient
    {
        return new Admin\PrivacyClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminErrorIssues(): Admin\ErrorIssueClient
    {
        return new Admin\ErrorIssueClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminSystemUsage(): Admin\SystemUsageClient
    {
        return new Admin\SystemUsageClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function storefronts(): Storefront\Client
    {
        return new Storefront\Client(
            $this->baseUrl,
            fn (): string => $this->authToken(),
            $this->adminHttpClient,
            $this->actingCompanySlug,
        );
    }

    public function appHosting(): AppHosting\Client
    {
        return new AppHosting\Client($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminMCPApprovals(): Admin\MCPApprovalClient
    {
        return new Admin\MCPApprovalClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminEmailRelay(): Admin\EmailRelayClient
    {
        return new Admin\EmailRelayClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminNotifications(): Admin\NotificationClient
    {
        return new Admin\NotificationClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminCampaignEmail(): Admin\CampaignEmailClient
    {
        return new Admin\CampaignEmailClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    /**
     * Operate the tenant's stored events on ingest-api. The `acting_company_slug` option is sent
     * as X-Custd-Effective-Company on the cleanup-job calls only,
     * where ingest-api reads a system administrator's tenant; no other ingest call carries it.
     */
    public function ingestOperations(): Ingest\OperationsClient
    {
        return new Ingest\OperationsClient(
            $this->baseUrl,
            fn (): string => $this->authToken(),
            $this->adminHttpClient,
            $this->actingCompanySlug,
        );
    }

    public function adminManagedAudit(): Admin\ManagedAuditClient
    {
        return new Admin\ManagedAuditClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function adminApps(): Admin\AppClient
    {
        return new Admin\AppClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    /** Private files, download grants, quotas, bulk imports, and client-facing S3 buckets (/api/v1/files). */
    public function files(): Files\Client
    {
        return new Files\Client($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    /** App-scoped transactional email/SMS templates, provider settings, and deliveries (/v1/app-notifications). */
    public function appNotifications(): AppNotifications\Client
    {
        return new AppNotifications\Client($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    /** Bank statements, the payments in them, and the invoices they settle (/api/v1/accounting). */
    public function accounting(): Accounting\Client
    {
        return new Accounting\Client($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    /** Durable workflows: Custd calls your app for each step and decides what comes next (/api/v1/workflows). */
    public function workflows(): Workflows\Client
    {
        return new Workflows\Client($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    /** App reviews: your app asks for a decision, and a person or a program decides (/api/v1/reviews). */
    public function reviews(): Reviews\Client
    {
        return new Reviews\Client($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    /** Metric and log alert rules, active alerts, transition history, quiet times and silences (/api/v1/alerts). */
    public function alerts(): Alerts\Client
    {
        return new Alerts\Client($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    /** Saved and built-in operational dashboards, panel queries and read-only share links (/api/v1/dashboards). */
    public function dashboards(): Dashboards\Client
    {
        return new Dashboards\Client($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    /** Write-only project environment secrets and consumer bindings (/api/v1/project-secrets). */
    public function projectSecrets(): ProjectSecrets\Client
    {
        return new ProjectSecrets\Client($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    /** Support Desk staff/admin client and environment-scoped client factory (/api/v1/support). */
    public function support(): Support\Client
    {
        return new Support\Client($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    /** The signed-in company's own help tickets with Custd (/api/v1/account/help/tickets). */
    public function accountHelp(): Support\AccountHelpClient
    {
        return new Support\AccountHelpClient($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    /** Client-server Support Desk client keyed to one project environment UUID. */
    public function supportEnvironment(string $environmentUuid): Support\EnvironmentClient
    {
        return $this->support()->environment($environmentUuid);
    }

    /**
     * The signed-in application user's own profile, reached with that user's application access
     * token alone; this client's credential is never sent.
     *
     * @param string|callable():string $accessToken
     */
    public function appProfile(string|callable $accessToken): App\AppProfileClient
    {
        return new App\AppProfileClient($this->baseUrl, $accessToken, $this->adminHttpClient);
    }

    /** The routes that take no client credential, such as a hosted app's discovery document. */
    public function publicReads(): App\PublicReadClient
    {
        return new App\PublicReadClient($this->baseUrl, $this->adminHttpClient);
    }

    public function provisioning(): Provisioning\Client
    {
        return new Provisioning\Client($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    public function reporting(): Reporting\Client
    {
        return new Reporting\Client($this->baseUrl, $this->authToken(), $this->adminHttpClient);
    }

    public function analytics(): Analytics\Client
    {
        return new Analytics\Client($this->baseUrl, $this->authToken(), $this->adminHttpClient);
    }

    public function parsers(): Parsers\Client
    {
        return new Parsers\Client($this->baseUrl, fn (): string => $this->authToken(), $this->adminHttpClient);
    }

    /**
     * Send one event to POST /api/v1/events and return the server's acknowledgement, which must name the sent
     * event; a response that does not raises rather than reporting a delivery that did not happen.
     *
     * @param array<string, mixed> $event
     */
    public function ingestEvent(array $event): Ingest\IngestReceipt
    {
        $event = self::prepareEvent($event);
        self::validateEvent($event);
        $event = self::applyEnvironmentLabel($event, $this->environment);

        $result = $this->sendWithRetry($event);
        $receipt = Ingest\IngestReceipt::fromPayload(Fields::jsonObject(
            json_decode((string) $result["body"], false, flags: JSON_THROW_ON_ERROR),
            "ingest response",
        ));
        if (!$receipt->success || $receipt->eventUuid !== $event["eventUuid"]) {
            throw new \RuntimeException("custd: ingest response does not acknowledge the sent event");
        }

        return $receipt;
    }

    /**
     * Send one browser event to the public collector with a Site's write key (site_pk_...) from
     * one of the Site's allowed origins. This client's own credential is not sent.
     *
     * @param array<string, mixed> $event
     */
    public function collectEvent(array $event, string $writeKey, string $origin): Ingest\CollectReceipt
    {
        $prepared = self::collectorEvents([$event])[0];
        $receipt = Ingest\CollectReceipt::fromPayload($this->collect("/api/v1/collect/events", $prepared, $writeKey, $origin));
        if (!$receipt->success || $receipt->eventUuid !== $prepared["eventUuid"]) {
            throw new \RuntimeException("custd: collector response does not acknowledge the sent event");
        }

        return $receipt;
    }

    /**
     * Send 1 to 1000 browser events to the public collector and return each event's outcome; a
     * partial rejection is a valid answer. The write key and origin are as for {@see collectEvent}.
     *
     * @param list<array<string, mixed>> $events
     */
    public function collectEvents(array $events, string $writeKey, string $origin): Ingest\CollectBatchResult
    {
        $prepared = self::collectorEvents($events);
        $result = Ingest\CollectBatchResult::fromPayload(
            $this->collect("/api/v1/collect/events/batch", ["events" => $prepared], $writeKey, $origin),
        );
        $sent = array_map(static fn (array $event): string => (string) $event["eventUuid"], $prepared);
        $reported = array_map(static fn (Ingest\CollectEventResult $item): string => $item->eventUuid, $result->results);
        sort($sent);
        sort($reported);
        if ($sent !== $reported) {
            throw new \RuntimeException("custd: collector response does not report every sent event");
        }

        return $result;
    }

    /**
     * collectorEvents fills, validates and labels a collector batch as every confirmed send does.
     *
     * @param list<array<string, mixed>> $events
     * @return list<array<string, mixed>>
     */
    private static function collectorEvents(array $events): array
    {
        if ($events === [] || count($events) > 1000) {
            throw new \InvalidArgumentException("custd: a collector batch must contain 1 to 1000 events");
        }
        $prepared = [];
        foreach ($events as $event) {
            $event = self::prepareEvent($event);
            self::validateEvent($event);
            $prepared[] = self::applyEnvironmentLabel($event, "");
        }
        if (count(array_unique(array_column($prepared, "eventUuid"))) !== count($prepared)) {
            throw new \InvalidArgumentException("custd: batch contains duplicate eventUuid");
        }

        return $prepared;
    }

    /** @param array<string, mixed> $payload */
    private function collect(string $path, array $payload, string $writeKey, string $origin): \stdClass
    {
        if (!str_starts_with($writeKey, "site_pk_") || trim($origin) === "") {
            throw new \InvalidArgumentException("custd: the collector needs a site_pk_ write key and an allowed origin");
        }
        $url = $this->baseUrl . $path;
        $headers = ["Origin" => $origin];
        if (is_callable($this->httpClient)) {
            $result = $this->normalizeHttpClientResult(($this->httpClient)($url, $payload, $writeKey, $headers, "POST"));
        } else {
            /** @var array<string, string> $responseHeaders */
            $responseHeaders = [];
            $ch = curl_init($url);
            curl_setopt_array($ch, [
                CURLOPT_CUSTOMREQUEST => "POST",
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_HTTPHEADER => [
                    "Content-Type: application/json",
                    "Authorization: Bearer " . $writeKey,
                    "Origin: " . $origin,
                    "X-Custd-Sdk: " . $this->product . "/" . self::VERSION,
                ],
                CURLOPT_POSTFIELDS => json_encode($payload, JSON_THROW_ON_ERROR),
                CURLOPT_TIMEOUT => 15,
                CURLOPT_HEADERFUNCTION => MetadataRecorder::curlHeaderCollector($responseHeaders),
            ]);
            $response = curl_exec($ch);
            MetadataRecorder::capture($responseHeaders);
            if ($response === false) {
                throw new \RuntimeException("custd: collector request failed: " . curl_error($ch));
            }
            $result = ["status" => (int) curl_getinfo($ch, CURLINFO_HTTP_CODE), "body" => is_string($response) ? $response : ""];
        }
        $body = Admin\Http::successBody($result);

        return Fields::jsonObject($body === null ? null : json_decode($body, false, flags: JSON_THROW_ON_ERROR), "collector response");
    }

    /**
     * Upload raw, line-delimited content for the bound parser.
     *
     * X-Parser-UUID binds the parser exactly as direct collectors do. When the
     * request carries a target, its paired subClient/resource codes are appended
     * as query parameters. The route answers 202 Accepted, so read `processed`
     * and `failed` on the result rather than the status.
     *
     * A local validation failure (a malformed parser UUID, or a partial or
     * malformed target) throws before any request is sent, so nothing landed. A
     * transport failure, an unusable 202 body, or a retryable status raises
     * {@see RawAcceptanceUnknownException}: whether the upload landed is unknown,
     * so it is non-retryable and must not be replayed.
     */
    public function ingestRawLines(RawIngest\RawIngestRequest $request): RawIngest\RawIngestResult
    {
        $url = $this->baseUrl . "/api/v1/raw" . $request->queryString();
        $operationKey = $request->idempotencyKey?->value;
        $result = $this->sendRawRequest($url, $request->content, $request->parserUuid, $operationKey);
        try {
            if ($result["body"] === "") {
                throw new \UnexpectedValueException("custd: raw ingest response body is empty");
            }

            return RawIngest\RawIngestResult::fromPayload(
                Fields::jsonObject(json_decode($result["body"], false, flags: JSON_THROW_ON_ERROR), "raw ingest response")
            );
        } catch (\UnexpectedValueException | \JsonException $error) {
            // The 202 arrived but its body cannot be read, so acceptance is unknown.
            throw new RawAcceptanceUnknownException(
                "custd: raw upload acceptance is unknown; the request may or may not have landed "
                . "and must not be replayed",
                0,
                $error,
                $operationKey,
            );
        }
    }

    /**
     * Send one raw text upload. The parser binding, idempotency key and content
     * type differ from the JSON event path; the transport and status translation
     * are shared.
     *
     * @return array{status:int, body:string}
     */
    private function sendRawRequest(
        string $url,
        string $content,
        string $parserUuid,
        ?string $operationKey = null,
    ): array {
        $headers = [
            "Content-Type" => "text/plain; charset=utf-8",
            "Authorization" => "Bearer " . $this->authToken(),
            "X-Custd-Sdk" => $this->product . "/" . self::VERSION,
            "X-Parser-UUID" => $parserUuid,
        ];
        if ($operationKey !== null && $operationKey !== "") {
            $headers["Idempotency-Key"] = $operationKey;
        }

        if (is_callable($this->httpClient)) {
            $client = $this->httpClient;
            // The documented callback MAY declare a fourth parameter to receive
            // the request headers (name => value). The parser binding, the raw
            // content type and the idempotency key are only transmittable
            // through it.
            try {
                // The callback's documented transport-failure signal is
                // RetryableException, thrown after a submit that may already
                // have landed. A raw upload must not be replayed, so map that
                // one documented signal to the no-replay unknown-acceptance
                // error (preserving the cause); any other exception, including
                // a programming error, propagates unchanged.
                $result = $this->normalizeHttpClientResult($client($url, $content, $this->authToken(), $headers, "POST"));
            } catch (RetryableException $error) {
                throw new RawAcceptanceUnknownException(
                    "custd: raw upload acceptance is unknown; the request may or may not have landed "
                    . "and must not be replayed",
                    0,
                    $error,
                    $operationKey,
                );
            }
            $this->translateRawStatus($result["status"], $result["body"], $operationKey);

            return $result;
        }

        $curlHeaders = [];
        foreach ($headers as $name => $value) {
            $curlHeaders[] = $name . ": " . $value;
        }
        /** @var array<string, string> $responseHeaders */
        $responseHeaders = [];
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => "POST",
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => $curlHeaders,
            CURLOPT_POSTFIELDS => $content,
            CURLOPT_TIMEOUT => 15,
            CURLOPT_HEADERFUNCTION => MetadataRecorder::curlHeaderCollector($responseHeaders),
        ]);
        $response = curl_exec($ch);
        MetadataRecorder::capture($responseHeaders);
        if ($response === false) {
            // A transport failure cannot prove whether the upload landed.
            throw new RawAcceptanceUnknownException(
                "custd: raw upload acceptance is unknown; the request may or may not have landed "
                . "and must not be replayed",
                0,
                new \RuntimeException(curl_error($ch)),
                $operationKey,
            );
        }
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $responseBody = is_string($response) ? $response : "";
        $this->translateRawStatus($status, $responseBody, $operationKey);

        return ["status" => $status, "body" => $responseBody];
    }

    /**
     * translateRawStatus classifies a raw response status. A retryable status
     * does not prove the upload was rejected, so it surfaces as an unknown
     * acceptance rather than a retryable error; a non-retryable status keeps the
     * shared problem error.
     */
    private function translateRawStatus(int $status, string $body, ?string $operationKey = null): void
    {
        if (in_array($status, $this->retryOptions["retry_statuses"], true)) {
            throw new RawAcceptanceUnknownException(
                "custd: raw upload acceptance is unknown; the request may or may not have landed "
                . "and must not be replayed",
                0,
                null,
                $operationKey,
            );
        }
        $this->translateStatus($status, $body);
    }

    /**
     * Record one server-side HTTP endpoint timing observation through the configured track/queue path.
     *
     * @param array<string, mixed> $input
     */
    public function recordHttpEndpointTiming(array $input): void
    {
        $this->track(HttpEndpointTiming::createEvent($input));
    }

    /**
     * @param array<string, mixed> $event
     */
    public function track(array $event): void
    {
        $event = self::prepareEvent($event);
        self::validateEvent($event);
        $event = self::applyEnvironmentLabel($event, $this->environment);

        if (!$this->queueEnabled) {
            $this->sendWithRetry($event);
            return;
        }

        $this->enqueue($event);

        if ($this->batchOptions !== null) {
            $maxBatchSize = $this->batchOptions["max_batch_size"] ?? 0;
            if ($maxBatchSize > 0 && count($this->queue) >= $maxBatchSize) {
                $this->flush();
            }
            return;
        }

        $this->flush();
    }

    public function flush(): void
    {
        $this->flushBatch(true);
    }

    /**
     * Flush the queued batch and return bounded provider outcomes.
     *
     * The existing flush() contract remains exception-based. This seam is
     * for integrations that must distinguish provider acceptance from a
     * local retry after a post-send failure.
     *
     * @return list<array{eventUuid:string,accepted:bool,status:int,errorCode:?string}>
     */
    public function flushWithResults(): array
    {
        return $this->flushBatch(false);
    }

    /**
     * Flush one queued batch.
     *
     * @param bool $validateBatch Whether partial provider rejection should be
     *                            translated into the legacy exception contract.
     * @return list<array{eventUuid:string,accepted:bool,status:int,errorCode:?string}>
     */
    private function flushBatch(bool $validateBatch): array
    {
        if (!$this->queueEnabled || count($this->queue) === 0) {
            return [];
        }

        $maxBatchSize = $this->batchOptions["max_batch_size"] ?? count($this->queue);
        $batch = array_splice($this->queue, 0, $maxBatchSize);

        try {
            $response = $this->sendBatchWithRetry($batch, $validateBatch);
            $outcomes = $validateBatch ? [] : $this->batchOutcomes($batch, $response);
        } catch (\Throwable $err) {
            $this->queue = array_merge($batch, $this->queue);
            $this->queueStore->save($this->queue);
            throw $err;
        }

        $this->queueStore->save($this->queue);
        return $outcomes;
    }

    /**
     * @param array<string, mixed> $event
     */
    private function enqueue(array $event): void
    {
        if (!$this->queueEnabled) {
            return;
        }

        if (count($this->queue) >= $this->maxQueueSize) {
            array_shift($this->queue);
        }

        $this->queue[] = $event;
        $this->queueStore->save($this->queue);
    }

    /**
     * Build an event-producing client directly from a provisioned producer
     * bundle, hiding the OAuth wiring.
     */
    public static function fromProvisionedProducer(Provisioning\ProvisionedProducer $producer): self
    {
        if ($producer->clientSecret === "") {
            throw new \InvalidArgumentException(
                "custd: provisioned producer bundle is missing the client secret"
            );
        }

        return new self($producer->baseUrl, null, [
            "oauth" => [
                "client_id" => $producer->clientId,
                "client_secret" => $producer->clientSecret,
                "token_url" => $producer->tokenUrl,
                "audience" => $producer->audience,
                "scopes" => $producer->scopes,
            ],
        ]);
    }

    /**
     * Return the display-safe view of a provisioned producer bundle, without
     * the client secret, so it is safe to render on dashboards.
     */
    public static function redactedProvisionedProducer(Provisioning\ProvisionedProducer $producer): Provisioning\RedactedProvisionedProducer
    {
        return Provisioning\RedactedProvisionedProducer::fromProducer($producer);
    }

    /**
     * `companySlug` is optional: Custd uses the credential's own company, and refuses a different
     * one. The `acting_company_slug` option does not apply to events.
     *
     * @param array<string, mixed> $event
     */
    public static function validateEvent(array $event): void
    {
        $missing = [];

        foreach ([
            "eventUuid",
            "eventTypeSlug",
            "schemaVersion",
            "timestamp",
            "sessionId",
            "anonymousId",
            "context",
            "payload",
        ] as $key) {
            if (!array_key_exists($key, $event) || $event[$key] === null || $event[$key] === "") {
                $missing[] = $key;
            }
        }

        $deviceType = $event["context"]["device"]["type"] ?? null;
        if ($deviceType === null || $deviceType === "") {
            $missing[] = "context.device.type";
        }

        if (count($missing) > 0) {
            $fields = implode(", ", $missing);
            throw new \InvalidArgumentException("custd: missing required fields: {$fields}");
        }
        self::validateEnvironmentValue((string) ($event["environment"] ?? ""));
        self::validateEventLabels($event);
    }

    /** @param array<string, mixed> $event */
    private static function validateEventLabels(array $event): void
    {
        if (array_key_exists("resolvedLabels", $event) || array_key_exists("vocabularyFingerprint", $event)) {
            throw new \InvalidArgumentException("custd: server-owned label fields are not accepted");
        }
        if (!array_key_exists("labels", $event)) {
            return;
        }
        $labels = $event["labels"];
        if (!is_array($labels) || array_is_list($labels)) {
            throw new \InvalidArgumentException("custd: labels must be an object of strings");
        }
        if (count($labels) > 16) {
            throw new \InvalidArgumentException("custd: labels may contain at most 16 entries");
        }
        foreach ($labels as $key => $value) {
            if (!is_string($key) || strlen($key) > 64 || str_starts_with($key, "custd.") || preg_match('/^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/D', $key) !== 1) {
                throw new \InvalidArgumentException("custd: labels has an invalid key");
            }
            if (!is_string($value) || $value === "" || trim($value) !== $value || strlen($value) > 128) {
                throw new \InvalidArgumentException("custd: labels.{$key} has an invalid value");
            }
        }
    }

    /** Reserved envelope label carrying a declared environment. */
    public const ENVIRONMENT_LABEL_KEY = "custd.environment";

    /** Report-side value for events without a usable environment; not declarable. */
    public const UNCLASSIFIED_ENVIRONMENT = "unclassified";

    /**
     * Checks a declared environment against the contract ingest applies, so a
     * rejected declaration fails locally instead of failing the event at the API.
     */
    public static function validateEnvironmentValue(string $value): void
    {
        if ($value === "") {
            return;
        }
        if (trim($value) !== $value || preg_match('/^[a-z][a-z0-9-]{0,31}$/D', $value) !== 1) {
            throw new \InvalidArgumentException(
                "custd: environment must be lowercase letters, digits and hyphens, at most 32 characters"
            );
        }
        if ($value === self::UNCLASSIFIED_ENVIRONMENT) {
            throw new \InvalidArgumentException("custd: environment 'unclassified' is reserved");
        }
    }

    /**
     * Stamps the effective environment onto the envelope labels: an event-level
     * declaration wins over the client default, and a label the caller already
     * set is never overwritten. Runs after label validation because the label
     * key is reserved.
     *
     * The `environment` key is dropped from the envelope on the way out: ingest
     * treats the envelope field as server-owned and rejects the whole event
     * with `environment is server-owned`, so the reserved label is the only way
     * the declaration reaches Custd.
     *
     * @param array<string, mixed> $event
     * @return array<string, mixed>
     */
    private static function applyEnvironmentLabel(array $event, string $clientEnvironment): array
    {
        $effective = (string) ($event["environment"] ?? "");
        unset($event["environment"]);
        if ($effective === "") {
            $effective = $clientEnvironment;
        }
        if ($effective === "") {
            return $event;
        }
        if (!isset($event["labels"]) || !is_array($event["labels"]) || array_is_list($event["labels"])) {
            $event["labels"] = [];
        }
        if (!array_key_exists(self::ENVIRONMENT_LABEL_KEY, $event["labels"])) {
            $event["labels"][self::ENVIRONMENT_LABEL_KEY] = $effective;
        }
        return $event;
    }

    /**
     * @param array<string, mixed> $input
     * @return array<string, mixed>
     */
    public static function createDogfoodEvent(array $input): array
    {
        $missing = [];
        foreach (["eventTypeSlug", "schemaVersion", "sourceSystem", "sourceCompany", "environment"] as $key) {
            if (!isset($input[$key]) || $input[$key] === "") {
                $missing[] = $key;
            }
        }
        if (count($missing) > 0) {
            throw new \InvalidArgumentException("custd: missing dogfood fields: " . implode(", ", $missing));
        }

        $droppedKeys = [];
        $payload = self::sanitizeDogfoodPayload($input["payload"] ?? [], $droppedKeys);
        if ((bool) ($input["strictPayloadKeys"] ?? false) && count($droppedKeys) > 0) {
            throw new \InvalidArgumentException(
                "custd: dropped dogfood payload keys: " . implode(", ", $droppedKeys)
            );
        }
        $payload["sourceSystem"] = $input["sourceSystem"];
        $payload["sourceCompany"] = $input["sourceCompany"];
        $payload["environment"] = $input["environment"];
        $payload["schemaVersion"] = $input["schemaVersion"];
        if (isset($input["correlationId"]) && $input["correlationId"] !== "") {
            $payload["correlationId"] = $input["correlationId"];
        }

        $event = [
            "eventTypeSlug" => $input["eventTypeSlug"],
            "schemaVersion" => $input["schemaVersion"],
            "timestamp" => gmdate("Y-m-d\\TH:i:s\\Z"),
            "context" => ["device" => ["type" => "server"]],
            "payload" => $payload,
        ];
        if (isset($input["companySlug"]) && $input["companySlug"] !== "") {
            $event["companySlug"] = $input["companySlug"];
        }

        return self::prepareEvent($event);
    }

    /**
     * @param array<string, mixed> $event
     * @return array<string, mixed>
     */
    private static function prepareEvent(array $event): array
    {
        if (!isset($event["eventUuid"]) || $event["eventUuid"] === "") {
            $event["eventUuid"] = self::uuidV4();
        }
        if (!isset($event["sessionId"]) || $event["sessionId"] === "") {
            $event["sessionId"] = self::uuidV4();
        }
        if (!isset($event["anonymousId"]) || $event["anonymousId"] === "") {
            $event["anonymousId"] = self::uuidV4();
        }
        return $event;
    }

    private static function uuidV4(): string
    {
        $bytes = random_bytes(16);
        $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
        $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
    }

    /**
     * @param array<string, mixed> $event
     * @return array<string, mixed>
     */
    private function sendWithRetry(array $event): array
    {
        $attempt = 0;
        $maxAttempts = (int) $this->retryOptions["max_attempts"];

        while (true) {
            $attempt++;
            try {
                return $this->sendRequest($event);
            } catch (RetryableException $err) {
                if ($attempt >= $maxAttempts) {
                    throw $err;
                }
                $this->maybeBackoff($attempt);
            }
        }
    }

    /**
     * @param array<int, array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function sendBatchWithRetry(array $events, bool $validateBatch = true): array
    {
        $attempt = 0;
        $maxAttempts = (int) $this->retryOptions["max_attempts"];

        while (true) {
            $attempt++;
            try {
                return $this->sendBatchRequest($events, $validateBatch);
            } catch (RetryableException $err) {
                if ($attempt >= $maxAttempts) {
                    throw $err;
                }
                $this->maybeBackoff($attempt);
            }
        }
    }

    /**
     * Headers every ingest request carries. The SDK names its own release so
     * Custd can report which versions actually call it. The OAuth token request
     * is deliberately excluded: it goes to the auth server, not the API.
     *
     * @return array<int, string>
     */
    private function requestHeaders(): array
    {
        return [
            "Content-Type: application/json",
            "Authorization: Bearer " . $this->authToken(),
            "X-Custd-Sdk: " . $this->product . "/" . self::VERSION,
        ];
    }

    /**
     * @param array<string, mixed> $event
     * @return array{status:int, body:string}
     */
    private function sendRequest(array $event): array
    {
        if (is_callable($this->httpClient)) {
            // Custom HTTP transport: callable must return
            // array{status:int, body:string}. Apply the same status
            // translation as the curl path so a callable returning a 5xx
            // (instead of throwing) still triggers retry/error semantics.
            $client = $this->httpClient;
            $result = $client($this->baseUrl . "/api/v1/events", $event, $this->authToken(), [], "POST");
            $result = $this->normalizeHttpClientResult($result);
            $this->translateStatus($result["status"], $result["body"]);
            return $result;
        }

        $url = $this->baseUrl . "/api/v1/events";
        $payload = json_encode($event, JSON_THROW_ON_ERROR);

        /** @var array<string, string> $responseHeaders */

        $responseHeaders = [];

        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => "POST",
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => $this->requestHeaders(),
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_TIMEOUT => 15,

            CURLOPT_HEADERFUNCTION => MetadataRecorder::curlHeaderCollector($responseHeaders),
        ]);

        $response = curl_exec($ch);

        MetadataRecorder::capture($responseHeaders);
        if ($response === false) {
            $err = curl_error($ch);
            throw new RetryableException("custd: request failed: {$err}");
        }

        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $responseBody = is_string($response) ? $response : "";
        $this->translateStatus($status, $responseBody);

        return [
            "status" => $status,
            "body" => $responseBody,
        ];
    }

    /**
     * @param array<int, array<string, mixed>> $events
     * @return array{status:int, body:string}
     */
    private function sendBatchRequest(array $events, bool $validateBatch = true): array
    {
        $payload = ["events" => $events];
        $url = $this->baseUrl . "/api/v1/events/batch";

        if (is_callable($this->httpClient)) {
            $client = $this->httpClient;
            $result = $this->normalizeHttpClientResult($client($url, $payload, $this->authToken(), [], "POST"));
            $this->translateStatus($result["status"], $result["body"]);
            if ($validateBatch) {
                $this->translateBatchBody($result);
            }
            return $result;
        }

        $body = json_encode($payload, JSON_THROW_ON_ERROR);
        [$sendBody, $encodingHeaders] = $this->compressBatchBody($body);

        /** @var array<string, string> $responseHeaders */

        $responseHeaders = [];

        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => "POST",
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => array_merge($this->requestHeaders(), $encodingHeaders),
            CURLOPT_POSTFIELDS => $sendBody,
            CURLOPT_TIMEOUT => 15,

            CURLOPT_HEADERFUNCTION => MetadataRecorder::curlHeaderCollector($responseHeaders),
        ]);

        $response = curl_exec($ch);

        MetadataRecorder::capture($responseHeaders);
        if ($response === false) {
            $err = curl_error($ch);
            throw new RetryableException("custd: request failed: {$err}");
        }

        $result = [
            "status" => (int) curl_getinfo($ch, CURLINFO_HTTP_CODE),
            "body" => is_string($response) ? $response : "",
        ];
        $this->translateStatus($result["status"], $result["body"]);
        if ($validateBatch) {
            $this->translateBatchBody($result);
        }
        return $result;
    }

    /**
     * Convert one provider batch response into bounded per-event outcomes.
     *
     * @param array<int, array<string, mixed>> $events
     * @param array{status:int, body:string}   $result
     * @return list<array{eventUuid:string,accepted:bool,status:int,errorCode:?string}>
     */
    private function batchOutcomes(array $events, array $result): array
    {
        $decoded = $result["body"] === "" ? [] : json_decode($result["body"], true);
        $rows = is_array($decoded) && is_array($decoded["results"] ?? null) ? $decoded["results"] : [];
        $topLevelSuccess = !is_array($decoded) || ($decoded["success"] ?? true) !== false;
        $byUuid = [];
        foreach ($rows as $row) {
            if (!is_array($row) || !is_string($row["eventUuid"] ?? null)) {
                continue;
            }
            $byUuid[$row["eventUuid"]] = $row;
        }

        $outcomes = [];
        foreach ($events as $event) {
            $eventUuid = is_string($event["eventUuid"] ?? null) ? $event["eventUuid"] : "";
            $row = $byUuid[$eventUuid] ?? null;
            $accepted = is_array($row) && ($row["success"] ?? $topLevelSuccess) === true;
            $status = is_array($row) && is_int($row["status"] ?? null) ? $row["status"] : $result["status"];
            $errorCode = $accepted ? null : self::boundedErrorCode(is_array($row) ? ($row["error"] ?? null) : null);
            $outcomes[] = [
                "eventUuid" => $eventUuid,
                "accepted" => $accepted,
                "status" => $status,
                "errorCode" => $errorCode,
            ];
        }
        return $outcomes;
    }

    /**
     * Return a bounded provider error identifier without retaining details.
     *
     * @param mixed $error Provider problem projection.
     */
    private static function boundedErrorCode(mixed $error): string
    {
        if (is_array($error) && is_string($error["type"] ?? null)) {
            $code = strtolower(trim($error["type"]));
            if (preg_match('/^[a-z0-9_.-]{1,80}$/', $code) === 1) {
                return $code;
            }
        }
        return "provider_rejected";
    }

    /**
     * Decide whether the serialized batch JSON body should be gzip-compressed.
     * Returns the bytes to send and any extra request headers. When compression
     * is enabled and the body is at least the configured threshold, the body is
     * gzipped (zlib level 6) and `Content-Encoding: gzip` is advertised;
     * otherwise the raw body is returned with no extra headers.
     *
     * @return array{0:string, 1:array<int, string>}
     */
    private function compressBatchBody(string $body): array
    {
        if (!$this->compressionEnabled || strlen($body) < $this->compressionThresholdBytes) {
            return [$body, []];
        }

        return [gzencode($body, 6), ["Content-Encoding: gzip"]];
    }

    /**
     * Validate a batch response body. A `202` HTTP status is not enough: the
     * batch may report a top-level `success:false`, or carry per-event results
     * where individual events failed. Every result is validated, not just the
     * HTTP code, so a partial rejection surfaces as an error.
     *
     * @param array{status:int, body:string} $result
     */
    private function translateBatchBody(array $result): void
    {
        if ($result["body"] === "") {
            return;
        }

        $decoded = json_decode($result["body"], true);
        if (!is_array($decoded)) {
            return;
        }

        $results = is_array($decoded["results"] ?? null) ? $decoded["results"] : [];
        $anyEventFailed = $this->batchHasFailedResult($results);
        if (($decoded["success"] ?? true) === false || $anyEventFailed) {
            throw new \RuntimeException(
                $this->batchRejectionMessage($result["status"], $results)
            );
        }
    }

    /**
     * @param array<int, mixed> $results
     */
    private function batchHasFailedResult(array $results): bool
    {
        foreach ($results as $r) {
            if (is_array($r) && ($r["success"] ?? true) === false) {
                return true;
            }
        }
        return false;
    }

    /**
     * Build a message that names the rejected events (uuid, status, reason) so a
     * partial batch failure is diagnosable without re-probing the API. Each
     * failed result's `error` is an RFC 9457 problem object; its detail/title is
     * rendered into the message. The list is capped to keep the message bounded.
     *
     * @param mixed $results
     */
    private function batchRejectionMessage(int $status, mixed $results): string
    {
        $all = is_array($results) ? $results : [];
        $failed = array_values(array_filter(
            $all,
            static fn ($r): bool => is_array($r) && ($r["success"] ?? true) === false
        ));
        if ($failed === []) {
            return "custd: batch request failed with status {$status} (no per-event results)";
        }

        $maxList = 10;
        $parts = [];
        foreach (array_slice($failed, 0, $maxList) as $r) {
            $uuid = $r["eventUuid"] ?? "unknown";
            $eventStatus = $r["status"] ?? $status;
            $detail = self::resultErrorDetail($r["error"] ?? null);
            $parts[] = "{$uuid} [status {$eventStatus}] {$detail}";
        }
        if (count($failed) > $maxList) {
            $parts[] = "+" . (count($failed) - $maxList) . " more";
        }

        return sprintf(
            "custd: batch rejected %d of %d event(s): %s",
            count($failed),
            count($all),
            implode("; ", $parts)
        );
    }

    /**
     * Render a failed per-event result's `error` (an RFC 9457 problem object)
     * into a short reason string.
     *
     * @param mixed $error
     */
    private static function resultErrorDetail(mixed $error): string
    {
        if (is_array($error)) {
            $problem = Problem::fromArray($error);
            if ($problem !== null) {
                return $problem->message();
            }
        }
        return "no error detail";
    }

    /**
     * Apply HTTP status translation shared by the curl path and the
     * user-supplied http_client callable path. On a non-retryable error the
     * RFC 9457 problem+json body is decoded so the surfaced message carries the
     * problem detail/status/code/fields; a non-problem body falls back to a
     * status-only message.
     *
     * @throws RetryableException When the status is in retry_statuses.
     * @throws \RuntimeException When the status is >= 400 and not retryable.
     */
    private function translateStatus(int $status, string $body = ""): void
    {
        if (in_array($status, $this->retryOptions["retry_statuses"], true)) {
            throw new RetryableException("custd: retryable status {$status}");
        }

        if ($status >= 400) {
            $problem = Problem::parse($body);
            if ($problem !== null) {
                throw new Admin\AdminProblemException($status, $problem);
            }
            throw new \RuntimeException("custd: request failed with status {$status}");
        }
    }

    /**
     * Validate the return shape of a user-supplied http_client callable.
     *
     * @param mixed $result
     * @return array{status:int, body:string}
     */
    private function normalizeHttpClientResult(mixed $result): array
    {
        if (!is_array($result) || !isset($result["status"]) || !isset($result["body"])) {
            throw new \UnexpectedValueException(
                "custd: http_client callable must return array{status:int, body:string}"
            );
        }
        if (!is_int($result["status"]) || !is_string($result["body"])) {
            throw new \UnexpectedValueException(
                "custd: http_client callable must return array{status:int, body:string}"
            );
        }
        MetadataRecorder::capture($result["headers"] ?? null);
        return ["status" => $result["status"], "body" => $result["body"]];
    }

    /**
     * Wait before the next retry attempt. Blocks the current thread via
     * `usleep` unless a custom `sleeper` callable is configured (see the
     * constructor `retry.sleeper` option), letting synchronous callers opt out
     * of in-thread backoff.
     */
    private function maybeBackoff(int $attempt): void
    {
        $delayMs = $this->backoffDelayMs($attempt);
        $sleeper = $this->retryOptions["sleeper"] ?? null;

        if (is_callable($sleeper)) {
            $sleeper($delayMs);
            return;
        }

        usleep($delayMs * 1000);
    }

    private function backoffDelayMs(int $attempt): int
    {
        $base = (float) $this->retryOptions["base_delay_ms"];
        $max = (float) $this->retryOptions["max_delay_ms"];
        $jitter = (float) $this->retryOptions["jitter"];

        $exp = $base * (2 ** ($attempt - 1));
        $capped = min($exp, $max);
        $random = (mt_rand() / mt_getrandmax()) * 2 - 1;
        $delay = $capped + ($capped * $jitter * $random);

        return (int) max(0, $delay);
    }

    private function authToken(): string
    {
        if ($this->oauthOptions === null) {
            return (string) $this->token;
        }
        $now = time();
        if ($this->oauthToken !== null && $this->oauthToken["expires_at"] > $now + 30) {
            return $this->oauthToken["token"];
        }
        $response = $this->fetchOAuthToken($this->oauthOptions);
        $accessToken = $response["access_token"] ?? null;
        if (!is_string($accessToken) || $accessToken === "") {
            throw new \RuntimeException("custd: token response missing access_token");
        }
        $expiresIn = isset($response["expires_in"]) ? (int) $response["expires_in"] : 300;
        $this->oauthToken = ["token" => $accessToken, "expires_at" => $now + $expiresIn];
        return $accessToken;
    }

    /**
     * @param array<string, mixed> $oauth
     * @return array<string, mixed>
     */
    private function fetchOAuthToken(array $oauth): array
    {
        if (is_callable($oauth["transport"] ?? null)) {
            $transport = $oauth["transport"];
            $result = $transport((string) $oauth["token_url"], self::oauthForm($oauth));
            if (!is_array($result)) {
                throw new \UnexpectedValueException("custd: oauth transport must return an array");
            }
            return $result;
        }

        $ch = curl_init((string) $oauth["token_url"]);
        $form = self::oauthForm($oauth);
        $clientId = (string) ($form["client_id"] ?? "");
        $clientSecret = (string) ($form["client_secret"] ?? "");
        unset($form["client_id"], $form["client_secret"]);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPAUTH => CURLAUTH_BASIC,
            CURLOPT_USERPWD => $clientId . ":" . $clientSecret,
            CURLOPT_HTTPHEADER => ["Content-Type: application/x-www-form-urlencoded"],
            CURLOPT_POSTFIELDS => http_build_query($form),
            CURLOPT_TIMEOUT => 15,
        ]);
        $response = curl_exec($ch);
        if ($response === false) {
            throw new RetryableException("custd: token request failed: " . curl_error($ch));
        }
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        if ($status >= 400) {
            throw new \RuntimeException("custd: token request failed with status {$status}");
        }
        $decoded = json_decode(is_string($response) ? $response : "", true, flags: JSON_THROW_ON_ERROR);
        return is_array($decoded) ? $decoded : [];
    }

    /**
     * @param array<string, mixed> $oauth
     * @return array<string, mixed>
     */
    private static function oauthForm(array $oauth): array
    {
        $form = [
            "grant_type" => "client_credentials",
            "client_id" => $oauth["client_id"] ?? "",
            "client_secret" => $oauth["client_secret"] ?? "",
        ];
        if (isset($oauth["audience"]) && $oauth["audience"] !== "") {
            $form["audience"] = $oauth["audience"];
        }
        if (isset($oauth["scopes"]) && is_array($oauth["scopes"]) && count($oauth["scopes"]) > 0) {
            $form["scope"] = implode(" ", $oauth["scopes"]);
        }
        return $form;
    }

    /**
     * @param mixed $payload
     * @param list<string> $droppedKeys
     * @return array<string, mixed>
     */
    private static function sanitizeDogfoodPayload(mixed $payload, array &$droppedKeys = [], string $prefix = ""): array
    {
        if (!is_array($payload)) {
            return [];
        }
        $cleaned = [];
        foreach ($payload as $key => $value) {
            if (!is_string($key) || !self::dogfoodPayloadFieldAllowed($key)) {
                $droppedKeys[] = $prefix . (string) $key;
                continue;
            }
            $cleaned[$key] = is_array($value)
                ? self::sanitizeDogfoodPayload($value, $droppedKeys, $prefix . $key . ".")
                : $value;
        }
        return $cleaned;
    }

    private static function dogfoodPayloadFieldAllowed(string $key): bool
    {
        $normalized = strtolower(str_replace("_", "", $key));
        $protected = ["sourcesystem", "sourcecompany", "environment", "schemaversion", "correlationid"];
        $forbidden = [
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
        ];
        return !in_array($normalized, $protected, true) && !in_array($normalized, $forbidden, true);
    }

    private static function assertSecureOrLocalHttp(string $url, string $field): void
    {
        $parts = parse_url($url);
        $scheme = $parts["scheme"] ?? "";
        $host = $parts["host"] ?? "";
        if ($scheme === "https") {
            return;
        }
        if ($scheme === "http" && in_array($host, ["localhost", "127.0.0.1", "::1", "host.docker.internal"], true)) {
            return;
        }
        throw new \InvalidArgumentException("custd: {$field} must use https unless it targets localhost");
    }
}
