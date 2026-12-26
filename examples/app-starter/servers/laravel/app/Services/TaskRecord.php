<?php

declare(strict_types=1);

namespace App\Services;

/**
 * Typed representation of one organisation-scoped task row from migrations/001_tasks.sql.
 */
final readonly class TaskRecord
{
    public function __construct(
        public string $id,
        public string $organisationId,
        public string $title,
        public bool $completed,
        public string $createdBy,
        public string $createdAt,
        public string $updatedAt,
        public ?string $attachmentFileId = null,
        public ?string $attachmentFilename = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        $payload = [
            'id' => $this->id,
            'organisationId' => $this->organisationId,
            'title' => $this->title,
            'completed' => $this->completed,
            'createdBy' => $this->createdBy,
            'createdAt' => $this->createdAt,
            'updatedAt' => $this->updatedAt,
        ];

        if ($this->attachmentFileId !== null && $this->attachmentFileId !== '') {
            $payload['attachmentFileId'] = $this->attachmentFileId;
        }
        if ($this->attachmentFilename !== null && $this->attachmentFilename !== '') {
            $payload['attachmentFilename'] = $this->attachmentFilename;
        }

        return $payload;
    }
}
