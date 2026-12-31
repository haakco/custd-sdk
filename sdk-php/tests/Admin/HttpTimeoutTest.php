<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\Http;
use PHPUnit\Framework\TestCase;
use ReflectionMethod;

final class HttpTimeoutTest extends TestCase
{
    /** @return array<int, int> */
    private function timeoutOptions(?float $timeoutSeconds): array
    {
        $method = new ReflectionMethod(Http::class, 'curlTimeoutOptions');
        /** @var array<int, int> $options */
        $options = $method->invoke(null, $timeoutSeconds);

        return $options;
    }

    public function testDefaultTimeoutBoundsConnectTimeoutToFiveSeconds(): void
    {
        $options = $this->timeoutOptions(null);

        $this->assertSame(15000, $options[CURLOPT_TIMEOUT_MS]);
        $this->assertSame(5000, $options[CURLOPT_CONNECTTIMEOUT_MS]);
    }

    public function testShortTimeoutClampsConnectTimeoutToTotalTimeout(): void
    {
        $options = $this->timeoutOptions(2.0);

        $this->assertSame(2000, $options[CURLOPT_TIMEOUT_MS]);
        $this->assertSame(2000, $options[CURLOPT_CONNECTTIMEOUT_MS]);

        $subSecond = $this->timeoutOptions(0.25);

        $this->assertSame(250, $subSecond[CURLOPT_TIMEOUT_MS]);
        $this->assertSame(250, $subSecond[CURLOPT_CONNECTTIMEOUT_MS]);
    }

    public function testLongTimeoutStillCapsConnectTimeoutAtFiveSeconds(): void
    {
        $options = $this->timeoutOptions(60.0);

        $this->assertSame(60000, $options[CURLOPT_TIMEOUT_MS]);
        $this->assertSame(5000, $options[CURLOPT_CONNECTTIMEOUT_MS]);
    }
}
