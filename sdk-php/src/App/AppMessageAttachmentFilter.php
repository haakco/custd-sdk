<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/** Keeps messages with at least one current attachment of this kind. */
enum AppMessageAttachmentFilter: string
{
    case Any = 'any';
    case Image = 'image';
    case Pdf = 'pdf';
    case Photo = 'photo';
    case Screenshot = 'screenshot';
    case Document = 'document';
}
