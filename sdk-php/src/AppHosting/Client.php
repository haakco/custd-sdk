<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Admin\ApiHttp;

/**
 * A project environment's server-side app: its declaration (an app server built from a GitHub repository, with an
 * optional PostgreSQL database and private bucket), deploys, removal, read-back and the Custd GitHub App connection.
 */
final class Client
{
    private readonly ApiHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /** List the company's project environments that have an app. */
    public function listEnvironments(string $companySlug): EnvironmentList
    {
        $company = trim($companySlug);
        if ($company === '') {
            throw new \InvalidArgumentException('custd: app hosting needs a company slug');
        }

        return EnvironmentList::fromPayload($this->http->object('GET', '/api/v1/app-hosting/companies/'.rawurlencode($company).'/environments'));
    }

    /** Record the declaration; an identical declaration returns its existing revision. */
    public function declare(Environment $environment, Declaration $declaration): DeclarationResponse
    {
        return DeclarationResponse::fromPayload($this->http->object('PUT', $environment->path().'/declaration', [], $declaration->serialise()));
    }

    /** Read the environment's latest declaration revision. */
    public function getDeclaration(Environment $environment): DeclarationResponse
    {
        return DeclarationResponse::fromPayload($this->http->object('GET', $environment->path().'/declaration'));
    }

    /**
     * Write the value of a secret the latest declaration names. The value goes to the app's secret store and no call
     * returns it. Accepted once the app's status is secrets_required or it runs its latest declaration.
     */
    public function setSecret(Environment $environment, string $name, string $value): void
    {
        $secret = trim($name);
        if ($secret === '') {
            throw new \InvalidArgumentException('custd: app hosting secret needs a name');
        }
        $this->http->none('PUT', $environment->path().'/secrets/'.rawurlencode($secret), [], ['value' => $value]);
    }

    /**
     * Give the app's server a new Custd credential in its reserved CUSTD_* secrets; it is never returned. Calling it
     * again rotates the credential.
     */
    public function giveServerCredential(Environment $environment): void
    {
        $this->http->none('POST', $environment->path().'/server-credential');
    }

    /** Schedule a build of the selected repository's default branch. */
    public function deploy(Environment $environment): Status
    {
        return Status::fromPayload($this->http->object('POST', $environment->path().'/deploys'));
    }

    /**
     * Schedule removal of the app server, database and bucket. $confirm must name the project environment's UUID
     * again, so a caller names what it removes; any other value is refused with removal_not_confirmed. The receipt
     * arrives on a later status once Hosting accepts the removal.
     */
    public function remove(Environment $environment, string $confirm): Status
    {
        $confirmation = trim($confirm);
        if ($confirmation === '') {
            throw new \InvalidArgumentException('custd: app hosting removal needs the project environment UUID as its confirmation');
        }

        return Status::fromPayload($this->http->object('DELETE', $environment->path(), ['confirm' => $confirmation]));
    }

    /** Read how many server-side app environments the company may hold and holds. */
    public function environmentLimit(string $companySlug): EnvironmentLimit
    {
        return EnvironmentLimit::fromPayload($this->http->object('GET', self::limitPath($companySlug)));
    }

    /** Change the company's limit. Only a Custd platform operator may. */
    public function setEnvironmentLimit(string $companySlug, EnvironmentLimitRequest $request): EnvironmentLimit
    {
        return EnvironmentLimit::fromPayload($this->http->object('PUT', self::limitPath($companySlug), [], $request->serialise()));
    }

    /**
     * Ask for an export of the app's live database, as the owner does before removal, or of one backup capture when
     * $sourceId names a source from databaseBackupSources().
     */
    public function requestDatabaseExport(Environment $environment, ?string $sourceId = null): DatabaseExport
    {
        $source = $sourceId === null ? null : trim($sourceId);
        if ($source === '') {
            throw new \InvalidArgumentException('custd: app hosting export needs a backup source id, or none for the live database');
        }
        $body = $source === null ? null : (new DatabaseExportRequest($source))->serialise();

        return DatabaseExport::fromPayload($this->http->object('POST', $environment->path().'/database-exports', [], $body));
    }

    /** List the app's database exports, without links. */
    public function databaseExports(Environment $environment): DatabaseExportList
    {
        return DatabaseExportList::fromPayload($this->http->object('GET', $environment->path().'/database-exports'));
    }

    /** List the native backup captures of the app's database that Custd has discovered. */
    public function databaseBackupSources(Environment $environment): DatabaseBackupSourceList
    {
        return DatabaseBackupSourceList::fromPayload($this->http->object('GET', $environment->path().'/database-backup-sources'));
    }

    /** Ask Custd to discover the database's backup captures again; the answer carries the catalogue's state. */
    public function refreshDatabaseBackupSources(Environment $environment): DatabaseBackupSourceList
    {
        return DatabaseBackupSourceList::fromPayload($this->http->object('POST', $environment->path().'/database-backup-sources/refresh'));
    }

    /** Take a short-lived link to one finished export. */
    public function downloadDatabaseExport(Environment $environment, string $exportId): DatabaseExportDownload
    {
        $export = trim($exportId);
        if ($export === '') {
            throw new \InvalidArgumentException('custd: app hosting export download needs an export id');
        }

        return DatabaseExportDownload::fromPayload(
            $this->http->object('POST', $environment->path().'/database-exports/'.rawurlencode($export).'/download'),
        );
    }

    /** List the app's own domains. */
    public function domains(Environment $environment): DomainList
    {
        return DomainList::fromPayload($this->http->object('GET', $environment->path().'/domains'));
    }

    /**
     * Add a domain. A name a proven company domain covers goes straight on to its routing records; otherwise it
     * returns the company domain's TXT record, which proves every name under it.
     */
    public function addDomain(Environment $environment, DomainRequest $request): Domain
    {
        return Domain::fromPayload($this->http->object('POST', $environment->path().'/domains', [], $request->serialise()));
    }

    /** Check a domain's DNS. Call it after each DNS change. */
    public function checkDomain(Environment $environment, string $domainId): Domain
    {
        return Domain::fromPayload($this->http->object('POST', self::domainPath($environment, $domainId).'/check'));
    }

    /** Make a ready domain the server's main address. */
    public function makeDomainMain(Environment $environment, string $domainId): Domain
    {
        return Domain::fromPayload($this->http->object('POST', self::domainPath($environment, $domainId).'/main'));
    }

    /** Stop sign-in on the domain at once and start removing it. */
    public function removeDomain(Environment $environment, string $domainId): void
    {
        $this->http->none('DELETE', self::domainPath($environment, $domainId));
    }

    public function status(Environment $environment): Status
    {
        return Status::fromPayload($this->http->object('GET', $environment->path().'/status'));
    }

    public function logs(Environment $environment): Logs
    {
        return Logs::fromPayload($this->http->object('GET', $environment->path().'/logs'));
    }

    public function resources(Environment $environment): ResourceStatus
    {
        return ResourceStatus::fromPayload($this->http->object('GET', $environment->path().'/resources'));
    }

    /** Read the company's GitHub installations and the repositories each showed. */
    public function gitHubConnection(Environment $environment): GitHubConnection
    {
        return GitHubConnection::fromPayload($this->http->object('GET', $environment->path().'/github'));
    }

    /** Start connecting GitHub; open the returned install URL in a browser. */
    public function connectGitHub(Environment $environment): GitHubConnect
    {
        return GitHubConnect::fromPayload($this->http->object('POST', $environment->path().'/github/connect'));
    }

    /** Finish a connection the same principal started, with what GitHub's redirect gave. */
    public function completeGitHub(Environment $environment, GitHubCallbackRequest $request): GitHubCallback
    {
        return GitHubCallback::fromPayload($this->http->object('POST', $environment->path().'/github/callback', [], $request->serialise()));
    }

    /** Read the environment's selected repository, if GitHub is connected. */
    public function repository(Environment $environment): SelectedRepository
    {
        return SelectedRepository::fromPayload($this->http->object('GET', $environment->path().'/github/repository'));
    }

    /** Select the environment's repository; a declaration names it by repositorySelectionUuid. */
    public function selectRepository(Environment $environment, GitHubRepositoryRequest $request): GitHubRepositorySelection
    {
        return GitHubRepositorySelection::fromPayload($this->http->object('POST', $environment->path().'/github/repository', [], $request->serialise()));
    }

    /** Read retained server container log lines for one window. */
    public function logHistory(Environment $environment, LogHistoryQuery $query = new LogHistoryQuery()): LogHistory
    {
        return LogHistory::fromPayload($this->http->object('GET', $environment->path().'/log-history', $query->parameters()));
    }

    /** Overwrite the app's live database from one finished export; confirm must be true. */
    public function requestDatabaseRestore(Environment $environment, DatabaseRestoreRequest $request): DatabaseRestore
    {
        return DatabaseRestore::fromPayload($this->http->object('POST', $environment->path().'/database-restores', [], $request->serialise()));
    }

    /** Read one database restore operation's status and phase. */
    public function databaseRestore(Environment $environment, string $restoreId): DatabaseRestore
    {
        $restore = trim($restoreId);
        if ($restore === '') {
            throw new \InvalidArgumentException('custd: app hosting database restore needs a restore id');
        }

        return DatabaseRestore::fromPayload($this->http->object('GET', $environment->path().'/database-restores/'.rawurlencode($restore)));
    }

    /** List each declared scheduled job's current state and recent runs. */
    public function schedules(Environment $environment): ScheduleJobs
    {
        return ScheduleJobs::fromPayload($this->http->object('GET', $environment->path().'/schedules'));
    }

    /** Read one scheduled job run's container output on demand. */
    public function scheduleRunLog(Environment $environment, string $runName): ScheduleRunLog
    {
        $run = trim($runName);
        if ($run === '') {
            throw new \InvalidArgumentException('custd: app hosting schedule run log needs a run name');
        }

        return ScheduleRunLog::fromPayload($this->http->object('GET', $environment->path().'/schedules/runs/'.rawurlencode($run).'/log'));
    }

    /** Pause future scheduled runs of one declared job. */
    public function pauseSchedule(Environment $environment, string $key): void
    {
        $this->http->none('POST', self::schedulePath($environment, $key).'/pause');
    }

    /** Resume future scheduled runs of one paused declared job. */
    public function resumeSchedule(Environment $environment, string $key): void
    {
        $this->http->none('POST', self::schedulePath($environment, $key).'/resume');
    }

    /** Queue an immediate run of one declared job. */
    public function runScheduleNow(Environment $environment, string $key): ScheduleRunAccepted
    {
        return ScheduleRunAccepted::fromPayload($this->http->object('POST', self::schedulePath($environment, $key).'/run'));
    }

    /** List every per-organisation PostgreSQL database in the project environment. */
    public function listOrgDatabases(Environment $environment): OrgDatabaseList
    {
        return OrgDatabaseList::fromPayload($this->http->object('GET', $environment->path().'/org-databases'));
    }

    /** Provision and migrate one organisation's dedicated PostgreSQL database. */
    public function ensureOrgDatabase(Environment $environment, string $organisationUuid): OrgDatabase
    {
        $org = self::requireSegment($organisationUuid, 'organisation uuid', 'org database');

        return OrgDatabase::fromPayload(
            $this->http->object('POST', $environment->path().'/org-databases', [], ['organisationUuid' => $org]),
        );
    }

    /** Read one organisation database with live traffic readiness. */
    public function orgDatabase(Environment $environment, string $organisationUuid): OrgDatabase
    {
        return OrgDatabase::fromPayload($this->http->object('GET', self::orgDatabasePath($environment, $organisationUuid)));
    }

    /** Run database migrations across every active organisation database. */
    public function startOrgDatabaseFleetMigration(Environment $environment, string $releaseVersion = ''): FleetMigration
    {
        $body = [];
        $trimmed = trim($releaseVersion);
        if ($trimmed !== '') {
            $body['releaseVersion'] = $trimmed;
        }

        return FleetMigration::fromPayload($this->http->object('POST', $environment->path().'/org-databases/migrate', [], $body));
    }

    /** Read one tracked fleet migration and its target statuses. */
    public function orgDatabaseFleetMigration(Environment $environment, string $migrationUuid): FleetMigration
    {
        return FleetMigration::fromPayload($this->http->object('GET', self::fleetMigrationPath($environment, $migrationUuid)));
    }

    /** Retry only failed or incomplete targets in one fleet migration. */
    public function retryOrgDatabaseFleetMigration(Environment $environment, string $migrationUuid): FleetMigration
    {
        return FleetMigration::fromPayload(
            $this->http->object('POST', self::fleetMigrationPath($environment, $migrationUuid).'/retry'),
        );
    }

    /** Trigger a single-organisation scoped PITR restore. */
    public function restoreOrgDatabase(
        Environment $environment,
        string $organisationUuid,
        OrgDatabaseRestoreRequest $request,
    ): ScopedDatabaseRestore {
        return ScopedDatabaseRestore::fromPayload(
            $this->http->object(
                'POST',
                self::orgDatabasePath($environment, $organisationUuid, 'org database restore').'/restore',
                [],
                $request->serialise(),
            ),
        );
    }

    /** Retire one organisation database after retention days. */
    public function retireOrgDatabase(
        Environment $environment,
        string $organisationUuid,
        OrgDatabaseRetireRequest $request,
    ): OrgDatabase {
        return OrgDatabase::fromPayload(
            $this->http->object(
                'POST',
                self::orgDatabasePath($environment, $organisationUuid, 'org database retire').'/retire',
                [],
                $request->serialise(),
            ),
        );
    }

    /** List object versions in the project environment's private bucket. */
    public function listBucketVersions(
        Environment $environment,
        BucketVersionQuery $query = new BucketVersionQuery(),
    ): BucketObjectVersionPage {
        return BucketObjectVersionPage::fromPayload(
            $this->http->object('GET', $environment->path().'/bucket/versions', $query->parameters()),
        );
    }

    /** Restore a prior version of a bucket object as the current object; confirm must be true. */
    public function restoreBucketObject(
        Environment $environment,
        BucketObjectRestoreRequest $request,
    ): BucketObjectRestore {
        return BucketObjectRestore::fromPayload(
            $this->http->object('POST', $environment->path().'/bucket/restore', [], $request->serialise()),
        );
    }

    private static function requireSegment(string $value, string $noun, string $context): string
    {
        $trimmed = trim($value);
        if ($trimmed === '') {
            throw new \InvalidArgumentException("custd: {$context} needs a {$noun}");
        }

        return $trimmed;
    }

    private static function orgDatabasePath(
        Environment $environment,
        string $organisationUuid,
        string $context = 'org database',
    ): string {
        return $environment->path().'/org-databases/'.rawurlencode(self::requireSegment($organisationUuid, 'organisation uuid', $context));
    }

    private static function fleetMigrationPath(Environment $environment, string $migrationUuid): string
    {
        return $environment->path().'/org-databases/migrations/'.rawurlencode(self::requireSegment($migrationUuid, 'migration uuid', 'org database fleet migration'));
    }

    private static function schedulePath(Environment $environment, string $key): string
    {
        $trimmed = trim($key);
        if ($trimmed === '') {
            throw new \InvalidArgumentException('custd: app hosting schedule needs a key');
        }

        return $environment->path().'/schedules/'.rawurlencode($trimmed);
    }

    private static function domainPath(Environment $environment, string $domainId): string
    {
        $domain = trim($domainId);
        if ($domain === '') {
            throw new \InvalidArgumentException('custd: app hosting domain needs an id');
        }

        return $environment->path().'/domains/'.rawurlencode($domain);
    }

    private static function limitPath(string $companySlug): string
    {
        $company = trim($companySlug);
        if ($company === '') {
            throw new \InvalidArgumentException('custd: app hosting needs a company slug');
        }

        return '/api/v1/app-hosting/companies/'.rawurlencode($company).'/environment-limit';
    }
}
