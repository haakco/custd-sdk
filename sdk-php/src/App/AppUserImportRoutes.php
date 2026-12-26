<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Admin\AdminProblemException;
use HaakCo\Custd\Admin\App\CommitCSVImportRequest;
use HaakCo\Custd\Admin\App\CreateCSVImportRequest;
use HaakCo\Custd\Admin\App\FieldRule;
use HaakCo\Custd\Admin\App\ImportDetail;
use HaakCo\Custd\Admin\App\PatchCSVRowsRequest;
use HaakCo\Custd\Admin\App\RowPatch;
use HaakCo\Custd\Admin\App\UpdateCSVMappingRequest;

/** @internal The CSV import routes of the app-user gateway. */
final readonly class AppUserImportRoutes
{
    private const MAX_IMPORT_BODY_BYTES = 10 * 1024 * 1024;
    private const PREVIEW_ROWS = 100;
    private const BATCH_ROWS = 500;

    public function __construct(
        private AppImportsClient $client,
        private AppUserGatewayImports $config,
    ) {
    }

    /** @return list<AppUserGatewayRoute> */
    public function routes(): array
    {
        return [
            new AppUserGatewayRoute(
                'POST',
                '/csv-imports',
                $this->create(...),
                status: 201,
                imports: true,
                maxBodyBytes: self::MAX_IMPORT_BODY_BYTES,
            ),
            new AppUserGatewayRoute('GET', '/csv-imports/*', $this->get(...), imports: true),
            new AppUserGatewayRoute('PUT', '/csv-imports/*/mapping', $this->updateMapping(...), imports: true),
            new AppUserGatewayRoute('PATCH', '/csv-imports/*/rows', $this->patchRows(...), imports: true),
            new AppUserGatewayRoute('POST', '/csv-imports/*/commit', $this->commit(...), imports: true),
            new AppUserGatewayRoute('POST', '/csv-imports/*/undo', $this->undo(...), imports: true),
        ];
    }

    private function create(AppUserGatewayCall $call): object
    {
        return $this->view($this->client->create($call->principal->organisationId, new CreateCSVImportRequest(
            csvContent: $call->string('csvContent'),
            filename: $call->string('filename'),
            mapping: $call->optionalStringMap('mapping'),
            previewLimit: self::PREVIEW_ROWS,
            schema: $this->schema(),
        )));
    }

    private function get(AppUserGatewayCall $call): object
    {
        return $this->view($this->client->get(
            $call->principal->organisationId,
            $call->id,
            $call->number('limit') ?? self::PREVIEW_ROWS,
            $call->number('offset'),
            $call->flag('onlyErrors'),
        ));
    }

    private function updateMapping(AppUserGatewayCall $call): object
    {
        $mapping = $call->optionalStringMap('mapping') ?? throw AppUserGatewayRefusal::invalidRequest();
        $request = new UpdateCSVMappingRequest(mapping: $mapping, schema: $this->schema());
        $this->client->updateMapping($call->principal->organisationId, $call->id, $request);

        return $this->read($call);
    }

    private function patchRows(AppUserGatewayCall $call): object
    {
        $rows = array_map(self::rowPatch(...), $call->objects('rows'));
        $this->client->patchRows($call->principal->organisationId, $call->id, new PatchCSVRowsRequest($rows));

        return $this->read($call);
    }

    private static function rowPatch(\stdClass $row): RowPatch
    {
        $rowNumber = $row->rowNumber ?? null;
        if (!is_int($rowNumber)) {
            throw AppUserGatewayRefusal::invalidRequest();
        }

        return new RowPatch($rowNumber, AppUserGatewayCall::stringMap($row->values ?? null));
    }

    private function read(AppUserGatewayCall $call): object
    {
        return $this->view($this->client->get($call->principal->organisationId, $call->id, self::PREVIEW_ROWS));
    }

    /** @return list<FieldRule>|null */
    private function schema(): ?array
    {
        $rules = array_map(static fn (AppUserImportField $field): FieldRule => $field->rule(), $this->config->fields);

        return $rules === [] ? null : $rules;
    }

    /** The import with the app's labels on its schema. */
    private function view(ImportDetail $detail): object
    {
        $labels = array_column($this->config->fields, 'label', 'name');
        $schema = array_map(
            static fn (FieldRule $rule): AppUserImportField => new AppUserImportField(
                $rule->name,
                $rule->type,
                $rule->required,
                $labels[$rule->name] ?? null,
            ),
            $detail->schema,
        );

        return (object) [...get_object_vars($detail), 'schema' => $schema];
    }

    private function commit(AppUserGatewayCall $call): object
    {
        $request = new CommitCSVImportRequest(skipInvalid: $call->optionalBoolean('skipInvalid') ?? false);
        try {
            $result = $this->client->commit($call->principal->organisationId, $call->id, $request);
        } catch (AdminProblemException $error) {
            $detail = $this->finished($call, $error, 'committed');
            $result = (object) [
                'importId' => $call->id,
                'status' => $detail->status,
                'committedRows' => $detail->validRows,
                'skippedRows' => $detail->errorRows,
                'committedAt' => $detail->committedAt,
            ];
        }
        $this->handOverRows($call);

        return $result;
    }

    private function undo(AppUserGatewayCall $call): object
    {
        try {
            $result = $this->client->undo($call->principal->organisationId, $call->id);
        } catch (AdminProblemException $error) {
            $detail = $this->finished($call, $error, 'undone');
            $result = (object) [
                'importId' => $call->id,
                'status' => $detail->status,
                'undoneRows' => $detail->validRows,
                'undoneAt' => $detail->undoneAt,
            ];
        }
        if ($this->config->onUndone !== null) {
            self::handOver($this->config->onUndone, $call->principal, $call->id);
        }

        return $result;
    }

    /** The import when Custd already moved it to $status, so a failed handover can be retried. */
    private function finished(AppUserGatewayCall $call, AdminProblemException $error, string $status): ImportDetail
    {
        if ($error->problem->code !== 'invalid_import_state') {
            throw $error;
        }
        $detail = $this->client->get($call->principal->organisationId, $call->id, 1);

        return $detail->status === $status ? $detail : throw $error;
    }

    private function handOverRows(AppUserGatewayCall $call): void
    {
        if ($this->config->onCommitted === null) {
            return;
        }
        $offset = 0;
        do {
            $page = $this->client->get(
                $call->principal->organisationId,
                $call->id,
                self::BATCH_ROWS,
                $offset === 0 ? null : $offset,
            );
            $rows = self::validRows($page);
            if ($rows !== []) {
                self::handOver($this->config->onCommitted, $call->principal, $call->id, $rows);
            }
            $offset += self::BATCH_ROWS;
        } while (count($page->rows) === self::BATCH_ROWS);
    }

    /** @return list<AppUserImportedRow> */
    private static function validRows(ImportDetail $page): array
    {
        $rows = [];
        foreach ($page->rows as $row) {
            if ($row->valid) {
                $rows[] = new AppUserImportedRow($row->rowNumber, $row->mapped);
            }
        }

        return $rows;
    }

    private static function handOver(\Closure $handler, mixed ...$arguments): void
    {
        try {
            $handler(...$arguments);
        } catch (\Throwable $error) {
            throw new AppUserGatewayRefusal(500, 'import_handler_failed', $error);
        }
    }
}
