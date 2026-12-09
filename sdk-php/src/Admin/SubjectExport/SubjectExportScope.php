<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SubjectExport;

/**
 * SubjectExportScope names the values of SubjectExportCreateRequest.scope and SubjectExportResponse.scope; a
 * download names ACCESS or PORTABILITY.
 * A value Custd adds later still decodes as a plain string.
 */
final class SubjectExportScope
{
    public const ACCESS = 'access';
    public const PORTABILITY = 'portability';
    public const BOTH = 'both';
}
