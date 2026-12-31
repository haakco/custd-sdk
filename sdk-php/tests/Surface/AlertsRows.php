<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests\Surface;

use HaakCo\Custd\Alerts as AL;
use HaakCo\Custd\CustdClient;

/** AlertsRows are the conformance rows for metric and log alerting. */
final class AlertsRows
{
    /** @return list<array{string, string, array<string, string>, \Closure}> */
    public static function rows(): array
    {
        return [
            ['alerts-api GET /api/v1/alerts/active', 'GET', [], fn (CustdClient $c) => $c->alerts()->listActiveAlerts('rule-1', 'firing')],
            ['alerts-api GET /api/v1/alerts/history', 'GET', [], fn (CustdClient $c) => $c->alerts()->listAlertHistory('rule-1', 'firing', true, '2026-11-20T06:00:00Z', '2026-11-21T06:00:00Z', 50, 0)],
            ['alerts-api GET /api/v1/alerts/quiet-times', 'GET', [], fn (CustdClient $c) => $c->alerts()->listAlertQuietTimes()],
            ['alerts-api POST /api/v1/alerts/quiet-times', 'POST', [], fn (CustdClient $c) => $c->alerts()->createAlertQuietTime(self::quietTime())],
            ['alerts-api GET /api/v1/alerts/quiet-times/{uuid}', 'GET', ['uuid' => 'qt-1'], fn (CustdClient $c) => $c->alerts()->getAlertQuietTime('qt-1')],
            ['alerts-api PATCH /api/v1/alerts/quiet-times/{uuid}', 'PATCH', ['uuid' => 'qt-1'], fn (CustdClient $c) => $c->alerts()->updateAlertQuietTime('qt-1', new AL\UpdateAlertQuietTimeRequest(enabled: true, name: 'Updated quiet time'))],
            ['alerts-api DELETE /api/v1/alerts/quiet-times/{uuid}', 'DELETE', ['uuid' => 'qt-1'], fn (CustdClient $c) => $c->alerts()->deleteAlertQuietTime('qt-1')],
            ['alerts-api GET /api/v1/alerts/rules', 'GET', [], fn (CustdClient $c) => $c->alerts()->listAlertRules()],
            ['alerts-api POST /api/v1/alerts/rules', 'POST', [], fn (CustdClient $c) => $c->alerts()->createAlertRule(self::rule())],
            ['alerts-api POST /api/v1/alerts/rules/evaluate', 'POST', [], fn (CustdClient $c) => $c->alerts()->evaluateAlertRule(self::rule())],
            ['alerts-api GET /api/v1/alerts/rules/{uuid}', 'GET', ['uuid' => 'rule-1'], fn (CustdClient $c) => $c->alerts()->getAlertRule('rule-1')],
            ['alerts-api PATCH /api/v1/alerts/rules/{uuid}', 'PATCH', ['uuid' => 'rule-1'], fn (CustdClient $c) => $c->alerts()->updateAlertRule('rule-1', new AL\UpdateAlertRuleRequest(enabled: true, name: 'Updated rule'))],
            ['alerts-api DELETE /api/v1/alerts/rules/{uuid}', 'DELETE', ['uuid' => 'rule-1'], fn (CustdClient $c) => $c->alerts()->deleteAlertRule('rule-1')],
            ['alerts-api POST /api/v1/alerts/rules/{uuid}/test', 'POST', ['uuid' => 'rule-1'], fn (CustdClient $c) => $c->alerts()->testAlertRule('rule-1')],
            ['alerts-api GET /api/v1/alerts/silences', 'GET', [], fn (CustdClient $c) => $c->alerts()->listAlertSilences(true)],
            ['alerts-api POST /api/v1/alerts/silences', 'POST', [], fn (CustdClient $c) => $c->alerts()->createAlertSilence(new AL\CreateAlertSilenceRequest('2026-11-21T06:00:00Z', 'Planned maintenance', '2026-11-20T06:00:00Z', ruleUuid: 'rule-1'))],
            ['alerts-api GET /api/v1/alerts/silences/{uuid}', 'GET', ['uuid' => 'sil-1'], fn (CustdClient $c) => $c->alerts()->getAlertSilence('sil-1')],
            ['alerts-api DELETE /api/v1/alerts/silences/{uuid}', 'DELETE', ['uuid' => 'sil-1'], fn (CustdClient $c) => $c->alerts()->revokeAlertSilence('sil-1')],
        ];
    }

    private static function rule(): AL\CreateAlertRuleRequest
    {
        return new AL\CreateAlertRuleRequest(
            conditionConfig: new AL\AlertConditionConfig(operator: 'gt', threshold: 0.05),
            conditionType: 'threshold',
            evalIntervalSeconds: 60,
            name: 'High error rate',
            queryConfig: new AL\AlertQueryConfig(aggregate: 'rate', metric: 'http.server.errors', serviceName: 'api'),
            severity: 'critical',
            sourceType: 'metric',
            windowSeconds: 300,
        );
    }

    private static function quietTime(): AL\CreateAlertQuietTimeRequest
    {
        return new AL\CreateAlertQuietTimeRequest(
            daysOfWeek: [0, 6],
            endMinute: 360,
            name: 'Overnight maintenance',
            startMinute: 0,
            timezone: 'Africa/Johannesburg',
        );
    }
}
