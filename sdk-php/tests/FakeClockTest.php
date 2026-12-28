<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\AppNotifications\EnqueueJobRequest;
use HaakCo\Custd\AppNotifications\NotifyRequest;
use HaakCo\Custd\AppNotifications\UpdatePreferencesRequest;
use HaakCo\Custd\Testing\FakeCustd;
use HaakCo\Custd\Testing\FakeCustdConfig;
use PHPUnit\Framework\TestCase;

/** The clock option every FakeCustd has: all the times it writes follow the clock it was given. */
final class FakeClockTest extends TestCase
{
    public function test_every_time_follows_the_given_clock(): void
    {
        $now = 1_797_600_000.0; // 2026-12-18T13:20:00Z
        $fake = new FakeCustd(new FakeCustdConfig(clock: static function () use (&$now): float {
            return $now;
        }));
        $app = $fake->client()->app();

        $payload = explode('.', $fake->mintToken())[1];
        $claims = json_decode((string) base64_decode(strtr($payload, '-_', '+/')), true, 512, JSON_THROW_ON_ERROR);
        self::assertSame(1_797_600_000, $claims['iat']);

        $job = $app->jobs()->enqueue(new EnqueueJobRequest(jobKey: 'digest', targetUrl: 'https://app.example.com/jobs/digest'));
        self::assertSame('2026-12-18T13:20:00Z', $job->createdAt);
        $now += 60;
        self::assertSame('2026-12-18T13:21:00Z', $app->jobs()->cancel($job->id)->updatedAt);

        $app->inbox()->updatePreferences('ada', new UpdatePreferencesRequest(
            quietHoursEnabled: true,
            timezone: 'UTC',
            quietHoursEnd: '14:00',
            quietHoursStart: '13:00',
        ));
        $notify = static fn (string $key) => $app->inbox()->notify(new NotifyRequest(
            body: 'Soon',
            eventKey: 'reminder',
            recipientSubject: 'ada',
            sourceKey: $key,
            title: 'Reminder',
            preferredChannels: ['email'],
            recipientEmail: 'ada@example.com',
        ));
        self::assertSame('2026-12-18T14:00:00Z', $notify('n-1')->delayedUntil);
        $now += 3600;
        self::assertSame('queued', $notify('n-2')->status);
    }
}
