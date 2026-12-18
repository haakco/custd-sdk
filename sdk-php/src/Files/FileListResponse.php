<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

use HaakCo\Custd\Fields;

/** Paginated list of private files for an organisation. */
final readonly class FileListResponse
{
    /**
     * @param list<FileRecord> $files
     */
    public function __construct(
        public array $files,
        public int $total,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $files = [];
        foreach (Fields::objects($payload, 'files') as $row) {
            $files[] = FileRecord::fromPayload($row);
        }

        return new self($files, Fields::integer($payload, 'total'));
    }
}
