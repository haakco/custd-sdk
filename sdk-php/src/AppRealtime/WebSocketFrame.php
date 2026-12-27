<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppRealtime;

/**
 * Represents one decoded RFC 6455 WebSocket frame (or reassembled data message).
 *
 * @internal
 */
final readonly class WebSocketFrame
{
    public const OPCODE_CONTINUATION = 0x0;
    public const OPCODE_TEXT = 0x1;
    public const OPCODE_BINARY = 0x2;
    public const OPCODE_CLOSE = 0x8;
    public const OPCODE_PING = 0x9;
    public const OPCODE_PONG = 0xA;

    public const CLOSE_NORMAL = 1000;
    public const CLOSE_ABNORMAL = 1006;

    public function __construct(
        public int $opcode,
        public string $payload,
        public bool $fin = true,
    ) {
    }

    public function closeCode(): int
    {
        if ($this->opcode !== self::OPCODE_CLOSE || strlen($this->payload) < 2) {
            return self::CLOSE_ABNORMAL;
        }

        $unpacked = unpack('ncode', substr($this->payload, 0, 2));
        if (!is_array($unpacked) || !isset($unpacked['code']) || !is_int($unpacked['code'])) {
            return self::CLOSE_ABNORMAL;
        }

        return $unpacked['code'];
    }

    public function closeReason(): string
    {
        if ($this->opcode !== self::OPCODE_CLOSE || strlen($this->payload) <= 2) {
            return '';
        }

        return substr($this->payload, 2);
    }
}
