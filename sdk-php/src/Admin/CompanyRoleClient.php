<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * CompanyRoleClient manages the roles a company assigns to its members: built-in roles, shown as templates to copy,
 * and roles the company defines. Omit companySlug to act in your own company; platform callers name it.
 */
final class CompanyRoleClient
{
    use ApiClient;
    use CompanyRoleClientOperations;
}
