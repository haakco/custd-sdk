<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\CampaignEmail\CampaignContactCSVExport;
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactCSVImport;
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactCSVImportException;
use HaakCo\Custd\Fields;
use HaakCo\Custd\MetadataRecorder;

/**
 * CampaignEmailClient publishes campaign email revisions, schedules and cancels runs, keeps recipient
 * permissions and builds email journeys.
 */
final class CampaignEmailClient
{
    use ApiClient;
    use CampaignEmailClientOperations;

    /** Import a CSV atomically without changing campaign email consent. */
    public function importContactsCSV(string $companySlug, string $content): CampaignContactCSVImport
    {
        $response = $this->http->exchange('POST', self::contactsPath($companySlug) . '/import', $content, ['Content-Type' => 'text/csv']);
        if ($response['status'] === 422) {
            $payload = json_decode($response['body']);
            if ($payload instanceof \stdClass && isset($payload->refusals)) {
                MetadataRecorder::capture($response['headers']);
                throw new CampaignContactCSVImportException(
                    CampaignContactCSVImport::fromPayload($payload),
                    $response['headers'][MetadataRecorder::REQUEST_ID_HEADER] ?? '',
                );
            }
        }

        return CampaignContactCSVImport::fromPayload(
            Fields::jsonObject(json_decode(Http::successBody($response) ?? '', flags: JSON_THROW_ON_ERROR), 'campaign contact CSV import'),
        );
    }

    /** Read a CSV page. Pass its nextAfter cursor to fetch the next page. */
    public function exportContactsCSV(string $companySlug, ?string $after = null): CampaignContactCSVExport
    {
        $path = ApiHttp::withQuery(self::contactsPath($companySlug) . '/export', ['after' => $after]);
        $response = $this->http->exchange('GET', $path, null, ['Accept' => 'text/csv']);

        return new CampaignContactCSVExport(Http::successBody($response) ?? '', $response['headers']['x-custd-next-cursor'] ?? null);
    }

    /** Export archived campaign messages as NDJSON bytes. */
    public function exportCampaignMessageArchives(
        string $companySlug,
        ?string $recipient = null,
        ?string $deliveryUuid = null,
    ): string {
        $path = ApiHttp::withQuery(
            '/api/v1/campaign-email/archives/' . rawurlencode($companySlug) . '/export',
            ['recipient' => $recipient, 'deliveryUuid' => $deliveryUuid],
        );
        $response = $this->http->exchange('GET', $path, null, ['Accept' => 'application/x-ndjson']);

        return Http::successBody($response) ?? '';
    }

    private static function contactsPath(string $companySlug): string
    {
        return '/api/v1/campaign-email/contacts/' . rawurlencode($companySlug);
    }
}
