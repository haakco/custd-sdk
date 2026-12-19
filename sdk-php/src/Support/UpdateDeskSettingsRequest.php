<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to update support desk settings and per-app notice staff overrides. */
final readonly class UpdateDeskSettingsRequest
{
    /** @param list<EnvironmentNoticeStaff>|null $environmentNoticeStaff */
    public function __construct(
        public ?string $name = null,
        public ?bool $enabled = null,
        public ?int $retentionDays = null,
        public ?int $autoResolveDays = null,
        public ?int $autoCloseDays = null,
        public bool $clearReminderHours = false,
        public ?int $reminderHours = null,
        public ?array $environmentNoticeStaff = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $out = [];
        if ($this->name !== null) {
            $out['name'] = $this->name;
        }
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
        if ($this->clearReminderHours) {
            $out['clearReminderHours'] = true;
        }
        if ($this->reminderHours !== null) {
            $out['reminderHours'] = $this->reminderHours;
        }
        if ($this->environmentNoticeStaff !== null) {
            $out['environmentNoticeStaff'] = array_map(
                static fn (EnvironmentNoticeStaff $entry): array => $entry->serialise(),
                $this->environmentNoticeStaff,
            );
        }

        return $out;
    }
}
