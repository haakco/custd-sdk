<?php

declare(strict_types=1);

namespace HaakCo\Custd\ErrorTracking;

/**
 * The sanitized event a browser or mobile application sends to its own authenticated relay.
 * It carries an exception type and code locations; a path or raw user identity never enters it.
 * Its optional message was scrubbed by the sender, and Client::captureEvent scrubs it again.
 */
final readonly class CaptureEvent
{
    private const FIELDS = ['eventId', 'platform', 'exceptionType', 'frames', 'mode', 'environment', 'release', 'correlationId', 'userKeyHash', 'message', 'traceId', 'spanId'];

    /** @param list<CaptureFrame> $frames */
    public function __construct(
        public string $platform,
        public string $exceptionType,
        public array $frames,
        public CaptureMode $mode,
        public ?string $release = null,
        public ?string $eventId = null,
        public ?string $correlationId = null,
        public ?string $userKeyHash = null,
        public ?string $message = null,
        public ?string $traceId = null,
        public ?string $spanId = null,
    ) {
        if (! in_array($platform, ['javascript', 'go'], true)
            || preg_match('/^[A-Za-z_$][A-Za-z0-9_$.]{0,127}$/D', $exceptionType) !== 1
            || count($frames) > 24
            || ($release !== null && preg_match('/^[a-zA-Z0-9@._+-]{1,200}$/D', $release) !== 1)
            || ($eventId !== null && preg_match('/^[a-f0-9]{32}$/D', $eventId) !== 1)
            || ($correlationId !== null && preg_match('/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/D', $correlationId) !== 1)
            || ($userKeyHash !== null && preg_match('/^[a-f0-9]{64}$/D', $userKeyHash) !== 1)
            || ($traceId !== null && preg_match('/^[0-9a-f]{32}$/D', $traceId) !== 1)
            || ($spanId !== null && preg_match('/^[0-9a-f]{16}$/D', $spanId) !== 1)
            || ($message !== null && preg_match('/^.{0,1024}$/suD', $message) !== 1)
        ) {
            throw new \InvalidArgumentException('custd: invalid error capture event');
        }
    }

    /**
     * Decode a relay request body. An unknown field, a wrong type or an unsafe value is refused.
     * The event's own environment is checked and then dropped: the relay reports its own.
     *
     * @param array<array-key, mixed> $data
     */
    public static function fromArray(array $data): self
    {
        $frames = $data['frames'] ?? null;
        $environment = $data['environment'] ?? null;
        if (array_diff(array_keys($data), self::FIELDS) !== []
            || ! is_array($frames) || ! array_is_list($frames)
            || ! is_string($environment) || preg_match('/^[a-zA-Z0-9._-]{1,64}$/D', $environment) !== 1
        ) {
            throw new \InvalidArgumentException('custd: invalid error capture event');
        }
        try {
            return new self(
                $data['platform'] ?? null,
                $data['exceptionType'] ?? null,
                array_map(self::frame(...), $frames),
                CaptureMode::from($data['mode'] ?? null),
                $data['release'] ?? null,
                $data['eventId'] ?? null,
                $data['correlationId'] ?? null,
                $data['userKeyHash'] ?? null,
                $data['message'] ?? null,
                $data['traceId'] ?? null,
                $data['spanId'] ?? null,
            );
        } catch (\TypeError|\ValueError) {
            throw new \InvalidArgumentException('custd: invalid error capture event');
        }
    }

    private static function frame(mixed $frame): CaptureFrame
    {
        if (! is_array($frame) || array_diff(array_keys($frame), ['filename', 'function', 'lineno', 'colno', 'in_app']) !== []) {
            throw new \InvalidArgumentException('custd: invalid error capture frame');
        }

        return new CaptureFrame(
            $frame['filename'] ?? null,
            $frame['lineno'] ?? null,
            $frame['colno'] ?? null,
            $frame['function'] ?? null,
            $frame['in_app'] ?? null,
        );
    }
}
