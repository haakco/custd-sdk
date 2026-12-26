<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Admin\App\CommitCSVImportRequest;
use HaakCo\Custd\Admin\App\CommitResult;
use HaakCo\Custd\Admin\App\CreateCSVImportRequest;
use HaakCo\Custd\Admin\App\ImportDetail;
use HaakCo\Custd\Admin\App\ImportSummary;
use HaakCo\Custd\Admin\App\PatchCSVRowsRequest;
use HaakCo\Custd\Admin\App\ProcessingCsvExportRequest;
use HaakCo\Custd\Admin\App\ProcessingCsvExportResult;
use HaakCo\Custd\Admin\App\UndoResult;
use HaakCo\Custd\Admin\App\UpdateCSVMappingRequest;
use HaakCo\Custd\Admin\AppClient as AdminAppClient;

final readonly class AppImportsClient
{
    public function __construct(
        private AdminAppClient $apps,
        private string $environmentId = '',
    ) {
    }

    public function create(string $organisationId, CreateCSVImportRequest $request): ImportDetail
    {
        return $this->apps->createProcessingCSVImport($this->requireEnv('imports.create'), $organisationId, $request);
    }

    public function get(
        string $organisationId,
        string $importId,
        ?int $limit = null,
        ?int $offset = null,
        ?bool $onlyErrors = null,
    ): ImportDetail {
        return $this->apps->getProcessingCSVImport(
            $this->requireEnv('imports.get'),
            $organisationId,
            $importId,
            $limit,
            $offset,
            $onlyErrors,
        );
    }

    public function updateMapping(
        string $organisationId,
        string $importId,
        UpdateCSVMappingRequest $request,
    ): ImportSummary {
        return $this->apps->updateProcessingCSVImportMapping(
            $this->requireEnv('imports.updateMapping'),
            $organisationId,
            $importId,
            $request,
        );
    }

    public function patchRows(
        string $organisationId,
        string $importId,
        PatchCSVRowsRequest $request,
    ): ImportSummary {
        return $this->apps->patchProcessingCSVImportRows(
            $this->requireEnv('imports.patchRows'),
            $organisationId,
            $importId,
            $request,
        );
    }

    public function commit(
        string $organisationId,
        string $importId,
        CommitCSVImportRequest $request = new CommitCSVImportRequest(),
    ): CommitResult {
        return $this->apps->commitProcessingCSVImport(
            $this->requireEnv('imports.commit'),
            $organisationId,
            $importId,
            $request,
        );
    }

    public function undo(string $organisationId, string $importId): UndoResult
    {
        return $this->apps->undoProcessingCSVImport($this->requireEnv('imports.undo'), $organisationId, $importId);
    }

    public function exportCsv(
        string $organisationId,
        ProcessingCsvExportRequest $request,
    ): ProcessingCsvExportResult {
        return $this->apps->exportProcessingCSV($this->requireEnv('imports.exportCsv'), $organisationId, $request);
    }

    private function requireEnv(string $operation): string
    {
        $envId = trim($this->environmentId);
        if ($envId === '') {
            throw new \InvalidArgumentException("custd: environmentId is required for {$operation}");
        }

        return $envId;
    }
}
