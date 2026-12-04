<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CampaignAudienceSegmentDraft
{
    /** @param list<CampaignContactValue> $predicates */
    public function __construct(public string $name, public string $audienceListId, public array $predicates)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'name'),
            Fields::string($payload, 'audienceListId'),
            array_map(CampaignContactValue::fromPayload(...), Fields::objects($payload, 'predicates')),
        );
    }

    /** @return array{name:string, audienceListId:string, predicates:list<array<string, string|int|bool>>} */
    public function serialise(): array
    {
        return [
            'name' => $this->name,
            'audienceListId' => $this->audienceListId,
            'predicates' => array_map(static fn (CampaignContactValue $value): array => $value->serialise(), $this->predicates),
        ];
    }
}
