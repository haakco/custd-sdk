<?php

declare(strict_types=1);

namespace App\Custd;

use HaakCo\Custd\AppNotifications\NotifyRequest;
use HaakCo\Custd\AppNotifications\NotifyResult;
use HaakCo\Custd\CustdClient;

/** Emails someone through Custd. It needs no template: Custd sends the title and body. */
final class Email
{
    public function __construct(private readonly CustdClient $custd)
    {
    }

    /** Custd sends each source key once, so every email needs its own. */
    public function send(string $sourceKey, string $eventKey, string $recipient, string $title, string $body): NotifyResult
    {
        return CustdFailure::guard('notify_failed', function () use ($sourceKey, $eventKey, $recipient, $title, $body) {
            $sent = $this->custd->app()->inbox->notify(new NotifyRequest(
                body: $body,
                eventKey: $eventKey,
                // The address may belong to someone without an account, so it stands in for the person.
                recipientSubject: $recipient,
                sourceKey: $sourceKey,
                title: $title,
                preferredChannels: ['email'],
                recipientEmail: $recipient,
            ));
            if ($sent->chosenChannel !== 'email') {
                throw new \RuntimeException("the email was not sent: {$sent->status}");
            }

            return $sent;
        });
    }
}
