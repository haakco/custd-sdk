<?php

declare(strict_types=1);

namespace HaakCo\Custd\Parsers;

/** What ParserPreviewRow offers beside its fields. */
trait ParserPreviewRowHelpers
{
    /** The visible per-record framing outcomes. */
    public const FRAMING_OUTCOMES = ["complete", "malformed", "incomplete", "oversize"];
}
