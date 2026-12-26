<?php

declare(strict_types=1);

namespace HaakCo\Custd;

/**
 * Fields reads and checks the named fields of a decoded JSON answer. An object is a stdClass and a list is an array,
 * so an empty object never passes as an empty list. Each `optional` reader gives null for a field that is absent or
 * null; the others refuse it. A required list may be null, because Custd's Go server sends an empty list so.
 */
final class Fields
{
    /** The decoded body of an answer, which must be a JSON object. */
    public static function jsonObject(mixed $value, string $context): \stdClass
    {
        if (!$value instanceof \stdClass) {
            throw new \UnexpectedValueException("custd: {$context} must be a JSON object");
        }

        return $value;
    }

    /** A field that may hold any JSON value, as decoded; null when it is absent. */
    public static function raw(\stdClass $payload, string $key): mixed
    {
        return $payload->{$key} ?? null;
    }

    public static function string(\stdClass $payload, string $key): string
    {
        return self::optionalString($payload, $key) ?? self::missing($key);
    }

    public static function optionalString(\stdClass $payload, string $key): ?string
    {
        $value = $payload->{$key} ?? null;
        if ($value !== null && !is_string($value)) {
            self::refuse($key, 'be a string');
        }

        return $value;
    }

    /** An optional string that is null when the answer has it as empty text. */
    public static function filledString(\stdClass $payload, string $key): ?string
    {
        $value = self::optionalString($payload, $key);

        return $value === '' ? null : $value;
    }

    public static function integer(\stdClass $payload, string $key): int
    {
        return self::optionalInteger($payload, $key) ?? self::missing($key);
    }

    public static function optionalInteger(\stdClass $payload, string $key): ?int
    {
        $value = $payload->{$key} ?? null;
        if ($value !== null && !is_int($value)) {
            self::refuse($key, 'be an integer');
        }

        return $value;
    }

    public static function number(\stdClass $payload, string $key): float
    {
        return self::optionalNumber($payload, $key) ?? self::missing($key);
    }

    public static function optionalNumber(\stdClass $payload, string $key): ?float
    {
        $value = $payload->{$key} ?? null;
        if ($value !== null && !is_int($value) && !is_float($value)) {
            self::refuse($key, 'be a number');
        }

        return $value === null ? null : (float) $value;
    }

    public static function boolean(\stdClass $payload, string $key): bool
    {
        return self::optionalBoolean($payload, $key) ?? self::missing($key);
    }

    public static function optionalBoolean(\stdClass $payload, string $key): ?bool
    {
        $value = $payload->{$key} ?? null;
        if ($value !== null && !is_bool($value)) {
            self::refuse($key, 'be a boolean');
        }

        return $value;
    }

    public static function object(\stdClass $payload, string $key): \stdClass
    {
        return self::optionalObject($payload, $key) ?? self::missing($key);
    }

    public static function optionalObject(\stdClass $payload, string $key): ?\stdClass
    {
        $value = $payload->{$key} ?? null;
        if ($value !== null && !$value instanceof \stdClass) {
            self::refuse($key, 'be an object');
        }

        return $value;
    }

    /**
     * A list of strings.
     *
     * @return list<string>
     */
    public static function strings(\stdClass $payload, string $key): array
    {
        return self::optionalStrings($payload, $key) ?? self::whenNull($payload, $key);
    }

    /** @return list<string>|null */
    public static function optionalStrings(\stdClass $payload, string $key): ?array
    {
        return self::listOf($payload, $key, is_string(...), 'strings');
    }

    /**
     * A list of integers.
     *
     * @return list<int>
     */
    public static function integers(\stdClass $payload, string $key): array
    {
        return self::optionalIntegers($payload, $key) ?? self::whenNull($payload, $key);
    }

    /** @return list<int>|null */
    public static function optionalIntegers(\stdClass $payload, string $key): ?array
    {
        return self::listOf($payload, $key, is_int(...), 'integers');
    }

    /**
     * A list of numbers.
     *
     * @return list<float>
     */
    public static function numbers(\stdClass $payload, string $key): array
    {
        return self::optionalNumbers($payload, $key) ?? self::whenNull($payload, $key);
    }

    /** @return list<float>|null */
    public static function optionalNumbers(\stdClass $payload, string $key): ?array
    {
        $items = self::listOf($payload, $key, static fn (mixed $item): bool => is_int($item) || is_float($item), 'numbers');

        return $items === null ? null : array_map(floatval(...), $items);
    }

    /**
     * A list of objects.
     *
     * @return list<\stdClass>
     */
    public static function objects(\stdClass $payload, string $key): array
    {
        return self::optionalObjects($payload, $key) ?? self::whenNull($payload, $key);
    }

    /** @return list<\stdClass>|null */
    public static function optionalObjects(\stdClass $payload, string $key): ?array
    {
        return self::listOf($payload, $key, static fn (mixed $item): bool => $item instanceof \stdClass, 'objects');
    }

    /**
     * A list of objects with any fields, as arrays.
     *
     * @return list<array<string, mixed>>
     */
    public static function rows(\stdClass $payload, string $key): array
    {
        return self::optionalRows($payload, $key) ?? self::whenNull($payload, $key);
    }

    /** @return list<array<string, mixed>>|null */
    public static function optionalRows(\stdClass $payload, string $key): ?array
    {
        $items = self::listOf($payload, $key, static fn (mixed $item): bool => $item instanceof \stdClass, 'objects');

        return $items === null ? null : array_map(self::assoc(...), $items);
    }

    /**
     * A list of any JSON values, as decoded.
     *
     * @return list<mixed>
     */
    public static function values(\stdClass $payload, string $key): array
    {
        return self::optionalValues($payload, $key) ?? self::whenNull($payload, $key);
    }

    /** @return list<mixed>|null */
    public static function optionalValues(\stdClass $payload, string $key): ?array
    {
        return self::listOf($payload, $key);
    }

    /**
     * An object whose values are strings.
     *
     * @return array<string, string>
     */
    public static function stringMap(\stdClass $payload, string $key): array
    {
        return self::optionalStringMap($payload, $key) ?? self::whenNull($payload, $key);
    }

    /** @return array<string, string>|null */
    public static function optionalStringMap(\stdClass $payload, string $key): ?array
    {
        return self::mapOf($payload, $key, is_string(...), 'strings');
    }

    /**
     * An object whose values are integers.
     *
     * @return array<string, int>
     */
    public static function integerMap(\stdClass $payload, string $key): array
    {
        return self::optionalIntegerMap($payload, $key) ?? self::whenNull($payload, $key);
    }

    /** @return array<string, int>|null */
    public static function optionalIntegerMap(\stdClass $payload, string $key): ?array
    {
        return self::mapOf($payload, $key, is_int(...), 'integers');
    }

    /**
     * An object whose values are booleans.
     *
     * @return array<string, bool>
     */
    public static function booleanMap(\stdClass $payload, string $key): array
    {
        return self::optionalBooleanMap($payload, $key) ?? self::whenNull($payload, $key);
    }

    /** @return array<string, bool>|null */
    public static function optionalBooleanMap(\stdClass $payload, string $key): ?array
    {
        return self::mapOf($payload, $key, is_bool(...), 'booleans');
    }

    /**
     * An object whose values are objects.
     *
     * @return array<string, \stdClass>
     */
    public static function objectMap(\stdClass $payload, string $key): array
    {
        return self::optionalObjectMap($payload, $key) ?? self::whenNull($payload, $key);
    }

    /** @return array<string, \stdClass>|null */
    public static function optionalObjectMap(\stdClass $payload, string $key): ?array
    {
        return self::mapOf($payload, $key, static fn (mixed $item): bool => $item instanceof \stdClass, 'objects');
    }

    /**
     * An object whose values are lists of anything.
     *
     * @return array<string, list<mixed>>
     */
    public static function listMap(\stdClass $payload, string $key): array
    {
        return self::optionalListMap($payload, $key) ?? self::whenNull($payload, $key);
    }

    /** @return array<string, list<mixed>>|null */
    public static function optionalListMap(\stdClass $payload, string $key): ?array
    {
        return self::mapOf(
            $payload,
            $key,
            static fn (mixed $item): bool => is_array($item) && array_is_list($item),
            'lists',
        );
    }

    /**
     * An object with any fields, as an array; an object inside it stays a stdClass.
     *
     * @return array<string, mixed>
     */
    public static function map(\stdClass $payload, string $key): array
    {
        return self::optionalMap($payload, $key) ?? self::whenNull($payload, $key);
    }

    /** @return array<string, mixed>|null */
    public static function optionalMap(\stdClass $payload, string $key): ?array
    {
        return self::mapOf($payload, $key);
    }

    /** @return list<mixed>|null */
    private static function listOf(\stdClass $payload, string $key, ?callable $check = null, string $what = ''): ?array
    {
        $value = $payload->{$key} ?? null;
        if ($value !== null && (!is_array($value) || !array_is_list($value))) {
            self::refuse($key, 'be a list');
        }

        return self::checked($value, $key, $check, $what);
    }

    /** @return array<string, mixed>|null */
    private static function mapOf(\stdClass $payload, string $key, ?callable $check = null, string $what = ''): ?array
    {
        $value = self::optionalObject($payload, $key);

        return self::checked($value === null ? null : get_object_vars($value), $key, $check, $what);
    }

    /**
     * @template T of array
     * @param T|null $items
     * @return T|null
     */
    private static function checked(?array $items, string $key, ?callable $check, string $what): ?array
    {
        foreach ($check === null ? [] : $items ?? [] as $item) {
            if (!$check($item)) {
                self::refuse($key, "contain {$what}");
            }
        }

        return $items;
    }

    /**
     * Custd sends an empty list or map as null.
     *
     * @return array{}
     */
    private static function whenNull(\stdClass $payload, string $key): array
    {
        return property_exists($payload, $key) ? [] : self::missing($key);
    }

    private static function missing(string $key): never
    {
        throw new \UnexpectedValueException("custd: response field {$key} is required");
    }

    private static function refuse(string $key, string $rule): never
    {
        throw new \UnexpectedValueException("custd: response field {$key} must {$rule}");
    }

    /** Turns an object into arrays all the way down. */
    private static function assoc(mixed $value): mixed
    {
        $value = $value instanceof \stdClass ? get_object_vars($value) : $value;

        return is_array($value) ? array_map(self::assoc(...), $value) : $value;
    }
}
