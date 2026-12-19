<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Identifies an acting customer user supplied by the client's server. */
final readonly class ActorUser
{
    public function __construct(
        public string $id,
        public ?string $name = null,
        public ?string $email = null,
        public bool $emailVerified = false,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $out = ['id' => $this->id];
        if ($this->name !== null && $this->name !== '') {
            $out['name'] = $this->name;
        }
        if ($this->email !== null && $this->email !== '') {
            $out['email'] = $this->email;
        }
        if ($this->emailVerified) {
            $out['emailVerified'] = true;
        }

        return $out;
    }
}
