<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Auth\ApplicationPrincipal;

/** @internal One verified app-user call, with typed reads of its query and body. */
final readonly class AppUserGatewayCall
{
    /** @param array<array-key, mixed> $query */
    private function __construct(
        public ApplicationPrincipal $principal,
        public string $id,
        private array $query,
        private \stdClass $body,
    ) {
    }

    /** @param array<array-key, mixed> $query */
    public static function parse(ApplicationPrincipal $principal, string $id, array $query, string $body): self
    {
        return new self($principal, $id, $query, self::object($body === '' ? new \stdClass() : json_decode($body)));
    }

    public function number(string $name): ?int
    {
        $value = $this->query[$name] ?? '';
        if ($value === '') {
            return null;
        }
        if (!is_string($value) || preg_match('/\A\d{1,9}\z/', $value) !== 1) {
            throw AppUserGatewayRefusal::invalidRequest();
        }

        return (int) $value;
    }

    public function flag(string $name): ?bool
    {
        return match ($this->query[$name] ?? '') {
            '' => null,
            'true' => true,
            'false' => false,
            default => throw AppUserGatewayRefusal::invalidRequest(),
        };
    }

    public function string(string $name): string
    {
        return $this->optionalString($name) ?? throw AppUserGatewayRefusal::invalidRequest();
    }

    public function optionalString(string $name): ?string
    {
        $value = $this->body->{$name} ?? null;

        return $value === null || is_string($value) ? $value : throw AppUserGatewayRefusal::invalidRequest();
    }

    public function boolean(string $name): bool
    {
        return $this->optionalBoolean($name) ?? throw AppUserGatewayRefusal::invalidRequest();
    }

    public function optionalBoolean(string $name): ?bool
    {
        $value = $this->body->{$name} ?? null;

        return $value === null || is_bool($value) ? $value : throw AppUserGatewayRefusal::invalidRequest();
    }

    /** @return list<string>|null */
    public function optionalStrings(string $name): ?array
    {
        $value = $this->body->{$name} ?? null;

        return $value === null ? null : array_map(self::text(...), self::list($value));
    }

    /** @return array<string, string>|null */
    public function optionalStringMap(string $name): ?array
    {
        $value = $this->body->{$name} ?? null;

        return $value === null ? null : self::stringMap($value);
    }

    /** @return array<string, bool>|null */
    public function optionalBooleanMap(string $name): ?array
    {
        $value = $this->body->{$name} ?? null;
        if ($value === null) {
            return null;
        }
        $map = [];
        foreach (get_object_vars(self::object($value)) as $key => $item) {
            $map[$key] = is_bool($item) ? $item : throw AppUserGatewayRefusal::invalidRequest();
        }

        return $map;
    }

    /** @return list<\stdClass> */
    public function objects(string $name): array
    {
        return array_map(self::object(...), self::list($this->body->{$name} ?? null));
    }

    /** @return array<string, string> */
    public static function stringMap(mixed $value): array
    {
        return array_map(self::text(...), get_object_vars(self::object($value)));
    }

    private static function object(mixed $value): \stdClass
    {
        return $value instanceof \stdClass ? $value : throw AppUserGatewayRefusal::invalidRequest();
    }

    /** @return list<mixed> */
    private static function list(mixed $value): array
    {
        return is_array($value) ? array_values($value) : throw AppUserGatewayRefusal::invalidRequest();
    }

    private static function text(mixed $value): string
    {
        return is_string($value) ? $value : throw AppUserGatewayRefusal::invalidRequest();
    }
}
