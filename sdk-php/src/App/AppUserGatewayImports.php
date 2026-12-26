<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Auth\ApplicationPrincipal;

/** Configures CSV imports on the app-user gateway. */
final readonly class AppUserGatewayImports
{
    /**
     * @param list<AppUserImportField> $fields The columns your app accepts. The browser cannot change them.
     * @param list<string>|null $roles Roles that may import. Default administrator and member, unless $permissions is set.
     * @param list<string> $permissions Permissions that may import; any one is enough.
     * @param (\Closure(ApplicationPrincipal, string, list<AppUserImportedRow>): void)|null $onCommitted Stores the
     *     valid rows of a committed import in your app, at most 500 at a time. A retry repeats rows, so key what you
     *     store by import ID and row number.
     * @param (\Closure(ApplicationPrincipal, string): void)|null $onUndone Removes what $onCommitted stored. It may
     *     be repeated.
     */
    public function __construct(
        public array $fields = [],
        public ?array $roles = null,
        public array $permissions = [],
        public ?\Closure $onCommitted = null,
        public ?\Closure $onUndone = null,
    ) {
    }
}
