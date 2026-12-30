<?php

declare(strict_types=1);

// Router of PHP's built-in server for TracingDeliveryTest: writes each request to a file and answers with a redirect.
file_put_contents((string) getenv('RECORD_FILE'), json_encode([
    'method' => $_SERVER['REQUEST_METHOD'],
    'path' => $_SERVER['REQUEST_URI'],
    'authorization' => $_SERVER['HTTP_AUTHORIZATION'] ?? null,
    'contentType' => $_SERVER['CONTENT_TYPE'] ?? null,
    'body' => file_get_contents('php://input'),
], JSON_THROW_ON_ERROR)."\n", FILE_APPEND);
header('Location: /elsewhere', true, 307);
