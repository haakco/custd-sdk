<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to create a new support desk and its default mailbox. */
final readonly class CreateDeskRequest
{
    public function __construct(
        public string $name,
        public ?bool $enabled = null,
        public ?int $retentionDays = null,
        public ?int $autoResolveDays = null,
        public ?int $autoCloseDays = null,
        public ?int $reminderHours = null,
        public ?string $defaultMailboxName = null,
        public ?string $defaultSenderName = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $out = ['name' => $this->name];
        if ($this->enabled !== null) {
            $out['enabled'] = $this->enabled;
        }
        if ($this->retentionDays !== null) {
            $out['retentionDays'] = $this->retentionDays;
        }
        if ($this->autoResolveDays !== null) {
            $out['autoResolveDays'] = $this->autoResolveDays;
        }
        if ($this->autoCloseDays !== null) {
            $out['autoCloseDays'] = $this->autoCloseDays;
        }
        if ($this->reminderHours !== null) {
            $out['reminderHours'] = $this->reminderHours;
        }
        if ($this->defaultMailboxName !== null && $this->defaultMailboxName !== '') {
            $out['defaultMailboxName'] = $this->defaultMailboxName;
        }
        if ($this->defaultSenderName !== null && $this->defaultSenderName !== '') {
            $out['defaultSenderName'] = $this->defaultSenderName;
        }

        return $out;
    }
}
