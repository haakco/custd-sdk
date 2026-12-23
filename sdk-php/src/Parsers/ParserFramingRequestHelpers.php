<?php

declare(strict_types=1);

namespace HaakCo\Custd\Parsers;

/** What ParserFramingRequest offers beside its fields. */
trait ParserFramingRequestHelpers
{
    /** Refuses what Custd would refuse, before a request is sent. */
    private function assertValid(): void
    {
        if (!in_array($this->type, ParserFraming::TYPES, true)) {
            throw new \InvalidArgumentException(
                "custd: parser framing type must be one of " . implode(", ", ParserFraming::TYPES)
            );
        }
        // A bound outside 0..hard ceiling is rejected before any request; zero
        // selects the default, mirroring the canonical server validation.
        if ($this->maxRecordBytes !== null && ($this->maxRecordBytes < 0 || $this->maxRecordBytes > ParserFraming::MAX_RECORD_BYTES)) {
            throw new \InvalidArgumentException(
                "custd: parser framing maxRecordBytes must be 0.." . ParserFraming::MAX_RECORD_BYTES
            );
        }
        if ($this->maxLines !== null && ($this->maxLines < 0 || $this->maxLines > ParserFraming::MAX_LINES)) {
            throw new \InvalidArgumentException("custd: parser framing maxLines must be 0.." . ParserFraming::MAX_LINES);
        }
    }
}
