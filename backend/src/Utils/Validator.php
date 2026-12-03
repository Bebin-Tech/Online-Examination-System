<?php

declare(strict_types=1);

namespace App\Utils;

final class Validator
{
    public static function only(array $data, array $fields): void
    {
        $errors = [];
        foreach (array_diff(array_keys($data), $fields) as $field) {
            $errors[$field] = ['This field is not allowed.'];
        }
        self::fail($errors);
    }

    public static function name(mixed $value): string
    {
        if (!is_string($value) || mb_strlen(trim($value)) < 2 || mb_strlen(trim($value)) > 120) {
            self::fail(['name' => ['Name must contain between 2 and 120 characters.']]);
        }
        if (preg_match('/[\x00-\x1F\x7F]/u', $value)) {
            self::fail(['name' => ['Name cannot contain control characters.']]);
        }
        return trim($value);
    }

    public static function email(mixed $value): string
    {
        if (!is_string($value) || strlen(trim($value)) > 254 || !filter_var(trim($value), FILTER_VALIDATE_EMAIL)) {
            self::fail(['email' => ['Enter a valid email address of at most 254 bytes.']]);
        }
        return strtolower(trim($value));
    }

    public static function password(array $data): string
    {
        $value = $data['password'] ?? null;
        if (!is_string($value) || mb_strlen($value) < 12 || strlen($value) > 72 || str_contains($value, "\0")) {
            self::fail(['password' => [
                'Password must contain at least 12 characters, at most 72 bytes, and no null bytes.',
            ]]);
        }
        if (($data['password_confirmation'] ?? null) !== $value) {
            self::fail(['password_confirmation' => ['Password confirmation does not match.']]);
        }
        return $value;
    }

    public static function loginPassword(mixed $value, string $field = 'password'): string
    {
        if (!is_string($value) || $value === '' || strlen($value) > 72 || str_contains($value, "\0")) {
            self::fail([$field => ['Enter a valid password.']]);
        }
        return $value;
    }

    public static function fail(array $errors): void
    {
        if ($errors !== []) {
            throw new ApiException(422, 'Validation failed.', $errors);
        }
    }
}
