<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Tracing\Client;
use HaakCo\Custd\Tracing\Config;
use HaakCo\Custd\Tracing\Outcome;
use PHPUnit\Framework\TestCase;

/** Sends a trace with the SDK's own transport to a server on this machine. */
final class TracingDeliveryTest extends TestCase
{
    private string $recordFile = '';

    /** @var null|resource */
    private mixed $server = null;

    protected function tearDown(): void
    {
        if (is_resource($this->server)) {
            proc_terminate($this->server);
            proc_close($this->server);
        }
        if ($this->recordFile !== '') {
            unlink($this->recordFile);
        }
    }

    public function test_a_trace_is_posted_once_and_a_redirect_is_not_followed(): void
    {
        $key = 'site_tk_'.str_repeat('a', 48);
        $client = new Client(new Config($key, 'api', $this->startServer(), sample: 1));
        $delivery = $client->finish($client->start(), Outcome::request('GET', '/orders', 200));

        self::assertNotNull($delivery);
        self::assertFalse($client->send($delivery));
        $lines = file($this->recordFile, FILE_IGNORE_NEW_LINES);
        self::assertIsArray($lines);
        self::assertCount(1, $lines);
        self::assertSame(
            ['method' => 'POST', 'path' => '/v1/traces', 'authorization' => "Bearer $key", 'contentType' => 'application/json', 'body' => $delivery->body],
            json_decode($lines[0], true, flags: JSON_THROW_ON_ERROR),
        );
    }

    public function test_a_server_that_is_not_there_is_ignored(): void
    {
        $client = new Client(new Config('site_tk_'.str_repeat('a', 48), 'api', 'http://127.0.0.1:'.self::freePort(), sample: 1));
        $delivery = $client->finish($client->start(), Outcome::request('GET', '/orders', 200));

        self::assertNotNull($delivery);
        self::assertFalse($client->send($delivery));
    }

    private function startServer(): string
    {
        $this->recordFile = (string) tempnam(sys_get_temp_dir(), 'custd-trace');
        $port = self::freePort();
        $server = proc_open(
            [PHP_BINARY, '-S', "127.0.0.1:$port", __DIR__.'/Fixtures/record-request.php'],
            [['file', '/dev/null', 'r'], ['file', '/dev/null', 'w'], ['pipe', 'w']],
            $pipes,
            env_vars: ['RECORD_FILE' => $this->recordFile],
        );
        self::assertIsResource($server);
        $this->server = $server;
        self::assertStringContainsString('started', (string) fgets($pipes[2]));

        return "http://127.0.0.1:$port";
    }

    private static function freePort(): int
    {
        $socket = stream_socket_server('tcp://127.0.0.1:0');
        self::assertIsResource($socket);
        $port = (int) substr((string) strrchr((string) stream_socket_get_name($socket, false), ':'), 1);
        fclose($socket);

        return $port;
    }
}
