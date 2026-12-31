<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\App\AppPlan as BillingAppPlan;
use HaakCo\Custd\App\AppForecastInterval;
use HaakCo\Custd\App\AppItemPlan;
use HaakCo\Custd\App\AppPlanForecast;
use HaakCo\Custd\App\AppPlanPart;
use HaakCo\Custd\App\AppPlanPartForecast;
use HaakCo\Custd\App\AppPlanPartUpdate;
use HaakCo\Custd\App\AppPlanProgressBand;
use HaakCo\Custd\App\AppPlanProgressPoint;
use HaakCo\Custd\App\AppPlanUpdate;
use HaakCo\Custd\Fields;
use PHPUnit\Framework\TestCase;

final class AppPlanTypesTest extends TestCase
{
    public function testPlanAndUpdateJsonRoundTrip(): void
    {
        $share = str_repeat('s', 43);

        $plan = new AppItemPlan(
            revision: 2,
            parts: [
                new AppPlanPart(
                    itemUuid: '11111111-2222-4333-8444-555555555555',
                    required: false,
                    prerequisites: [],
                    missing: false,
                ),
                new AppPlanPart(
                    itemUuid: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
                    required: true,
                    prerequisites: ['11111111-2222-4333-8444-555555555555'],
                    durationMinDays: 3.0,
                    durationMaxDays: 5.5,
                    durationStartedAt: '2026-12-01T00:00:00Z',
                ),
            ],
            name: 'Launch',
            deadline: '2026-12-11T00:00:00Z',
        );

        $encoded = json_encode($plan->serialise(), JSON_THROW_ON_ERROR);
        $decoded = AppItemPlan::fromPayload(Fields::jsonObject(json_decode($encoded, false, 512, JSON_THROW_ON_ERROR), 'plan'));
        $this->assertEquals($plan, $decoded);

        // Explicit null duration bounds from JS wire payloads decode to null.
        $jsWire = '{"name":"Launch","revision":2,"deadline":"2026-12-11T00:00:00Z","parts":['
            .'{"itemUuid":"11111111-2222-4333-8444-555555555555","required":false,"prerequisites":[],"missing":false,"durationMinDays":null,"durationMaxDays":null,"durationStartedAt":null}'
            .']}';
        $fromJs = AppItemPlan::fromPayload(Fields::jsonObject(json_decode($jsWire, false, 512, JSON_THROW_ON_ERROR), 'plan'));
        $this->assertCount(1, $fromJs->parts);
        $this->assertFalse($fromJs->parts[0]->missing);
        $this->assertNull($fromJs->parts[0]->durationMinDays);
        $this->assertNull($fromJs->parts[0]->durationMaxDays);
        $this->assertNull($fromJs->parts[0]->durationStartedAt);

        $update = new AppPlanUpdate(
            expectedRevision: 2,
            parts: [
                new AppPlanPartUpdate(
                    itemUuid: '11111111-2222-4333-8444-555555555555',
                    required: false,
                    prerequisites: [],
                    missing: false,
                    linkToken: $share,
                ),
                new AppPlanPartUpdate(
                    itemUuid: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
                    required: true,
                    prerequisites: ['11111111-2222-4333-8444-555555555555'],
                    durationMinDays: 2.0,
                    durationMaxDays: 4.0,
                    durationStartedAt: '2026-12-02T00:00:00Z',
                ),
            ],
            deadline: '2026-12-11T00:00:00Z',
        );

        $updateEncoded = json_encode($update->serialise(), JSON_THROW_ON_ERROR);
        $decodedUpdate = AppPlanUpdate::fromPayload(
            Fields::jsonObject(json_decode($updateEncoded, false, 512, JSON_THROW_ON_ERROR), 'plan update'),
        );
        $this->assertEquals($update, $decodedUpdate);

        $debug = $update->parts[0]->__debugInfo();
        $this->assertSame('<redacted>', $debug['linkToken']);
        $this->assertNotSame(BillingAppPlan::class, AppItemPlan::class);
    }

    public function testPlanForecastJsonRoundTrip(): void
    {
        $forecast = new AppPlanForecast(
            revision: 2,
            asOf: '2026-12-02T00:00:00Z',
            horizon: '2027-01-01T00:00:00Z',
            model: 'plan_monte_carlo',
            requiredParts: 2,
            completedParts: 1,
            missingParts: [],
            canceledParts: 1,
            deadlineProbability: 0.84,
            median: '2026-12-11T12:00:00Z',
            previousMedian: '2026-12-12T00:00:00Z',
            lower: '2026-12-10T00:00:00Z',
            upper: '2026-12-13T00:00:00Z',
            horizonMissFraction: 0.05,
            observedProgress: [
                new AppPlanProgressPoint(at: '2026-12-01T09:00:00Z', completed: 1),
            ],
            projectedProgress: [
                new AppPlanProgressBand(at: '2026-12-11T12:00:00Z', lower: 1.0, median: 2.0, upper: 2.0),
            ],
            parts: [
                new AppPlanPartForecast(
                    itemUuid: '11111111-2222-4333-8444-555555555555',
                    required: true,
                    criticalPathFraction: 0.0,
                    completedAt: '2026-12-01T09:00:00Z',
                ),
                new AppPlanPartForecast(
                    itemUuid: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
                    required: true,
                    criticalPathFraction: 0.75,
                    completionMedian: '2026-12-11T12:00:00Z',
                    completionInterval: new AppForecastInterval(
                        confidence: 0.9,
                        lower: '2026-12-10T00:00:00Z',
                        upper: '2026-12-13T00:00:00Z',
                    ),
                    horizonMissFraction: 0.02,
                ),
            ],
        );

        $wire = $forecast->serialise();
        $encoded = json_encode($wire, JSON_THROW_ON_ERROR);
        $decoded = AppPlanForecast::fromPayload(
            Fields::jsonObject(json_decode($encoded, false, 512, JSON_THROW_ON_ERROR), 'plan forecast'),
        );
        $this->assertEquals($forecast, $decoded);

        // Minimal payload with null missingParts and omitted optional lists decodes cleanly.
        $minimalWire = '{"revision":1,"asOf":"2026-12-02T00:00:00Z","horizon":"2027-01-01T00:00:00Z",'
            .'"model":"plan_monte_carlo","requiredParts":0,"completedParts":0,"missingParts":null}';
        $minimal = AppPlanForecast::fromPayload(
            Fields::jsonObject(json_decode($minimalWire, false, 512, JSON_THROW_ON_ERROR), 'plan forecast'),
        );
        $this->assertSame([], $minimal->missingParts);
        $this->assertNull($minimal->canceledParts);
        $this->assertSame([], $minimal->observedProgress);
        $this->assertSame([], $minimal->projectedProgress);
        $this->assertSame([], $minimal->parts);
    }
}
