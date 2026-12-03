<?php

declare(strict_types=1);

namespace App\Utils;

final class Query
{
    public const SUBJECTS = ['Accountancy', 'Economics', 'Business Studies', 'Taxation', 'Auditing', 'Banking'];

    public static function read(array $allowed): array
    {
        Validator::only($_GET, $allowed);
        foreach ($_GET as $key => $value) {
            if (!is_string($value) || strlen($value) > 400) {
                Validator::fail([$key => ['Query values must be bounded strings.']]);
            }
        }
        return $_GET;
    }

    public static function number(array $query, string $key, int $default, int $maximum): int
    {
        if (!array_key_exists($key, $query)) {
            return $default;
        }
        $value = $query[$key];
        if (!preg_match('/^[1-9][0-9]{0,8}$/D', $value) || (int) $value > $maximum) {
            Validator::fail([$key => ["Enter an integer between 1 and {$maximum}."]]);
        }
        return (int) $value;
    }

    public static function choice(array $query, string $key, array $choices): ?string
    {
        if (!array_key_exists($key, $query)) {
            return null;
        }
        if (!in_array($query[$key], $choices, true)) {
            Validator::fail([$key => ['Choose a supported value.']]);
        }
        return $query[$key];
    }

    public static function search(array $query): ?string
    {
        if (!isset($query['search']) || trim($query['search']) === '') {
            return null;
        }
        if (mb_strlen($query['search']) > 100) {
            Validator::fail(['search' => ['Search is limited to 100 characters.']]);
        }
        return '%' . strtr(trim($query['search']), ['=' => '==', '%' => '=%', '_' => '=_']) . '%';
    }

    public static function pagination(int $page, int $perPage, int $total): array
    {
        return ['page' => $page, 'per_page' => $perPage, 'total' => $total,
            'total_pages' => (int) ceil($total / $perPage)];
    }
}
