<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\DataScope;

/** What PrincipalRef offers beside its fields. */
trait PrincipalRefHelpers
{
    /** The closed principal discriminators. */
    public const KINDS = ['human', 'machine'];

    /** The server's OAuth producer client ID bound, which includes already-issued credentials. */
    public const MAX_CLIENT_ID_BYTES = 255;

    private static function isValidClientId(string $value): bool
    {
        return $value !== '' && strlen($value) <= self::MAX_CLIENT_ID_BYTES && $value === trim($value);
    }

    /** Refuses what Custd would refuse, before a request is sent. */
    private function assertValid(): void
    {
        if ($this->kind === 'human') {
            if ($this->userUuid === null || $this->clientId !== null || !DataScopeValidation::isUuid($this->userUuid)) {
                throw new \InvalidArgumentException('custd: a human principal requires userUuid and no clientId');
            }

            return;
        }
        if ($this->kind === 'machine') {
            if ($this->clientId === null || $this->userUuid !== null || !self::isValidClientId($this->clientId)) {
                throw new \InvalidArgumentException(
                    'custd: a machine principal requires a clientId of at most '
                    . self::MAX_CLIENT_ID_BYTES . ' bytes and no userUuid'
                );
            }

            return;
        }
        throw new \InvalidArgumentException('custd: data scope principal kind must be "human" or "machine"');
    }
}
