<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppNotifications;

/** Request payload to configure or update an app's SMS provider settings. */
final readonly class UpsertSmsProviderRequest
{
    public function __construct(
        public string $providerSlug,
        public string $secretId,
        public ?string $apiBaseUrl = null,
        public ?string $senderId = null,
        public ?int $rateLimitPerMinute = null,
        public ?int $dailyCap = null,
        public ?bool $enabled = null,
        public ?bool $rotateCallback = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = [
            'providerSlug' => $this->providerSlug,
            'secretId' => $this->secretId,
        ];
        if ($this->apiBaseUrl !== null) {
            $payload['apiBaseUrl'] = $this->apiBaseUrl;
        }
        if ($this->senderId !== null) {
            $payload['senderId'] = $this->senderId;
        }
        if ($this->rateLimitPerMinute !== null) {
            $payload['rateLimitPerMinute'] = $this->rateLimitPerMinute;
        }
        if ($this->dailyCap !== null) {
            $payload['dailyCap'] = $this->dailyCap;
        }
        if ($this->enabled !== null) {
            $payload['enabled'] = $this->enabled;
        }
        if ($this->rotateCallback !== null) {
            $payload['rotateCallback'] = $this->rotateCallback;
        }

        return $payload;
    }
}
