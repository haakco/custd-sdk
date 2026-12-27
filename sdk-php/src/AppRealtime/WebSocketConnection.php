<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppRealtime;

/**
 * Non-blocking RFC 6455 WebSocket stream transport using PHP stdlib streams.
 *
 * @internal
 */
final class WebSocketConnection
{
    private const HANDSHAKE_MAX_BYTES = 16_384;
    private const READ_CHUNK_BYTES = 16_384;
    private const CLOSE_FLUSH_SECONDS = 0.25;

    /** @var resource|null */
    private mixed $stream = null;
    private string $readBuffer = '';
    private string $writeBuffer = '';
    private ?int $fragmentOpcode = null;
    private string $fragmentBuffer = '';
    private bool $closeFrameSent = false;
    private bool $closed = false;

    /**
     * @param resource $stream
     */
    private function __construct(
        mixed $stream,
        private readonly int $maxFrameBytes,
        string $leftoverBytes,
    ) {
        $this->stream = $stream;
        $this->readBuffer = $leftoverBytes;
    }

    public static function connect(
        string $url,
        float $timeoutSeconds,
        int $maxFrameBytes,
        bool $verifyTls = true,
        ?string $origin = null,
    ): self {
        $parts = self::parseWebSocketUrl($url);
        $transport = $parts['tls'] ? 'ssl' : 'tcp';
        $hostForSocket = str_contains($parts['host'], ':') ? "[{$parts['host']}]" : $parts['host'];
        $remote = "{$transport}://{$hostForSocket}:{$parts['port']}";

        $contextOptions = [];
        if ($parts['tls']) {
            $contextOptions['ssl'] = [
                'verify_peer' => $verifyTls,
                'verify_peer_name' => $verifyTls,
                'SNI_enabled' => true,
                'peer_name' => $parts['host'],
            ];
        }
        $context = stream_context_create($contextOptions);

        $errno = 0;
        $errstr = '';
        $stream = self::callQuietly(static function () use ($remote, &$errno, &$errstr, $timeoutSeconds, $context): mixed {
            return stream_socket_client(
                $remote,
                $errno,
                $errstr,
                max(0.1, $timeoutSeconds),
                STREAM_CLIENT_CONNECT,
                $context,
            );
        });

        if (!is_resource($stream)) {
            throw new AppRealtimeException("WebSocket connect failed ({$errno}): {$errstr}");
        }

        $deadline = microtime(true) + max(0.1, $timeoutSeconds);
        stream_set_blocking($stream, false);

        try {
            $leftover = self::performHandshake(
                $stream,
                $parts['hostHeader'],
                $parts['pathAndQuery'],
                $origin,
                $deadline,
            );
        } catch (\Throwable $e) {
            fclose($stream);
            throw $e;
        }

        return new self($stream, $maxFrameBytes, $leftover);
    }

    public function isClosed(): bool
    {
        return $this->closed || !is_resource($this->stream);
    }

    public function sendText(string $payload): void
    {
        $this->enqueue(WebSocketCodec::encodeClientFrame(WebSocketFrame::OPCODE_TEXT, $payload));
    }

    public function sendPing(string $payload = ''): void
    {
        $this->enqueue(WebSocketCodec::encodeClientFrame(WebSocketFrame::OPCODE_PING, substr($payload, 0, 125)));
    }

    public function sendPong(string $payload = ''): void
    {
        $this->enqueue(WebSocketCodec::encodeClientFrame(WebSocketFrame::OPCODE_PONG, substr($payload, 0, 125)));
    }

    public function close(int $code = WebSocketFrame::CLOSE_NORMAL, string $reason = '', bool $sendCloseFrame = true): void
    {
        if ($this->closed) {
            return;
        }

        if ($sendCloseFrame && !$this->closeFrameSent && is_resource($this->stream)) {
            $this->closeFrameSent = true;
            $this->writeBuffer .= WebSocketCodec::encodeCloseFrame($code, $reason);
            $this->flushUntilDeadline(microtime(true) + self::CLOSE_FLUSH_SECONDS);
        }

        $this->closeStream();
    }

    /**
     * Waits up to $timeoutSeconds for socket I/O and returns complete decoded frames.
     *
     * @return list<WebSocketFrame>
     */
    public function poll(float $timeoutSeconds): array
    {
        if ($this->isClosed()) {
            return [];
        }

        $frames = $this->drainFrames();
        if ($this->closed) {
            return $frames;
        }

        $this->flushWriteBuffer();
        if ($this->closed) {
            $frames[] = new WebSocketFrame(WebSocketFrame::OPCODE_CLOSE, pack('n', WebSocketFrame::CLOSE_ABNORMAL) . 'write failed');

            return $frames;
        }

        $stream = $this->stream;
        if (!is_resource($stream)) {
            $this->closed = true;

            return $frames;
        }

        $read = [$stream];
        $write = $this->writeBuffer !== '' ? [$stream] : null;
        $except = null;

        $clamped = max(0.0, $timeoutSeconds);
        $seconds = (int) floor($clamped);
        $microseconds = (int) floor(($clamped - $seconds) * 1_000_000);

        set_error_handler(static fn (): bool => true);
        try {
            $ready = stream_select($read, $write, $except, $seconds, $microseconds);
        } finally {
            restore_error_handler();
        }

        if ($ready === false) {
            $this->closeStream();
            $frames[] = new WebSocketFrame(WebSocketFrame::OPCODE_CLOSE, pack('n', WebSocketFrame::CLOSE_ABNORMAL) . 'select failed');

            return $frames;
        }

        if ($ready === 0) {
            return $frames;
        }

        if ($write !== null && in_array($stream, $write, true)) {
            $this->flushWriteBuffer();
            if ($this->closed) {
                $frames[] = new WebSocketFrame(WebSocketFrame::OPCODE_CLOSE, pack('n', WebSocketFrame::CLOSE_ABNORMAL) . 'write failed');

                return $frames;
            }
        }

        if (in_array($stream, $read, true)) {
            $eof = $this->readAvailable();
            $frames = [...$frames, ...$this->drainFrames()];
            if ($eof && !$this->closed) {
                $this->closeStream();
                $frames[] = new WebSocketFrame(WebSocketFrame::OPCODE_CLOSE, pack('n', WebSocketFrame::CLOSE_ABNORMAL) . 'connection closed');
            }
        }

        return $frames;
    }

    private function enqueue(string $rawFrame): void
    {
        if ($this->isClosed()) {
            return;
        }
        $this->writeBuffer .= $rawFrame;
        $this->flushWriteBuffer();
    }

    private function readAvailable(): bool
    {
        $stream = $this->stream;
        if (!is_resource($stream)) {
            return true;
        }

        $gotAny = false;
        while (true) {
            $chunk = self::callQuietly(static fn (): string|false => fread($stream, self::READ_CHUNK_BYTES));
            if ($chunk === false) {
                return true;
            }
            if ($chunk === '') {
                return !$gotAny || feof($stream);
            }
            $gotAny = true;
            $this->readBuffer .= $chunk;
            if (strlen($chunk) < self::READ_CHUNK_BYTES) {
                return feof($stream);
            }
        }
    }

    /**
     * @return list<WebSocketFrame>
     */
    private function drainFrames(): array
    {
        $events = [];
        while (!$this->closed) {
            try {
                $frame = WebSocketCodec::tryDecodeFrame($this->readBuffer, $this->maxFrameBytes);
            } catch (AppRealtimeException $e) {
                $this->close(1002, $e->getMessage());
                $events[] = new WebSocketFrame(WebSocketFrame::OPCODE_CLOSE, pack('n', 1002) . $e->getMessage());
                break;
            }

            if ($frame === null) {
                break;
            }

            $handled = $this->handleDecodedFrame($frame);
            if ($handled !== null) {
                $events[] = $handled;
            }
        }

        return $events;
    }

    private function handleDecodedFrame(WebSocketFrame $frame): ?WebSocketFrame
    {
        if ($frame->opcode === WebSocketFrame::OPCODE_PING) {
            $this->sendPong($frame->payload);

            return $frame;
        }

        if ($frame->opcode === WebSocketFrame::OPCODE_PONG) {
            return $frame;
        }

        if ($frame->opcode === WebSocketFrame::OPCODE_CLOSE) {
            $code = $frame->closeCode();
            $reason = $frame->closeReason();
            $this->close($code, $reason, !$this->closeFrameSent);

            return $frame;
        }

        return $this->reassembleDataFrame($frame);
    }

    private function reassembleDataFrame(WebSocketFrame $frame): ?WebSocketFrame
    {
        if ($frame->opcode === WebSocketFrame::OPCODE_CONTINUATION) {
            if ($this->fragmentOpcode === null) {
                $this->close(1002, 'unexpected continuation frame');

                return new WebSocketFrame(WebSocketFrame::OPCODE_CLOSE, pack('n', 1002) . 'unexpected continuation frame');
            }
            $this->fragmentBuffer .= $frame->payload;
            if (strlen($this->fragmentBuffer) > $this->maxFrameBytes) {
                $this->close(1009, 'message too large');

                return new WebSocketFrame(WebSocketFrame::OPCODE_CLOSE, pack('n', 1009) . 'message too large');
            }
            if (!$frame->fin) {
                return null;
            }
            $opcode = $this->fragmentOpcode;
            $payload = $this->fragmentBuffer;
            $this->fragmentOpcode = null;
            $this->fragmentBuffer = '';

            return new WebSocketFrame($opcode, $payload, true);
        }

        if ($frame->fin) {
            return $frame;
        }

        $this->fragmentOpcode = $frame->opcode;
        $this->fragmentBuffer = $frame->payload;

        return null;
    }

    private function flushWriteBuffer(): void
    {
        $stream = $this->stream;
        if (!is_resource($stream) || $this->writeBuffer === '') {
            return;
        }

        while ($this->writeBuffer !== '') {
            $written = self::callQuietly(fn (): int|false => fwrite($stream, $this->writeBuffer));
            if ($written === false) {
                $this->closeStream();

                return;
            }
            if ($written === 0) {
                return;
            }
            $this->writeBuffer = substr($this->writeBuffer, $written);
        }
    }

    private function flushUntilDeadline(float $deadline): void
    {
        while ($this->writeBuffer !== '' && is_resource($this->stream)) {
            $this->flushWriteBuffer();
            if ($this->writeBuffer === '' || !is_resource($this->stream)) {
                return;
            }
            $remaining = $deadline - microtime(true);
            if ($remaining <= 0.0) {
                return;
            }
            $read = null;
            $write = [$this->stream];
            $except = null;
            $seconds = (int) floor($remaining);
            $microseconds = (int) floor(($remaining - $seconds) * 1_000_000);
            $ready = self::callQuietly(static function () use (&$read, &$write, &$except, $seconds, $microseconds): int|false {
                return stream_select($read, $write, $except, $seconds, $microseconds);
            });
            if ($ready === false || $ready === 0) {
                return;
            }
        }
    }

    private function closeStream(): void
    {
        $this->closed = true;
        $this->writeBuffer = '';
        $stream = $this->stream;
        $this->stream = null;
        if (is_resource($stream)) {
            self::callQuietly(static fn (): bool => fclose($stream));
        }
    }

    /**
     * @param resource $stream
     */
    private static function performHandshake(
        mixed $stream,
        string $hostHeader,
        string $pathAndQuery,
        ?string $origin,
        float $deadline,
    ): string {
        $key = WebSocketCodec::buildHandshakeKey();
        $expectedAccept = WebSocketCodec::computeAcceptKey($key);
        $request = WebSocketCodec::buildUpgradeRequest($hostHeader, $pathAndQuery, $key, $origin);

        self::writeAllUntilDeadline($stream, $request, $deadline);

        $response = '';
        while (true) {
            $remaining = $deadline - microtime(true);
            if ($remaining <= 0.0) {
                throw new AppRealtimeException('WebSocket handshake timed out.');
            }
            $read = [$stream];
            $write = null;
            $except = null;
            $seconds = (int) floor($remaining);
            $microseconds = (int) floor(($remaining - $seconds) * 1_000_000);
            $ready = self::callQuietly(static function () use (&$read, &$write, &$except, $seconds, $microseconds): int|false {
                return stream_select($read, $write, $except, $seconds, $microseconds);
            });
            if ($ready === false) {
                throw new AppRealtimeException('WebSocket handshake select failed.');
            }
            if ($ready === 0) {
                throw new AppRealtimeException('WebSocket handshake timed out.');
            }

            $chunk = self::callQuietly(static fn (): string|false => fread($stream, self::READ_CHUNK_BYTES));
            if ($chunk === false || ($chunk === '' && feof($stream))) {
                throw new AppRealtimeException('WebSocket handshake closed by server.');
            }
            $response .= $chunk;
            $separatorPos = strpos($response, "\r\n\r\n");
            if ($separatorPos !== false) {
                $headerBlock = substr($response, 0, $separatorPos);
                $leftover = substr($response, $separatorPos + 4);
                WebSocketCodec::validateHandshakeResponse($headerBlock, $expectedAccept);

                return $leftover;
            }
            if (strlen($response) > self::HANDSHAKE_MAX_BYTES) {
                throw new AppRealtimeException('WebSocket handshake response exceeded limit.');
            }
        }
    }

    /**
     * @param resource $stream
     */
    private static function writeAllUntilDeadline(mixed $stream, string $data, float $deadline): void
    {
        $buffer = $data;
        while ($buffer !== '') {
            $remaining = $deadline - microtime(true);
            if ($remaining <= 0.0) {
                throw new AppRealtimeException('WebSocket handshake write timed out.');
            }
            $read = null;
            $write = [$stream];
            $except = null;
            $seconds = (int) floor($remaining);
            $microseconds = (int) floor(($remaining - $seconds) * 1_000_000);
            $ready = self::callQuietly(static function () use (&$read, &$write, &$except, $seconds, $microseconds): int|false {
                return stream_select($read, $write, $except, $seconds, $microseconds);
            });
            if ($ready === false || $ready === 0) {
                throw new AppRealtimeException('WebSocket handshake write failed.');
            }
            $written = self::callQuietly(static fn (): int|false => fwrite($stream, $buffer));
            if ($written === false) {
                throw new AppRealtimeException('WebSocket handshake write failed.');
            }
            $buffer = substr($buffer, $written);
        }
    }

    /**
     * @return array{tls: bool, host: string, port: int, hostHeader: string, pathAndQuery: string}
     */
    private static function parseWebSocketUrl(string $url): array
    {
        $parsed = parse_url($url);
        if (!is_array($parsed) || !isset($parsed['scheme'], $parsed['host'])) {
            throw new AppRealtimeException("Invalid WebSocket URL: {$url}");
        }

        $scheme = strtolower($parsed['scheme']);
        if ($scheme !== 'ws' && $scheme !== 'wss') {
            throw new AppRealtimeException("Unsupported WebSocket scheme: {$scheme}");
        }

        $tls = $scheme === 'wss';
        $host = trim($parsed['host'], '[]');
        $defaultPort = $tls ? 443 : 80;
        $port = $parsed['port'] ?? $defaultPort;
        $hostForHeader = str_contains($host, ':') ? "[{$host}]" : $host;
        $hostHeader = $port === $defaultPort ? $hostForHeader : "{$hostForHeader}:{$port}";

        $path = $parsed['path'] ?? '/';
        if ($path === '') {
            $path = '/';
        }
        $query = isset($parsed['query']) && $parsed['query'] !== '' ? "?{$parsed['query']}" : '';

        return [
            'tls' => $tls,
            'host' => $host,
            'port' => $port,
            'hostHeader' => $hostHeader,
            'pathAndQuery' => $path . $query,
        ];
    }

    /**
     * @template T
     * @param \Closure(): T $operation
     * @return T
     */
    private static function callQuietly(\Closure $operation): mixed
    {
        set_error_handler(static fn (): bool => true);
        try {
            return $operation();
        } finally {
            restore_error_handler();
        }
    }
}
