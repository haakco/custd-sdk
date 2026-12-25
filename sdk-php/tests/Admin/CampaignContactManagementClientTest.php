<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests\Admin;

use HaakCo\Custd\Admin\CampaignEmail\CampaignAudienceSegmentDraft;
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactCSVImportException;
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactValue;
use HaakCo\Custd\Admin\CampaignEmail\CampaignMessageArchiveFilter;
use HaakCo\Custd\Admin\CampaignEmailClient;
use PHPUnit\Framework\TestCase;

final class CampaignContactManagementClientTest extends TestCase
{
    private const HOST = 'https://example.test';

    private const CONTACTS = self::HOST . '/api/v1/campaign-email/contacts/acme%2Fchild';

    public function test_csv_body_refusals_and_opaque_page_cursor(): void
    {
        $csv = "email,name\r\nexample@example.test,\"Doe, Jane\"\r\n";
        $calls = [];
        $responses = [
            ['status' => 200, 'body' => '{"imported":1,"refusals":[]}'],
            [
                'status' => 422,
                'body' => '{"imported":0,"refusals":[{"row":2,"field":"name","reason":"unknown field"}]}',
                'headers' => ['X-Request-Id' => 'contact-import-refused'],
            ],
            ['status' => 200, 'body' => $csv, 'headers' => ['X-Custd-Next-Cursor' => 'page+2/=']],
            ['status' => 200, 'body' => "email,name\r\n"],
        ];
        $client = new CampaignEmailClient(self::HOST, 'tenant-bearer', static function (...$request) use (&$calls, &$responses) {
            $calls[] = $request;

            return array_shift($responses);
        });

        self::assertSame(1, $client->importContactsCSV('acme/child', $csv)->imported);
        try {
            $client->importContactsCSV('acme/child', $csv);
            self::fail('Expected the import refusal');
        } catch (CampaignContactCSVImportException $error) {
            self::assertSame(422, $error->getCode());
            self::assertSame('contact-import-refused', $error->requestId);
            self::assertSame(0, $error->result->imported);
            self::assertSame(2, $error->result->refusals[0]->row);
            self::assertSame('name', $error->result->refusals[0]->field);
        }
        $page = $client->exportContactsCSV('acme/child');
        self::assertSame($csv, $page->content);
        self::assertSame('page+2/=', $page->nextAfter);
        self::assertNull($client->exportContactsCSV('acme/child', $page->nextAfter)->nextAfter);

        $upload = ['POST', self::CONTACTS . '/import', $csv, 'tenant-bearer', ['Content-Type' => 'text/csv']];
        self::assertSame([
            $upload,
            $upload,
            ['GET', self::CONTACTS . '/export', null, 'tenant-bearer', ['Accept' => 'text/csv']],
            ['GET', self::CONTACTS . '/export?after=page%2B2%2F%3D', null, 'tenant-bearer', ['Accept' => 'text/csv']],
        ], $calls);
    }

    public function test_message_archive_export_returns_the_json_lines_as_sent(): void
    {
        $calls = [];
        $lines = "{\"deliveryUuid\":\"d-1\"}\n{\"deliveryUuid\":\"d-2\"}\n";
        $client = new CampaignEmailClient(self::HOST, 'tenant-bearer', static function (string $method, string $url) use (&$calls, $lines) {
            $calls[] = [$method, $url];

            return ['status' => 200, 'body' => $lines];
        });

        $filter = new CampaignMessageArchiveFilter(recipient: 'a@example.test');
        self::assertSame($lines, $client->exportMessageArchives('acme/child', $filter));
        self::assertSame(
            [['GET', self::HOST . '/api/v1/campaign-email/archives/acme%2Fchild/export?recipient=a%40example.test']],
            $calls,
        );
    }

    public function test_segments_use_company_path_and_keep_false_and_zero_predicates(): void
    {
        $calls = [];
        $draft = [
            'name' => 'Subscribers',
            'audienceListId' => 'list',
            'predicates' => [['key' => 'score', 'integer' => 0], ['key' => 'paid', 'boolean' => false]],
        ];
        $segment = ['uuid' => 'segment', ...$draft];
        $client = new CampaignEmailClient(self::HOST, 'tenant-bearer', static function (...$request) use (&$calls, $segment) {
            $calls[] = $request;

            return ['status' => $request[0] === 'GET' ? 200 : 201,
                'body' => json_encode($request[0] === 'GET' ? ['segments' => [$segment]] : $segment, JSON_THROW_ON_ERROR)];
        });

        $listed = $client->listAudienceSegments('acme/child')->segments[0];
        $created = $client->createAudienceSegment('acme/child', new CampaignAudienceSegmentDraft(
            'Subscribers',
            'list',
            [new CampaignContactValue('score', integer: 0), new CampaignContactValue('paid', boolean: false)],
        ));
        self::assertEquals($listed, $created);
        self::assertSame(0, $created->predicates[0]->integer);
        self::assertFalse($created->predicates[1]->boolean);
        self::assertSame([
            ['GET', self::CONTACTS . '/segments', null, 'tenant-bearer', []],
            ['POST', self::CONTACTS . '/segments', $draft, 'tenant-bearer', []],
        ], $calls);
    }
}
