<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests\Surface;

use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Dashboards as DB;

/** DashboardsRows are the conformance rows for operational dashboards and read-only shares. */
final class DashboardsRows
{
    /** @return list<array{string, string, array<string, string>, \Closure}> */
    public static function rows(): array
    {
        return [
            ['dashboards-api GET /api/v1/dashboards', 'GET', [], fn (CustdClient $c) => $c->dashboards()->listDashboards('ops', 'prod', 'overview', true)],
            ['dashboards-api POST /api/v1/dashboards', 'POST', [], fn (CustdClient $c) => $c->dashboards()->createDashboard(self::createRequest())],
            ['dashboards-api POST /api/v1/dashboards/query-preview', 'POST', [], fn (CustdClient $c) => $c->dashboards()->previewDashboardQuery(self::previewRequest())],
            ['dashboards-api GET /api/v1/dashboards/{uuid}', 'GET', ['uuid' => 'dash-1'], fn (CustdClient $c) => $c->dashboards()->getDashboard('dash-1')],
            ['dashboards-api PATCH /api/v1/dashboards/{uuid}', 'PATCH', ['uuid' => 'dash-1'], fn (CustdClient $c) => $c->dashboards()->updateDashboard('dash-1', self::updateRequest())],
            ['dashboards-api DELETE /api/v1/dashboards/{uuid}', 'DELETE', ['uuid' => 'dash-1'], fn (CustdClient $c) => $c->dashboards()->deleteDashboard('dash-1')],
            ['dashboards-api POST /api/v1/dashboards/{uuid}/clone', 'POST', ['uuid' => 'dash-1'], fn (CustdClient $c) => $c->dashboards()->cloneDashboard('dash-1', new DB\CloneDashboardRequest(folder: 'ops', slug: 'api-overview-copy', title: 'API Overview Copy', visibility: 'private'))],
            ['dashboards-api POST /api/v1/dashboards/{uuid}/panels/{panelUuid}/query', 'POST', ['uuid' => 'dash-1', 'panelUuid' => 'panel-1'], fn (CustdClient $c) => $c->dashboards()->queryDashboardPanel('dash-1', 'panel-1', self::panelQueryRequest())],
            ['dashboards-api GET /api/v1/dashboards/{uuid}/shares', 'GET', ['uuid' => 'dash-1'], fn (CustdClient $c) => $c->dashboards()->listDashboardShares('dash-1')],
            ['dashboards-api POST /api/v1/dashboards/{uuid}/shares', 'POST', ['uuid' => 'dash-1'], fn (CustdClient $c) => $c->dashboards()->createDashboardShare('dash-1', new DB\CreateDashboardShareRequest(label: 'Client status view', allowRangeChange: true, expiresAt: '2026-11-21T06:00:00Z', lockedRange: '24h', lockedVariables: ['service' => 'api']))],
            ['dashboards-api DELETE /api/v1/dashboards/{uuid}/shares/{shareUuid}', 'DELETE', ['uuid' => 'dash-1', 'shareUuid' => 'share-1'], fn (CustdClient $c) => $c->dashboards()->revokeDashboardShare('dash-1', 'share-1')],
            ['dashboards-api GET /api/v1/shared-dashboards/current', 'GET', [], fn (CustdClient $c) => $c->publicReads()->sharedDashboard('share-token-1')],
            ['dashboards-api POST /api/v1/shared-dashboards/current/panels/{panelUuid}/query', 'POST', ['panelUuid' => 'panel-1'], fn (CustdClient $c) => $c->publicReads()->querySharedDashboardPanel('share-token-1', 'panel-1', self::panelQueryRequest())],
        ];
    }

    private static function panelInput(): DB\DashboardPanelInput
    {
        return new DB\DashboardPanelInput(
            displayConfig: new DB\DashboardPanelDisplayConfig(unit: 'req/s'),
            panelKind: 'timeseries',
            queryConfig: new DB\DashboardPanelQueryConfig(
                aggregate: 'rate',
                filters: [new DB\DashboardLabelMatch(label: 'http.route', prefixes: ['/api/'])],
                metric: 'http.server.requests',
                serviceName: 'api',
            ),
            title: 'Request rate',
            querySource: 'metric',
        );
    }

    private static function variable(): DB\DashboardVariable
    {
        return new DB\DashboardVariable(name: 'service', default: 'api', label: 'Service', options: ['api', 'worker']);
    }

    private static function createRequest(): DB\CreateDashboardRequest
    {
        return new DB\CreateDashboardRequest(
            title: 'API Overview',
            defaultRange: '6h',
            description: 'Core request latency and error rate',
            folder: 'ops',
            panels: [self::panelInput()],
            refreshSeconds: 30,
            slug: 'api-overview',
            tags: ['prod'],
            variables: [self::variable()],
            visibility: 'company',
        );
    }

    private static function updateRequest(): DB\UpdateDashboardRequest
    {
        return new DB\UpdateDashboardRequest(
            version: 1,
            defaultRange: '12h',
            description: 'Updated',
            folder: 'ops',
            panels: [self::panelInput()],
            refreshSeconds: 30,
            slug: 'api-overview',
            tags: ['prod'],
            title: 'API Overview v2',
            variables: [self::variable()],
            visibility: 'company',
        );
    }

    private static function previewRequest(): DB\DashboardQueryPreviewRequest
    {
        return new DB\DashboardQueryPreviewRequest(
            panelKind: 'timeseries',
            queryConfig: self::panelInput()->queryConfig,
            from: '2026-11-20T06:00:00Z',
            querySource: 'metric',
            range: '6h',
            to: '2026-11-21T06:00:00Z',
            variables: ['service' => 'api'],
        );
    }

    private static function panelQueryRequest(): DB\DashboardPanelQueryRequest
    {
        return new DB\DashboardPanelQueryRequest(
            from: '2026-11-20T06:00:00Z',
            range: '6h',
            to: '2026-11-21T06:00:00Z',
            variables: ['service' => 'api'],
        );
    }
}
