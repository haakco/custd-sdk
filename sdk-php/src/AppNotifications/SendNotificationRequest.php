<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppNotifications;

/** Request payload to send or schedule an app notification. */
final readonly class SendNotificationRequest
{
    /**
     * @param array<string, mixed>|null $variables
     */
    public function __construct(
        public string $templateKey,
        public string $sourceKey,
        public ?int $version = null,
        public ?string $recipientEmail = null,
        public ?string $recipientPhone = null,
        public ?array $variables = null,
        public ?string $scheduledAt = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = [
            'templateKey' => $this->templateKey,
            'sourceKey' => $this->sourceKey,
        ];
        if ($this->version !== null) {
            $payload['version'] = $this->version;
        }
        if ($this->recipientEmail !== null) {
            $payload['recipientEmail'] = $this->recipientEmail;
        }
        if ($this->recipientPhone !== null) {
            $payload['recipientPhone'] = $this->recipientPhone;
        }
        if ($this->variables !== null) {
            $payload['variables'] = (object) $this->variables;
        }
        if ($this->scheduledAt !== null) {
            $payload['scheduledAt'] = $this->scheduledAt;
        }

        return $payload;
    }
}
