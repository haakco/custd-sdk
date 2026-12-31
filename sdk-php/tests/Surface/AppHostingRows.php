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
            [sprintf(self::ROOT, 'GET', '/private-access'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->getAppHostingPrivateAccess($env)],
            [sprintf(self::ROOT, 'POST', '/private-access/reconcile'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->reconcileAppHostingPrivateAccess($env)],
            [sprintf(self::ROOT, 'GET', '/private-access/devices'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->listAppHostingPrivateAccessDevices($env, 'owner-1')],
            [sprintf(self::ROOT, 'POST', '/private-access/devices'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->enrollAppHostingPrivateAccessDevice($env, new AH\AppHostingPrivateAccessEnrollDeviceRequest('MacBook Pro', 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='))],
            [sprintf(self::ROOT, 'DELETE', '/private-access/devices/{deviceUuid}'), 'DELETE', $values + ['deviceUuid' => 'dev-1'], fn (CustdClient $c) => $c->appHosting()->revokeAppHostingPrivateAccessDevice($env, 'dev-1')],
            [sprintf(self::ROOT, 'POST', '/private-access/devices/revoke-owner'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->revokeAppHostingPrivateAccessOwnerDevices($env, new AH\AppHostingPrivateAccessRevokeOwnerRequest('owner-1'))],
            [sprintf(self::ROOT, 'GET', '/private-access/targets'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->listAppHostingPrivateAccessTargets($env)],
            [sprintf(self::ROOT, 'POST', '/private-access/targets'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->createAppHostingPrivateAccessTarget($env, new AH\AppHostingPrivateAccessCreateTargetRequest('database', 'read-only', 'db-1', 'internal.example.com', 5432, 'pg', 'tcp', 'wl-1'))],
            [sprintf(self::ROOT, 'DELETE', '/private-access/targets/{targetUuid}'), 'DELETE', $values + ['targetUuid' => 'tgt-1'], fn (CustdClient $c) => $c->appHosting()->deleteAppHostingPrivateAccessTarget($env, 'tgt-1')],
            [sprintf(self::ROOT, 'GET', '/private-access/grants'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->listAppHostingPrivateAccessGrants($env)],
            [sprintf(self::ROOT, 'POST', '/private-access/grants'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->createAppHostingPrivateAccessGrant($env, new AH\AppHostingPrivateAccessCreateGrantRequest('dev-1', 'tgt-1', '2026-12-31T23:59:59Z', 'target'))],
            [sprintf(self::ROOT, 'DELETE', '/private-access/grants/{grantUuid}'), 'DELETE', $values + ['grantUuid' => 'gnt-1'], fn (CustdClient $c) => $c->appHosting()->deleteAppHostingPrivateAccessGrant($env, 'gnt-1')],
            [sprintf(self::ROOT, 'GET', '/private-access/connectors'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->listAppHostingPrivateAccessConnectors($env)],
            [sprintf(self::ROOT, 'POST', '/private-access/connectors'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->createAppHostingPrivateAccessConnector($env, new AH\AppHostingPrivateAccessCreateConnectorRequest('HQ Connector', 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='))],
            [sprintf(self::ROOT, 'DELETE', '/private-access/connectors/{connectorUuid}'), 'DELETE', $values + ['connectorUuid' => 'conn-1'], fn (CustdClient $c) => $c->appHosting()->deleteAppHostingPrivateAccessConnector($env, 'conn-1')],
            [sprintf(self::ROOT, 'GET', '/private-access/connector-targets'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->listAppHostingPrivateAccessConnectorTargets($env)],
            [sprintf(self::ROOT, 'POST', '/private-access/connector-targets'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->createAppHostingPrivateAccessConnectorTarget($env, new AH\AppHostingPrivateAccessCreateConnectorTargetRequest('conn-1', 'ERP DB', '10.0.1.10', 5432, 'tcp', 'wl-1'))],
            [sprintf(self::ROOT, 'DELETE', '/private-access/connector-targets/{connectorTargetUuid}'), 'DELETE', $values + ['connectorTargetUuid' => 'ctgt-1'], fn (CustdClient $c) => $c->appHosting()->deleteAppHostingPrivateAccessConnectorTarget($env, 'ctgt-1')],
            [sprintf(self::ROOT, 'PATCH', '/private-access/targets/{targetUuid}'), 'PATCH', $values + ['targetUuid' => 'tgt-1'], fn (CustdClient $c) => $c->appHosting()->updateAppHostingPrivateAccessTargetMode($env, 'tgt-1', new AH\AppHostingPrivateAccessTargetModeRequest('request_only', true))],
            [sprintf(self::ROOT, 'GET', '/private-access/requests'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->listAppHostingPrivateAccessRequests($env, 'pending')],
            [sprintf(self::ROOT, 'POST', '/private-access/requests'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->createAppHostingPrivateAccessRequest($env, new AH\AppHostingPrivateAccessCreateRequestBody('dev-1', 'Investigate prod incident', 60, 'target', 'tgt-1'))],
            [sprintf(self::ROOT, 'POST', '/private-access/requests/{requestUuid}/approve'), 'POST', $values + ['requestUuid' => 'req-1'], fn (CustdClient $c) => $c->appHosting()->approveAppHostingPrivateAccessRequest($env, 'req-1', new AH\AppHostingPrivateAccessApproveRequestBody(30, 'Approved for incident triage'))],
            [sprintf(self::ROOT, 'POST', '/private-access/requests/{requestUuid}/deny'), 'POST', $values + ['requestUuid' => 'req-1'], fn (CustdClient $c) => $c->appHosting()->denyAppHostingPrivateAccessRequest($env, 'req-1', new AH\AppHostingPrivateAccessDecisionNoteBody('Use staging instead'))],
            [sprintf(self::ROOT, 'POST', '/private-access/requests/{requestUuid}/cancel'), 'POST', $values + ['requestUuid' => 'req-1'], fn (CustdClient $c) => $c->appHosting()->cancelAppHostingPrivateAccessRequest($env, 'req-1', new AH\AppHostingPrivateAccessDecisionNoteBody('No longer needed'))],
            [sprintf(self::ROOT, 'GET', '/private-access/current-access'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->getAppHostingPrivateAccessCurrentAccess($env)],
            [sprintf(self::ROOT, 'GET', '/private-access/current-access/export'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->exportAppHostingPrivateAccessCurrentAccess($env)],
            [sprintf(self::ROOT, 'GET', '/private-access/history'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->getAppHostingPrivateAccessHistory($env, '2026-12-01T00:00:00Z', '2026-12-31T23:59:59Z', 50)],
            [sprintf(self::ROOT, 'GET', '/private-access/history/export'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->exportAppHostingPrivateAccessHistory($env, '2026-12-01T00:00:00Z', '2026-12-31T23:59:59Z')],
            [sprintf(self::ROOT, 'POST', '/site-copies'), 'POST', $values, fn (CustdClient $c) => $c->appHosting()->createSiteCopy($env, new AH\SiteCopyRequest(60))],
            [sprintf(self::ROOT, 'GET', '/site-copies'), 'GET', $values, fn (CustdClient $c) => $c->appHosting()->siteCopies($env)],
            [sprintf(self::ROOT, 'GET', '/site-copies/{siteCopyUuid}'), 'GET', $values + ['siteCopyUuid' => 'copy-1'], fn (CustdClient $c) => $c->appHosting()->siteCopy($env, 'copy-1')],
            [sprintf(self::ROOT, 'DELETE', '/site-copies/{siteCopyUuid}'), 'DELETE', $values + ['siteCopyUuid' => 'copy-1'], fn (CustdClient $c) => $c->appHosting()->deleteSiteCopy($env, 'copy-1')],
            [sprintf(self::ROOT, 'POST', '/site-copies/{siteCopyUuid}/access-credential'), 'POST', $values + ['siteCopyUuid' => 'copy-1'], fn (CustdClient $c) => $c->appHosting()->issueSiteCopyAccessCredential($env, 'copy-1')],
            [sprintf(self::ROOT, 'GET', '/site-copies/{siteCopyUuid}/captured-mail'), 'GET', $values + ['siteCopyUuid' => 'copy-1'], fn (CustdClient $c) => $c->appHosting()->siteCopyCapturedMail($env, 'copy-1', 'reset', 20)],
            [sprintf(self::ROOT, 'GET', '/site-copies/{siteCopyUuid}/captured-mail/{messageId}'), 'GET', $values + ['siteCopyUuid' => 'copy-1', 'messageId' => 'msg-1'], fn (CustdClient $c) => $c->appHosting()->siteCopyCapturedMailMessage($env, 'copy-1', 'msg-1')],
            [sprintf(self::ROOT, 'POST', '/site-copies/{siteCopyUuid}/file-replacements'), 'POST', $values + ['siteCopyUuid' => 'copy-1'], fn (CustdClient $c) => $c->appHosting()->replaceSiteCopyFiles($env, 'copy-1', new AH\SiteCopyReplaceFilesRequest([new AH\SiteCopyFileInput('PD9waHA=', '0123456789abcdef', 'wp-content/a.php')]))],
            [sprintf(self::ROOT, 'GET', '/site-copies/{siteCopyUuid}/file-replacements/{taskUuid}'), 'GET', $values + ['siteCopyUuid' => 'copy-1', 'taskUuid' => 'task-1'], fn (CustdClient $c) => $c->appHosting()->siteCopyFileReplacement($env, 'copy-1', 'task-1')],
            [sprintf(self::ROOT, 'POST', '/site-copies/{siteCopyUuid}/imports'), 'POST', $values + ['siteCopyUuid' => 'copy-1'], fn (CustdClient $c) => $c->appHosting()->openSiteCopyImport($env, 'copy-1', new AH\SiteCopyOpenImportRequest([new AH\SiteCopyImportUploadFile(1024, 'site.zip')]))],
            [sprintf(self::ROOT, 'GET', '/site-copies/{siteCopyUuid}/imports/{importUuid}'), 'GET', $values + ['siteCopyUuid' => 'copy-1', 'importUuid' => 'imp-1'], fn (CustdClient $c) => $c->appHosting()->siteCopyImport($env, 'copy-1', 'imp-1')],
            [sprintf(self::ROOT, 'DELETE', '/site-copies/{siteCopyUuid}/imports/{importUuid}'), 'DELETE', $values + ['siteCopyUuid' => 'copy-1', 'importUuid' => 'imp-1'], fn (CustdClient $c) => $c->appHosting()->discardSiteCopyImport($env, 'copy-1', 'imp-1')],
            [sprintf(self::ROOT, 'POST', '/site-copies/{siteCopyUuid}/imports/{importUuid}/files'), 'POST', $values + ['siteCopyUuid' => 'copy-1', 'importUuid' => 'imp-1'], fn (CustdClient $c) => $c->appHosting()->uploadSiteCopyImportFile($env, 'copy-1', 'imp-1', 'site.zip', 'PK')],
            [sprintf(self::ROOT, 'PUT', '/site-copies/{siteCopyUuid}/imports/{importUuid}/settings'), 'PUT', $values + ['siteCopyUuid' => 'copy-1', 'importUuid' => 'imp-1'], fn (CustdClient $c) => $c->appHosting()->updateSiteCopyImportSettings($env, 'copy-1', 'imp-1', new AH\SiteCopyUpdateImportSettingsRequest(true, 'https://old.example', 'wp_'))],
            [sprintf(self::ROOT, 'POST', '/site-copies/{siteCopyUuid}/imports/{importUuid}/retry-staging'), 'POST', $values + ['siteCopyUuid' => 'copy-1', 'importUuid' => 'imp-1'], fn (CustdClient $c) => $c->appHosting()->retrySiteCopyImportStaging($env, 'copy-1', 'imp-1')],
            [sprintf(self::ROOT, 'POST', '/site-copies/{siteCopyUuid}/imports/{importUuid}/confirm'), 'POST', $values + ['siteCopyUuid' => 'copy-1', 'importUuid' => 'imp-1'], fn (CustdClient $c) => $c->appHosting()->confirmSiteCopyImport($env, 'copy-1', 'imp-1', new AH\SiteCopyConfirmImportRequest('8.3'))],
            [sprintf(self::ROOT, 'GET', '/site-copies/{siteCopyUuid}/recoveries/{recoveryUuid}'), 'GET', $values + ['siteCopyUuid' => 'copy-1', 'recoveryUuid' => 'rec-1'], fn (CustdClient $c) => $c->appHosting()->siteCopyRecovery($env, 'copy-1', 'rec-1')],
            [sprintf(self::ROOT, 'POST', '/site-copies/{siteCopyUuid}/recoveries/{recoveryUuid}/cancel'), 'POST', $values + ['siteCopyUuid' => 'copy-1', 'recoveryUuid' => 'rec-1'], fn (CustdClient $c) => $c->appHosting()->cancelSiteCopyRecovery($env, 'copy-1', 'rec-1')],
            [sprintf(self::ROOT, 'POST', '/site-copies/{siteCopyUuid}/recoveries/{recoveryUuid}/retry'), 'POST', $values + ['siteCopyUuid' => 'copy-1', 'recoveryUuid' => 'rec-1'], fn (CustdClient $c) => $c->appHosting()->retrySiteCopyRecovery($env, 'copy-1', 'rec-1')],
            [sprintf(self::ROOT, 'POST', '/site-copies/{siteCopyUuid}/page-checks'), 'POST', $values + ['siteCopyUuid' => 'copy-1'], fn (CustdClient $c) => $c->appHosting()->checkSiteCopyPages($env, 'copy-1', new AH\SiteCopyCheckPagesRequest('/checkout', ['home', 'checkout']))],
            [sprintf(self::ROOT, 'GET', '/site-copies/{siteCopyUuid}/page-checks/{taskUuid}'), 'GET', $values + ['siteCopyUuid' => 'copy-1', 'taskUuid' => 'task-1'], fn (CustdClient $c) => $c->appHosting()->siteCopyPageCheck($env, 'copy-1', 'task-1')],
        ];
    }
}
