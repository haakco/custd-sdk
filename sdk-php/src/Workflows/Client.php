<?php

declare(strict_types=1);

namespace HaakCo\Custd\Workflows;

use HaakCo\Custd\Admin\ApiClient;
use HaakCo\Custd\Admin\ApiHttp;
use HaakCo\Custd\Path;

/** Durable workflows: Custd calls your app for each step, saves the answer and decides what comes next. */
final class Client
{
    use ApiClient;
    use ClientOperations;

    /**
     * Download the environment's definitions and runs, one JSON object a line. A reference limits it to the runs
     * about that reference. The last line has the type "end": a file without it is not complete.
     */
    public function exportWorkflowData(string $environmentUuid, ?string $reference = null): string
    {
        return $this->http->bytes('GET', ApiHttp::withQuery(
            '/api/v1/workflows/environments/' . Path::segment($environmentUuid) . '/export',
            ['reference' => $reference],
        ));
    }
}
