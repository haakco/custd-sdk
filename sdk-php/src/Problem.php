<?php

declare(strict_types=1);

namespace HaakCo\Custd;

/**
 * RFC 9457 problem detail returned by the custd ingest/admin APIs for error
 * responses, and embedded as the `error` of a failed per-event batch result.
 * Optional fields are omitempty on the server side and may be absent.
 */
final class Problem
{
    /** A machine access setting refused the request; {@see self::$machineAccess} names the area and setting. */
    public const MACHINE_ACCESS_BLOCKED_CODE = "machine_access_blocked";
    /** The machine access policy could not be read; the gate fails closed and the call may be retried. */
    public const MACHINE_ACCESS_UNAVAILABLE_CODE = "machine_access_unavailable";
    /** A removal whose confirmation does not name the project environment it removes; nothing was removed. */
    public const REMOVAL_NOT_CONFIRMED_CODE = "removal_not_confirmed";
    /** A first app hosting declaration past the company's environment limit. */
    public const ENVIRONMENT_LIMIT_REACHED_CODE = "environment_limit_reached";
    /** An app environment limit outside 0 to 100. */
    public const INVALID_LIMIT_CODE = "invalid_limit";
    /** An export of an app that has no database. */
    public const NO_DATABASE_CODE = "no_database";
    /** Hosting refused a database export or download; the detail says why. */
    public const DATABASE_EXPORT_REFUSED_CODE = "database_export_refused";
    /** A download of an export the app does not have. */
    public const DATABASE_EXPORT_NOT_FOUND_CODE = "database_export_not_found";
    /** A log-history window longer than six hours. */
    public const LOG_HISTORY_RANGE_TOO_LONG_CODE = "log_history_range_too_long";
    /** A log-history window older than 30 days. */
    public const LOG_HISTORY_TOO_OLD_CODE = "log_history_too_old";
    /** Malformed start, end or limit parameters on a log-history request. */
    public const INVALID_LOG_HISTORY_RANGE_CODE = "invalid_log_history_range";
    /** A usage range the API does not offer. */
    public const INVALID_USAGE_RANGE_CODE = "invalid_usage_range";
    /** A live usage speed the API does not offer. */
    public const INVALID_USAGE_SPEED_CODE = "invalid_usage_speed";
    /** A database restore without confirm: true. */
    public const DATABASE_RESTORE_NOT_CONFIRMED_CODE = "database_restore_not_confirmed";
    /** Hosting refused a database restore; the detail says why. */
    public const DATABASE_RESTORE_REFUSED_CODE = "database_restore_refused";
    /** A read of a database restore the app does not have. */
    public const DATABASE_RESTORE_NOT_FOUND_CODE = "database_restore_not_found";
    /** The app's environment has not been created yet. */
    public const NOT_PROVISIONED_CODE = "not_provisioned";
    /** A malformed scheduled job key. */
    public const INVALID_SCHEDULE_KEY_CODE = "invalid_schedule_key";
    /** A malformed scheduled job run name. */
    public const INVALID_SCHEDULE_RUN_CODE = "invalid_schedule_run";
    /** An active conflicting run prevents queuing an immediate schedule run. */
    public const HOSTING_CONFLICT_CODE = "hosting_conflict";
    /** A usage batch that would register a meter past the app's 32; nothing was stored. */
    public const APP_USAGE_METER_LIMIT_CODE = "app_usage_meter_limit";
    /** An idempotency key already used in this environment for a job with other details. */
    public const DURABLE_JOB_IDEMPOTENCY_CONFLICT_CODE = "durable_job_idempotency_conflict";
    /** A retry of a job that does not need attention. */
    public const DURABLE_JOB_NOT_RETRYABLE_CODE = "durable_job_not_retryable";
    /** A cancel of a job that is running or completed. */
    public const DURABLE_JOB_NOT_CANCELLABLE_CODE = "durable_job_not_cancellable";
    /** A rotation within 24 hours of the last one, without force or revokePrevious. */
    public const SIGNING_SECRET_ROTATION_IN_PROGRESS_CODE = "signing_secret_rotation_in_progress";
    /** An app server credential past the app's limit. */
    public const APP_SERVER_CREDENTIAL_LIMIT_CODE = "app_server_credential_limit";
    /** A replayed app audit event id with other content; the batch was rolled back. */
    public const APP_AUDIT_REPLAY_CHANGED_CODE = "app_audit_replay_changed";

    /**
     * $traceId is the identifier the server logged the request under; quote it in a support request. $retryability is "none" or "bounded" when sent.
     * $used and $limit are how many are in use and allowed when a counted limit refused the request, null otherwise. Zero is a real count.
     * $retryAt is the RFC 3339 time the same request is possible again, on a refusal that ends by itself, null otherwise.
     * $nothingChanged is true when the refused request certainly changed nothing. A 5xx without it is unclear.
     *
     * @param array<string, string> $fields
     */
    public function __construct(
        public readonly string $type = "",
        public readonly string $title = "",
        public readonly int $status = 0,
        public readonly string $detail = "",
        public readonly string $code = "",
        public readonly string $instance = "",
        public readonly string $traceId = "",
        public readonly array $fields = [],
        public readonly string $retryability = "",
        public readonly ?MachineAccessBlock $machineAccess = null,
        public readonly ?int $used = null,
        public readonly ?int $limit = null,
        public readonly ?string $retryAt = null,
        public readonly bool $nothingChanged = false,
    ) {
    }

    /**
     * Decode an RFC 9457 problem+json body. Returns null when the body is empty
     * or cannot be decoded as a problem, so callers can fall back to a
     * status-only error.
     */
    public static function parse(string $body): ?self
    {
        $trimmed = trim($body);
        if ($trimmed === "") {
            return null;
        }
        $decoded = json_decode($trimmed, true);
        if (!is_array($decoded)) {
            return null;
        }
        return self::fromArray($decoded);
    }

    /** Read a problem that is a field of an answer, such as the error of one event in a batch. */
    public static function fromPayload(\stdClass $payload): self
    {
        return self::parse(json_encode($payload, JSON_THROW_ON_ERROR)) ?? new self();
    }

    /**
     * Build a Problem from an already-decoded associative array (e.g. a failed
     * per-event batch result's `error` object). Returns null when none of the
     * problem fields are present.
     *
     * @param array<string, mixed> $decoded
     */
    public static function fromArray(array $decoded): ?self
    {
        $fields = [];
        if (isset($decoded["fields"]) && is_array($decoded["fields"])) {
            foreach ($decoded["fields"] as $name => $message) {
                $fields[(string) $name] = (string) $message;
            }
        }

        $problem = new self(
            type: (string) ($decoded["type"] ?? ""),
            title: (string) ($decoded["title"] ?? ""),
            status: (int) ($decoded["status"] ?? 0),
            detail: (string) ($decoded["detail"] ?? ""),
            code: (string) ($decoded["code"] ?? ""),
            instance: (string) ($decoded["instance"] ?? ""),
            traceId: (string) ($decoded["traceId"] ?? ""),
            fields: $fields,
            retryability: is_string($decoded["retryability"] ?? null) ? $decoded["retryability"] : "",
            machineAccess: is_array($decoded["machineAccess"] ?? null)
                ? MachineAccessBlock::fromArray($decoded["machineAccess"])
                : null,
            used: is_int($decoded["used"] ?? null) ? $decoded["used"] : null,
            limit: is_int($decoded["limit"] ?? null) ? $decoded["limit"] : null,
            retryAt: is_string($decoded["retryAt"] ?? null) ? $decoded["retryAt"] : null,
            nothingChanged: ($decoded["nothingChanged"] ?? null) === true,
        );

        if (
            $problem->type === "" && $problem->title === "" && $problem->detail === ""
            && $problem->status === 0 && $problem->code === ""
        ) {
            return null;
        }

        return $problem;
    }

    /**
     * Render the problem as a human-readable message. Leads with the detail (or
     * title), then appends status, code, and field errors so a logged error is
     * diagnosable without re-fetching the body.
     */
    public function message(): string
    {
        $head = $this->detail !== "" ? $this->detail : $this->title;
        if ($head === "") {
            $head = "request failed";
        }

        $parts = [$head];
        if ($this->status !== 0) {
            $parts[] = "status {$this->status}";
        }
        if ($this->code !== "") {
            $parts[] = "code {$this->code}";
        }
        if ($this->fields !== []) {
            $parts[] = "fields: " . $this->formatFields();
        }

        return implode("; ", $parts);
    }

    private function formatFields(): string
    {
        $parts = [];
        foreach ($this->fields as $name => $message) {
            $parts[] = "{$name}={$message}";
        }
        // Stable ordering keeps error strings deterministic for tests and logs.
        sort($parts);
        return implode(", ", $parts);
    }
}
