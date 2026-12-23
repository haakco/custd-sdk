<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ErrorIssue;

use HaakCo\Custd\Fields;

final readonly class Event
{
    /**
     * @param list<Exception> $exceptions
     * @param list<Breadcrumb> $breadcrumbs
     * @param array<string, \stdClass> $contexts
     * @param array<string, mixed> $extra
     * @param array<string, string> $tags
     * @param list<Thread> $threads
     */
    public function __construct(
        public array $exceptions,
        public string $fingerprint,
        public ?string $correlationId = null,
        public ?string $environment = null,
        public ?string $level = null,
        public ?string $platform = null,
        public ?string $release = null,
        public ?string $runtimeName = null,
        public ?string $runtimeVersion = null,
        public ?string $sdkName = null,
        public ?string $sdkVersion = null,
        public ?string $siteUuid = null,
        public ?bool $truncated = null,
        public array $breadcrumbs = [],
        public ?string $commit = null,
        public array $contexts = [],
        public array $extra = [],
        public ?string $logger = null,
        public ?string $message = null,
        public ?RequestContext $request = null,
        public ?string $serverName = null,
        public ?string $spanId = null,
        public array $tags = [],
        public array $threads = [],
        public ?string $traceId = null,
        public ?string $transaction = null,
        public ?UserContext $user = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $request = Fields::optionalObject($payload, 'request');
        $user = Fields::optionalObject($payload, 'user');

        return new self(
            array_map(Exception::fromPayload(...), Fields::optionalObjects($payload, 'exceptions') ?? []),
            Fields::string($payload, 'fingerprint'),
            Fields::optionalString($payload, 'correlationId'),
            Fields::optionalString($payload, 'environment'),
            Fields::optionalString($payload, 'level'),
            Fields::optionalString($payload, 'platform'),
            Fields::optionalString($payload, 'release'),
            Fields::optionalString($payload, 'runtimeName'),
            Fields::optionalString($payload, 'runtimeVersion'),
            Fields::optionalString($payload, 'sdkName'),
            Fields::optionalString($payload, 'sdkVersion'),
            Fields::optionalString($payload, 'siteUuid'),
            Fields::optionalBoolean($payload, 'truncated'),
            array_map(Breadcrumb::fromPayload(...), Fields::optionalObjects($payload, 'breadcrumbs') ?? []),
            Fields::optionalString($payload, 'commit'),
            Fields::objectMap($payload, 'contexts', false),
            get_object_vars(Fields::optionalObject($payload, 'extra') ?? new \stdClass()),
            Fields::optionalString($payload, 'logger'),
            Fields::optionalString($payload, 'message'),
            $request === null ? null : RequestContext::fromPayload($request),
            Fields::optionalString($payload, 'serverName'),
            Fields::optionalString($payload, 'spanId'),
            Fields::optionalStringMap($payload, 'tags'),
            array_map(Thread::fromPayload(...), Fields::optionalObjects($payload, 'threads') ?? []),
            Fields::optionalString($payload, 'traceId'),
            Fields::optionalString($payload, 'transaction'),
            $user === null ? null : UserContext::fromPayload($user),
        );
    }
}
