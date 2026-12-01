<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

enum AppMessageChatKind: string
{
    case Direct = 'direct';
    case Group = 'group';
}
