<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Admin\App\IndexSearchDocumentsRequest;
use HaakCo\Custd\Admin\App\IndexSearchDocumentsResponse;
use HaakCo\Custd\Admin\App\QueryResult;
use HaakCo\Custd\Admin\App\SearchQueryRequest;
use HaakCo\Custd\Admin\AppClient as AdminAppClient;

final readonly class AppSearchClient
{
    public function __construct(
        private AdminAppClient $apps,
        private string $environmentId = '',
    ) {
    }

    public function indexDocuments(
        string $organisationId,
        IndexSearchDocumentsRequest $request,
    ): IndexSearchDocumentsResponse {
        return $this->apps->indexProcessingSearchDocuments(
            $this->requireEnv('search.indexDocuments'),
            $organisationId,
            $request,
        );
    }

    public function deleteDocument(string $organisationId, string $docId): void
    {
        $this->apps->deleteProcessingSearchDocument($this->requireEnv('search.deleteDocument'), $organisationId, $docId);
    }

    public function query(string $organisationId, SearchQueryRequest $request): QueryResult
    {
        return $this->apps->queryProcessingSearch($this->requireEnv('search.query'), $organisationId, $request);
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
