<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

final class CampaignContactCSVImportException extends \RuntimeException
{
    public function __construct(public readonly CampaignContactCSVImport $result)
    {
        parent::__construct('custd: campaign contact CSV import refused', 422);
    }
}
