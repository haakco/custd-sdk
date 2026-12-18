<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

/** Request payload for bulk importing application principals. */
final readonly class PrincipalImportRequest
{
    /**
     * @param list<PrincipalImportRow> $rows
     */
    public function __construct(
        public array $rows,
    ) {
    }

    /**
     * Parse a CSV string with a header row into a typed PrincipalImportRequest.
     * Supports camelCase or snake_case column names; `roles` splits on `;` or `|`.
     */
    public static function fromCsv(string $csv): self
    {
        $stream = fopen('php://temp', 'r+b');
        if ($stream === false) {
            throw new \RuntimeException('custd: could not open temporary stream for CSV parsing');
        }
        fwrite($stream, $csv);
        rewind($stream);

        $header = fgetcsv($stream, 0, ',', '"', '');
        if ($header === false || $header === [null]) {
            fclose($stream);
            throw new \InvalidArgumentException('custd: principal import CSV must include a header row');
        }

        $columns = [];
        foreach ($header as $index => $name) {
            $normalized = strtolower(str_replace('_', '', trim((string) $name)));
            $columns[$index] = $normalized;
        }
        if (!in_array('email', $columns, true)) {
            fclose($stream);
            throw new \InvalidArgumentException('custd: principal import CSV must include an email column');
        }

        $rows = [];
        while (($record = fgetcsv($stream, 0, ',', '"', '')) !== false) {
            if ($record === [null]) {
                continue;
            }
            $fields = [];
            foreach ($columns as $index => $column) {
                $value = isset($record[$index]) ? trim((string) $record[$index]) : '';
                if ($value !== '') {
                    $fields[$column] = $value;
                }
            }
            $email = $fields['email'] ?? '';
            if ($email === '') {
                fclose($stream);
                throw new \InvalidArgumentException('custd: principal import CSV row is missing email');
            }
            $roles = null;
            if (isset($fields['roles'])) {
                $parts = preg_split('/[;|]/', $fields['roles']);
                if ($parts !== false) {
                    $filtered = array_values(array_filter(array_map('trim', $parts), static fn (string $r): bool => $r !== ''));
                    if ($filtered !== []) {
                        $roles = $filtered;
                    }
                }
            }
            $rows[] = new PrincipalImportRow(
                email: $email,
                firstName: $fields['firstname'] ?? null,
                lastName: $fields['lastname'] ?? null,
                passwordHash: $fields['passwordhash'] ?? null,
                role: $fields['role'] ?? null,
                roles: $roles,
                organisationId: $fields['organisationid'] ?? null,
                organisationSlug: $fields['organisationslug'] ?? null,
            );
        }
        fclose($stream);

        return new self($rows);
    }

    /** @return array<string, mixed> */
    public function toPayload(): array
    {
        return [
            'rows' => array_map(
                static fn (PrincipalImportRow $row): array => $row->serialise(),
                $this->rows,
            ),
        ];
    }
}
