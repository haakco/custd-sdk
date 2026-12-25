<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\CampaignEmail\CampaignContactCSVExport;
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactCSVImport;
use HaakCo\Custd\Admin\CampaignEmail\CampaignContactCSVImportException;
use HaakCo\Custd\Admin\CampaignEmail\CampaignMessageArchiveFilter;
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

    /** Read the archived campaign messages as JSON lines, one message on each. */
    public function exportMessageArchives(string $companySlug, ?CampaignMessageArchiveFilter $filter = null): string
    {
        $path = ApiHttp::withQuery(
            '/api/v1/campaign-email/archives/' . rawurlencode($companySlug) . '/export',
            ['recipient' => $filter?->recipient, 'deliveryUuid' => $filter?->deliveryUuid],
        );

        return Http::successBody($this->http->exchange('GET', $path, null, [])) ?? '';
    }

    private static function contactsPath(string $companySlug): string
    {
        return '/api/v1/campaign-email/contacts/' . rawurlencode($companySlug);
    }
}
