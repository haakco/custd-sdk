<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

/**
 * Request to export rows as formula-safe RFC-4180 CSV.
 */
final readonly class ProcessingCsvExportRequest
{
    /**
     * @param list<string> $columns
     * @param list<array<string, mixed>> $rows
     */
    public function __construct(
        public array $columns,
        public array $rows,
        public bool $neutralizeFormulas = true,
        public ?string $filename = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = [
            'columns' => $this->columns,
            'rows' => $this->rows,
            'neutralizeFormulas' => $this->neutralizeFormulas,
        ];
        if ($this->filename !== null) {
            $payload['filename'] = $this->filename;
        }

        return $payload;
    }
}
