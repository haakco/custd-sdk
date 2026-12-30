<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\DeliveryAnswer;
use HaakCo\Custd\ErrorTracking\CaptureOutcome;
use HaakCo\Custd\ErrorTracking\CaptureRequest;
use HaakCo\Custd\ErrorTracking\Client;
use HaakCo\Custd\ErrorTracking\Config;
use HaakCo\Custd\ErrorTracking\DeliveryRequest;
use HaakCo\Custd\ErrorTracking\Resend;
use PHPUnit\Framework\TestCase;

final class ErrorResendTest extends TestCase
{
    public function test_the_shared_rule(): void
    {
        $rule = json_decode((string) file_get_contents(__DIR__.'/../../contract-fixtures/error-resend.json'), true, flags: JSON_THROW_ON_ERROR);
        foreach ($rule['cases'] as $case) {
            foreach ([0, 1] as $chance) {
                $wait = Resend::waitSeconds($case['resends'], $case['status'], $case['retryAfter'], $chance);
                if ($case['waitSeconds'] === null) {
                    self::assertNull($wait, $case['name']);
                } else {
                    self::assertEqualsWithDelta($case['waitSeconds'] * (1 + $rule['jitter'] * $chance), $wait, 1e-9, $case['name']);
                }
            }
        }
    }

    public function test_a_report_can_be_sent_again_unchanged_until_no_try_is_left(): void
    {
        $bodies = [];
        $key = 'site_pk_'.str_repeat('a', 48);
        $client = new Client(new Config('https://errors.example.test', $key, 'test'), function (DeliveryRequest $request) use (&$bodies): DeliveryAnswer {
            $bodies[] = $request->body;

            return new DeliveryAnswer(503, '17');
        });
        $result = $client->captureException(new CaptureRequest(new \RuntimeException('x')));
        self::assertSame([CaptureOutcome::Rejected, 503], [$result->outcome, $result->status]);
        self::assertNotNull($result->resend);
        self::assertGreaterThanOrEqual(17, $result->resend->delaySeconds);
        self::assertStringNotContainsString($key, serialize($result->resend));

        for ($tries = 0; $result->resend !== null; $tries++) {
            $result = $client->resend($result->resend);
        }
        self::assertSame(3, $tries);
        self::assertCount(4, $bodies);
        self::assertCount(1, array_unique($bodies));
    }

    public function test_an_accepted_or_refused_report_is_not_sent_again(): void
    {
        foreach ([200, 400, 401] as $status) {
            $client = new Client(new Config('https://errors.example.test', 'site_pk_'.str_repeat('a', 48), 'test'), static fn (): int => $status);
            self::assertNull($client->captureException(new CaptureRequest(new \RuntimeException()))->resend);
        }
    }
}
