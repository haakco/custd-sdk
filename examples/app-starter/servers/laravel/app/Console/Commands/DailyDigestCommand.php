<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Services\OrgDigest;
use App\Services\TaskStore;
use HaakCo\Custd\AppNotifications\NotifyRequest;
use HaakCo\Custd\CustdClient;
use Illuminate\Console\Command;

final class DailyDigestCommand extends Command
{
    protected $signature = 'app:daily-digest {--recipient= : Optional recipient email override for Custd notification delivery}';

    protected $description = 'Count open and completed tasks per organisation and emit a structured daily digest.';

    public function handle(TaskStore $store): int
    {
        $orgs = $store->summarizeByOrganisation();
        $generatedAt = gmdate('Y-m-d\TH:i:s\Z');
        $openTasks = 0;
        $completedTasks = 0;
        $totalTasks = 0;

        foreach ($orgs as $org) {
            $openTasks += $org->openCount;
            $completedTasks += $org->completedCount;
            $totalTasks += $org->totalCount;
        }

        $notified = 0;
        $recipientOpt = $this->option('recipient');
        $rawRecipient = is_string($recipientOpt) && trim($recipientOpt) !== ''
            ? $recipientOpt
            : env('DIGEST_RECIPIENT_EMAIL', '');
        $recipient = is_string($rawRecipient) ? trim($rawRecipient) : '';

        if ($recipient !== '') {
            /** @var CustdClient $custd */
            $custd = app(CustdClient::class);
            $sent = $custd->app()->inbox->notify(new NotifyRequest(
                body: sprintf(
                    'Daily digest across %d organisations: %d open, %d completed (%d total).',
                    count($orgs),
                    $openTasks,
                    $completedTasks,
                    $totalTasks,
                ),
                eventKey: 'task.daily_digest',
                recipientSubject: $recipient,
                sourceKey: sprintf('daily-digest:%s:%s', substr($generatedAt, 0, 10), $recipient),
                title: sprintf('Daily task digest: %d open tasks', $openTasks),
                preferredChannels: ['email'],
                recipientEmail: $recipient,
            ));
            if ($sent->chosenChannel !== 'email') {
                throw new \RuntimeException("digest was not sent: {$sent->status}");
            }
            $notified = 1;
        }

        $report = [
            'event' => 'daily_digest',
            'storage' => $store->storageDriver(),
            'organisations' => array_map(static fn (OrgDigest $org): array => $org->toArray(), $orgs),
            'totalTasks' => $totalTasks,
            'openTasks' => $openTasks,
            'completedTasks' => $completedTasks,
            'notified' => $notified,
            'generatedAt' => $generatedAt,
        ];

        $this->line(json_encode($report, JSON_THROW_ON_ERROR));

        return self::SUCCESS;
    }
}
