<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to send a public staff reply after a few seconds in which it can be taken back. */
final readonly class ScheduleStaffReplyRequest
{
    public function __construct(
        public ReplyStaffTicketRequest $reply,
        public bool $resolve = false,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return $this->resolve ? [...$this->reply->serialise(), 'resolve' => true] : $this->reply->serialise();
    }
}
