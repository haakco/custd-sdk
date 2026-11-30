<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/**
 * The OIDC standard claims Custd issues on an application ID token and serves from userinfo. A claim is
 * null when its scope was not granted, its field is hidden from the application, or it has no value.
 * `sub` is the application principal ID: key accounts by (issuer, subject), never by email, and trust
 * the email only when `emailVerified` is true. Decode a token only after verifying it.
 */
final readonly class ApplicationIdentityClaims
{
    public const SCOPE_PROFILE = 'profile';

    public const SCOPE_EMAIL = 'email';

    public const SCOPE_PHONE = 'phone';

    public const SCOPE_ADDRESS = 'address';

    public function __construct(
        public string $subject,
        public ?string $name = null,
        public ?string $givenName = null,
        public ?string $familyName = null,
        /** Only a public http(s) URL; a Custd-managed photo issues none. */
        public ?string $picture = null,
        public ?string $locale = null,
        /** IANA time zone name. */
        public ?string $zoneinfo = null,
        /** Newest issued profile value, in epoch seconds. */
        public ?int $updatedAt = null,
        public ?string $email = null,
        public ?bool $emailVerified = null,
        /** E.164. */
        public ?string $phoneNumber = null,
        /** False until Custd verifies phone numbers. */
        public ?bool $phoneNumberVerified = null,
        public ?ApplicationIdentityAddressClaim $address = null,
    ) {
    }

    /** Reads a userinfo response or a verified ID token payload. */
    public static function fromPayload(\stdClass $payload): self
    {
        $address = Fields::optionalObject($payload, 'address');

        return new self(
            Fields::string($payload, 'sub'),
            Fields::optionalString($payload, 'name'),
            Fields::optionalString($payload, 'given_name'),
            Fields::optionalString($payload, 'family_name'),
            Fields::optionalString($payload, 'picture'),
            Fields::optionalString($payload, 'locale'),
            Fields::optionalString($payload, 'zoneinfo'),
            Fields::optionalInteger($payload, 'updated_at'),
            Fields::optionalString($payload, 'email'),
            Fields::optionalBoolean($payload, 'email_verified'),
            Fields::optionalString($payload, 'phone_number'),
            Fields::optionalBoolean($payload, 'phone_number_verified'),
            $address === null ? null : ApplicationIdentityAddressClaim::fromPayload($address),
        );
    }
}
