<?php

declare(strict_types=1);

return [
    'default' => env('DB_CONNECTION', 'pgsql'),

    'connections' => [
        'pgsql' => [
            'driver' => 'pgsql',
            // The URL carries everything, including the TLS settings.
            'url' => env('DATABASE_URL'),
            'charset' => 'utf8',
            'search_path' => 'public',
        ],
    ],
];
