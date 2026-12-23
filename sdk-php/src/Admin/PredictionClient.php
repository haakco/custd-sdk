<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * PredictionClient owns the tenant-scoped configurable signal prediction lifecycle: definitions and their
 * immutable versions, runs, outcomes, evaluations, threshold events and signal sources. The company slug is sent
 * explicitly on every request. List responses are envelopes; follow nextPageToken while it is set.
 */
final class PredictionClient
{
    use ApiClient;
    use PredictionClientOperations;
}
