<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ErrorIssue;

use HaakCo\Custd\Fields;

/** The HTTP request context captured with the error. */
final readonly class RequestContext
{
    /**
     * @param array<string, string> $headers
     * @param array<string, string> $query
     */
    public function __construct(
        public ?string $method = null,
        public ?string $url = null,
        public ?string $route = null,
        public ?int $statusCode = null,
        public array $headers = [],
        public array $query = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::optionalString($payload, 'method'),
            Fields::optionalString($payload, 'url'),
            Fields::optionalString($payload, 'route'),
            Fields::optionalInteger($payload, 'statusCode'),
            Fields::optionalStringMap($payload, 'headers'),
            Fields::optionalStringMap($payload, 'query'),
        );
    }
}
