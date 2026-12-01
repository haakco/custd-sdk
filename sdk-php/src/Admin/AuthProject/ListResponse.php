<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

use HaakCo\Custd\Fields;

/**
 * ListResponse is one page of GET /api/v1/admin/auth-projects: an entry per environment, and each
 * project that has no environment yet.
 *
 * `nextAfter` is the cursor for the next page and is empty on the last page.
 */
final readonly class ListResponse
{
    /**
     * @param list<Summary> $projects
     * @param list<EmptyProject> $emptyProjects
     */
    public function __construct(
        public array $projects = [],
        public string $nextAfter = '',
        public array $emptyProjects = [],
    ) {
    }

    public static function fromPayload(mixed $payload): self
    {
        $object = Fields::jsonObject($payload, 'auth-project list');
        $projects = [];
        foreach (Fields::objects($object, 'projects') as $project) {
            $projects[] = Summary::fromPayload($project);
        }
        $emptyProjects = [];
        foreach (Fields::objects($object, 'emptyProjects') as $project) {
            $emptyProjects[] = EmptyProject::fromPayload($project);
        }

        return new self($projects, Fields::optionalString($object, 'nextAfter') ?? '', $emptyProjects);
    }
}
