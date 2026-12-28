<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\AdminProblemException;
use HaakCo\Custd\AppNotifications\RotateSigningSecretRequest;
use HaakCo\Custd\Problem;
use HaakCo\Custd\Testing\FakeCustd;
use HaakCo\Custd\Testing\FakeCustdConfig;
use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

/** The durable job and customer webhook rules every FakeCustd shares with Custd. */
final class FakeDurableJobsTest extends TestCase
{
    #[TestWith(['fake-durable-jobs.json'])]
    #[TestWith(['fake-customer-webhooks.json'])]
    public function test_answers_the_shared_contract(string $file): void
    {
        $fixture = json_decode(
            (string) file_get_contents(__DIR__ . '/../../contract-fixtures/' . $file),
            true,
            512,
            JSON_THROW_ON_ERROR,
        );
        $now = $fixture['startUnix'];
        $fake = new FakeCustd(new FakeCustdConfig(clock: static function () use (&$now): float {
            return (float) $now;
        }));
        $saved = ['{environmentId}' => $fixture['environmentId']];
        $fill = static function (mixed $value) use (&$saved): mixed {
            return is_string($value) ? strtr($value, $saved) : $value;
        };

        self::assertNotEmpty($fixture['steps']);
        foreach ($fixture['steps'] as $step) {
            $now += $step['advanceSeconds'] ?? 0;
            if (isset($step['setJobStatus'])) {
                $fake->setJobStatus($fill($step['setJobStatus']['job']), $step['setJobStatus']['status']);
            }
            ['request' => $request, 'response' => $want, 'name' => $name] = $step;
            $answer = $fake->handleRequest(
                $request['method'],
                FakeCustdConfig::DEFAULT_API_URL . $fill($request['path']),
                isset($request['body']) ? json_encode($request['body'], JSON_THROW_ON_ERROR) : null,
                '',
            );
            self::assertSame($want['status'], $answer['status'], $name . ': ' . $answer['body']);
            $body = json_decode($answer['body'], true, 512, JSON_THROW_ON_ERROR);
            foreach ($want['equals'] ?? [] as $field => $value) {
                self::assertSame($fill($value), $body[$field] ?? null, "{$name}: {$field}");
            }
            foreach ($want['differs'] ?? [] as $field => $value) {
                self::assertNotEmpty($body[$field] ?? null, "{$name}: {$field}");
                self::assertNotSame($fill($value), $body[$field], "{$name}: {$field}");
            }
            foreach ($want['absent'] ?? [] as $field) {
                self::assertArrayNotHasKey($field, $body, $name);
            }
            foreach ($want['save'] ?? [] as $key => $field) {
                $saved['{' . $key . '}'] = $body[$field];
            }
        }
    }

    public function test_refuses_to_set_the_status_of_an_unknown_job(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        (new FakeCustd())->setJobStatus('missing', 'running');
    }

    public function test_rotates_through_the_app_client_with_an_override(): void
    {
        $jobs = (new FakeCustd())->client()->app()->jobs();
        $first = $jobs->rotateSigningSecret();
        try {
            $jobs->rotateSigningSecret();
            self::fail('a second rotation in the grace window was accepted');
        } catch (AdminProblemException $refused) {
            self::assertSame(409, $refused->status);
            self::assertSame(Problem::SIGNING_SECRET_ROTATION_IN_PROGRESS_CODE, $refused->problem->code);
        }
        $forced = $jobs->rotateSigningSecret(new RotateSigningSecretRequest(force: true));
        self::assertSame($first->signingSecret, $forced->previousSigningSecret);
        $revoked = $jobs->rotateSigningSecret(new RotateSigningSecretRequest(revokePrevious: true));
        self::assertNull($revoked->previousSigningSecret);
    }
}
