<?php

declare(strict_types=1);

return [
    "base_url" => env("CUSTD_API_URL", env("CUSTD_BASE_URL", "https://custd.com")),
    "token" => env("CUSTD_TOKEN", ""),
    "oauth" => [
        "client_id" => env("CUSTD_APP_CLIENT_ID", env("CUSTD_CLIENT_ID", "")),
        "client_secret" => env("CUSTD_APP_CLIENT_SECRET", env("CUSTD_CLIENT_SECRET", "")),
        "token_url" => env("CUSTD_TOKEN_URL", ""),
        "audience" => env("CUSTD_API_AUDIENCE", env("CUSTD_AUDIENCE", "custd")),
        "scopes" => array_filter(explode(",", (string) env("CUSTD_SCOPES", "events.write"))),
    ],
    "app" => [
        "environment_id" => env("CUSTD_ENVIRONMENT_ID", ""),
        "issuer" => env("CUSTD_ISSUER", ""),
        "audience" => env("CUSTD_APPLICATION_AUDIENCE", ""),
        "native_audience" => env("CUSTD_APPLICATION_NATIVE_AUDIENCE", ""),
        "jwks_url" => env("CUSTD_JWKS_URL", ""),
        "leeway_seconds" => (int) env("CUSTD_TOKEN_LEEWAY_SECONDS", 30),
        "key_refresh_interval_seconds" => (int) env("CUSTD_KEY_REFRESH_INTERVAL_SECONDS", 900),
    ],
    "batch" => [
        "max_batch_size" => (int) env("CUSTD_BATCH_MAX_SIZE", 100),
    ],
    "queue" => [
        "enabled" => (bool) env("CUSTD_QUEUE_ENABLED", false),
        "max_size" => (int) env("CUSTD_QUEUE_MAX_SIZE", 1000),
        "store" => env("CUSTD_QUEUE_STORE", null),
        "path" => env("CUSTD_QUEUE_PATH", storage_path("framework/cache/custd-queue.json")),
    ],
    "job" => [
        "tries" => (int) env("CUSTD_JOB_TRIES", 3),
        "backoff" => (int) env("CUSTD_JOB_BACKOFF", 10),
    ],
    // Error tracking is off until a server Site's write key is set.
    "errors" => [
        "write_key" => env("CUSTD_ERROR_WRITE_KEY", ""),
        "environment" => env("CUSTD_ERROR_ENVIRONMENT", env("APP_ENV", "production")),
        "release" => env("CUSTD_ERROR_RELEASE"),
        // The commit this build was made from, 7 to 40 hex characters.
        "commit" => env("CUSTD_ERROR_COMMIT"),
        // Code file names are sent relative to repo_root. Set repo_path to the application's folder in the
        // repository, such as "api", when it is not the repository's own root.
        "repo_root" => base_path(),
        "repo_path" => env("CUSTD_ERROR_REPO_PATH"),
        // Send a report again through the default queue after no answer, 429 or 5xx. Turn it on when a queue worker runs.
        "resend" => (bool) env("CUSTD_ERROR_RESEND", false),
    ],
    // Slow page and query tracing is off until a trace key is set. The environment, release and commit are those of "errors".
    "traces" => [
        "key" => env("CUSTD_TRACE_KEY", ""),
        // The part of all requests that is sent, 0 to 1. Empty means 0.01.
        "sample" => env("CUSTD_TRACE_SAMPLE"),
        // Requests that take this long are always sent, and jobs that take 10 times this long. Empty means 500.
        "slow_ms" => env("CUSTD_TRACE_SLOW_MS"),
        "service_name" => env("APP_NAME", "laravel"),
    ],
];
