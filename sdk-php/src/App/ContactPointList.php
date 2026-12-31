<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Admin\AuthProject\ContactEmailPoint;
use HaakCo\Custd\Admin\AuthProject\ContactPhonePoint;
use HaakCo\Custd\Fields;

/**
 * All email and phone contact points linked to the signed-in application user.
 */
final readonly class ContactPointList
{
    /**
     * @param  list<ContactEmailPoint>  $emails
     * @param  list<ContactPhonePoint>  $phones
     */
    public function __construct(
        public array $emails,
        public array $phones,
        public ?string $defaultPhoneRegion = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(ContactEmailPoint::fromPayload(...), Fields::objects($payload, 'emails')),
            array_map(ContactPhonePoint::fromPayload(...), Fields::objects($payload, 'phones')),
            Fields::optionalString($payload, 'defaultPhoneRegion'),
        );
    }
}
