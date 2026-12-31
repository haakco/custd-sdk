<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Provisioning\CampaignDraftSource;
use HaakCo\Custd\Provisioning\DataSpaceCreateRequest;
use HaakCo\Custd\Provisioning\DataSpaceSiteCheckAddressKind;
use HaakCo\Custd\Provisioning\DataSpaceSiteCheckCheckMode;
use HaakCo\Custd\Provisioning\DataSpaceSiteCheckUptimeStatus;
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

    public function testListDataSpaceSiteChecksSendsQueryParamsAndDecodesNullableFields(): void
    {
        $calls = [];
        $client = self::client($calls, [
            ["status" => 200, "body" => json_encode([
                "parentCompanySlug" => "agency",
                "nextCursor" => "cursor-2",
                "domains" => [
                    [
                        "companySlug" => "agency-store-001",
                        "siteUuid" => "0198a3b2-0000-7000-8000-000000000001",
                        "domainUuid" => "0198a3b2-0000-7000-8000-000000000002",
                        "host" => "shop.example.com",
                        "addressKind" => DataSpaceSiteCheckAddressKind::CANONICAL,
                        "checkMode" => DataSpaceSiteCheckCheckMode::UPTIME,
                        "uptimeStatus" => DataSpaceSiteCheckUptimeStatus::DOWN,
                        "checkedPath" => "/health",
                        "statusCode" => 503,
                        "openIncidentStartedAt" => "2026-12-30T10:00:00Z",
                        "tlsValidTo" => "2027-03-01T00:00:00Z",
                        "tlsLastCheckedAt" => "2026-12-30T09:55:00Z",
                        "tlsLastFailure" => null,
                    ],
                    [
                        "companySlug" => "agency-store-002",
                        "siteUuid" => "0198a3b2-0000-7000-8000-000000000003",
                        "domainUuid" => "0198a3b2-0000-7000-8000-000000000004",
                        "host" => "preview.example.com",
                        "addressKind" => DataSpaceSiteCheckAddressKind::TEMPORARY,
                        "checkMode" => DataSpaceSiteCheckCheckMode::PAUSED,
                        "uptimeStatus" => DataSpaceSiteCheckUptimeStatus::PAUSED,
                    ],
                ],
            ], JSON_THROW_ON_ERROR)],
            ["status" => 200, "body" => '{"parentCompanySlug":"agency","domains":[]}'],
        ]);

        $page = $client->provisioning()->listDataSpaceSiteChecks("cursor-1", 50, "agency");
        $empty = $client->provisioning()->listDataSpaceSiteChecks();

        $this->assertSame("agency", $page->parentCompanySlug);
        $this->assertSame("cursor-2", $page->nextCursor);
        $this->assertCount(2, $page->domains);

        $first = $page->domains[0];
        $this->assertSame("agency-store-001", $first->companySlug);
        $this->assertSame("shop.example.com", $first->host);
        $this->assertSame(DataSpaceSiteCheckAddressKind::CANONICAL, $first->addressKind);
        $this->assertSame(DataSpaceSiteCheckCheckMode::UPTIME, $first->checkMode);
        $this->assertSame(DataSpaceSiteCheckUptimeStatus::DOWN, $first->uptimeStatus);
        $this->assertSame("/health", $first->checkedPath);
        $this->assertSame(503, $first->statusCode);
        $this->assertSame("2026-12-30T10:00:00Z", $first->openIncidentStartedAt);
        $this->assertSame("2027-03-01T00:00:00Z", $first->tlsValidTo);
        $this->assertSame("2026-12-30T09:55:00Z", $first->tlsLastCheckedAt);
        $this->assertNull($first->tlsLastFailure);

        $second = $page->domains[1];
        $this->assertSame("preview.example.com", $second->host);
        $this->assertNull($second->checkedPath);
        $this->assertNull($second->statusCode);
        $this->assertNull($second->openIncidentStartedAt);
        $this->assertNull($second->tlsValidTo);
        $this->assertNull($second->tlsLastCheckedAt);
        $this->assertNull($second->tlsLastFailure);

        $this->assertSame("agency", $empty->parentCompanySlug);
        $this->assertSame([], $empty->domains);
        $this->assertNull($empty->nextCursor);

        $this->assertSame([
            "GET http://localhost:8080/api/v1/data-spaces/site-checks?parentCompanySlug=agency&cursor=cursor-1&limit=50",
            "GET http://localhost:8080/api/v1/data-spaces/site-checks",
        ], array_map(static fn (array $call): string => $call["method"] . " " . $call["url"], $calls));
    }

    public function testProvisioningResolvesAndRefreshesOAuthTokenLazily(): void
    {
        $tokenRequests = 0;
        $sentTokens = [];
        $client = new CustdClient("http://localhost:8080", null, [
            "oauth" => [
                "client_id" => "broker",
                "client_secret" => "secret",
                "token_url" => "http://localhost:4444/oauth2/token",
                "transport" => static function () use (&$tokenRequests): array {
                    $tokenRequests++;

                    return ["access_token" => "prov-token-{$tokenRequests}", "expires_in" => 0];
                },
            ],
            "admin_http_client" => static function (string $method, string $url, ?array $body, string $token) use (&$sentTokens): array {
                $sentTokens[] = $token;

                return ["status" => 200, "body" => '{"parentCompanySlug":"agency","domains":[]}'];
            },
        ]);

        $provisioning = $client->provisioning();
        $this->assertSame(0, $tokenRequests, "provisioning() must not fetch an OAuth token at construction");

        $provisioning->listDataSpaceSiteChecks();
        $provisioning->listDataSpaceSiteChecks();

        $this->assertSame(2, $tokenRequests);
        $this->assertSame(["prov-token-1", "prov-token-2"], $sentTokens);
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
