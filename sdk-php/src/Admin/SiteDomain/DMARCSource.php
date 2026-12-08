<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** DMARCSource is one server a receiver saw sending as the domain. */
final readonly class DMARCSource
{
    /**
     * @param string $address its IP address
     * @param DMARCDisposition::* $disposition
     */
    public function __construct(
        public string $address,
        public int $messages,
        public string $disposition,
        public bool $dkimAligned,
        public bool $spfAligned,
    ) {
    }

    /** @return array{address: string, messages: int, disposition: string, dkimAligned: bool, spfAligned: bool} */
    public function toPayload(): array
    {
        return [
            'address' => $this->address,
            'messages' => $this->messages,
            'disposition' => $this->disposition,
            'dkimAligned' => $this->dkimAligned,
            'spfAligned' => $this->spfAligned,
        ];
    }
}
