<?php

declare(strict_types=1);

namespace HaakCo\Custd\Parsers;

/** What ParserFraming offers beside its fields. */
trait ParserFramingHelpers
{
    /** The framing modes the service can execute. */
    public const TYPES = ["none", "docker-json", "k8s-cri", "php-multiline"];

    /** The per-record cap a caller gets when it requests none. */
    public const DEFAULT_MAX_RECORD_BYTES = 64 << 10;

    /** The per-record line cap a caller gets when it requests none. */
    public const DEFAULT_MAX_LINES = 32;

    /** The hard ceiling on one assembled record. */
    public const MAX_RECORD_BYTES = 1 << 20;

    /** The hard ceiling on lines joined into one record. */
    public const MAX_LINES = 256;
}
