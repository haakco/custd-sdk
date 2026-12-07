<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

/** Something a contact did in your application. $id is your UUID for it. */
final readonly class CampaignContactEvent
{
    public function __construct(public string $id, public string $email, public string $name, public string $occurredAt)
    {
    }

    /** @return array{id:string, email:string, name:string, occurredAt:string} */
    public function serialise(): array
    {
        return ['id' => $this->id, 'email' => $this->email, 'name' => $this->name, 'occurredAt' => $this->occurredAt];
    }
}
