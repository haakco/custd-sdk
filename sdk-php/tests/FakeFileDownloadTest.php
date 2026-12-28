<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Files\CreateDownloadGrantRequest;
use HaakCo\Custd\Files\UploadFileOptions;
use HaakCo\Custd\Testing\FakeCustd;
use HaakCo\Custd\Testing\FakeCustdConfig;
use PHPUnit\Framework\TestCase;

/** The download header every FakeCustd shares with Custd. */
final class FakeFileDownloadTest extends TestCase
{
    public function test_names_the_downloaded_file_as_custd_does(): void
    {
        $fixture = json_decode(
            (string) file_get_contents(__DIR__ . '/../../contract-fixtures/file-download-disposition.json'),
            true,
            512,
            JSON_THROW_ON_ERROR,
        );
        $fake = new FakeCustd();
        $files = $fake->client()->app()->files();
        self::assertNotEmpty($fixture['cases']);
        foreach ($fixture['cases'] as ['filename' => $filename, 'header' => $header]) {
            $uploaded = $files->uploadFile('org-1', '%PDF-1.7', new UploadFileOptions(filename: $filename));
            $grant = $files->createDownloadGrant('org-1', $uploaded->fileId, new CreateDownloadGrantRequest('attachment', 300));
            $answer = $fake->handleRequest(
                'GET',
                FakeCustdConfig::DEFAULT_API_URL . '/api/v1/files/downloads/' . $grant->grantToken,
                null,
                '',
            );
            self::assertSame($header, $answer['headers']['content-disposition'] ?? null, $filename);
        }
    }
}
