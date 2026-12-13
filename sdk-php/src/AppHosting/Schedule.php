<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** Named recurring job run from the app's release bundle with the server's environment. */
final readonly class Schedule
{
    /** @param list<string> $command */
    public function __construct(
        public string $key,
        public array $command,
        public string $cron,
        public ?string $timezone = null,
        public ?int $timeoutSeconds = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'key'),
            Fields::optionalStrings($payload, 'command') ?? [],
            Fields::string($payload, 'cron'),
            Fields::optionalString($payload, 'timezone'),
            Fields::optionalInteger($payload, 'timeoutSeconds'),
        );
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = [
            'key' => $this->key,
            'command' => $this->command,
            'cron' => $this->cron,
        ];
        if ($this->timezone !== null) {
            $payload['timezone'] = $this->timezone;
        }
        if ($this->timeoutSeconds !== null) {
            $payload['timeoutSeconds'] = $this->timeoutSeconds;
        }

        return $payload;
    }
}
