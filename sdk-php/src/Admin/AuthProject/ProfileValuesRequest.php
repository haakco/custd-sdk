<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

use HaakCo\Custd\App\ApplicationProfileAddress;

/**
 * ProfileValuesRequest is one principal's requested profile values. The
 * environment, directory and principal come from the address, so the body can
 * name no boundary of its own. A write is an upsert, so repeating it converges.
 * A given address replaces the stored one; an all-empty address clears it.
 */
final readonly class ProfileValuesRequest
{
    /** @param  list<ApplicationProfileValue>  $values */
    public function __construct(public array $values = [], public ?ApplicationProfileAddress $address = null)
    {
        if ($values === [] && $address === null) {
            throw new \InvalidArgumentException('custd: application profile write needs a value or an address');
        }
    }

    /** @return array<string, mixed> */
    public function toPayload(): array
    {
        $body = [];
        if ($this->values !== []) {
            $body['values'] = array_map(static fn (ApplicationProfileValue $value): array => $value->toPayload(), $this->values);
        }
        if ($this->address !== null) {
            $body['address'] = (object) $this->address->serialise();
        }

        return $body;
    }
}
