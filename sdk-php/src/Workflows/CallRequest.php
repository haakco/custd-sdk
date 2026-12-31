<?php

declare(strict_types=1);

namespace HaakCo\Custd\Workflows;

/** One call from Custd. */
final readonly class CallRequest
{
    /**
     * @param string|null $signature The X-Custd-Workflow-Signature header exactly as received.
     * @param string $body The raw request body, before any JSON parsing.
     * @param string|null $previousSignature The X-Custd-Workflow-Signature-Previous header exactly as received.
     */
    public function __construct(
        public ?string $signature,
        public string $body,
        public ?string $previousSignature = null,
    ) {
    }
}
