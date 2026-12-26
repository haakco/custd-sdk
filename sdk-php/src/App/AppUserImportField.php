<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Admin\App\FieldRule;

/** One column people can import, checked by Custd. $label is what the import screen shows. */
final readonly class AppUserImportField
{
    public function __construct(
        public string $name,
        public string $type,
        public ?bool $required = null,
        public ?string $label = null,
    ) {
    }

    public function rule(): FieldRule
    {
        return new FieldRule($this->name, $this->type, $this->required);
    }
}
