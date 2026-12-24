<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Path;
use HaakCo\Custd\Admin\AuthProject\BrandLogo;
use HaakCo\Custd\Admin\AuthProject\ClientSyncRequest;
use HaakCo\Custd\Admin\AuthProject\DirectoryRequest;
use HaakCo\Custd\Admin\AuthProject\RealmProvisionException;
use HaakCo\Custd\Admin\AuthProject\RealmProvisionReceipt;
use HaakCo\Custd\Admin\AuthProject\RealmProvisionRequest;
use HaakCo\Custd\Admin\AuthProject\RealmProvisionStep;
use HaakCo\Custd\Admin\AuthProject\RequestOptions;
use HaakCo\Custd\Admin\AuthProject\Status;
use HaakCo\Custd\Admin\AuthProject\AuthProjectDirectoryAction;
use HaakCo\Custd\Admin\AuthProject\AuthProjectIdentityMode;
use HaakCo\Custd\Admin\AuthProject\AuthProjectAudienceEntitlementMode;

/**
 * AuthProjectClient manages Custd projects, their environments, and the
 * application principals a directory holds inside an environment through
 * /api/v1/admin/auth-projects.
 *
 * Every call is a control-plane call that a machine credential may make only
 * when it names the platform user it acts for. Pass `owningUserUuid` in
 * {@see RequestOptions} and it is sent as X-Custd-Owning-User-UUID; Custd
 * validates the named user as a live member of the machine caller's own
 * company. A human administrator's own token subject is the actor and leaves
 * the option unset.
 */
final class AuthProjectClient
{
    use AuthProjectClientOperations;

    /**
     * The problem codes the sign-in domain routes
     * answer with. Each is stable, so a caller catches {@see AdminProblemException}
     * and branches on `$error->problem->code` instead of the detail text.
     */

    /**
     * An older Custd answered this when it had no free slot. Custd now accepts the address and it waits for a
     * slot, so a current Custd never sends this code.
     */
    public const AUTH_DOMAIN_CAPACITY_EXHAUSTED_CODE = "auth_domain_capacity_exhausted";

    /**
     * The company holds as many login addresses as it may; `$error->problem->used` and `->limit` hold the
     * counts. Retrying does not help until an address is released or the limit is raised.
     */
    public const AUTH_DOMAIN_LIMIT_REACHED_CODE = "auth_domain_limit_reached";

    /**
     * A name, or the company's names together, was removed and set up again too often this week.
     * `$error->problem->retryAt` says when it is possible again.
     */
    public const AUTH_DOMAIN_SET_UP_TOO_OFTEN_CODE = "auth_domain_set_up_too_often";

    /** An environment still has a login address, so it and its project cannot be deleted. Remove the address first. */
    public const LOGIN_ADDRESS_HELD_CODE = "login_address_held";

    /** A named site is not one the client linked to what is being deleted. Read the deletion preview again. */
    public const LINKED_SITE_CHANGED_CODE = "linked_site_changed";

    /** Cleanup of an owned provider client is still observed for the environment. Offboard the environment to finish it. */
    public const ENVIRONMENT_HOLDS_DIRECTORY_STORE_CODE = "environment_holds_directory_store";

    /** Cleanup of an owned provider client is still observed for one of the project's environments. Offboard that environment to finish it. */
    public const PROJECT_HOLDS_DIRECTORY_STORE_CODE = "project_holds_directory_store";

    /** An operator hold. Admission never clears it. */
    public const AUTH_DOMAIN_PAUSED_CODE = "auth_domain_paused";

    /** The realm is being retired, so it accepts no further mutation. */
    public const AUTH_DOMAIN_RETIRING_CODE = "auth_domain_retiring";

    /** The address was removed. Bind or mint one to turn sign-in on again. */
    public const AUTH_DOMAIN_RETIRED_CODE = "auth_domain_retired";

    /** The stored claim names a realm slot this deployment no longer installs; it is not moved. */
    public const AUTH_DOMAIN_SLOT_UNINSTALLED_CODE = "auth_domain_slot_uninstalled";

    /** The environment holds no reservation. */
    public const AUTH_DOMAIN_NOT_BOUND_CODE = "auth_domain_not_bound";

    /** The reservation conflicts with another binding, or the stored claim disagrees with it. */
    public const AUTH_DOMAIN_CONFLICT_CODE = "auth_domain_conflict";

    /** Reconciliation is already running; read the domain again once it finishes. */
    public const AUTH_DOMAIN_BUSY_CODE = "auth_domain_busy";

    /** No proven company domain covers the host; the problem names the company domain to prove first. */
    public const AUTH_DOMAIN_UNVERIFIED_CODE = "auth_domain_unverified";

    /** This deployment cannot provision authentication domains at all. */
    public const AUTH_DOMAIN_UNAVAILABLE_CODE = "auth_domain_unavailable";

    /** The realm already holds an incident image override; clear it first. */
    public const AUTH_DOMAIN_IMAGE_OVERRIDE_ACTIVE_CODE = "auth_domain_image_override_active";

    /** The realm must serve a forward release before another image override. */
    public const AUTH_DOMAIN_IMAGE_OVERRIDE_SPENT_CODE = "auth_domain_image_override_spent";

    /** The realm holds no image override to clear. */
    public const AUTH_DOMAIN_IMAGE_OVERRIDE_NOT_FOUND_CODE = "auth_domain_image_override_not_found";

    /** An override that does not name one component, one exact image and an expiry within 24 hours. */
    public const AUTH_DOMAIN_IMAGE_OVERRIDE_INVALID_CODE = "auth_domain_image_override_invalid";

    /** @var list<string> */
    private const IDENTITY_MODES = [AuthProjectIdentityMode::ISOLATED, AuthProjectIdentityMode::SHARED];

    /** @var list<string> */
    private const AUDIENCE_ENTITLEMENT_MODES = [
        AuthProjectAudienceEntitlementMode::ORGANISATION_MEMBERSHIP,
        AuthProjectAudienceEntitlementMode::EXPLICIT_GRANTS,
    ];

    /** @var list<string> */
    private const DIRECTORY_ACTIONS = [
        AuthProjectDirectoryAction::ENABLE,
        AuthProjectDirectoryAction::PAUSE,
        AuthProjectDirectoryAction::RESUME,
        AuthProjectDirectoryAction::RELEASE,
    ];

    /**
     * Each mutating realm step derives a key by appending one of these suffixes
     * to the caller's base key. The service bounds an Idempotency-Key at 8 to
     * 128 characters, so the base is bounded to leave room for the longest
     * suffix and every derived key stays legal.
     */
    private const REALM_APPLY_SUFFIX = ":apply";

    private const REALM_DIRECTORY_SUFFIX = ":directory-enable";

    private const REALM_RECONCILE_SUFFIX = ":client-reconcile";

    /** Also the longest per-step suffix, so it bounds the base key length. */
    private const REALM_LONGEST_STEP_SUFFIX = ":directory-enable";

    private const REALM_MIN_BASE_KEY_LENGTH = 8;

    private const REALM_MAX_KEY_LENGTH = 128;

    /** @var string|callable():string Bearer token, or a provider run per request. */
    private readonly mixed $token;

    private readonly ApiHttp $http;

    public function __construct(
        private readonly string $baseUrl,
        string|callable $token,
        private readonly mixed $transport,
    ) {
        $this->token = $token;
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /** assertIdentityMode rejects an identity mode the service does not define. */
    public static function assertIdentityMode(string $identityMode): void
    {
        if (!in_array($identityMode, self::IDENTITY_MODES, true)) {
            throw new \InvalidArgumentException("custd: auth-project identityMode must be isolated or shared");
        }
    }

    /** assertAudienceEntitlementMode rejects a mode the service does not define. */
    public static function assertAudienceEntitlementMode(string $mode): void
    {
        if (!in_array($mode, self::AUDIENCE_ENTITLEMENT_MODES, true)) {
            throw new \InvalidArgumentException(
                "custd: auth-project audienceEntitlementMode must be organisation_membership or explicit_grants"
            );
        }
    }

    /** assertDirectoryAction rejects a directory action the service does not define. */
    public static function assertDirectoryAction(string $action): void
    {
        if (!in_array($action, self::DIRECTORY_ACTIONS, true)) {
            throw new \InvalidArgumentException(
                "custd: auth-project directory action must be enable, pause, resume or release"
            );
        }
    }

    /**
     * Upload the realm logo as one multipart "logo" part. Custd reads the real image format from the
     * bytes, so the filename only labels the upload.
     */
    public function setEnvironmentBrandLogo(
        string $projectId,
        string $environmentId,
        string $filename,
        string $bytes,
        ?RequestOptions $options = null,
    ): BrandLogo {
        return $this->uploadBrandImage($projectId, $environmentId, 'logo', $filename, $bytes, $options);
    }

    /** Upload the realm's browser-tab icon under the same rules as its logo; a realm without one shows its logo. */
    public function setEnvironmentBrandFavicon(
        string $projectId,
        string $environmentId,
        string $filename,
        string $bytes,
        ?RequestOptions $options = null,
    ): BrandLogo {
        return $this->uploadBrandImage($projectId, $environmentId, 'favicon', $filename, $bytes, $options);
    }

    /** Publish and promote the environment's hosted releases. */
    public function releases(): AuthProjectReleaseClient
    {
        return new AuthProjectReleaseClient($this->baseUrl, $this->token, $this->transport);
    }

    /** Publish an environment's downloadable client releases. */
    public function clientReleases(): AuthProjectClientReleaseClient
    {
        return new AuthProjectClientReleaseClient($this->baseUrl, $this->token, $this->transport);
    }

    private function uploadBrandImage(
        string $projectId,
        string $environmentId,
        string $field,
        string $filename,
        string $bytes,
        ?RequestOptions $options,
    ): BrandLogo {
        $boundary = "custd-" . bin2hex(random_bytes(12));
        $body = "--{$boundary}\r\n"
            . "Content-Disposition: form-data; name=\"{$field}\"; filename=\"" . addcslashes($filename, "\"\\\r\n") . "\"\r\n"
            . "Content-Type: application/octet-stream\r\n\r\n"
            . $bytes . "\r\n--{$boundary}--\r\n";

        return BrandLogo::fromPayload($this->http->rawObject(
            "POST",
            "/api/v1/admin/auth-projects/" . Path::segment($projectId) . "/environments/" . Path::segment($environmentId) . "/brand/" . $field,
            [],
            $body,
            "multipart/form-data; boundary={$boundary}",
            headers: ApiHttp::given(["X-Custd-Owning-User-UUID" => $options?->owningUserUuid]),
        ));
    }

    /**
     * Set one environment's identity realm up through the public control plane in
     * the order the service requires, so a consumer does not have to sequence
     * separate calls itself.
     *
     * The order matters because each write advances the environment's authority
     * revision: it applies the desired state (which also reconciles the clients it
     * implies), enables the addressed directory credential store at the revision
     * the apply produced, reconciles the clients again at the revision the
     * directory enable produced, and reads status back. The directory revision is
     * derived from the apply rather than taken from the caller, because the
     * service compares a directory action's expected revision against the
     * environment's current revision, which the apply just advanced.
     *
     * Each mutating step derives a stable key from the base `idempotencyKey` in
     * options, so retrying the whole call with the same base key resumes rather
     * than duplicating: a step that already succeeded answers from its recorded
     * operation. The base must be 8 to 111 characters, so every derived key stays
     * within the service's 8 to 128 bound.
     *
     * On a refused step, or a status read that does not report the realm
     * reconciled, it throws {@see RealmProvisionException} carrying `failedStep`
     * and the receipt of every step that completed.
     */
    public function provisionRealm(
        string $projectId,
        string $environmentId,
        RealmProvisionRequest $request,
        ?RequestOptions $options = null,
    ): RealmProvisionReceipt {
        $base = self::realmBaseKey($options);
        $owner = self::owningUserUuid($options);
        $receipt = new RealmProvisionReceipt($projectId, $environmentId);

        try {
            $apply = $this->applyEnvironmentDesiredState(
                $projectId,
                $environmentId,
                $request->desiredStateRequest,
                new RequestOptions($owner, $base . self::REALM_APPLY_SUFFIX),
            );
        } catch (\Throwable $error) {
            throw new RealmProvisionException(RealmProvisionStep::Apply, $receipt, $error);
        }
        $receipt = new RealmProvisionReceipt($projectId, $environmentId, apply: $apply);

        // The enable names the revision the apply committed: the service compares the
        // expected revision against the environment's current revision, which the apply
        // just advanced, so the caller's read must not be reused here.
        try {
            $directory = $this->actOnDirectory(
                $projectId,
                $environmentId,
                AuthProjectDirectoryAction::ENABLE,
                new DirectoryRequest($request->directoryPoolId, $apply->revision),
                new RequestOptions($owner, $base . self::REALM_DIRECTORY_SUFFIX),
            );
        } catch (\Throwable $error) {
            throw new RealmProvisionException(RealmProvisionStep::DirectoryEnable, $receipt, $error);
        }
        $receipt = new RealmProvisionReceipt(
            $projectId,
            $environmentId,
            apply: $apply,
            directory: $directory,
        );

        // Enabling advanced the revision again, so the observation the apply recorded is
        // behind the environment; reconcile at the directory's revision to record the
        // provider state that describes the configuration as it is now.
        try {
            $reconcile = $this->reconcileEnvironmentClients(
                $projectId,
                $environmentId,
                new ClientSyncRequest($directory->revision),
                new RequestOptions($owner, $base . self::REALM_RECONCILE_SUFFIX),
            );
        } catch (\Throwable $error) {
            throw new RealmProvisionException(RealmProvisionStep::ClientReconcile, $receipt, $error);
        }
        $receipt = new RealmProvisionReceipt(
            $projectId,
            $environmentId,
            apply: $apply,
            directory: $directory,
            reconcile: $reconcile,
        );

        try {
            // Status is a read, so it does not carry the workflow's write key.
            $status = $this->getEnvironmentStatus($projectId, $environmentId, new RequestOptions($owner));
        } catch (\Throwable $error) {
            throw new RealmProvisionException(RealmProvisionStep::Status, $receipt, $error);
        }
        $receipt = new RealmProvisionReceipt(
            $projectId,
            $environmentId,
            apply: $apply,
            directory: $directory,
            reconcile: $reconcile,
            status: $status,
            failedStep: $status->reconciled ? null : RealmProvisionStep::Status,
        );
        if (!$status->reconciled) {
            throw new RealmProvisionException(
                RealmProvisionStep::Status,
                $receipt,
                new \RuntimeException("custd: auth-project realm did not converge: {$status->reconcileNote}"),
            );
        }

        return $receipt;
    }

    /** requireIdempotencyKey rejects an empty key on the routes Custd makes retry-safe. */
    private static function requireIdempotencyKey(?RequestOptions $options): void
    {
        $key = $options?->idempotencyKey;
        if ($key === null || trim($key) === "") {
            throw new \InvalidArgumentException("custd: auth-project idempotency key is required");
        }
    }

    /**
     * realmBaseKey validates the realm workflow's base key before any request is
     * sent, so a caller gets one clear error instead of a service rejection on a
     * derived key whose suffix pushed it past the bound.
     */
    private static function realmBaseKey(?RequestOptions $options): string
    {
        $base = self::idempotencyKey($options);
        if ($base === null) {
            throw new \InvalidArgumentException(
                "custd: auth-project realm provision requires a base idempotency key"
            );
        }
        if (strlen($base) < self::REALM_MIN_BASE_KEY_LENGTH) {
            throw new \InvalidArgumentException(sprintf(
                "custd: auth-project realm base idempotency key must be at least %d characters",
                self::REALM_MIN_BASE_KEY_LENGTH,
            ));
        }
        $maxBase = self::REALM_MAX_KEY_LENGTH - strlen(self::REALM_LONGEST_STEP_SUFFIX);
        if (strlen($base) > $maxBase) {
            throw new \InvalidArgumentException(sprintf(
                "custd: auth-project realm base idempotency key must be at most %d characters so every per-step key stays within %d",
                $maxBase,
                self::REALM_MAX_KEY_LENGTH,
            ));
        }

        return $base;
    }

    private static function idempotencyKey(?RequestOptions $options): ?string
    {
        $key = $options?->idempotencyKey;

        return $key === null || trim($key) === "" ? null : trim($key);
    }

    private static function owningUserUuid(?RequestOptions $options): ?string
    {
        $owner = $options?->owningUserUuid;

        return $owner === null || trim($owner) === "" ? null : trim($owner);
    }
}
