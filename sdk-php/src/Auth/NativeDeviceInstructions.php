<?php

declare(strict_types=1);

namespace HaakCo\Custd\Auth;

/** NativeDeviceInstructions is what a device-code sign-in shows the person: where to approve and the code to enter. */
final readonly class NativeDeviceInstructions
{
    public function __construct(
        public string $verificationUri,
        public string $userCode,
        public int $expiresIn,
    ) {
    }
}
