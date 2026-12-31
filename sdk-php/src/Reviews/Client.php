<?php

declare(strict_types=1);

namespace HaakCo\Custd\Reviews;

use HaakCo\Custd\Admin\ApiClient;
use HaakCo\Custd\Admin\ApiHttp;
use HaakCo\Custd\Path;

/** App reviews: your app asks for a decision, and a person or a program decides with a reason. */
final class Client
{
    use ApiClient;
    use ClientOperations;

    /**
     * Download the environment's review types, reviews and decisions, one JSON object a line. A reference limits it to the reviews
     * about that reference. The last line has the type "end": a file without it is not complete.
     */
    public function exportReviews(string $environmentUuid, ?string $reference = null): string
    {
        return $this->http->bytes('GET', ApiHttp::withQuery(
            '/api/v1/reviews/environments/' . Path::segment($environmentUuid) . '/export',
            ['reference' => $reference],
        ));
    }
}
