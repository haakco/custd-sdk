<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Admin\App\ListPDFTemplatesResponse;
use HaakCo\Custd\Admin\App\PublishPDFTemplateRequest;
use HaakCo\Custd\Admin\App\RenderPDFRequest;
use HaakCo\Custd\Admin\App\RenderPDFResponse;
use HaakCo\Custd\Admin\App\TemplateRecord;
use HaakCo\Custd\Admin\AppClient as AdminAppClient;

final readonly class AppPdfClient
{
    public function __construct(
        private AdminAppClient $apps,
        private string $environmentId = '',
    ) {
    }

    public function publishTemplate(PublishPDFTemplateRequest $request): TemplateRecord
    {
        return $this->apps->publishProcessingPDFTemplate($this->requireEnv('pdf.publishTemplate'), $request);
    }

    public function listTemplates(?string $templateKey = null): ListPDFTemplatesResponse
    {
        return $this->apps->listProcessingPDFTemplates($this->requireEnv('pdf.listTemplates'), $templateKey);
    }

    public function render(RenderPDFRequest $request): RenderPDFResponse
    {
        return $this->apps->renderProcessingPDF($this->requireEnv('pdf.render'), $request);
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
