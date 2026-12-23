<?php

declare(strict_types=1);

namespace HaakCo\Custd\ErrorTracking;

/** A message-free mobile error report sent before sign-in. It carries 1 to 24 frames and never a message, user or request. */
final readonly class MobileErrorReport
{
    /** @param list<MobileErrorFrame> $frames */
    public function __construct(
        public string $platform,
        public string $exceptionType,
        public array $frames,
        public CaptureMode $mode,
        public string $environment,
        public ?string $release = null,
        public ?string $eventId = null,
        public ?string $correlationId = null,
        public ?string $userKeyHash = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [
            'platform' => $this->platform,
            'exceptionType' => $this->exceptionType,
            'frames' => array_map(static fn (MobileErrorFrame $item): array => $item->serialise(), $this->frames),
            'mode' => $this->mode->value,
            'environment' => $this->environment,
        ];
        if ($this->release !== null) {
            $body['release'] = $this->release;
        }
        if ($this->eventId !== null) {
            $body['eventId'] = $this->eventId;
        }
        if ($this->correlationId !== null) {
            $body['correlationId'] = $this->correlationId;
        }
        if ($this->userKeyHash !== null) {
            $body['userKeyHash'] = $this->userKeyHash;
        }

        return $body;
    }
}
