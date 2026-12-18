<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

final readonly class AppProcessingJob
{
    /**
     * @param list<string> $resultArtifactFileIds
     */
    public function __construct(
        public string $jobId,
        public string $appSlug,
        public string $status,
        public string $companyId,
        public string $projectId,
        public string $environmentId,
        public string $organisationId,
        public string $fileId,
        public string $mode,
        public string $pipelineVersion,
        public string $promptVersion,
        public int $attemptCount,
        public int $inputTokens,
        public int $outputTokens,
        public int $costMicrosUsd,
        public string $billingStatus,
        public array $resultArtifactFileIds,
        public string $createdAt,
        public string $updatedAt,
        public ?string $versionId = null,
        public ?string $sha256Hex = null,
        public ?string $detectedContentType = null,
        public ?string $modelKey = null,
        public ?string $tierUsed = null,
        public ?float $confidence = null,
        public ?string $extractedText = null,
        public mixed $extractedMetadata = null,
        public ?string $errorCode = null,
        public ?string $errorMessage = null,
        public ?string $completedAt = null,
        public ?string $engineUsed = null,
        public ?string $modelUsed = null,
        public ?string $fallbackReason = null,
        public mixed $configSummary = null,
        public ?string $classificationStatus = null,
        public ?string $classificationCategory = null,
        public ?float $classificationConfidence = null,
        public ?string $classificationReason = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $rawConfidence = Fields::raw($payload, 'confidence');
        $confidence = null;
        if ($rawConfidence !== null) {
            if (!is_int($rawConfidence) && !is_float($rawConfidence)) {
                throw new \UnexpectedValueException('custd: response field confidence must be a number');
            }
            $confidence = (float) $rawConfidence;
        }

        return new self(
            Fields::string($payload, 'jobId'),
            Fields::string($payload, 'appSlug'),
            Fields::string($payload, 'status'),
            Fields::string($payload, 'companyId'),
            Fields::string($payload, 'projectId'),
            Fields::string($payload, 'environmentId'),
            Fields::string($payload, 'organisationId'),
            Fields::string($payload, 'fileId'),
            Fields::string($payload, 'mode'),
            Fields::string($payload, 'pipelineVersion'),
            Fields::string($payload, 'promptVersion'),
            Fields::integer($payload, 'attemptCount'),
            Fields::integer($payload, 'inputTokens'),
            Fields::integer($payload, 'outputTokens'),
            Fields::integer($payload, 'costMicrosUsd'),
            Fields::string($payload, 'billingStatus'),
            Fields::strings($payload, 'resultArtifactFileIds'),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'updatedAt'),
            Fields::optionalString($payload, 'versionId'),
            Fields::optionalString($payload, 'sha256Hex'),
            Fields::optionalString($payload, 'detectedContentType'),
            Fields::optionalString($payload, 'modelKey'),
            Fields::optionalString($payload, 'tierUsed'),
            $confidence,
            Fields::optionalString($payload, 'extractedText'),
            Fields::raw($payload, 'extractedMetadata'),
            Fields::optionalString($payload, 'errorCode'),
            Fields::optionalString($payload, 'errorMessage'),
            Fields::optionalString($payload, 'completedAt'),
            Fields::optionalString($payload, 'engineUsed'),
            Fields::optionalString($payload, 'modelUsed'),
            Fields::optionalString($payload, 'fallbackReason'),
            Fields::raw($payload, 'configSummary'),
            Fields::optionalString($payload, 'classificationStatus'),
            Fields::optionalString($payload, 'classificationCategory'),
            Fields::optionalNumber($payload, 'classificationConfidence'),
            Fields::optionalString($payload, 'classificationReason'),
        );
    }
}
