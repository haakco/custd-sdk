<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

final readonly class AppProcessingMergeCandidatesRequest
{
    /**
     * @param list<string> $sourceResultUuids
     */
    public function __construct(
        public string $organisationId,
        public array $sourceResultUuids,
        public ?string $textCandidateId = null,
        public ?string $descriptionCandidateId = null,
        public ?string $textOverride = null,
        public ?string $descriptionOverride = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = [
            'organisationId' => $this->organisationId,
            'sourceResultUuids' => $this->sourceResultUuids,
        ];
        if ($this->textCandidateId !== null) {
            $payload['textCandidateId'] = $this->textCandidateId;
        }
        if ($this->descriptionCandidateId !== null) {
            $payload['descriptionCandidateId'] = $this->descriptionCandidateId;
        }
        if ($this->textOverride !== null) {
            $payload['textOverride'] = $this->textOverride;
        }
        if ($this->descriptionOverride !== null) {
            $payload['descriptionOverride'] = $this->descriptionOverride;
        }

        return $payload;
    }
}
