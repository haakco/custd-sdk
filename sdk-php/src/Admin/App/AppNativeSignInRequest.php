<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

/**
 * AppNativeSignInRequest declares or removes an app's native sign-in client, made against the
 * environment revision Auth Project Status reports. Enabled needs hosted web sign-in on.
 */
final readonly class AppNativeSignInRequest
{
    public function __construct(
        public bool $enabled,
        public int $expectedRevision,
        public ?string $customScheme = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [
            'enabled' => $this->enabled,
            'expectedRevision' => $this->expectedRevision,
        ];
        if ($this->customScheme !== null) {
            $body['customScheme'] = $this->customScheme;
        }

        return $body;
    }
}
