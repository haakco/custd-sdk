<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Admin\AdminProblemException;

/** @internal A refusal the gateway answers with a fixed, safe message. */
final class AppUserGatewayRefusal extends \RuntimeException
{
    private const MESSAGES = [
        'unauthorized' => 'Sign in again to continue.',
        'sign_in_unavailable' => 'Sign-in could not be checked. Try again shortly.',
        'not_found' => 'Not found.',
        'body_too_large' => 'The request is too large.',
        'invalid_request' => 'The request is not valid.',
        'import_not_allowed' => 'Your role does not allow importing data.',
        'import_handler_failed' => 'The import was saved but the app could not finish it. Try again.',
        'conflict' => 'This was changed by someone else. Reload and try again.',
        'rate_limited' => 'Too many requests. Try again shortly.',
        'custd_unavailable' => 'This is unavailable right now. Try again shortly.',
        'organisation_not_found' => 'This organisation no longer exists.',
        'membership_not_found' => 'This person is no longer a member.',
        'invitation_not_found' => 'This invitation no longer exists.',
        'invitation_conflict' => 'This person is already a member or already invited.',
        'role_unknown' => 'This role does not exist.',
        'privilege_escalation_refused' => 'Your role does not allow this change.',
        'last_administrator_protected' => 'The last administrator cannot be changed or removed.',
        'import_not_found' => 'This import no longer exists.',
        'import_row_not_found' => 'This row no longer exists in the import.',
        'import_has_errors' => 'Fix or skip the rows with errors before importing.',
        'invalid_import_state' => 'This import can no longer be changed.',
        'invalid_csv_import' => 'This CSV file or its column mapping is not valid.',
    ];
    private const FALLBACK_CODES = [
        400 => 'invalid_request',
        404 => 'not_found',
        409 => 'conflict',
        422 => 'invalid_request',
    ];

    public function __construct(
        public readonly int $status,
        public readonly string $refusalCode,
        ?\Throwable $previous = null,
    ) {
        parent::__construct(self::MESSAGES[$refusalCode] ?? $refusalCode, $status, $previous);
    }

    public static function invalidRequest(): self
    {
        return new self(400, 'invalid_request');
    }

    /** What the person may know about a failed call to Custd. */
    public static function from(\Throwable $error): self
    {
        if ($error instanceof self) {
            return $error;
        }
        if (!$error instanceof AdminProblemException) {
            return new self(502, 'custd_unavailable', $error);
        }
        $code = $error->problem->code;
        if ($error->status === 429) {
            return new self(429, 'rate_limited', $error);
        }
        if ($error->status === 403 && $code === 'privilege_escalation_refused') {
            return new self(403, $code, $error);
        }
        $fallback = self::FALLBACK_CODES[$error->status] ?? null;
        if ($fallback === null) {
            // Any other refusal is about the server's credential, not about the person.
            return new self(502, 'custd_unavailable', $error);
        }

        return new self($error->status, isset(self::MESSAGES[$code]) ? $code : $fallback, $error);
    }

    public function response(): AppUserGatewayResponse
    {
        $body = ['error' => $this->refusalCode, 'message' => $this->getMessage()];

        return new AppUserGatewayResponse($this->status, json_encode($body, JSON_THROW_ON_ERROR));
    }
}
