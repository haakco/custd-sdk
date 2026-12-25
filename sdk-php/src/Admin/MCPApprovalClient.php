<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * MCPApprovalClient lists the requests of AI tools and machines that wait for a person, and approves or refuses one.
 */
final class MCPApprovalClient
{
    use ApiClient;
    use MCPApprovalClientOperations;
}
