<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppRealtime;

/**
 * Pure-PHP RFC 6455 handshake and frame codec using only stdlib functions.
 *
 * @internal
 */
final class WebSocketCodec
{
    private const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

    public static function buildHandshakeKey(): string
    {
        return base64_encode(random_bytes(16));
    }

    public static function computeAcceptKey(string $clientKey): string
    {
        return base64_encode(hash('sha1', $clientKey . self::WS_GUID, true));
    }

    public static function buildUpgradeRequest(
        string $hostHeader,
        string $pathAndQuery,
        string $clientKey,
        ?string $origin = null,
    ): string {
        $lines = [
            "GET {$pathAndQuery} HTTP/1.1",
            "Host: {$hostHeader}",
            'Upgrade: websocket',
            'Connection: Upgrade',
            "Sec-WebSocket-Key: {$clientKey}",
            'Sec-WebSocket-Version: 13',
        ];
        if ($origin !== null && $origin !== '') {
            $lines[] = "Origin: {$origin}";
        }

        return implode("\r\n", $lines) . "\r\n\r\n";
    }

    public static function validateHandshakeResponse(string $headerBlock, string $expectedAccept): void
    {
        $lines = preg_split('/\r?\n/', $headerBlock);
        if (!is_array($lines) || $lines === []) {
            throw new AppRealtimeException('Empty WebSocket handshake response.');
        }

        $statusLine = array_shift($lines);
        if (!preg_match('/^HTTP\/1\.[01]\s+101(?:\s|$)/', $statusLine)) {
            throw new AppRealtimeException("WebSocket handshake rejected: {$statusLine}");
        }

        $headers = self::parseHeaders($lines);

        $upgrade = strtolower($headers['upgrade'] ?? '');
        if ($upgrade !== 'websocket') {
            throw new AppRealtimeException('WebSocket handshake missing Upgrade: websocket header.');
        }

        $connection = strtolower($headers['connection'] ?? '');
        if (!str_contains($connection, 'upgrade')) {
            throw new AppRealtimeException('WebSocket handshake missing Connection: Upgrade header.');
        }

        $accept = trim($headers['sec-websocket-accept'] ?? '');
        if ($accept === '' || !hash_equals($expectedAccept, $accept)) {
            throw new AppRealtimeException('WebSocket handshake Sec-WebSocket-Accept mismatch.');
        }
    }

    public static function encodeClientFrame(int $opcode, string $payload, ?string $maskKey = null): string
    {
        $mask = $maskKey ?? random_bytes(4);
        if (strlen($mask) !== 4) {
            throw new AppRealtimeException('WebSocket mask key must be exactly 4 bytes.');
        }

        $length = strlen($payload);
        $firstByte = 0x80 | ($opcode & 0x0F);

        if ($length <= 125) {
            $header = pack('CC', $firstByte, 0x80 | $length);
        } elseif ($length <= 65535) {
            $header = pack('CCn', $firstByte, 0x80 | 126, $length);
        } else {
            $header = pack('CCJ', $firstByte, 0x80 | 127, $length);
        }

        return $header . $mask . self::applyMask($payload, $mask);
    }

    public static function encodeCloseFrame(int $code = WebSocketFrame::CLOSE_NORMAL, string $reason = '', ?string $maskKey = null): string
    {
        $payload = pack('n', $code) . substr($reason, 0, 123);

        return self::encodeClientFrame(WebSocketFrame::OPCODE_CLOSE, $payload, $maskKey);
    }

    public static function tryDecodeFrame(string &$buffer, int $maxPayloadBytes): ?WebSocketFrame
    {
        $available = strlen($buffer);
        if ($available < 2) {
            return null;
        }

        $b0 = ord($buffer[0]);
        $b1 = ord($buffer[1]);
        $fin = ($b0 & 0x80) !== 0;
        if (($b0 & 0x70) !== 0) {
            throw new AppRealtimeException('Unexpected WebSocket RSV bits set.');
        }

        $opcode = $b0 & 0x0F;
        $masked = ($b1 & 0x80) !== 0;
        $length = $b1 & 0x7F;
        $offset = 2;

        if ($length === 126) {
            if ($available < $offset + 2) {
                return null;
            }
            $unpacked = unpack('nlen', substr($buffer, $offset, 2));
            $length = self::requireIntLength($unpacked);
            $offset += 2;
        } elseif ($length === 127) {
            if ($available < $offset + 8) {
                return null;
            }
            $unpacked = unpack('Jlen', substr($buffer, $offset, 8));
            $length = self::requireIntLength($unpacked);
            $offset += 8;
        }

        if ($opcode >= 0x8 && (!$fin || $length > 125)) {
            throw new AppRealtimeException('Invalid WebSocket control frame.');
        }

        if ($length < 0 || $length > $maxPayloadBytes) {
            throw new AppRealtimeException("WebSocket frame exceeds limit of {$maxPayloadBytes} bytes.");
        }

        $maskKey = '';
        if ($masked) {
            if ($available < $offset + 4) {
                return null;
            }
            $maskKey = substr($buffer, $offset, 4);
            $offset += 4;
        }

        if ($available < $offset + $length) {
            return null;
        }

        $payload = $length > 0 ? substr($buffer, $offset, $length) : '';
        if ($masked && $length > 0) {
            $payload = self::applyMask($payload, $maskKey);
        }

        $buffer = substr($buffer, $offset + $length);

        return new WebSocketFrame($opcode, $payload, $fin);
    }

    public static function applyMask(string $payload, string $maskKey): string
    {
        $length = strlen($payload);
        if ($length === 0) {
            return '';
        }

        $repeated = str_repeat($maskKey, intdiv($length, 4)) . substr($maskKey, 0, $length % 4);

        return $payload ^ $repeated;
    }

    /**
     * @param list<string> $lines
     * @return array<string, string>
     */
    private static function parseHeaders(array $lines): array
    {
        $headers = [];
        foreach ($lines as $line) {
            $pos = strpos($line, ':');
            if ($pos === false) {
                continue;
            }
            $name = strtolower(trim(substr($line, 0, $pos)));
            $value = trim(substr($line, $pos + 1));
            $headers[$name] = $value;
        }

        return $headers;
    }

    /**
     * @param array<int|string, mixed>|false $unpacked
     */
    private static function requireIntLength(array|false $unpacked): int
    {
        if (!is_array($unpacked) || !isset($unpacked['len']) || !is_int($unpacked['len'])) {
            throw new AppRealtimeException('Failed to unpack WebSocket payload length.');
        }

        return $unpacked['len'];
    }
}
