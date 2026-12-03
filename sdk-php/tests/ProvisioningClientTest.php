<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Provisioning\CampaignDraftSource;
use HaakCo\Custd\Provisioning\DataSpaceCreateRequest;
use HaakCo\Custd\Provisioning\PreviewOwnedCampaignEmailDraftRequest;
use HaakCo\Custd\Provisioning\PreviewOwnedCampaignEmailRevisionRequest;
use HaakCo\Custd\Provisioning\PublishOwnedCampaignEmailRevisionRequest;
use HaakCo\Custd\Provisioning\ProducerEnvironmentUpdateRequest;
use HaakCo\Custd\Provisioning\ProducerReservationStatus;
use HaakCo\Custd\Provisioning\ProvisionProducerRequest;
use PHPUnit\Framework\TestCase;

final class ProvisioningClientTest extends TestCase
{
    public function testDataSpacesSendTypedRequestsAndNameTheParent(): void
    {
        $calls = [];
        $client = self::client($calls, [
            ["status" => 201, "body" => '{"slug":"agency-store-001","companyName":"Agency Store 001","parentCompanySlug":"agency","enabled":true}'],
            ["status" => 200, "body" => '{"dataSpaces":null,"entitlement":{"enabled":true,"activeDataSpaces":0,"maxActiveDataSpaces":5,"maxActiveProducersPerDataSpace":3}}'],
            ["status" => 200, "body" => '{"reservations":[{"producerSlug":"webhook","parentCompanySlug":"agency","childCompanySlug":"agency-store-001","reservedAt":"t","expiresAt":"t","status":"pending","maxTtlSeconds":3600}]}'],
            ["status" => 204, "body" => ""],
        ]);

        $created = $client->provisioning()->createDataSpace(new DataSpaceCreateRequest("agency-store-001", "Agency Store 001"), "agency");
        $listed = $client->provisioning()->listDataSpaces();
        $reservations = $client->provisioning()->listProducerReservations("agency store/001");
        $client->provisioning()->revokeDataSpace("agency store/001", "agency");

        $this->assertSame("agency", $created->parentCompanySlug);
        $this->assertSame([], $listed->dataSpaces);
        $this->assertSame(5, $listed->entitlement->maxActiveDataSpaces);
        $this->assertSame(ProducerReservationStatus::PENDING, $reservations->reservations[0]->status);
        $this->assertSame(["slug" => "agency-store-001", "companyName" => "Agency Store 001"], $calls[0]["body"]);
        $this->assertSame([
            "POST http://localhost:8080/api/v1/data-spaces?parentCompanySlug=agency",
            "GET http://localhost:8080/api/v1/data-spaces",
            "GET http://localhost:8080/api/v1/data-spaces/agency%20store%2F001/producer-reservations",
            "DELETE http://localhost:8080/api/v1/data-spaces/agency%20store%2F001?parentCompanySlug=agency",
        ], array_map(static fn (array $call): string => $call["method"] . " " . $call["url"], $calls));
    }

    public function testOwnedCampaignRevisionPublicationUsesTypedRequestAndResponse(): void
    {
        $revisionID = str_repeat("a", 64);
        $calls = [];
        $client = self::client($calls, [
            ["status" => 200, "body" => json_encode([
                "artifactJson" => '{"subject":"Hello"}',
                "publishedAt" => "2026-12-02T10:00:00Z",
                "revision" => $revisionID,
            ], JSON_THROW_ON_ERROR)],
        ]);

        $revision = $client->provisioning()->publishOwnedCampaignEmailRevision(
            "agency store/001",
            new PublishOwnedCampaignEmailRevisionRequest('{"subject":"Hello"}', "actor-123", $revisionID)
        );

        $this->assertSame($revisionID, $revision->revision);
        $this->assertSame('{"subject":"Hello"}', $revision->artifactJson);
        $this->assertSame(
            ["artifactJson" => '{"subject":"Hello"}', "ownerSubject" => "actor-123", "revision" => $revisionID],
            $calls[0]["body"]
        );
        $this->assertSame(
            "POST http://localhost:8080/api/v1/data-spaces/agency%20store%2F001/campaign-email-revisions",
            $calls[0]["method"] . " " . $calls[0]["url"]
        );
    }

    public function testOwnedCampaignRevisionPreviewUsesTypedRequestAndResponse(): void
    {
        $revisionID = str_repeat("a", 64);
        $calls = [];
        $client = self::client($calls, [
            ["status" => 200, "body" => json_encode([
                "companyUuid" => "company-123",
                "companySlug" => "agency-store-001",
                "html" => "<p>Hello Ada</p>",
                "subject" => "Hello Ada",
                "text" => "Hello Ada",
            ], JSON_THROW_ON_ERROR)],
        ]);

        $result = $client->provisioning()->previewOwnedCampaignEmailRevision(
            "agency store/001",
            $revisionID,
            new PreviewOwnedCampaignEmailRevisionRequest("actor-123", ["name" => "Ada"])
        );

        $this->assertSame("company-123", $result->companyUuid);
        $this->assertSame("agency-store-001", $result->companySlug);
        $this->assertSame("actor-123", $calls[0]["body"]["ownerSubject"]);
        $this->assertSame(["name" => "Ada"], get_object_vars($calls[0]["body"]["slots"]));
        $this->assertSame(
            "POST http://localhost:8080/api/v1/data-spaces/agency%20store%2F001/campaign-email-revisions/" . $revisionID . "/preview",
            $calls[0]["method"] . " " . $calls[0]["url"]
        );
    }

    public function testOwnedCampaignDraftPreviewUsesTypedRequestAndResponse(): void
    {
        $calls = [];
        $client = self::client($calls, [
            ["status" => 200, "body" => json_encode([
                "preview" => [
                    "html" => "<p>Hello Ada</p>",
                    "subject" => "Hello Ada",
                    "text" => "Hello Ada",
                ],
                "publication" => [
                    "artifactJson" => '{"subject":"Hello Ada"}',
                    "revision" => str_repeat("a", 64),
                ],
            ], JSON_THROW_ON_ERROR)],
        ]);

        $result = $client->provisioning()->previewOwnedCampaignEmailDraft(
            "agency store/001",
            new PreviewOwnedCampaignEmailDraftRequest(
                "actor-123",
                new CampaignDraftSource(
                    "mjml",
                    "<mjml></mjml>",
                    "Hello {{name}}",
                    "Preview",
                    "Hello {{name}}",
                    ["name" => "string"],
                ),
                ["name" => "Ada"],
            ),
        );

        $this->assertSame("Hello Ada", $result->preview->subject);
        $this->assertSame(str_repeat("a", 64), $result->publication->revision);
        $this->assertSame("actor-123", $calls[0]["body"]["ownerSubject"]);
        $this->assertSame("mjml", $calls[0]["body"]["source"]["sourceFormat"]);
        $this->assertSame(["name" => "string"], get_object_vars($calls[0]["body"]["source"]["variables"]));
        $this->assertSame(["name" => "Ada"], get_object_vars($calls[0]["body"]["values"]));
        $this->assertSame(
            "POST http://localhost:8080/api/v1/data-spaces/agency%20store%2F001/campaign-email-drafts/preview",
            $calls[0]["method"] . " " . $calls[0]["url"]
        );
    }

    public function testProducerProvisioningKeepsOneTimeSecretExplicit(): void
    {
        $calls = [];
        $client = self::client($calls, [
            ["status" => 201, "body" => '{"baseUrl":"https://custd.test","tokenUrl":"https://auth.test/token","audience":"custd","companySlug":"agency-store-001","producerSlug":"webhook","clientId":"custd-webhook","clientSecret":"once","scopes":["events.write"],"allowedEnvironments":null}'],
            ["status" => 200, "body" => '{"producers":[{"clientId":"custd-webhook","companySlug":"agency-store-001","producerSlug":"webhook","scopes":["events.write"],"allowedEnvironments":null}]}'],
            ["status" => 200, "body" => '{"clientId":"custd-webhook","companySlug":"agency-store-001","producerSlug":"webhook","scopes":["events.write"],"allowedEnvironments":["staging"],"environment":"staging"}'],
            ["status" => 204, "body" => ""],
        ]);

        $created = $client->provisioning()->provisionProducer(
            new ProvisionProducerRequest("agency-store-001", "webhook", scopeTemplate: "managed-audit")
        );
        $producers = $client->provisioning()->listProducers("agency-store-001");
        $updated = $client->provisioning()->updateProducerEnvironment("custd/agency store", new ProducerEnvironmentUpdateRequest("staging"));
        $client->provisioning()->revokeProducer("custd/agency store");

        $this->assertSame("once", $created->clientSecret);
        $this->assertSame([], $created->allowedEnvironments);
        $this->assertSame("webhook", $producers->producers[0]->producerSlug);
        $this->assertSame("staging", $updated->environment);
        $this->assertSame(
            ["companySlug" => "agency-store-001", "producerSlug" => "webhook", "scopeTemplate" => "managed-audit"],
            $calls[0]["body"]
        );
        $this->assertSame(["environment" => "staging"], $calls[2]["body"]);
        $this->assertSame([
            "POST http://localhost:8080/api/v1/producer-provisioning",
            "GET http://localhost:8080/api/v1/producer-provisioning?companySlug=agency-store-001",
            "PATCH http://localhost:8080/api/v1/producer-provisioning/custd%2Fagency%20store/environment",
            "DELETE http://localhost:8080/api/v1/producer-provisioning/custd%2Fagency%20store",
        ], array_map(static fn (array $call): string => $call["method"] . " " . $call["url"], $calls));
    }

    /**
     * @param list<array<string, mixed>> $calls
     * @param-out list<array<string, mixed>> $calls
     * @param list<array{status: int, body: string}> $responses
     */
    private static function client(array &$calls, array $responses): CustdClient
    {
        return new CustdClient("http://localhost:8080/", "broker-token", [
            "admin_http_client" => function (string $method, string $url, ?array $body) use (&$responses, &$calls): array {
                $calls[] = compact("method", "url", "body");

                return array_shift($responses);
            },
        ]);
    }
}
