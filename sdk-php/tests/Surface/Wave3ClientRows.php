<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests\Surface;

use HaakCo\Custd\Admin\App as App;
use HaakCo\Custd\Admin\AuthProject as AP;
use HaakCo\Custd\Analytics\Telemetry;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\ErrorTracking as ET;
use HaakCo\Custd\ResourceUsage as RU;
use HaakCo\Custd\Support;

/** Wave3ClientRows are the conformance rows for account help, telemetry, environment roles, client releases, server credentials and mobile errors. */
final class Wave3ClientRows
{
    /** @return list<array{string, string, array<string, string>, \Closure}> */
    public static function rows(): array
    {
        return [
            ['admin-api DELETE /api/v1/admin/apps/{slug}/hosting', 'DELETE', ['slug' => 'slug-1'], fn (CustdClient $c) => $c->adminApps()->removeHostedAppOnly('slug-1')],
            ['admin-api PATCH /api/v1/admin/apps/{slug}/server-credentials/{clientId}', 'PATCH', ['slug' => 'slug-1', 'clientId' => 'client-1'], fn (CustdClient $c) => $c->adminApps()->updateServerCredential('slug-1', 'client-1', new App\UpdateEnvironmentServerCredentialRequest(['support']))],
            ['admin-api POST /api/v1/admin/apps/{slug}/native-sign-in', 'POST', ['slug' => 'slug-1'], fn (CustdClient $c) => $c->adminApps()->setNativeSignIn('slug-1', new App\AppNativeSignInRequest(true, 3, 'donewhen'), 'idem-1')],
            ['admin-api GET /api/v1/admin/platform/app-server-credentials/scope-audit', 'GET', [], fn (CustdClient $c) => $c->adminApps()->auditServerCredentialScopes()],
            ['admin-api GET /api/v1/admin/environments/{environmentId}/server-credentials', 'GET', ['environmentId' => 'env-1'], fn (CustdClient $c) => $c->adminApps()->listEnvironmentServerCredentials('env-1')],
            ['admin-api POST /api/v1/admin/environments/{environmentId}/server-credentials', 'POST', ['environmentId' => 'env-1'], fn (CustdClient $c) => $c->adminApps()->createEnvironmentServerCredential('env-1', new App\CreateEnvironmentServerCredentialRequest(['support']))],
            ['admin-api PATCH /api/v1/admin/environments/{environmentId}/server-credentials/{clientId}', 'PATCH', ['environmentId' => 'env-1', 'clientId' => 'client-1'], fn (CustdClient $c) => $c->adminApps()->updateEnvironmentServerCredential('env-1', 'client-1', new App\UpdateEnvironmentServerCredentialRequest(['support']))],
            ['admin-api DELETE /api/v1/admin/environments/{environmentId}/server-credentials/{clientId}', 'DELETE', ['environmentId' => 'env-1', 'clientId' => 'client-1'], fn (CustdClient $c) => $c->adminApps()->deleteEnvironmentServerCredential('env-1', 'client-1')],
            ['admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/client-releases', 'GET', ['projectId' => 'proj-1', 'environmentId' => 'env-1'], fn (CustdClient $c) => $c->adminAuthProjects()->clientReleases()->list('proj-1', 'env-1')],
            ['admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/client-releases', 'POST', ['projectId' => 'proj-1', 'environmentId' => 'env-1'], fn (CustdClient $c) => $c->adminAuthProjects()->clientReleases()->create('proj-1', 'env-1', new AP\CreateClientReleaseRequest('1.0.0', [new AP\ClientReleaseFile('linux', 'amd64', 'app.tar.gz', str_repeat('a', 64), 3)]))],
            ['admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/client-releases/{releaseId}/files/{os}/{arch}/{name}', 'POST', ['projectId' => 'proj-1', 'environmentId' => 'env-1', 'releaseId' => 'rel-1', 'os' => 'linux', 'arch' => 'amd64', 'name' => 'app.tar.gz'], fn (CustdClient $c) => $c->adminAuthProjects()->clientReleases()->uploadFile('proj-1', 'env-1', 'rel-1', 'linux', 'amd64', 'app.tar.gz', 'abc')],
            ['admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/client-releases/{releaseId}/verify', 'POST', ['projectId' => 'proj-1', 'environmentId' => 'env-1', 'releaseId' => 'rel-1'], fn (CustdClient $c) => $c->adminAuthProjects()->clientReleases()->verify('proj-1', 'env-1', 'rel-1')],
            ['admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/client-releases/{releaseId}/withdraw', 'POST', ['projectId' => 'proj-1', 'environmentId' => 'env-1', 'releaseId' => 'rel-1'], fn (CustdClient $c) => $c->adminAuthProjects()->clientReleases()->withdraw('proj-1', 'env-1', 'rel-1')],
            ['admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/permissions', 'GET', ['projectId' => 'proj-1', 'environmentId' => 'env-1'], fn (CustdClient $c) => $c->adminAuthProjects()->listAuthProjectPermissions('proj-1', 'env-1')],
            ['admin-api PUT /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/permissions/{permissionSlug}', 'PUT', ['projectId' => 'proj-1', 'environmentId' => 'env-1', 'permissionSlug' => 'perm-1'], fn (CustdClient $c) => $c->adminAuthProjects()->upsertAuthProjectPermission('proj-1', 'env-1', 'perm-1', new AP\EnvironmentPermissionUpsertRequest('Edit', 'content', 'Edit content'))],
            ['admin-api DELETE /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/permissions/{permissionSlug}', 'DELETE', ['projectId' => 'proj-1', 'environmentId' => 'env-1', 'permissionSlug' => 'perm-1'], fn (CustdClient $c) => $c->adminAuthProjects()->deleteAuthProjectPermission('proj-1', 'env-1', 'perm-1')],
            ['admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/roles', 'GET', ['projectId' => 'proj-1', 'environmentId' => 'env-1'], fn (CustdClient $c) => $c->adminAuthProjects()->listAuthProjectRoles('proj-1', 'env-1')],
            ['admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/roles', 'POST', ['projectId' => 'proj-1', 'environmentId' => 'env-1'], fn (CustdClient $c) => $c->adminAuthProjects()->createAuthProjectRole('proj-1', 'env-1', new AP\EnvironmentRoleCreateRequest('editor', 'Editor', ['content.edit']))],
            ['admin-api PUT /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/roles/{roleId}', 'PUT', ['projectId' => 'proj-1', 'environmentId' => 'env-1', 'roleId' => 'role-1'], fn (CustdClient $c) => $c->adminAuthProjects()->updateAuthProjectRole('proj-1', 'env-1', 'role-1', new AP\EnvironmentRoleUpdateRequest('Editor', ['content.edit']))],
            ['admin-api DELETE /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/roles/{roleId}', 'DELETE', ['projectId' => 'proj-1', 'environmentId' => 'env-1', 'roleId' => 'role-1'], fn (CustdClient $c) => $c->adminAuthProjects()->deleteAuthProjectRole('proj-1', 'env-1', 'role-1')],
            ['admin-api PUT /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/memberships/{membershipId}/roles', 'PUT', ['projectId' => 'proj-1', 'environmentId' => 'env-1', 'membershipId' => 'mem-1'], fn (CustdClient $c) => $c->adminAuthProjects()->setAuthProjectMembershipRoles('proj-1', 'env-1', 'mem-1', new AP\MembershipRolesSetRequest(['editor']))],
            ['admin-api GET /api/v1/releases/retention-horizon', 'GET', [], fn (CustdClient $c) => $c->adminErrorIssues()->getReleaseRetentionHorizon()],
            ['admin-api GET /api/v1/account/help/tickets', 'GET', [], fn (CustdClient $c) => $c->accountHelp()->listTickets()],
            ['admin-api POST /api/v1/account/help/tickets', 'POST', [], fn (CustdClient $c) => $c->accountHelp()->openTicket(new Support\OpenHelpTicketRequest('Subject', 'Text'))],
            ['admin-api GET /api/v1/account/help/tickets/{ticketUuid}', 'GET', ['ticketUuid' => 'ticket-1'], fn (CustdClient $c) => $c->accountHelp()->getTicket('ticket-1')],
            ['admin-api POST /api/v1/account/help/tickets/{ticketUuid}/messages', 'POST', ['ticketUuid' => 'ticket-1'], fn (CustdClient $c) => $c->accountHelp()->replyTicket('ticket-1', new Support\ReplyHelpTicketRequest('Text'))],
            ['admin-api POST /api/v1/account/help/tickets/{ticketUuid}/resolve', 'POST', ['ticketUuid' => 'ticket-1'], fn (CustdClient $c) => $c->accountHelp()->resolveTicket('ticket-1')],
            ['admin-api PUT /api/v1/account/help/tickets/{ticketUuid}/read', 'PUT', ['ticketUuid' => 'ticket-1'], fn (CustdClient $c) => $c->accountHelp()->markTicketRead('ticket-1', new Support\MarkHelpTicketReadRequest(2))],
            ['analytics-api GET /api/v1/telemetry/metrics', 'GET', [], fn (CustdClient $c) => $c->analyticsReads()->listTelemetryMetrics('cpu', 'cursor-1', 10)],
            ['analytics-api GET /api/v1/telemetry/metrics/labels', 'GET', [], fn (CustdClient $c) => $c->analyticsReads()->listTelemetryMetricLabels('system.cpu.time', 'state', 10)],
            ['analytics-api POST /api/v1/telemetry/metrics/query', 'POST', [], fn (CustdClient $c) => $c->analyticsReads()->queryTelemetryMetric(new Telemetry\MetricQuery('system.cpu.time'))],
            ['analytics-api GET /api/v1/telemetry/systems', 'GET', [], fn (CustdClient $c) => $c->analyticsReads()->listTelemetrySystems(new Telemetry\SystemListQuery('web', Telemetry\SystemKind::HOST, 'prod', 'cursor-1', 10))],
            ['analytics-api GET /api/v1/telemetry/systems/{systemId}/usage', 'GET', ['systemId' => 'system-1'], fn (CustdClient $c) => $c->analyticsReads()->telemetrySystemUsage('system-1', RU\Range::DAY)],
            ['analytics-api GET /api/v1/telemetry/systems/{systemId}/live', 'GET', ['systemId' => 'system-1'], fn (CustdClient $c) => $c->analyticsReads()->telemetrySystemLive('system-1', RU\Speed::FASTEST)],
            ['analytics-api GET /api/v1/telemetry/system-usage', 'GET', [], fn (CustdClient $c) => $c->analyticsReads()->listTelemetrySystemUsage(new Telemetry\SystemUsageListQuery('web', Telemetry\SystemKind::HOST, 'prod', RU\Range::WEEK, 'cursor-1', 10))],
            ['analytics-api GET /api/v1/telemetry/agent-usage', 'GET', [], fn (CustdClient $c) => $c->analyticsReads()->getAgentUsage(30, 'claude-code', 'm1', 'acme/shop')],
            ['analytics-api GET /api/v1/telemetry/findings', 'GET', [], fn (CustdClient $c) => $c->analyticsReads()->listTelemetryFindings(48, 'api')],
            ['analytics-api GET /api/v1/telemetry/releases/compare', 'GET', [], fn (CustdClient $c) => $c->analyticsReads()->compareTelemetryRelease(48, 'v1', 'acme/shop')],
            ['analytics-api GET /api/v1/telemetry/log-rules', 'GET', [], fn (CustdClient $c) => $c->analyticsReads()->listLogRules()],
            ['analytics-api POST /api/v1/telemetry/log-rules/preview', 'POST', [], fn (CustdClient $c) => $c->analyticsReads()->previewLogRule(new Telemetry\LogRuleDefinition(new Telemetry\LogRuleMatch('event', 'job.done')), 48)],
            ['analytics-api PUT /api/v1/telemetry/log-rules/{name}', 'PUT', ['name' => 'jobs.done'], fn (CustdClient $c) => $c->analyticsReads()->saveLogRule('jobs.done', new Telemetry\LogRuleDefinition(new Telemetry\LogRuleMatch('event', 'job.done')))],
            ['analytics-api DELETE /api/v1/telemetry/log-rules/{name}', 'DELETE', ['name' => 'jobs.done'], fn (CustdClient $c) => $c->analyticsReads()->deleteLogRule('jobs.done')],
            ['analytics-api GET /api/v1/telemetry/dependencies', 'GET', [], fn (CustdClient $c) => $c->analyticsReads()->telemetryDependencies()],
            ['analytics-api POST /api/v1/telemetry/health/lookup', 'POST', [], fn (CustdClient $c) => $c->analyticsReads()->telemetryRuntimeHealth(new \HaakCo\Custd\Analytics\Telemetry\RuntimeHealthLookup([new \HaakCo\Custd\Analytics\Telemetry\Route('/cases')]))],
            ['analytics-api GET /api/v1/telemetry/traces/{traceId}', 'GET', ['traceId' => 'trace-1'], fn (CustdClient $c) => $c->analyticsReads()->telemetryTrace('trace-1')],
            ['analytics-api POST /api/v1/telemetry/traces/search', 'POST', [], fn (CustdClient $c) => $c->analyticsReads()->searchTelemetryTraces(new Telemetry\TraceFilter())],
            ['analytics-api POST /api/v1/telemetry/logs/search', 'POST', [], fn (CustdClient $c) => $c->analyticsReads()->searchTelemetryLogs(new Telemetry\LogFilter())],
            ['analytics-api POST /api/v1/telemetry/logs/context', 'POST', [], fn (CustdClient $c) => $c->analyticsReads()->telemetryLogContext(new Telemetry\LogContextRequest(traceId: 'trace-1'))],
            ['analytics-api POST /api/v1/telemetry/incidents', 'POST', [], fn (CustdClient $c) => $c->analyticsReads()->telemetryIncidentContext(new Telemetry\IncidentRequest(traceId: 'trace-1'))],
            ['analytics-api GET /api/v1/telemetry/saved-queries', 'GET', [], fn (CustdClient $c) => $c->analyticsReads()->listTelemetrySavedQueries()],
            ['analytics-api POST /api/v1/telemetry/saved-queries', 'POST', [], fn (CustdClient $c) => $c->analyticsReads()->upsertTelemetrySavedQuery(new Telemetry\SavedQueryRequest('Slow', Telemetry\SavedQuerySignal::TRACES, []))],
            ['analytics-api DELETE /api/v1/telemetry/saved-queries/{queryUuid}', 'DELETE', ['queryUuid' => 'query-1'], fn (CustdClient $c) => $c->analyticsReads()->deleteTelemetrySavedQuery('query-1')],
            ['ingest-api POST /api/v1/errors/mobile/intake', 'POST', [], fn (CustdClient $c) => $c->publicReads()->submitMobileError('site_mk_' . str_repeat('a', 32), new ET\MobileErrorReport('ios', 'TypeError', [new ET\MobileErrorFrame('App.swift', 1)], ET\CaptureMode::Handled, 'production'))],
        ];
    }
}
