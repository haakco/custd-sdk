<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Files\BucketVersionQuery;
use HaakCo\Custd\Files\BulkImportFileItem;
use HaakCo\Custd\Files\CreateBucketRequest;
use HaakCo\Custd\Files\CreateDownloadGrantRequest;
use HaakCo\Custd\Files\ListFilesQuery;
use HaakCo\Custd\Files\LookupIdempotencyKeysRequest;
use HaakCo\Custd\Files\ReplaceFileContentOptions;
use HaakCo\Custd\Files\RestoreBucketObjectRequest;
use HaakCo\Custd\Files\SetFileQuotaRequest;
use HaakCo\Custd\Files\UpdateBucketVersioningRequest;
use HaakCo\Custd\Files\UploadFileOptions;
use PHPUnit\Framework\TestCase;

final class FilesClientTest extends TestCase
{
    private const BASE = 'http://localhost:8080';

    private const ORG = '01950000-0000-7000-8000-000000000001';

    private const ENV = '01950000-0000-7000-8000-000000000030';

    private const FILE = '01950000-0000-7000-8000-000000000101';

    private const BUCKET = '01950000-0000-7000-8000-000000000301';

    private const CRED = '01950000-0000-7000-8000-000000000401';

    /** @var list<array{route: string, body: mixed, token: string, headers: array<string, string>}> */
    private array $calls = [];

    public function testFileOperationsAndAnonymousGrantDownload(): void
    {
        $digest = str_repeat('a', 64);
        $fileJson = self::example('uploadOrganisationFile');
        $uploaded = $this->client(201, $fileJson)->files()->uploadFile(
            self::ORG,
            'pdf-bytes',
            new UploadFileOptions('document', 'intake.pdf', 'application/pdf', 'idem-1', $digest),
        );
        self::assertSame('example', $uploaded->fileId);
        self::assertSame('idem-1', $this->calls[0]['headers']['Idempotency-Key']);
        self::assertSame($digest, $this->calls[0]['headers']['X-Content-SHA256']);
        self::assertSame('application/octet-stream', $this->calls[0]['headers']['Content-Type']);
        self::assertSame('pdf-bytes', $this->calls[0]['body']);

        $replaced = $this->client(200, self::example('replaceOrganisationFileContent'))->files()->replaceFileContent(
            self::ORG,
            self::FILE,
            'new-bytes',
            new ReplaceFileContentOptions('v2.pdf', 'application/pdf', $digest),
        );
        self::assertSame('example', $replaced->fileId);
        self::assertSame($digest, $this->calls[1]['headers']['X-Content-SHA256']);

        $listed = $this->client(200, self::example('listOrganisationFiles'))->files()->listFiles(
            self::ORG,
            new ListFilesQuery('document', 20, 0),
        );
        self::assertSame(1, $listed->total);
        self::assertCount(1, $listed->files);

        $fetched = $this->client(200, self::example('getOrganisationFile'))->files()->getFile(self::ORG, self::FILE);
        self::assertSame('example', $fetched->originalFilename);

        $grant = $this->client(201, self::example('createFileDownloadGrant'))->files()->createDownloadGrant(
            self::ORG,
            self::FILE,
            new CreateDownloadGrantRequest('attachment', 300),
        );
        self::assertSame('example', $grant->grantToken);

        $download = $this->client(200, 'raw-file-data', ['Content-Type' => 'application/pdf'])->files()->downloadFile(
            'tok-1',
            self::ORG,
            self::ENV,
        );
        self::assertSame('raw-file-data', $download->bytes);
        self::assertSame('application/pdf', $download->contentType);
        self::assertSame('', $this->calls[5]['token'], 'signed grant download must not send bearer token');

        $this->client(204, '')->files()->deleteFile(self::ORG, self::FILE);

        $usage = $this->client(200, self::example('getOrganisationFileUsage'))->files()->getFileUsage(self::ORG);
        self::assertSame(1, $usage->packageMaxBytes);
        self::assertSame(1, $usage->packageMaxFiles);

        $quota = $this->client(200, self::example('setOrganisationFileQuota'))->files()->setFileQuota(
            self::ORG,
            new SetFileQuotaRequest(1024, 50),
        );
        self::assertSame(1, $quota->maxBytes);

        $export = $this->client(200, 'tgz-bytes', ['Content-Type' => 'application/gzip'])->files()->exportOrganisationFiles(self::ORG);
        self::assertSame('tgz-bytes', $export->bytes);
        self::assertSame('application/gzip', $export->contentType);

        $lookup = $this->client(200, self::example('lookupOrganisationFileIdempotencyKeys'))->files()->lookupIdempotencyKeys(
            self::ORG,
            new LookupIdempotencyKeysRequest(['k-1']),
        );
        self::assertCount(1, $lookup->matches);

        $filesBase = self::BASE . '/api/v1/files/organisations/' . self::ORG;
        self::assertSame([
            "POST {$filesBase}/files?profile=document&filename=intake.pdf&declaredContentType=application%2Fpdf",
            "PUT {$filesBase}/files/" . self::FILE . '/content?filename=v2.pdf&declaredContentType=application%2Fpdf',
            "GET {$filesBase}/files?profile=document&limit=20&offset=0",
            "GET {$filesBase}/files/" . self::FILE,
            "POST {$filesBase}/files/" . self::FILE . '/grants',
            'GET ' . self::BASE . '/api/v1/files/downloads/tok-1?organisationId=' . self::ORG . '&environmentId=' . self::ENV,
            "DELETE {$filesBase}/files/" . self::FILE,
            "GET {$filesBase}/usage",
            "PUT {$filesBase}/quota",
            "GET {$filesBase}/export",
            "POST {$filesBase}/files/lookup-idempotency",
        ], array_column($this->calls, 'route'));
    }

    public function testBulkImportFilesChunksLookupsSkipsExistingAndCapturesFailures(): void
    {
        $items = [];
        for ($i = 0; $i < 502; $i++) {
            $items[] = new BulkImportFileItem("k-{$i}", "body-{$i}", 'document', "f-{$i}.txt");
        }

        $lookupSizes = [];
        $fileRecordTemplate = json_decode(self::example('uploadOrganisationFile'), true, 512, JSON_THROW_ON_ERROR);
        self::assertIsArray($fileRecordTemplate);

        $transport = function (string $method, string $url, mixed $body, string $token = '', array $headers = []) use (&$lookupSizes, $fileRecordTemplate): array {
            if (str_ends_with($url, '/lookup-idempotency')) {
                self::assertIsArray($body);
                $keys = $body['keys'] ?? [];
                self::assertIsArray($keys);
                $lookupSizes[] = count($keys);
                $matches = [];
                if (in_array('k-0', $keys, true)) {
                    $matches[] = ['idempotencyKey' => 'k-0', 'file' => $fileRecordTemplate];
                }

                return ['status' => 200, 'headers' => [], 'body' => json_encode(['matches' => $matches], JSON_THROW_ON_ERROR)];
            }
            $idem = $headers['Idempotency-Key'] ?? '';
            if ($idem === 'k-501') {
                return ['status' => 500, 'headers' => [], 'body' => 'boom'];
            }
            $record = $fileRecordTemplate;
            $record['originalFilename'] = $idem;

            return ['status' => 201, 'headers' => [], 'body' => json_encode($record, JSON_THROW_ON_ERROR)];
        };

        $client = new CustdClient(self::BASE, 'tok', ['admin_http_client' => $transport]);
        $result = $client->files()->bulkImportFiles(self::ORG, $items);

        self::assertSame([500, 2], $lookupSizes);
        self::assertCount(1, $result->skipped);
        self::assertSame('k-0', $result->skipped[0]->idempotencyKey);
        self::assertCount(500, $result->uploaded);
        self::assertCount(1, $result->failed);
        self::assertSame('k-501', $result->failed[0]->idempotencyKey);
    }

    public function testBucketOperations(): void
    {
        $created = $this->client(201, self::example('createEnvironmentBucket'))->files()->createBucket(
            self::ENV,
            new CreateBucketRequest('client-exports', 'sse', 1024, 'enabled', 14),
        );
        self::assertSame('example', $created->bucketId);
        self::assertNotNull($created->connection);

        $listed = $this->client(200, self::example('listEnvironmentBuckets'))->files()->listBuckets(self::ENV);
        self::assertCount(1, $listed->buckets);

        $fetched = $this->client(200, self::example('getEnvironmentBucket'))->files()->getBucket(self::ENV, self::BUCKET);
        self::assertNotNull($fetched->versioning);

        $this->client(204, '')->files()->deleteBucket(self::ENV, self::BUCKET);

        $versioned = $this->client(200, self::example('updateEnvironmentBucketVersioning'))->files()->updateBucketVersioning(
            self::ENV,
            self::BUCKET,
            new UpdateBucketVersioningRequest('enabled', 30),
        );
        self::assertNotNull($versioned->usage);

        $versions = $this->client(200, self::example('listEnvironmentBucketVersions'))->files()->listBucketVersions(
            self::ENV,
            self::BUCKET,
            new BucketVersionQuery('docs/', null, null, 25),
        );
        self::assertCount(1, $versions->versions);

        $restored = $this->client(200, self::example('restoreEnvironmentBucketObject'))->files()->restoreBucketObject(
            self::ENV,
            self::BUCKET,
            new RestoreBucketObjectRequest('docs/a.pdf', 'v1', true),
        );
        self::assertSame('example', $restored->sourceVersionId);

        $creds = $this->client(200, self::example('listEnvironmentBucketCredentials'))->files()->listBucketCredentials(
            self::ENV,
            self::BUCKET,
        );
        self::assertCount(1, $creds->credentials);

        $issued = $this->client(201, self::example('issueEnvironmentBucketCredential'))->files()->issueBucketCredential(
            self::ENV,
            self::BUCKET,
        );
        self::assertSame('example', $issued->secretAccessKey);

        $this->client(204, '')->files()->revokeBucketCredential(self::ENV, self::BUCKET, self::CRED);

        $bucketsBase = self::BASE . '/api/v1/files/environments/' . self::ENV . '/buckets';
        self::assertSame([
            "POST {$bucketsBase}",
            "GET {$bucketsBase}",
            "GET {$bucketsBase}/" . self::BUCKET,
            "DELETE {$bucketsBase}/" . self::BUCKET,
            "PUT {$bucketsBase}/" . self::BUCKET . '/versioning',
            "GET {$bucketsBase}/" . self::BUCKET . '/versions?prefix=docs%2F&limit=25',
            "POST {$bucketsBase}/" . self::BUCKET . '/restore',
            "GET {$bucketsBase}/" . self::BUCKET . '/credentials',
            "POST {$bucketsBase}/" . self::BUCKET . '/credentials',
            "DELETE {$bucketsBase}/" . self::BUCKET . '/credentials/' . self::CRED,
        ], array_column($this->calls, 'route'));
    }

    /** @param array<string, string> $headers */
    private function client(int $status, string $body, array $headers = ['content-type' => 'application/json']): CustdClient
    {
        $transport = function (string $method, string $url, mixed $sent, string $token = '', array $reqHeaders = []) use ($status, $body, $headers): array {
            $this->calls[] = ['route' => "{$method} {$url}", 'body' => $sent, 'token' => $token, 'headers' => $reqHeaders];

            return ['status' => $status, 'headers' => $headers, 'body' => $body];
        };

        return new CustdClient(self::BASE, 'app-server-token', ['admin_http_client' => $transport]);
    }

    private static function example(string $name): string
    {
        $decoded = json_decode(
            (string) file_get_contents(__DIR__ . "/../../contract-fixtures/api/examples/{$name}.json"),
            true,
            512,
            JSON_THROW_ON_ERROR,
        );
        self::assertIsArray($decoded);
        self::assertArrayHasKey('maximal', $decoded);

        return json_encode($decoded['maximal'], JSON_THROW_ON_ERROR);
    }
}
