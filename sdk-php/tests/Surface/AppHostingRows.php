<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests\Surface;

use HaakCo\Custd\AppHosting as AH;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\ResourceUsage as RU;

/** AppHostingRows are the conformance rows of the app hosting client. */
final class AppHostingRows
{
    private const ROOT = 'app-delivery %s /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}%s';

    /** @return list<array{string, string, array<string, string>, \Closure}> */
    public static function rows(): array
    {
        $env = new AH\Environment('acme', 'env-1');
        $values = ['companySlug' => 'acme', 'projectEnvironmentUuid' => 'env-1'];
        $declaration = new AH\Declaration(new AH\Server('sel-1', 'node', '/health', 8080, new AH\ServerResources(250, 256), ['./server']));

        return [
            [sprintf(self::ROOT, 'PUT', '/declaration'), 'PUT', $values, fn (CustdClient $c) => $c->appHosting()->declare($env, $declaration)],
            ['app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments', 'GET', ['companySlug' => 'acme'], fn (CustdClient $c) => $c->appHosting()->listEnvironments('acme')],
            [sprintf(self::ROOT, 'PUT', '/secrets/{name}'), 'PUT', $values + ['name' => 'API_KEY'], fn (CustdClient $c) => $c->appHosting()->setSecret($env, 'API_KEY', 'value')],
            [sprintf(self::ROOT, 'POST', '/server-credential'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->giveServerCredential($env)],
            [sprintf(self::ROOT, 'GET', '/github'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->gitHubConnection($env)],
            [sprintf(self::ROOT, 'GET', '/declaration'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->getDeclaration($env)],
            [sprintf(self::ROOT, 'GET', '/github/repository'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->repository($env)],
            [sprintf(self::ROOT, 'POST', '/deploys'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->deploy($env)],
            [sprintf(self::ROOT, 'DELETE', ''), 'DELETE', $values, fn (CustdClient $c) => $c->appHosting()->remove($env, 'env-1')],
            [sprintf(self::ROOT, 'GET', '/status'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->status($env)],
            [sprintf(self::ROOT, 'GET', '/logs'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->logs($env)],
            [sprintf(self::ROOT, 'GET', '/resources'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->resources($env)],
            [sprintf(self::ROOT, 'POST', '/github/connect'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->connectGitHub($env)],
            [sprintf(self::ROOT, 'POST', '/github/callback'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->completeGitHub($env, new AH\GitHubCallbackRequest('s', 'c', 7))],
            [sprintf(self::ROOT, 'POST', '/github/repository'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->selectRepository($env, new AH\GitHubRepositoryRequest(7, 9))],
            ['app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environment-limit', 'GET', ['companySlug' => 'acme'], fn (CustdClient $c) => $c->appHosting()->environmentLimit('acme')],
            ['app-delivery PUT /api/v1/app-hosting/companies/{companySlug}/environment-limit', 'PUT', ['companySlug' => 'acme'], fn (CustdClient $c) => $c->appHosting()->setEnvironmentLimit('acme', new AH\EnvironmentLimitRequest(3))],
            [sprintf(self::ROOT, 'POST', '/database-exports'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->requestDatabaseExport($env)],
            [sprintf(self::ROOT, 'GET', '/database-exports'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->databaseExports($env)],
            [sprintf(self::ROOT, 'POST', '/database-exports/{exportId}/download'), 'POST', $values + ['exportId' => 'exp-1'], fn (CustdClient $c) => $c->appHosting()->downloadDatabaseExport($env, 'exp-1')],
            [sprintf(self::ROOT, 'GET', '/domains'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->domains($env)],
            [sprintf(self::ROOT, 'POST', '/domains'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->addDomain($env, new AH\DomainRequest('app.example.com', 'pages'))],
            [sprintf(self::ROOT, 'POST', '/domains/{domainId}/check'), 'POST', $values + ['domainId' => 'dom-1'], fn (CustdClient $c) => $c->appHosting()->checkDomain($env, 'dom-1')],
            [sprintf(self::ROOT, 'POST', '/domains/{domainId}/main'), 'POST', $values + ['domainId' => 'dom-1'], fn (CustdClient $c) => $c->appHosting()->makeDomainMain($env, 'dom-1')],
            [sprintf(self::ROOT, 'DELETE', '/domains/{domainId}'), 'DELETE', $values + ['domainId' => 'dom-1'], fn (CustdClient $c) => $c->appHosting()->removeDomain($env, 'dom-1')],
            [sprintf(self::ROOT, 'GET', '/log-history'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->logHistory($env, new AH\LogHistoryQuery('2026-12-08T10:00:00Z', '2026-12-08T11:00:00Z', 50))],
            [sprintf(self::ROOT, 'GET', '/usage'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->usage($env, RU\Range::DAY)],
            [sprintf(self::ROOT, 'GET', '/usage/live'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->usageLive($env, RU\Speed::FASTEST)],
            [sprintf(self::ROOT, 'POST', '/database-restores'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->requestDatabaseRestore($env, new AH\DatabaseRestoreRequest('exp-1', true))],
            [sprintf(self::ROOT, 'GET', '/database-restores/{restoreId}'), 'GET', $values + ['restoreId' => 'res-1'], fn (CustdClient $c) => $c->appHosting()->databaseRestore($env, 'res-1')],
            [sprintf(self::ROOT, 'GET', '/schedules'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->schedules($env)],
            [sprintf(self::ROOT, 'GET', '/schedules/runs/{runName}/log'), 'GET', $values + ['runName' => 'run-1'], fn (CustdClient $c) => $c->appHosting()->scheduleRunLog($env, 'run-1')],
            [sprintf(self::ROOT, 'POST', '/schedules/{key}/pause'), 'POST', $values + ['key' => 'cleanup'], fn (CustdClient $c) => $c->appHosting()->pauseSchedule($env, 'cleanup')],
            [sprintf(self::ROOT, 'POST', '/schedules/{key}/resume'), 'POST', $values + ['key' => 'cleanup'], fn (CustdClient $c) => $c->appHosting()->resumeSchedule($env, 'cleanup')],
            [sprintf(self::ROOT, 'POST', '/schedules/{key}/run'), 'POST', $values + ['key' => 'cleanup'], fn (CustdClient $c) => $c->appHosting()->runScheduleNow($env, 'cleanup')],
            [sprintf(self::ROOT, 'GET', '/bucket/versions'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->listBucketVersions($env, new AH\BucketVersionQuery('uploads/', 'uploads/a', 'v0', 25))],
            [sprintf(self::ROOT, 'POST', '/bucket/restore'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->restoreBucketObject($env, new AH\BucketObjectRestoreRequest('uploads/a', 'v1', true))],
            [sprintf(self::ROOT, 'GET', '/database-backup-sources'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->databaseBackupSources($env)],
            [sprintf(self::ROOT, 'POST', '/database-backup-sources/refresh'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->refreshDatabaseBackupSources($env)],
            [sprintf(self::ROOT, 'GET', '/org-databases'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->listOrgDatabases($env)],
            [sprintf(self::ROOT, 'POST', '/org-databases'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->ensureOrgDatabase($env, 'org-1')],
            [sprintf(self::ROOT, 'POST', '/org-databases/migrate'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->startOrgDatabaseFleetMigration($env)],
            [sprintf(self::ROOT, 'GET', '/org-databases/migrations/{migrationUuid}'), 'GET', $values + ['migrationUuid' => 'mig-1'], fn (CustdClient $c) => $c->appHosting()->orgDatabaseFleetMigration($env, 'mig-1')],
            [sprintf(self::ROOT, 'POST', '/org-databases/migrations/{migrationUuid}/retry'), 'POST', $values + ['migrationUuid' => 'mig-1'], fn (CustdClient $c) => $c->appHosting()->retryOrgDatabaseFleetMigration($env, 'mig-1')],
            [sprintf(self::ROOT, 'GET', '/org-databases/{organisationUuid}'), 'GET', $values + ['organisationUuid' => 'org-1'], fn (CustdClient $c) => $c->appHosting()->orgDatabase($env, 'org-1')],
            [sprintf(self::ROOT, 'POST', '/org-databases/{organisationUuid}/restore'), 'POST', $values + ['organisationUuid' => 'org-1'], fn (CustdClient $c) => $c->appHosting()->restoreOrgDatabase($env, 'org-1', new AH\OrgDatabaseRestoreRequest(true))],
            [sprintf(self::ROOT, 'POST', '/org-databases/{organisationUuid}/retire'), 'POST', $values + ['organisationUuid' => 'org-1'], fn (CustdClient $c) => $c->appHosting()->retireOrgDatabase($env, 'org-1', new AH\OrgDatabaseRetireRequest(true))],
        ];
    }
}
