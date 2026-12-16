<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

final readonly class AppProcessingCreateJobRequest
{
    public function __construct(
        public string $fileId,
        public string $organisationId,
        public ?string $mode = null,
        public ?string $pipelineVersion = null,
        public ?string $promptVersion = null,
        public ?string $modelKey = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = [
            'fileId' => $this->fileId,
            'organisationId' => $this->organisationId,
        ];
        if ($this->mode !== null) {
            $payload['mode'] = $this->mode;
        }
        if ($this->pipelineVersion !== null) {
            $payload['pipelineVersion'] = $this->pipelineVersion;
        }
        if ($this->promptVersion !== null) {
            $payload['promptVersion'] = $this->promptVersion;
        }
        if ($this->modelKey !== null) {
            $payload['modelKey'] = $this->modelKey;
        }

        return $payload;
    }
}
