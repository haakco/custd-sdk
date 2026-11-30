<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/** A name seen for one chat address, such as a group subject. */
final readonly class AppMessageChatName
{
    public function __construct(
        public string $chatAddress,
        public string $name,
        public string $observedAt,
    ) {
    }

    /** @return array<string, string> */
    public function serialise(): array
    {
        return ['chatAddress' => $this->chatAddress, 'name' => $this->name, 'observedAt' => $this->observedAt];
    }
}
