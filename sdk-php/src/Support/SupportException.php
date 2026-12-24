<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Problem;

/**
 * Typed exception thrown by the Support Desk SDK carrying problem code, availability flag,
 * optional Retry-After header, and ticket_changed conflict details.
 */
final class SupportException extends \RuntimeException
{
    public const CODE_NOT_ENABLED = 'support_not_enabled';
    public const CODE_NOT_FOUND = 'not_found';
    public const CODE_TICKET_CLOSED = 'ticket_closed';
    public const CODE_TICKET_CHANGED = 'ticket_changed';
    public const CODE_TOO_MANY_OPEN_TICKETS = 'too_many_open_tickets';
    public const CODE_TOO_MANY_MESSAGES = 'too_many_messages';
    public const CODE_KEY_REUSED = 'key_reused';
    public const CODE_FILE_TYPE_REFUSED = 'file_type_refused';
    public const CODE_FILE_TOO_LARGE = 'file_too_large';
    public const CODE_REPLY_ALREADY_SENT = 'reply_already_sent';
    public const CODE_FILES_TOO_LARGE = 'files_too_large';
    public const CODE_TAG_NAME_TAKEN = 'tag_name_taken';
    public const CODE_TOO_MANY_TAGS = 'too_many_tags';
    public const CODE_SAVED_REPLY_TITLE_TAKEN = 'saved_reply_title_taken';
    public const CODE_TOO_MANY_SAVED_REPLIES = 'too_many_saved_replies';
    public const CODE_TICKET_NOT_WAITING = 'ticket_not_waiting';
    public const CODE_TICKET_MERGED = 'ticket_merged';
    public const CODE_DIFFERENT_CUSTOMER = 'different_customer';
    public const CODE_HOLDS_MERGED_TICKETS = 'holds_merged_tickets';
    public const CODE_UNAVAILABLE = 'unavailable';

    /** @param list<StaffMessage> $newerMessages */
    public function __construct(
        public readonly ?int $status,
        public readonly string $problemCode,
        public readonly string $detail,
        public readonly bool $unavailable,
        public readonly ?Problem $problem = null,
        public readonly ?int $retryAfterSeconds = null,
        public readonly ?int $currentLastSequence = null,
        public readonly array $newerMessages = [],
        ?\Throwable $previous = null,
    ) {
        parent::__construct(
            "custd support: {$detail} [code={$problemCode}]",
            $status ?? 0,
            $previous,
        );
    }
}
